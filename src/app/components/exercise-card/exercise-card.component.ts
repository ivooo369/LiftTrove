import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  signal,
} from '@angular/core';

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
  imports: [IonicModule, HoverAnimDirective, TruncateChipsDirective],
  host: {
    '[style.height]': 'fullHeight ? "100%" : "auto"',
    '[style.display]': '"block"'
  }
})
export class ExerciseCardComponent implements OnChanges {
  @Input({ required: true }) exercise!: DbExercise;
  @Input() index = 0;
  @Input() fullHeight = true;
  @Input() hoverSwap = true;
  @Input() disableClick = false;
  @Input() squareBottom = false;
  @Output() opened = new EventEmitter<DbExercise>();

  readonly loaded = signal(false);

  constructor(private cdr: ChangeDetectorRef) {
    addIcons({ 'bench-outline': 'assets/images/bench-outline.svg' });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['exercise']) {
      this.loaded.set(false);
      this.cdr.markForCheck();
    }
  }

  open() {
    if (!this.disableClick) {
      this.opened.emit(this.exercise);
    }
  }

  onFrameLoad() {
    this.loaded.set(true);
  }

  hiddenMuscles(list: string[]): string {
    return list.map((m) => this.capitalizeWords(m)).join(', ');
  }

  capitalizeWords(value: string): string {
    if (!value) return '';
    return value
      .replace(/[-_]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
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