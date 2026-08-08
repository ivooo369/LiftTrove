import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ExerciseDetailPage } from './exercise-detail.page';

const routes: Routes = [
  {
    path: '',
    component: ExerciseDetailPage,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ExerciseDetailPageRoutingModule {}
