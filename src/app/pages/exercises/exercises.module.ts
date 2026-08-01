import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { ExercisesPageRoutingModule } from './exercises-routing.module';
import { ExercisesPage } from './exercises.page';

@NgModule({
  imports: [CommonModule, IonicModule, ExercisesPageRoutingModule],
  declarations: [ExercisesPage],
})
export class ExercisesPageModule {}
