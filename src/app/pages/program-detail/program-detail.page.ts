import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, NgZone, OnDestroy, OnInit, inject, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { AlertController, IonContent, ModalController, NavController } from '@ionic/angular';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutExercise,
  DbWorkoutProgram,
  getExerciseImages,
  getExerciseThumb,
} from '../../models/database.types';
import { ProgramService } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { PdfExportService } from '../../services/pdf-export.service';
import { WorkoutSessionService } from '../../services/workout-session.service';
import { WorkoutHistoryService } from '../../services/workout-history.service';
import { ActiveWorkoutModalComponent } from '../../components/active-workout-modal/active-workout-modal.component';
import { PlateCalculatorModalComponent } from '../../components/plate-calculator-modal/plate-calculator-modal.component';
import { ExerciseSwapModalComponent } from '../../components/exercise-swap-modal/exercise-swap-modal.component';
import { AiService, AiProgramCritique } from '../../services/ai.service';
import { formatMuscleList } from '../../shared/muscle-map';
import { promptReportSubmission } from '../../shared/report-dialog.utils';
import { isFreeProgramLimitError, promptFreeProgramLimit } from '../../shared/tier-limit.utils';
import {
  ExerciseWeekDeltaBadge,
  ExerciseWeekPoint,
  GeneratorSettings,
  describeExerciseWeekDelta,
  getProgramDurationWeeks,
  scaleRepsForProgressionWeek,
  scaleRestForProgressionWeek,
  scaleSetsForProgressionWeek,
} from '../../services/program-generator/models/generator.types';
import { ProgressionFactory } from '../../services/program-generator/progression/progression-factory';
import type { MultiWeekDayInput } from '../../components/multi-week-calendar/multi-week-calendar.component';
import type { WeekDaySlot, DetailedScheduleItem, ProgressionWeek } from '../../models/interfaces';
import type { ProgramWithDays, DbWorkoutExerciseWithExercise, PhaseType } from '../../models/types';
export type { WeekDaySlot, DetailedScheduleItem } from '../../models/interfaces';

@Component({
  selector: 'app-program-detail',
  templateUrl: './program-detail.page.html',
  styleUrls: ['./program-detail.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ProgramDetailPage implements OnInit, OnDestroy {
  readonly getExerciseThumb = getExerciseThumb;
  readonly getExerciseImages = getExerciseImages;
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
  readonly selectedWeek = signal(1);
  readonly busyBookmark = signal(false);
  readonly busyClone = signal(false);
  private aiProgressInterval?: any;
  private dayJumpTimer?: ReturnType<typeof setTimeout>;
  private readonly destroyRef = inject(DestroyRef);
  private loadRequestId = 0;

  programId: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private programService: ProgramService,
    private authService: AuthService,
    private toastService: ToastService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private pdfExportService: PdfExportService,
    private modalCtrl: ModalController,
    readonly workoutSessionService: WorkoutSessionService,
    private workoutHistoryService: WorkoutHistoryService,
    readonly aiService: AiService,
    private progressionFactory: ProgressionFactory,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
  ) {}

  get isSignedIn(): boolean {
    return !!this.authService.user;
  }

  ngOnInit() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (!id) {
          this.error.set('No program id in the URL.');
          this.loading.set(false);
          return;
        }
        this.programId = id;
        void this.loadProgram(id);
      });
  }

  async loadProgram(id: string) {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    this.aiCritique.set(null);
    this.selectedWeek.set(1);
    try {
      const [program, bookmarked] = await Promise.all([
        this.programService.getProgramById(id),
        this.authService.user ? this.programService.isBookmarked(id) : Promise.resolve(false),
      ]);
      if (requestId !== this.loadRequestId) return;
      const gs = program.generator_settings;
      const declaredWeeks = getProgramDurationWeeks(gs);
      if (gs && declaredWeeks > 1 && (!gs.progression_plan || gs.progression_plan.length <= 1)) {
        const normalizedForPlan: GeneratorSettings = {
          ...(gs as GeneratorSettings),
          split_type: gs.split_type ?? 'ppl',
        };
        gs.progression_plan = this.progressionFactory.buildMultiWeekPlan(normalizedForPlan, declaredWeeks);
      }
      this.program.set(program);
      this.initSelectedWeekFromHistory(program);
      if (program.ai_critique) {
        this.aiCritique.set(program.ai_critique);
      }
      this.isOwner.set(this.authService.user?.id === program.author_id);
      this.isBookmarked.set(bookmarked);
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to load program.');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  
  
  private startAiProgress(isMultiWeek = false) {
    const phases = isMultiWeek
      ? [
          'Parsing workout structure & mesocycle blocks...',
          'Evaluating weekly volume progression & push/pull balance...',
          'Checking deload cadence & peak-week fatigue recovery...',
          'Analyzing block rotations & Coach Score metrics...',
          'Polishing periodized evidence-based coach feedback...',
        ]
      : [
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

    const workingExercisesCount = (prog.days || []).reduce(
      (acc, d) => acc + (d.exercises || []).filter((e) => !e.is_warmup).length,
      0
    );
    if (workingExercisesCount === 0) {
      await this.toastService.info('Add at least one working exercise to your program before requesting an AI review.');
      return;
    }

    const gs = prog.generator_settings;
    const plan = this.getProgressionPlan();
    const durationWeeks = plan.length > 1 ? plan.length : getProgramDurationWeeks(gs);

    this.aiLoading.set(true);
    this.startAiProgress(durationWeeks > 1);
    try {
      const blocks = gs?.mesocycle_blocks;
      const blockSummary =
        durationWeeks > 1 && blocks?.length
          ? blocks.map((b) => {
              const swappedExercises: Array<{ day: string; from: string; to: string }> = [];
              if (b.block > 1) {
                (prog.days || []).forEach((baseDay, dIdx) => {
                  const bDay = b.days?.[dIdx];
                  if (!bDay) return;
                  baseDay.exercises.forEach((baseEx, exIdx) => {
                    const bEx = bDay.exercises?.[exIdx];
                    if (
                      bEx &&
                      baseEx.exercise?.id &&
                      bEx.exercise?.id &&
                      bEx.exercise.id !== baseEx.exercise.id
                    ) {
                      swappedExercises.push({
                        day: baseDay.day_name,
                        from: baseEx.exercise.name_en,
                        to: bEx.exercise.name_en,
                      });
                    }
                  });
                });
              }
              return {
                block: b.block,
                label: b.label,
                phase: b.phase,
                weekStart: b.week_start,
                weekEnd: b.week_end,
                ...(swappedExercises.length > 0 ? { swappedExercises } : {}),
              };
            })
          : undefined;

      const multiWeek =
        durationWeeks > 1
          ? {
              durationWeeks,
              periodizationModel: gs?.periodization_model ?? 'linear',
              progressionModel: gs?.progression_model ?? 'double_progression',
              deloadCadence: gs?.deload_cadence ?? 'every_4',
              volumeRamp: gs?.volume_ramp ?? 'standard',
              rotateAccessoriesPerBlock: !!gs?.rotate_accessories_per_block,
              mesocycleBlocksCount: blocks?.length ?? Math.ceil(durationWeeks / 4),
              progressionSummary: plan.map((w) => ({
                week: w.week,
                block: w.block,
                phase: w.phase,
                volumePct: Math.round((w.volume_multiplier ?? 1) * 100),
                targetRpe: w.target_rpe,
                loadChangePct: w.load_change_pct ?? 0,
              })),
              ...(blockSummary?.length ? { blockSummary } : {}),
            }
          : undefined;

      const assignedWeekdays = this.getAssignedWeekdays();
      const payload = {
        title: prog.title,
        difficulty: prog.difficulty,
        goalCategory: prog.goal_category || [],
        days: (prog.days || []).map((d, idx) => ({
          name: d.day_name,
          dayOfWeek: assignedWeekdays[idx] ?? undefined,
          exercises: (d.exercises || []).map((e) => ({
            id: e.exercise?.id || undefined,
            name: e.exercise?.name_en || 'Exercise',
            sets: e.sets || 3,
            reps: e.reps || '8-12',
            restSeconds: e.rest_seconds || undefined,
            isWarmup: !!e.is_warmup,
            targetMuscles: e.exercise?.primary_muscles || [],
            secondaryMuscles: e.exercise?.secondary_muscles || [],
            mechanic: e.exercise?.mechanic || undefined,
            forceType: e.exercise?.force_type || undefined,
            equipment: e.exercise?.equipment || undefined,
          })),
        })),
        ...(multiWeek ? { multiWeek } : {}),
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

  private initSelectedWeekFromHistory(program: ProgramWithDays): void {
    const plan = program.generator_settings?.progression_plan ?? [];
    if (plan.length <= 1) {
      this.selectedWeek.set(1);
      return;
    }
    const daysPerWeek = Math.max(1, program.days?.length || 1);
    const completedForProgram = this.workoutHistoryService
      .workoutLogs()
      .filter((log) => log.program_id === program.id).length;
    const activeWeek = Math.min(plan.length, Math.floor(completedForProgram / daysPerWeek) + 1);
    this.selectedWeek.set(activeWeek);
  }

  getProgressionPlan(): ProgressionWeek[] {
    return this.program()?.generator_settings?.progression_plan ?? [];
  }

  isMultiWeekProgram(): boolean {
    return this.getProgressionPlan().length > 1;
  }

  getSelectedWeekInfo(): ProgressionWeek | undefined {
    const plan = this.getProgressionPlan();
    if (plan.length <= 1) return undefined;
    return plan.find((w) => w.week === this.selectedWeek()) ?? plan[0];
  }

  selectWeek(week: number): void {
    this.selectedWeek.set(week);
  }

  onCalendarDayJump(ev: { week: number; dayIndex: number }): void {
    this.selectedWeek.set(ev.week);
    if (this.dayJumpTimer) clearTimeout(this.dayJumpTimer);
    this.dayJumpTimer = setTimeout(() => this.scrollToDay(ev.dayIndex), 40);
  }

  getCompletedWorkoutsCount(): number {
    const id = this.program()?.id;
    if (!id) return 0;
    return this.workoutHistoryService.workoutLogs().filter((log) => log.program_id === id).length;
  }

  getTotalPlannedSessions(): number {
    return (this.program()?.days?.length || 0) * Math.max(1, this.getProgressionPlan().length);
  }

  getCompletionPercentage(): number {
    const total = this.getTotalPlannedSessions();
    if (total <= 0) return 0;
    return Math.min(100, Math.round((this.getCompletedWorkoutsCount() / total) * 100));
  }

  getPeriodizationLabel(): string {
    const model = this.program()?.generator_settings?.periodization_model ?? 'linear';
    const labels: Record<string, string> = {
      linear: 'Linear Periodization',
      block: 'Block Periodization',
      undulating: 'Undulating (DUP)',
    };
    return labels[model] ?? 'Linear Periodization';
  }

  getProgressionModelLabel(): string {
    const model = this.program()?.generator_settings?.progression_model ?? 'double_progression';
    const labels: Record<string, string> = {
      double_progression: 'Double Progression',
      linear_load: 'Linear Load',
      rpe_ramp: 'RPE Ramp',
    };
    return labels[model] ?? 'Double Progression';
  }

  getPhaseAccentColor(phase?: PhaseType): string {
    const colors: Record<PhaseType, string> = {
      prep: '#74b9ff',
      build: '#00cec9',
      peak: '#fd79a8',
      deload: '#a29bfe',
    };
    return (phase && colors[phase]) || '#00cec9';
  }

  getBaseDaysForCalendar(): MultiWeekDayInput[] {
    return (this.program()?.days ?? []).map((day) => ({
      day_name: day.day_name,
      exercises: day.exercises.map((ex) => ({
        id: ex.exercise_id || ex.exercise?.id,
        name: ex.exercise?.name_en || 'Exercise',
        sets: ex.sets,
        reps: ex.reps,
        is_warmup: ex.is_warmup,
      })),
    }));
  }

  getExerciseDeltas(dayIndex: number, exIndex: number, exLink: DbWorkoutExerciseWithExercise): ExerciseWeekDeltaBadge[] {
    if (!this.isMultiWeekProgram()) return [];
    const plan = this.getProgressionPlan();
    const wk = this.getSelectedWeekInfo();
    const w1 = plan[0];
    if (!wk || !w1) return [];

    const gs = this.program()?.generator_settings;
    const baseEx = this.program()?.days?.[dayIndex]?.exercises?.[exIndex];
    const w1Sets = baseEx ? scaleSetsForProgressionWeek(baseEx.sets, w1, baseEx.is_warmup) : exLink.sets;
    const w1Reps = baseEx
      ? scaleRepsForProgressionWeek(baseEx.reps, w1, baseEx.is_warmup, gs?.periodization_model, gs?.progression_model)
      : (exLink.reps || '8-12');
    const w1Rest = baseEx ? scaleRestForProgressionWeek(baseEx.rest_seconds, w1, baseEx.is_warmup) : exLink.rest_seconds;
    const isBlockSwap = Boolean(
      baseEx && wk.week > 1 && baseEx.exercise_id && exLink.exercise_id && baseEx.exercise_id !== exLink.exercise_id
    );
    return describeExerciseWeekDelta({
      baseSets: w1Sets,
      scaledSets: exLink.sets,
      baseReps: w1Reps,
      scaledReps: exLink.reps || '8-12',
      baseRest: w1Rest,
      scaledRest: exLink.rest_seconds,
      week: wk,
      isWarmup: exLink.is_warmup,
      isBlockSwap,
    });
  }

  getExerciseWeekTrajectory(
    dayIndex: number,
    exIndex: number,
    exLink: DbWorkoutExerciseWithExercise
  ): ExerciseWeekPoint[] {
    if (!this.isMultiWeekProgram() || exLink.is_warmup) return [];
    const plan = this.getProgressionPlan();
    const gs = this.program()?.generator_settings;
    const blocks = gs?.mesocycle_blocks;
    const baseEx = this.program()?.days?.[dayIndex]?.exercises?.[exIndex];
    const baseSets = baseEx?.sets ?? exLink.sets;
    const baseReps = baseEx?.reps ?? exLink.reps;
    const baseRest = baseEx?.rest_seconds ?? exLink.rest_seconds;
    const baseId = baseEx?.exercise_id ?? exLink.exercise_id;

    return plan.map((wk) => {
      const bDay = blocks?.find((b) => wk.week >= b.week_start && wk.week <= b.week_end)?.days?.[dayIndex];
      const bEx = bDay?.exercises?.[exIndex];
      const targetSets = bEx?.sets ?? baseSets;
      const targetReps = bEx?.reps ?? baseReps;
      const targetRest = bEx?.rest_seconds ?? baseRest;
      const isWarmup = bEx?.is_warmup ?? exLink.is_warmup;
      const swapped = Boolean(wk.week > 1 && bEx && baseId && bEx.exercise.id !== baseId);

      return {
        week: wk.week,
        phase: wk.phase,
        sets: scaleSetsForProgressionWeek(targetSets, wk, isWarmup),
        reps: scaleRepsForProgressionWeek(targetReps, wk, isWarmup, gs?.periodization_model, gs?.progression_model),
        restSeconds: scaleRestForProgressionWeek(targetRest, wk, isWarmup),
        rpe: wk.target_rpe,
        swapped,
      };
    });
  }

  getPhaseBadgeLabel(phase: PhaseType): string {
    const labels: Record<PhaseType, string> = {
      prep: 'Prep',
      build: 'Build',
      peak: 'Peak',
      deload: 'Deload',
    };
    return labels[phase] ?? phase;
  }

  getDisplayDays(): DbDayWithExercises[] {
    const prog = this.program();
    if (!prog?.days) return [];

    const weekInfo = this.getSelectedWeekInfo();
    if (!weekInfo) return prog.days;

    const gs = prog.generator_settings;
    const blocks = gs?.mesocycle_blocks;
    const activeBlock = blocks?.find((b) => weekInfo.week >= b.week_start && weekInfo.week <= b.week_end);

    return prog.days.map((baseDay, idx) => {
      const blockDay = activeBlock?.days?.[idx];
      const sourceExercises: DbWorkoutExerciseWithExercise[] = blockDay
        ? blockDay.exercises.map((bEx, exIdx) => ({
            id: baseDay.exercises[exIdx]?.id ?? `${baseDay.id}_b${activeBlock.block}_${exIdx}`,
            day_id: baseDay.id,
            exercise_id: bEx.exercise.id,
            sets: scaleSetsForProgressionWeek(bEx.sets, weekInfo, bEx.is_warmup),
            reps: scaleRepsForProgressionWeek(
              bEx.reps,
              weekInfo,
              bEx.is_warmup,
              gs?.periodization_model,
              gs?.progression_model
            ),
            rest_seconds: scaleRestForProgressionWeek(bEx.rest_seconds, weekInfo, bEx.is_warmup),
            notes: bEx.notes || null,
            sort_order: exIdx,
            is_warmup: bEx.is_warmup,
            created_at: baseDay.created_at,
            exercise: bEx.exercise,
          }))
        : baseDay.exercises.map((ex) => ({
            ...ex,
            sets: scaleSetsForProgressionWeek(ex.sets, weekInfo, ex.is_warmup),
            reps: scaleRepsForProgressionWeek(
              ex.reps,
              weekInfo,
              ex.is_warmup,
              gs?.periodization_model,
              gs?.progression_model
            ),
            rest_seconds: scaleRestForProgressionWeek(ex.rest_seconds, weekInfo, ex.is_warmup),
          }));

      return {
        ...baseDay,
        exercises: sourceExercises,
      };
    });
  }

  getWeekSlots(): WeekDaySlot[] {
    const prog = this.program();
    const days = this.getDisplayDays();
    if (!prog || days.length === 0) return [];

    const assigned = this.getAssignedWeekdays();
    const assignmentMap = new Map<string, { index: number; day: DbDayWithExercises }>();

    days.forEach((day, index) => {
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
    const days = this.getDisplayDays();
    if (days.length === 0) return [];

    const weekSlots = this.getWeekSlots();
    const result: DetailedScheduleItem[] = [];
    const includedDayIndices = new Set<number>();

    for (const slot of weekSlots) {
      if (slot.isWorkout && slot.workoutDayIndex !== undefined) {
        const day = days[slot.workoutDayIndex];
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
    days.forEach((day, index) => {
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
    const days = this.getDisplayDays();
    return days.reduce((sum, day) => sum + day.exercises.length, 0);
  }

  totalDuration(): number {
    const days = this.getDisplayDays();
    return days.reduce((sum, day) => sum + this.dayDuration(day.exercises), 0);
  }

  dayDuration(exercises: DbWorkoutExerciseWithExercise[]): number {
    return Math.ceil(this.programService.calculateDayDuration(exercises) / 60);
  }

  async toggleBookmark() {
    if (this.busyBookmark()) return;
    const id = this.programId;
    if (!id || !this.authService.user) {
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    this.busyBookmark.set(true);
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
    } finally {
      this.busyBookmark.set(false);
    }
  }

  async cloneProgram() {
    if (this.busyClone()) return;
    const id = this.programId;
    if (!id) return;
    this.busyClone.set(true);
    try {
      const cloned = await this.programService.cloneProgram(id);
      void this.toastService.success('Program cloned!');
      void this.router.navigate(['/programs', cloned.id]);
    } catch (err) {
      if (isFreeProgramLimitError(err)) {
        await promptFreeProgramLimit(this.alertCtrl, this.router, 'clone');
      } else {
        void this.toastService.error(err instanceof Error ? err.message : 'Failed to clone program.');
      }
    } finally {
      this.busyClone.set(false);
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
    if (!this.authService.user) {
      void this.toastService.info('Please sign in to report a program.');
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    const submission = await promptReportSubmission(this.modalCtrl, 'Program');
    if (!submission) return;
    try {
      await this.programService.reportProgram(id, submission.reason, submission.category);
      void this.toastService.success('Report submitted. Thank you for helping keep LiftTrove safe.');
    } catch (err) {
      void this.toastService.error(err instanceof Error ? err.message : 'Failed to report.');
    }
  }

  async shareProgram() {
    const prog = this.program();
    if (!prog) return;
    const shareUrl = Capacitor.isNativePlatform()
      ? `https://lifttrove.com/programs/${prog.id}`
      : `${window.location.origin}/programs/${prog.id}`;
    const summary = prog.description?.trim()
      ? prog.description.trim()
      : `Check out "${prog.title}" on LiftTrove (${prog.days.length} training days).`;

    try {
      const canNativeShare = Capacitor.isNativePlatform() || Boolean((navigator as any).share);
      if (canNativeShare) {
        await Share.share({
          title: prog.title,
          text: summary,
          url: shareUrl,
          dialogTitle: 'Share Workout Program',
        });
        return;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/cancel|abort/i.test(msg)) return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      void this.toastService.success('Program link copied to clipboard!');
    } catch {
      void this.toastService.info(`Share link: ${shareUrl}`);
    }
  }

  async exportPdf() {
    const prog = this.program();
    if (!prog) return;
    if (!this.authService.user) {
      void this.toastService.info('Please sign in to export PDF routines.');
      void this.router.navigate(['/auth/sign-in'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }
    const allowed = await this.aiService.consumeExportSpark('export_pdf');
    if (!allowed) return;
    try {
      await this.pdfExportService.exportProgramDetail(prog);
      void this.toastService.success('PDF exported successfully!');
    } catch (err) {
      void this.toastService.error(
        err instanceof Error ? err.message : 'Failed to export PDF.'
      );
    }
  }

  ngOnDestroy(): void {
    if (this.aiProgressInterval) {
      clearInterval(this.aiProgressInterval);
      this.aiProgressInterval = undefined;
    }
    if (this.dayJumpTimer) {
      clearTimeout(this.dayJumpTimer);
      this.dayJumpTimer = undefined;
    }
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
    const displayDays = this.getDisplayDays();
    const targetDay = day || (displayDays.length > 0 ? displayDays[0] : null);
    if (!targetDay) {
      void this.toastService.error('No workout days found in this program.');
      return;
    }
    const weekInfo = this.getSelectedWeekInfo();
    const sessionDay: DbDayWithExercises = weekInfo
      ? {
          ...targetDay,
          day_name: `${targetDay.day_name} (W${weekInfo.week} ${this.getPhaseBadgeLabel(weekInfo.phase)})`,
        }
      : targetDay;
    const userUnit = (this.authService.user?.user_metadata?.['units'] as 'kg' | 'lbs') || 'kg';
    this.workoutSessionService.startWorkout(prog, sessionDay, userUnit);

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
        const activeWeekInfo = this.getSelectedWeekInfo();
        const blocks = prog?.generator_settings?.mesocycle_blocks;
        const activeBlock = activeWeekInfo && blocks
          ? blocks.find((b) => activeWeekInfo.week >= b.week_start && activeWeekInfo.week <= b.week_end)
          : undefined;
        let updatedGeneratorSettings = prog?.generator_settings;

        if (prog) {
          const dayIdx = prog.days.findIndex((d) => d.id === day.id);
          const updatedBlocks =
            activeBlock && blocks && dayIdx >= 0
              ? blocks.map((b) =>
                  b.block === activeBlock.block
                    ? {
                        ...b,
                        days: b.days.map((bd, idx) =>
                          idx === dayIdx
                            ? {
                                ...bd,
                                exercises: bd.exercises.map((bEx, bIdx) =>
                                  bIdx === exIndex ? { ...bEx, exercise: swapped } : bEx
                                ),
                              }
                            : bd
                        ),
                      }
                    : b
                )
              : blocks;

          // Update only exercise + exercise_id on base program.days so base Week-1 sets/reps/rest stay intact
          const updatedBaseDays =
            !activeBlock || activeBlock.block === 1
              ? prog.days.map((d) =>
                  d.id === day.id
                    ? {
                        ...d,
                        exercises: d.exercises.map((link, idx) =>
                          idx === exIndex ? { ...link, exercise: swapped, exercise_id: swapped.id } : link
                        ),
                      }
                    : d
                )
              : prog.days;

          updatedGeneratorSettings = prog.generator_settings
            ? { ...prog.generator_settings, ...(updatedBlocks ? { mesocycle_blocks: updatedBlocks } : {}) }
            : prog.generator_settings;

          this.program.set({
            ...prog,
            days: updatedBaseDays,
            generator_settings: updatedGeneratorSettings,
          });
        }
        this.cdr.markForCheck();
        this.cdr.detectChanges();

      const swappedName = data.swappedExercise.name_en || 'Exercise';
      if (this.isOwner() && targetExLink.id) {
        try {
          if (activeBlock && activeBlock.block > 1 && prog?.id && updatedGeneratorSettings) {
            await this.programService.updateProgram(prog.id, {
              generator_settings: updatedGeneratorSettings,
            });
          } else {
            await this.programService.updateExercise(targetExLink.id, {
              exercise_id: data.swappedExercise.id,
            });
          }
          void this.toastService.success(`Swapped to ${swappedName} and saved!`);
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
          message: `Swapped to ${swappedName} for this session. Because this is a saved program from another athlete, clone it to your own programs to permanently save this change?`,
          cssClass: 'custom-alert',
          buttons: [
            {
              text: 'Keep Temporary',
              role: 'cancel',
              handler: () => {
                void this.toastService.success(`Swapped to ${swappedName} (temporary)`);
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
      void this.toastService.success(`Program cloned to My Programs with ${swappedExercise.name_en}!`);
      void this.router.navigate(['/programs', cloned.id]);
    } catch (err: any) {
      console.error('Failed to clone and apply swap:', err);
      void this.toastService.error('Failed to clone program: ' + (err?.message || 'Unknown error'));
    }
  }

  formatMuscles(muscles?: string[] | null): string {
    if (!muscles || muscles.length === 0) return '';
    return formatMuscleList(muscles).join(', ');
  }
}
