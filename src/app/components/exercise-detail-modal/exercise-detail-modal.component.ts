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
import { IonicModule } from '@ionic/angular';
import { DbExercise } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { equipmentIcon } from '../../shared/equipment-icons';
import { MuscleHeatmapComponent } from '../muscle-heatmap/muscle-heatmap.component';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { addIcons } from 'ionicons';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-exercise-detail-modal',
  templateUrl: './exercise-detail-modal.component.html',
  styleUrls: ['./exercise-detail-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: true,
  imports: [IonicModule, CommonModule, MuscleHeatmapComponent, HoverAnimDirective],
})
export class ExerciseDetailModalComponent implements OnInit, OnChanges {
  @Input() exerciseId!: string;
  @Input() isOpen = false;

  @Output() onDismiss = new EventEmitter<void>();

  readonly exercise = signal<DbExercise | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor(
    private exerciseService: ExerciseService
  ) {
    addIcons({ 'bench-outline': 'assets/images/bench-outline.svg' });
  }

  ngOnInit() {
    if (this.isOpen && this.exerciseId) {
      void this.loadExercise(this.exerciseId);
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['isOpen'] && this.isOpen && this.exerciseId) {
      void this.loadExercise(this.exerciseId);
    }
    if (changes['exerciseId'] && this.isOpen && this.exerciseId) {
      void this.loadExercise(this.exerciseId);
    }
  }

  async loadExercise(id: string) {
    this.loading.set(true);
    this.error.set(null);
    try {
      const exercise = await this.exerciseService.getExerciseById(id);
      this.exercise.set(exercise);
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : 'Failed to load the exercise'
      );
    } finally {
      this.loading.set(false);
    }
  }

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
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

  dismiss() {
    this.onDismiss.emit();
  }
}