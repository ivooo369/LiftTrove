import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { TruncateChipsDirective } from '../truncate-chips/truncate-chips.directive';
import { DbExercise } from '../../models/database.types';
import { equipmentIcon } from '../../shared/equipment-icons';

@Component({
  selector: 'app-exercise-card',
  templateUrl: './exercise-card.component.html',
  styleUrls: ['./exercise-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, IonicModule, HoverAnimDirective, TruncateChipsDirective],
})
export class ExerciseCardComponent {
  @Input({ required: true }) exercise!: DbExercise;
  @Input() index = 0;
  @Output() opened = new EventEmitter<DbExercise>();

  readonly loaded = signal(false);

  constructor() {
    addIcons({ 'bench-outline': 'assets/icons/bench-outline.svg' });
  }

  open() {
    this.opened.emit(this.exercise);
  }

  onFrameLoad() {
    this.loaded.set(true);
  }

  hiddenMuscles(list: string[]): string {
    return list.map((m) => this.capitalizeWords(m)).join(', ');
  }

  private capitalizeWords(value: string): string {
    return value
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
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

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
  }
}