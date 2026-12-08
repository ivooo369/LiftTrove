import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard } from '../../services/auth.guard';
import { TabsPage } from './tabs.page';

const routes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      {
        path: 'discovery',
        loadChildren: () =>
          import('../discovery/discovery.module').then(
            (m) => m.DiscoveryPageModule
          ),
      },
      {
        path: 'exercises',
        loadChildren: () =>
          import('../exercises/exercises.module').then(
            (m) => m.ExercisesPageModule
          ),
      },
      {
        path: 'my-programs',
        redirectTo: 'discovery',
        pathMatch: 'full',
      },
      {
        path: 'history',
        loadChildren: () =>
          import('../workout-history/workout-history.module').then(
            (m) => m.WorkoutHistoryPageModule
          ),
        canActivate: [AuthGuard],
      },
      {
        path: 'achievements',
        loadComponent: () =>
          import('../achievements/achievements.page').then(
            (m) => m.AchievementsPage
          ),
        canActivate: [AuthGuard],
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('../profile/profile.module').then(
            (m) => m.ProfilePageModule
          ),
      },
      { path: '', redirectTo: 'discovery', pathMatch: 'full' },
      { path: '**', redirectTo: 'discovery' },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TabsPageRoutingModule {}
