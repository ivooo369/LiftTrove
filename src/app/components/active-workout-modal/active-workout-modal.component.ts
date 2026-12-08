import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertController, IonicModule, ModalController } from '@ionic/angular';
import { WorkoutSessionService, ActiveWorkoutExercise, ActiveWorkoutSummary } from '../../services/workout-session.service';
import { WorkoutHistoryService } from '../../services/workout-history.service';
import { PlateCalculatorModalComponent } from '../plate-calculator-modal/plate-calculator-modal.component';
import { ExerciseSwapModalComponent } from '../exercise-swap-modal/exercise-swap-modal.component';
import { ExerciseDetailModalComponent } from '../exercise-detail-modal/exercise-detail-modal.component';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { DbExercise, DbUserExercisePr, getExerciseImages, getExerciseThumb } from '../../models/database.types';
import { formatMuscleName } from '../../shared/muscle-map';

@Component({
  selector: 'app-active-workout-modal',
  templateUrl: './active-workout-modal.component.html',
  styleUrls: ['./active-workout-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, ExerciseDetailModalComponent, HoverAnimDirective],
})
export class ActiveWorkoutModalComponent implements OnInit {
  readonly sessionService = inject(WorkoutSessionService);
  private historyService = inject(WorkoutHistoryService);
  private router = inject(Router);
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);

  // New PRs achieved this session
  readonly newPrsAchieved = signal<DbUserExercisePr[]>([]);

  // Detail modal state
  selectedDetailExerciseId: string | null = null;
  isDetailModalOpen = false;

  // Finished summary state
  completedSummary: ActiveWorkoutSummary | null = null;

  ngOnInit(): void {
    // If not active, dismiss
    if (!this.sessionService.isActive()) {
      void this.modalCtrl.dismiss();
    }
  }

  // Set toggle & changes
  onToggleSet(exIndex: number, setIndex: number): void {
    this.sessionService.toggleSet(exIndex, setIndex);
  }

  onWeightChange(exIndex: number, setIndex: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value.trim() === '') {
      this.sessionService.updateSetWeight(exIndex, setIndex, 0);
      return;
    }
    const val = parseFloat(input.value);
    if (!isNaN(val) && val >= 0) {
      this.sessionService.updateSetWeight(exIndex, setIndex, val);
    } else {
      input.value = String(this.sessionService.exercises()[exIndex]?.sets[setIndex]?.weight ?? 0);
    }
  }

  onRepsChange(exIndex: number, setIndex: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value.trim() === '') {
      this.sessionService.updateSetReps(exIndex, setIndex, 0);
      return;
    }
    const val = parseInt(input.value, 10);
    if (!isNaN(val) && val >= 0) {
      this.sessionService.updateSetReps(exIndex, setIndex, val);
    } else {
      input.value = String(this.sessionService.exercises()[exIndex]?.sets[setIndex]?.reps ?? 0);
    }
  }

  addSet(exIndex: number): void {
    this.sessionService.addSet(exIndex);
  }

  removeSet(exIndex: number, setIndex: number): void {
    this.sessionService.removeSet(exIndex, setIndex);
  }

  // Rest Timer Controls
  addRest(seconds: number): void {
    this.sessionService.addRestSeconds(seconds);
  }

  skipRest(): void {
    this.sessionService.skipRestTimer();
  }

  toggleMute(): void {
    this.sessionService.toggleMute();
  }

  // Open Plate Calculator
  async openPlateCalculator(exIndex: number, setIndex: number, currentWeight: number): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: PlateCalculatorModalComponent,
      componentProps: {
        initialWeight: currentWeight > 0 ? currentWeight : (this.sessionService.unit() === 'lbs' ? 135 : 60),
        unit: this.sessionService.unit(),
      },
      cssClass: 'plate-calc-modal-sheet',
    });

    await modal.present();

    const { data } = await modal.onWillDismiss();
    if (data && typeof data.appliedWeight === 'number') {
      this.sessionService.updateSetWeight(exIndex, setIndex, data.appliedWeight);
      if (data.unit && data.unit !== this.sessionService.unit()) {
        this.sessionService.unit.set(data.unit);
      }
    }
  }

  // Open Exercise Swap
  async openExerciseSwap(exIndex: number, currentEx: DbExercise): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: ExerciseSwapModalComponent,
      componentProps: {
        currentExercise: currentEx,
        excludedMovements: this.sessionService.excludedMovements(),
      },
      cssClass: 'exercise-swap-modal-sheet',
    });

    await modal.present();

    const { data } = await modal.onWillDismiss();
    if (data && data.swappedExercise) {
      this.sessionService.swapExercise(exIndex, data.swappedExercise);
    }
  }

  // Open Exercise Form Guide Modal
  openFormGuide(exerciseId: string): void {
    this.selectedDetailExerciseId = exerciseId;
    this.isDetailModalOpen = true;
  }

  closeFormGuide(): void {
    this.selectedDetailExerciseId = null;
    this.isDetailModalOpen = false;
  }

  // Finish Workout
  async promptFinishWorkout(): Promise<void> {
    const completed = this.sessionService.completedSetCount();
    const total = this.sessionService.totalSetCount();

    if (completed < total) {
      const alert = await this.alertCtrl.create({
        header: 'Finish Workout Early?',
        message: `You completed ${completed} out of ${total} sets. Ready to wrap up this training session?`,
        buttons: [
          { text: 'Keep Lifting', role: 'cancel' },
          {
            text: 'Finish Now',
            handler: () => {
              this.executeFinishWorkout();
            },
          },
        ],
      });
      await alert.present();
    } else {
      this.executeFinishWorkout();
    }
  }

  private async executeFinishWorkout(): Promise<void> {
    const exercisesSnapshot = [...this.sessionService.exercises()];
    this.completedSummary = this.sessionService.finishWorkout();

    try {
      const res = await this.historyService.saveCompletedWorkout(
        this.completedSummary,
        exercisesSnapshot
      );
      this.newPrsAchieved.set(res.newPrs);
    } catch (err) {
      console.warn('Failed to save to history:', err);
    }
  }

  closeSummary(goToHistory = false): void {
    this.completedSummary = null;
    void this.modalCtrl.dismiss({ finished: true }).then(() => {
      if (goToHistory) {
        void this.router.navigate(['/tabs/history']);
      }
    });
  }

  // Discard / Cancel Workout
  async promptCancelWorkout(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Discard Workout?',
      message: 'Are you sure you want to discard this workout? Current set progress will be lost.',
      buttons: [
        { text: 'Stay in Workout', role: 'cancel' },
        {
          text: 'Discard',
          role: 'destructive',
          handler: () => {
            this.sessionService.discardWorkout();
            void this.modalCtrl.dismiss({ discarded: true });
          },
        },
      ],
    });
    await alert.present();
  }

  // Minimize (keeps session active in background!)
  minimize(): void {
    void this.modalCtrl.dismiss({ minimized: true });
  }

  getRestProgressPercent(): number {
    const current = this.sessionService.restTimerSeconds();
    const total = this.sessionService.restTimerTotal();
    if (current === null || total <= 0) return 0;
    return Math.max(0, Math.min(100, (current / total) * 100));
  }

  formatRestTime(seconds: number | null): string {
    if (seconds === null) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  getThumbUrl(ex: DbExercise): string {
    return getExerciseThumb(ex);
  }

  getImages(ex: DbExercise): string[] {
    return getExerciseImages(ex);
  }

  getPeakUrl(ex: DbExercise): string {
    return ex?.images?.flat?.peak || '';
  }

  formatMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }
}
