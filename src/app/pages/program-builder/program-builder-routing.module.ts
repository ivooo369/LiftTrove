import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ProgramBuilderPage } from './program-builder.page';
import { ProgramDetailPage } from '../program-detail/program-detail.page';
import { ManualBuilderPage } from '../manual-builder/manual-builder.page';
import { AuthGuard } from '../../services/auth.guard';
import { ProgramCreateChoiceComponent } from '../../components/program-create-choice/program-create-choice.component';

const routes: Routes = [
  {
    path: '',
    redirectTo: 'new',
    pathMatch: 'full',
  },
  {
    path: 'new',
    component: ProgramCreateChoiceComponent,
    canActivate: [AuthGuard],
  },
  {
    path: 'generator',
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'new', pathMatch: 'full' },
      { path: 'new', component: ProgramBuilderPage, canActivate: [AuthGuard] },
      { path: ':id/edit', component: ProgramBuilderPage, canActivate: [AuthGuard] },
    ],
  },
  {
    path: 'manually',
    component: ManualBuilderPage,
    canActivate: [AuthGuard],
  },
  {
    path: ':id/edit',
    component: ManualBuilderPage,
    canActivate: [AuthGuard],
  },
  {
    path: ':id/edit/manual',
    component: ManualBuilderPage,
    canActivate: [AuthGuard],
  },
  {
    path: ':id',
    component: ProgramDetailPage,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ProgramBuilderPageRoutingModule {}