import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { HoverAnimDirective } from '../../components/hover-anim/hover-anim.directive';
import { TruncateChipsDirective } from '../../components/truncate-chips/truncate-chips.directive';
import { ExerciseCardComponent } from '../../components/exercise-card/exercise-card.component';
import { SharedModule } from '../../shared.module';
import { ExercisesPageRoutingModule } from './exercises-routing.module';
import { ExercisesPage } from './exercises.page';

@NgModule({
  imports: [CommonModule, IonicModule, HoverAnimDirective, TruncateChipsDirective, ExerciseCardComponent, SharedModule, ExercisesPageRoutingModule],
  declarations: [ExercisesPage],
})
export class ExercisesPageModule {}
