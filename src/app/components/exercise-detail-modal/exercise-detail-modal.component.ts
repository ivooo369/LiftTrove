import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { AlertController, IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';
import { DbExercise, getExerciseImages, getExerciseThumb } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { equipmentIcon, formatEquipmentName, getAuxiliaryEquipment, registerCustomEquipmentIcons } from '../../shared/equipment-icons';
import { getEquipmentImageUrl, getMuscleImageUrl } from '../../shared/asset-urls';
import { formatMuscleName } from '../../shared/muscle-map';
import { getOrderedTargetMuscles } from '../../services/program-generator/models/generator.types';
import { MuscleHeatmapComponent } from '../muscle-heatmap/muscle-heatmap.component';
import { MuscleBreakdownComponent } from '../muscle-breakdown/muscle-breakdown.component';
import { ExerciseInsightsComponent } from '../exercise-insights/exercise-insights.component';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { addIcons } from 'ionicons';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-exercise-detail-modal',
  templateUrl: './exercise-detail-modal.component.html',
  styleUrls: ['./exercise-detail-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: true,
  imports: [IonicModule, CommonModule, MuscleHeatmapComponent, MuscleBreakdownComponent, ExerciseInsightsComponent, HoverAnimDirective],
})
export class ExerciseDetailModalComponent implements OnInit, OnChanges {
  @Input() exerciseId!: string;
  @Input() isOpen = false;

  @Output() onDismiss = new EventEmitter<void>();

  readonly exercise = signal<DbExercise | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private loadRequestId = 0;

  constructor(
    private exerciseService: ExerciseService,
    private alertController: AlertController,
    private router: Router
  ) {
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    if (this.isOpen && this.exerciseId) {
      void this.loadExercise(this.exerciseId);
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    if ((changes['isOpen'] || changes['exerciseId']) && this.isOpen && this.exerciseId) {
      void this.loadExercise(this.exerciseId);
    } else if (changes['isOpen'] && !this.isOpen) {
      this.loadRequestId++;
      this.exercise.set(null);
      this.error.set(null);
      this.loading.set(false);
    }
  }

  async loadExercise(id: string) {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const exercise = await this.exerciseService.getExerciseById(id);
      if (requestId !== this.loadRequestId) return;
      this.exercise.set(exercise);
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(
        err instanceof Error ? err.message : 'Failed to load the exercise'
      );
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  getImages(ex: DbExercise): string[] {
    return getExerciseImages(ex);
  }

  getThumb(ex: DbExercise): string {
    return getExerciseThumb(ex);
  }

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
  }

  formatEquipment(eq: string | null | undefined): string {
    return formatEquipmentName(eq);
  }

  getAuxEquipment(ex: DbExercise): string | null {
    return getAuxiliaryEquipment(ex);
  }

  equipmentImg(eq: string): string | null {
    return getEquipmentImageUrl(eq);
  }

  muscleImg(muscle: string): string | null {
    return getMuscleImageUrl(muscle);
  }

  forceIcon(force: string | null): string {
    if (force === 'push') {
      return 'arrow-up-circle-outline';
    }
    if (force === 'pull') {
      return 'arrow-down-circle-outline';
    }
    return 'arrow-forward-circle-outline';
  }

  capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  getMetLevel(met: number): string {
    if (met >= 8) return 'High Burn';
    if (met >= 5) return 'Moderate Burn';
    return 'Low / Steady';
  }

  formatMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }

  orderedMuscles(ex: DbExercise, role: 'primary' | 'secondary'): string[] {
    return getOrderedTargetMuscles(ex, role);
  }

  dismiss() {
    this.onDismiss.emit();
  }

  async onMuscleClick(muscle: string) {
    const friendlyName = this.formatMuscle(muscle);
    const alert = await this.alertController.create({
      header: `Explore ${friendlyName}?`,
      message: `Filter the exercise library for ${friendlyName} exercises.`,
      cssClass: 'alert-gold',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: `Show ${friendlyName} exercises`,
          handler: () => {
            this.dismiss();
            void this.router.navigate(['/tabs/exercises'], {
              queryParams: { muscle },
            });
          },
        },
      ],
    });
    await alert.present();
  }
}
