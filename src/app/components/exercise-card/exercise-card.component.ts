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
import { DbExercise, getExerciseImages, getExerciseThumb } from '../../models/database.types';
import { equipmentIcon, formatEquipmentName, getAuxiliaryEquipment, registerCustomEquipmentIcons } from '../../shared/equipment-icons';
import { formatMuscleList, formatMuscleName, formatSecondaryMuscles } from '../../shared/muscle-map';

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
    registerCustomEquipmentIcons();
  }

  get exerciseImages(): string[] {
    return getExerciseImages(this.exercise);
  }

  get exerciseThumb(): string {
    return getExerciseThumb(this.exercise);
  }

  get exercisePeak(): string {
    return this.exercise?.images?.flat?.peak || '';
  }

  get primaryMuscles(): string[] {
    return formatMuscleList(this.exercise?.primary_muscles);
  }

  get secondaryMuscles(): string[] {
    return formatSecondaryMuscles(this.exercise?.secondary_muscles, this.exercise?.primary_muscles);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['exercise']) {
      const prevEx = changes['exercise'].previousValue as DbExercise | undefined;
      const nextEx = changes['exercise'].currentValue as DbExercise | undefined;
      const prevThumb = prevEx ? getExerciseThumb(prevEx) : '';
      const nextThumb = nextEx ? getExerciseThumb(nextEx) : '';
      if (prevThumb !== nextThumb) {
        this.loaded.set(false);
        this.cdr.markForCheck();
      }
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
    return list.map((m) => formatMuscleName(m)).join(', ');
  }

  formatEquipment(value: string | null | undefined): string {
    return formatEquipmentName(value);
  }

  getAuxEquipment(ex: DbExercise): string | null {
    return getAuxiliaryEquipment(ex);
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
