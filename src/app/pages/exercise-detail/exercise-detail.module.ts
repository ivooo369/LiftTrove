import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { HoverAnimDirective } from '../../components/hover-anim/hover-anim.directive';
import { TruncateChipsDirective } from '../../components/truncate-chips/truncate-chips.directive';
import { MuscleHeatmapComponent } from '../../components/muscle-heatmap/muscle-heatmap.component';
import { ExerciseCardComponent } from '../../components/exercise-card/exercise-card.component';
import { SharedModule } from '../../shared.module';
import { ExerciseDetailPageRoutingModule } from './exercise-detail-routing.module';
import { ExerciseDetailPage } from './exercise-detail.page';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    HoverAnimDirective,
    TruncateChipsDirective,
    MuscleHeatmapComponent,
    ExerciseCardComponent,
    SharedModule,
    ExerciseDetailPageRoutingModule,
  ],
  declarations: [ExerciseDetailPage],
})
export class ExerciseDetailPageModule {}
