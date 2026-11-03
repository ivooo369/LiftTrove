import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ActionSheetController, AlertController, NavController } from '@ionic/angular';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutExercise,
  DbWorkoutProgram,
} from '../../models/database.types';
import { ProgramService } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

type ProgramWithDays = DbWorkoutProgram & {
  days: DbDayWithExercises[];
  author_name?: string | null;
  author_avatar?: string | null;
};

type DbWorkoutExerciseWithExercise = DbWorkoutExercise & { exercise: DbExercise | null };

@Component({
  selector: 'app-program-detail',
  templateUrl: './program-detail.page.html',
  styleUrls: ['./program-detail.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ProgramDetailPage implements OnInit {
  readonly program = signal<ProgramWithDays | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly isOwner = signal(false);
  readonly isBookmarked = signal(false);
  readonly exerciseDetailModalOpen = signal(false);
  readonly selectedExerciseId = signal<string | null>(null);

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

  getAuthorAvatar(): string {
    const prog = this.program();
    if (prog?.author_avatar && prog.author_avatar.trim()) {
      return prog.author_avatar;
    }
    const name = prog?.author_name || 'Athlete';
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

  private async deleteProgram() {
    const id = this.programId;
    if (!id) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Program?',
      message: 'This will permanently remove the program. This cannot be undone.',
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
}
