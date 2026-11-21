import { ChangeDetectionStrategy, ChangeDetectorRef, Component, NgZone, OnInit, signal, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ActionSheetController, AlertController, IonContent, ModalController, NavController } from '@ionic/angular';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutExercise,
  DbWorkoutProgram,
} from '../../models/database.types';
import { ProgramService } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { PdfExportService } from '../../services/pdf-export.service';
import { WorkoutSessionService } from '../../services/workout-session.service';
import { ActiveWorkoutModalComponent } from '../../components/active-workout-modal/active-workout-modal.component';
import { PlateCalculatorModalComponent } from '../../components/plate-calculator-modal/plate-calculator-modal.component';
import { ExerciseSwapModalComponent } from '../../components/exercise-swap-modal/exercise-swap-modal.component';
import { AiService, AiProgramCritique } from '../../services/ai.service';

type ProgramWithDays = DbWorkoutProgram & {
  days: DbDayWithExercises[];
  author_name?: string | null;
  author_avatar?: string | null;
};

type DbWorkoutExerciseWithExercise = DbWorkoutExercise & { exercise: DbExercise | null };

export interface WeekDaySlot {
  dayShort: string;
  dayFull: string;
  isWorkout: boolean;
  workoutDayIndex?: number;
  workoutDayName?: string;
  exerciseCount?: number;
  estDuration?: number;
}

export interface DetailedScheduleItem {
  type: 'workout' | 'rest';
  weekdayFull: string;
  weekdayShort: string;
  workoutDayIndex?: number;
  day?: DbDayWithExercises;
}

@Component({
  selector: 'app-program-detail',
  templateUrl: './program-detail.page.html',
  styleUrls: ['./program-detail.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ProgramDetailPage implements OnInit {
  @ViewChild(IonContent) content?: IonContent;

  readonly program = signal<ProgramWithDays | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly isOwner = signal(false);
  readonly isBookmarked = signal(false);
  readonly exerciseDetailModalOpen = signal(false);
  readonly selectedExerciseId = signal<string | null>(null);
  readonly aiCritique = signal<AiProgramCritique | null>(null);
  readonly aiLoading = signal(false);
  readonly aiProgress = signal(0);
  readonly aiProgressPhase = signal('Initializing analysis...');
  private aiProgressInterval?: any;

  programId: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private programService: ProgramService,
    private authService: AuthService,
    private toastService: ToastService,
    private actionSheetCtrl: ActionSheetController,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private pdfExportService: PdfExportService,
    private modalCtrl: ModalController,
    readonly workoutSessionService: WorkoutSessionService,
    readonly aiService: AiService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
  ) {}

  get isSignedIn(): boolean {
    return !!this.authService.user;
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('No program id in the URL.');
      this.loading.set(false);
      return;
    }
    this.programId = id;
    void this.loadProgram(id);
  }

  async loadProgram(id: string) {
    this.loading.set(true);
    this.error.set(null);
    try {
      const program = await this.programService.getProgramById(id);
      this.program.set(program);
      if (program.ai_critique) {
        this.aiCritique.set(program.ai_critique);
      }
      this.isOwner.set(this.authService.user?.id === program.author_id);
      if (this.authService.user) {
        this.isBookmarked.set(await this.programService.isBookmarked(id));
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to load program.');
    } finally {
      this.loading.set(false);
    }
  }

  
  
  private startAiProgress() {
    const phases = [
      'Parsing workout structure & exercise taxonomy...',
      'Evaluating weekly volume distribution & push/pull ratio...',
      'Analyzing muscle recovery spacing & systemic fatigue...',
      'Synthesizing Coach Score & recommendations...',
      'Polishing evidence-based coach feedback...',
    ];
    let idx = 0;
    this.aiProgressPhase.set(phases[0]);
    if (this.aiProgressInterval) clearInterval(this.aiProgressInterval);

    this.aiProgressInterval = setInterval(() => {
      idx = (idx + 1) % phases.length;
      this.aiProgressPhase.set(phases[idx]);
      this.cdr.markForCheck();
    }, 3500);
  }

  private stopAiProgress(success: boolean) {
    if (this.aiProgressInterval) {
      clearInterval(this.aiProgressInterval);
      this.aiProgressInterval = undefined;
    }
    if (success) {
      this.aiProgressPhase.set('Analysis complete!');
    }
    this.cdr.markForCheck();
  }

  async generateAiCritique(forceRefresh = false) {
    const prog = this.program();
    if (!prog) return;

    if (!this.isSignedIn) {
      await this.toastService.info('Please sign in to request an AI coach review.');
      return;
    }

    const totalExercises = (prog.days || []).reduce((acc, d) => acc + (d.exercises || []).length, 0);
    if (totalExercises === 0) {
      await this.toastService.info('Add at least one exercise to your program before requesting an AI review.');
      return;
    }

    this.aiLoading.set(true);
    this.startAiProgress();
    try {
      const payload = {
        title: prog.title,
        difficulty: prog.difficulty,
        goalCategory: prog.goal_category || [],
        days: (prog.days || []).map(d => ({
          name: d.day_name,
          exercises: (d.exercises || []).map(e => ({
            name: e.exercise?.name || 'Exercise',
            sets: e.sets || 3,
            reps: e.reps || '8-12',
            targetMuscles: e.exercise?.target_muscles || []
          }))
        }))
      };

      const critique = await this.aiService.critiqueProgram(payload, prog.id, forceRefresh);
      if (critique) {
        this.stopAiProgress(true);
        this.aiCritique.set(critique);
        await this.toastService.success(forceRefresh ? 'AI Coach review refreshed!' : 'AI Coach review generated!');
      } else {
        this.stopAiProgress(false);
      }
    } catch (err) {
      this.stopAiProgress(false);
    } finally {
      this.aiLoading.set(false);
      this.cdr.markForCheck();
    }
  }

  back() {
    this.navCtrl.back();
  }

  difficultyLabel(diff: string): string {
    return diff.charAt(0).toUpperCase() + diff.slice(1);
  }

  goalLabel(goal: string): string {
    const labels: Record<string, string> = {
      strength: 'Strength',
      hypertrophy: 'Hypertrophy',
      'fat-loss': 'Fat Loss',
      endurance: 'Endurance',
      flexibility: 'Flexibility',
    };
    return labels[goal] ?? goal;
  }

  splitLabel(program?: ProgramWithDays | null): string {
    const prog = program ?? this.program();
    if (!prog) return 'Custom Split';

    const rawSplit = prog.generator_settings?.split_type;
    const splitMap: Record<string, string> = {
      ppl: 'Push / Pull / Legs',
      'upper-lower': 'Upper / Lower',
      'full-body': 'Full Body',
      arnold: 'Arnold Split',
      phul: 'PHUL',
      bro: 'Body Part Split',
    };
    if (rawSplit && splitMap[rawSplit]) {
      return splitMap[rawSplit];
    }

    const dayNames = (prog.days || []).map((d) => d.day_name.toLowerCase()).join(' ');
    const titleAndDesc = `${prog.title} ${prog.description || ''}`.toLowerCase();

    if (dayNames.includes('push') && dayNames.includes('pull')) {
      return 'Push / Pull / Legs';
    }
    if (dayNames.includes('upper') && dayNames.includes('lower')) {
      return 'Upper / Lower';
    }
    if (dayNames.includes('full body') || titleAndDesc.includes('full body')) {
      return 'Full Body';
    }
    if (titleAndDesc.includes('arnold') || dayNames.includes('arnold')) {
      return 'Arnold Split';
    }
    if (titleAndDesc.includes('phul') || dayNames.includes('phul')) {
      return 'PHUL';
    }
    if (titleAndDesc.includes('push') && titleAndDesc.includes('pull')) {
      return 'Push / Pull / Legs';
    }
    if (titleAndDesc.includes('upper') && titleAndDesc.includes('lower')) {
      return 'Upper / Lower';
    }
    if (
      (dayNames.includes('chest') || dayNames.includes('back')) &&
      dayNames.includes('leg')
    ) {
      return 'Body Part Split';
    }

    if (prog.days?.length === 1 || prog.days?.length === 2) {
      return 'Full Body';
    }

    return 'Custom Split';
  }

  readonly weekDaysOrder = [
    { short: 'Mon', full: 'Monday' },
    { short: 'Tue', full: 'Tuesday' },
    { short: 'Wed', full: 'Wednesday' },
    { short: 'Thu', full: 'Thursday' },
    { short: 'Fri', full: 'Friday' },
    { short: 'Sat', full: 'Saturday' },
    { short: 'Sun', full: 'Sunday' },
  ];

  private readonly standardScheduleDistributions: Record<number, string[]> = {
    1: ['Wednesday'],
    2: ['Monday', 'Thursday'],
    3: ['Monday', 'Wednesday', 'Friday'],
    4: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
    5: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    6: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    7: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  };

  private readonly dayNormalizeMap: Record<string, string> = {
    mon: 'Monday',
    monday: 'Monday',
    tue: 'Tuesday',
    tuesday: 'Tuesday',
    wed: 'Wednesday',
    wednesday: 'Wednesday',
    thu: 'Thursday',
    thursday: 'Thursday',
    fri: 'Friday',
    friday: 'Friday',
    sat: 'Saturday',
    saturday: 'Saturday',
    sun: 'Sunday',
    sunday: 'Sunday',
  };

  getAssignedWeekdays(): string[] {
    const prog = this.program();
    if (!prog || !prog.days || prog.days.length === 0) return [];

    const dayCount = prog.days.length;

    // 1. Check if day names already have a day prefix (e.g. "Monday: Push Day" or "Mon - Push")
    const prefixedDays = prog.days.map((d) => {
      const match = d.day_name.match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i);
      if (match) {
        return this.dayNormalizeMap[match[1].toLowerCase()] ?? null;
      }
      return null;
    });

    if (prefixedDays.every((d) => d !== null)) {
      return prefixedDays as string[];
    }

    // 2. Check program.schedule_days or generator_settings.selected_days / schedule_days
    const rawSchedule =
      (prog.schedule_days && prog.schedule_days.length > 0
        ? prog.schedule_days
        : prog.generator_settings?.selected_days && prog.generator_settings.selected_days.length > 0
        ? prog.generator_settings.selected_days
        : prog.generator_settings?.schedule_days) ?? [];

    if (rawSchedule.length >= dayCount) {
      return rawSchedule.slice(0, dayCount).map((d) => this.dayNormalizeMap[d.toLowerCase()] ?? d);
    }

    // 3. Fallback to optimal standard weekly training distribution
    const clampedCount = Math.min(7, Math.max(1, dayCount));
    return this.standardScheduleDistributions[clampedCount] || this.standardScheduleDistributions[3];
  }

  getDayWeekday(dayIndex: number): string {
    const assigned = this.getAssignedWeekdays();
    return assigned[dayIndex] || `Day ${dayIndex + 1}`;
  }

  cleanDayName(name: string): string {
    if (!name) return '';
    return name
      .replace(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i, '')
      .trim();
  }

  getWeekSlots(): WeekDaySlot[] {
    const prog = this.program();
    if (!prog || !prog.days) return [];

    const assigned = this.getAssignedWeekdays();
    const assignmentMap = new Map<string, { index: number; day: DbDayWithExercises }>();

    prog.days.forEach((day, index) => {
      const weekday = assigned[index];
      if (weekday && !assignmentMap.has(weekday)) {
        assignmentMap.set(weekday, { index, day });
      }
    });

    return this.weekDaysOrder.map((wd) => {
      const match = assignmentMap.get(wd.full);
      if (match) {
        return {
          dayShort: wd.short,
          dayFull: wd.full,
          isWorkout: true,
          workoutDayIndex: match.index,
          workoutDayName: this.cleanDayName(match.day.day_name) || `Day ${match.index + 1}`,
          exerciseCount: match.day.exercises.length,
          estDuration: this.dayDuration(match.day.exercises),
        };
      }
      return {
        dayShort: wd.short,
        dayFull: wd.full,
        isWorkout: false,
      };
    });
  }

  getWeeklyWorkoutCount(): number {
    return this.getWeekSlots().filter((s) => s.isWorkout).length;
  }

  getDetailedSchedule(): DetailedScheduleItem[] {
    const prog = this.program();
    if (!prog || !prog.days) return [];

    const weekSlots = this.getWeekSlots();
    const result: DetailedScheduleItem[] = [];
    const includedDayIndices = new Set<number>();

    for (const slot of weekSlots) {
      if (slot.isWorkout && slot.workoutDayIndex !== undefined) {
        const day = prog.days[slot.workoutDayIndex];
        if (day) {
          result.push({
            type: 'workout',
            weekdayFull: slot.dayFull,
            weekdayShort: slot.dayShort,
            workoutDayIndex: slot.workoutDayIndex,
            day,
          });
          includedDayIndices.add(slot.workoutDayIndex);
        }
      } else {
        result.push({
          type: 'rest',
          weekdayFull: slot.dayFull,
          weekdayShort: slot.dayShort,
        });
      }
    }

    // Append any extra days that weren't assigned to Monday-Sunday slots (if day count > 7)
    prog.days.forEach((day, index) => {
      if (!includedDayIndices.has(index)) {
        result.push({
          type: 'workout',
          weekdayFull: `Day ${index + 1}`,
          weekdayShort: `D${index + 1}`,
          workoutDayIndex: index,
          day,
        });
      }
    });

    return result;
  }

  trackByScheduleItem(index: number, item: DetailedScheduleItem): string {
    if (item.type === 'workout' && item.day) {
      return item.day.id;
    }
    return `rest-${item.weekdayShort}-${index}`;
  }

  async scrollToElement(el: HTMLElement | null) {
    if (!el) return;

    if (this.content) {
      try {
        const scrollEl = await this.content.getScrollElement();
        if (scrollEl) {
          const scrollRect = scrollEl.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const targetY = scrollEl.scrollTop + (elRect.top - scrollRect.top) - 16;
          await this.content.scrollToPoint(0, Math.max(0, targetY), 400);

          // Ensure document window/body was not scrolled by any focus or native events
          if (typeof window !== 'undefined' && window.scrollY > 0) {
            window.scrollTo(0, 0);
          }
          return;
        }
      } catch (err) {
        console.warn('Could not scroll via IonContent:', err);
      }
    }

    // Fallback if content isn't ready
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  scrollToDay(dayIndex: number) {
    const el = document.getElementById(`day-block-${dayIndex}`);
    void this.scrollToElement(el);
  }

  scrollToSlot(slot: WeekDaySlot) {
    if (slot.isWorkout && slot.workoutDayIndex !== undefined) {
      this.scrollToDay(slot.workoutDayIndex);
    } else {
      const el = document.getElementById(`rest-block-${slot.dayShort.toLowerCase()}`);
      void this.scrollToElement(el);
    }
  }

  openAuthorProfile(authorId?: string | null) {
    if (authorId) {
      void this.router.navigate(['/profile', authorId]);
    }
  }

  getAuthorAvatar(): string {
    const prog = this.program();
    if (prog?.author_avatar && prog.author_avatar.trim()) {
      return prog.author_avatar;
    }
    const name = (prog?.author_name || 'Athlete').replace(/^@/, '').trim();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1E1E2E&color=E5B13A&bold=true&size=128&rounded=true`;
  }

  trackByDay(_index: number, day: DbDayWithExercises): string {
    return day.id;
  }

  trackByExercise(_index: number, ex: DbWorkoutExerciseWithExercise): string {
    return ex.id;
  }

  totalExercises(): number {
    const prog = this.program();
    if (!prog) return 0;
    return prog.days.reduce((sum, day) => sum + day.exercises.length, 0);
  }

  totalDuration(): number {
    const prog = this.program();
    if (!prog) return 0;
    return prog.days.reduce((sum, day) => sum + this.dayDuration(day.exercises), 0);
  }

  dayDuration(exercises: DbWorkoutExerciseWithExercise[]): number {
    return Math.ceil(this.programService.calculateDayDuration(exercises) / 60);
  }

  async toggleBookmark() {
    const id = this.programId;
    if (!id || !this.authService.user) {
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    try {
      if (this.isBookmarked()) {
        await this.programService.unbookmarkProgram(id);
        this.isBookmarked.set(false);
        void this.toastService.success('Removed from bookmarks.');
      } else {
        await this.programService.bookmarkProgram(id);
        this.isBookmarked.set(true);
        void this.toastService.success('Bookmarked!');
      }
    } catch (err) {
      void this.toastService.error(err instanceof Error ? err.message : 'Failed to update bookmark.');
    }
  }

  async cloneProgram() {
    const id = this.programId;
    if (!id) return;
    try {
      const cloned = await this.programService.cloneProgram(id);
      void this.toastService.success('Program cloned!');
      void this.router.navigate(['/programs', cloned.id]);
    } catch (err) {
      void this.toastService.error(err instanceof Error ? err.message : 'Failed to clone program.');
    }
  }

  async editProgram() {
    const id = this.programId;
    if (!id) return;
    void this.router.navigate(['/programs', id, 'edit']);
  }

  async reportProgram() {
    const id = this.programId;
    if (!id) return;
    const alert = await this.alertCtrl.create({
      header: 'Report Program',
      message: 'What is the issue with this program?',
      cssClass: 'custom-alert',
      inputs: [
        {
          placeholder: 'Reason (required)',
          id: 'reason',
        },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Report',
          handler: (data: { reason: string }) => {
            if (!data.reason?.trim()) return false;
            void this.doReport(data.reason);
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  private async doReport(reason: string) {
    const id = this.programId;
    if (!id) return;
    try {
      await this.programService.reportProgram(id, reason);
      void this.toastService.success('Report submitted.');
    } catch (err) {
      void this.toastService.error(err instanceof Error ? err.message : 'Failed to report.');
    }
  }

  exportPdf() {
    const prog = this.program();
    if (!prog) return;
    try {
      this.pdfExportService.exportProgramDetail(prog);
      void this.toastService.success('PDF exported successfully!');
    } catch (err) {
      void this.toastService.error(
        err instanceof Error ? err.message : 'Failed to export PDF.'
      );
    }
  }

  async moreActions() {
    const isOwner = this.isOwner();
    const id = this.programId;
    const buttons = [];

    if (isOwner) {
      buttons.push({
        text: 'Edit Program',
        icon: 'create-outline',
        handler: () => {
          void this.editProgram();
        },
      });
    }

    buttons.push(
      {
        text: 'Clone Program',
        icon: 'copy-outline',
        handler: () => {
          void this.cloneProgram();
        },
      },
      {
        text: 'Export as PDF',
        icon: 'document-text-outline',
        handler: () => {
          this.exportPdf();
        },
      },
      {
        text: isOwner ? 'Delete Program' : 'Report Program',
        icon: isOwner ? 'trash-outline' : 'flag-outline',
        handler: () => {
          if (isOwner) {
            void this.deleteProgram();
          } else {
            void this.reportProgram();
          }
        },
      },
      { text: 'Cancel', icon: 'close-outline', role: 'cancel' },
    );

    const sheet = await this.actionSheetCtrl.create({
      header: 'Program Options',
      buttons,
    });
    await sheet.present();
  }

  openExerciseModal(exercise: DbExercise | null | undefined, event?: Event) {
    if (event) {
      const target = event.target as HTMLElement;
      if (target.closest('button') || target.closest('ion-button')) {
        return;
      }
    }
    if (!exercise?.id) return;
    this.selectedExerciseId.set(exercise.id);
    this.exerciseDetailModalOpen.set(true);
  }

  closeExerciseModal() {
    this.exerciseDetailModalOpen.set(false);
    this.selectedExerciseId.set(null);
  }

  async deleteProgram() {
    const id = this.programId;
    if (!id) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Program?',
      message: 'This will permanently remove the program. This cannot be undone.',
      cssClass: 'custom-alert',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          cssClass: 'alert-danger',
          handler: async () => {
            try {
              await this.programService.deleteProgram(id);
              void this.toastService.success('Program deleted.');
              void this.router.navigate(['/tabs/discovery']);
            } catch (err) {
              void this.toastService.error(err instanceof Error ? err.message : 'Failed to delete.');
            }
          },
        },
      ],
    });
    await alert.present();
  }

  async startDayWorkout(day?: DbDayWithExercises): Promise<void> {
    const prog = this.program();
    if (!prog) return;
    const targetDay = day || (prog.days && prog.days.length > 0 ? prog.days[0] : null);
    if (!targetDay) {
      void this.toastService.error('No workout days found in this program.');
      return;
    }
    const userUnit = (this.authService.user?.user_metadata?.['units'] as 'kg' | 'lbs') || 'kg';
    this.workoutSessionService.startWorkout(prog, targetDay, userUnit);

    const modal = await this.modalCtrl.create({
      component: ActiveWorkoutModalComponent,
      cssClass: 'active-workout-modal-fullscreen',
      backdropDismiss: false,
    });
    await modal.present();
  }

  startFirstWorkout(): void {
    void this.startDayWorkout();
  }

  async openPlateCalculator(initialWeight = 60): Promise<void> {
    const userUnit = (this.authService.user?.user_metadata?.['units'] as 'kg' | 'lbs') || 'kg';
    const modal = await this.modalCtrl.create({
      component: PlateCalculatorModalComponent,
      componentProps: { initialWeight, unit: userUnit },
      cssClass: 'plate-calc-modal-sheet',
    });
    await modal.present();
  }

  async openExerciseSwap(day: DbDayWithExercises, exIndex: number, currentEx: DbExercise): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: ExerciseSwapModalComponent,
      componentProps: {
        currentExercise: currentEx,
        excludedMovements: this.program()?.generator_settings?.excluded_movements ?? [],
      },
      cssClass: 'exercise-swap-modal-sheet',
    });
    await modal.present();
    const { data } = await modal.onWillDismiss();
    if (data && data.swappedExercise && day.exercises[exIndex]) {
      const swapped = data.swappedExercise;
      const targetExLink = day.exercises[exIndex];
      const prevExercise = targetExLink.exercise;
      const prevExerciseId = targetExLink.exercise_id;

      this.ngZone.run(async () => {
        const updatedExercises = day.exercises.map((link, idx) => {
          if (idx === exIndex) {
            return {
              ...link,
              exercise: swapped,
              exercise_id: swapped.id,
            };
          }
          return link;
        });
        day.exercises = updatedExercises;

        const prog = this.program();
        if (prog) {
          this.program.set({
            ...prog,
            days: prog.days.map((d) => (d.id === day.id ? { ...d, exercises: updatedExercises } : d)),
          });
        }
        this.cdr.markForCheck();
        this.cdr.detectChanges();

      if (this.isOwner() && targetExLink.id) {
        try {
          await this.programService.updateExercise(targetExLink.id, {
            exercise_id: data.swappedExercise.id,
          });
          void this.toastService.success(`Swapped to ${data.swappedExercise.name} and saved!`);
        } catch (err: any) {
          targetExLink.exercise = prevExercise;
          targetExLink.exercise_id = prevExerciseId;
          if (prog) {
            this.program.set({ ...prog });
          }
          console.error('Failed to update exercise in program:', err);
          void this.toastService.error(err?.message || 'Failed to save swapped exercise.');
        }
      } else if (!this.isOwner()) {
        const alert = await this.alertCtrl.create({
          header: 'Save Exercise Swap?',
          message: `Swapped to ${data.swappedExercise.name} for this session. Because this is a saved program from another athlete, clone it to your own programs to permanently save this change?`,
          cssClass: 'custom-alert',
          buttons: [
            {
              text: 'Keep Temporary',
              role: 'cancel',
              handler: () => {
                void this.toastService.success(`Swapped to ${data.swappedExercise.name} (temporary)`);
              },
            },
            {
              text: 'Clone & Save',
              handler: () => {
                void this.cloneAndApplySwap(day.day_order, exIndex, data.swappedExercise);
              },
            },
          ],
        });
        await alert.present();
      }
      });
    }
  }

  private async cloneAndApplySwap(dayOrder: number, exIndex: number, swappedExercise: DbExercise): Promise<void> {
    if (!this.programId) return;
    try {
      const cloned = await this.programService.cloneProgram(this.programId);
      const fullCloned = await this.programService.getProgramById(cloned.id);
      const targetDay = fullCloned.days.find((d) => d.day_order === dayOrder);
      if (targetDay && targetDay.exercises[exIndex]) {
        await this.programService.updateExercise(targetDay.exercises[exIndex].id, {
          exercise_id: swappedExercise.id,
        });
      }
      void this.toastService.success(`Program cloned to My Programs with ${swappedExercise.name}!`);
      void this.router.navigate(['/programs', cloned.id]);
    } catch (err: any) {
      console.error('Failed to clone and apply swap:', err);
      void this.toastService.error('Failed to clone program: ' + (err?.message || 'Unknown error'));
    }
  }

  formatMuscles(muscles?: string[] | null): string {
    if (!muscles || muscles.length === 0) return '';
    return muscles
      .map((m) => m.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(', ');
  }
}
