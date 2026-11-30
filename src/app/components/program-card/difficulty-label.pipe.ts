import { Pipe, PipeTransform, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

@Pipe({
  name: 'difficultyLabel',
  standalone: true,
})
export class DifficultyLabelPipe implements PipeTransform {
  transform(value: 'beginner' | 'intermediate' | 'advanced' | string): string {
    if (!value) return '';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}

@NgModule({
  imports: [CommonModule, DifficultyLabelPipe],
  exports: [DifficultyLabelPipe],
})
export class DifficultyLabelPipeModule {}