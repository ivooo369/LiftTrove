import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ModalController } from '@ionic/angular';
import { WorkoutSessionService } from '../../services/workout-session.service';
import { ActiveWorkoutModalComponent } from '../active-workout-modal/active-workout-modal.component';

@Component({
  selector: 'app-active-workout-bar',
  templateUrl: './active-workout-bar.component.html',
  styleUrls: ['./active-workout-bar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, IonicModule],
})
export class ActiveWorkoutBarComponent {
  readonly sessionService = inject(WorkoutSessionService);
  private modalCtrl = inject(ModalController);

  private isModalOpen = false;

  async openFullWorkout(): Promise<void> {
    if (this.isModalOpen) return;
    this.isModalOpen = true;
    try {
      const modal = await this.modalCtrl.create({
        component: ActiveWorkoutModalComponent,
        cssClass: 'active-workout-modal-fullscreen',
        backdropDismiss: false,
      });

      await modal.present();
      await modal.onWillDismiss();
    } finally {
      this.isModalOpen = false;
    }
  }

  formatRestTime(seconds: number | null): string {
    if (seconds === null) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
}
