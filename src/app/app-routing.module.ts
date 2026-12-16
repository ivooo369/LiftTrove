import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';

const routes: Routes = [
  {
    path: 'auth/sign-in',
    loadChildren: () =>
      import('./pages/sign-in/sign-in.module').then((m) => m.SignInPageModule),
  },
  {
    path: 'auth/sign-up',
    loadChildren: () =>
      import('./pages/sign-up/sign-up.module').then((m) => m.SignUpPageModule),
  },
  {
    path: 'auth/forgot-password',
    loadChildren: () =>
      import('./pages/forgot-password/forgot-password.module').then(
        (m) => m.ForgotPasswordPageModule
      ),
  },
  {
    path: 'auth/email-confirmed',
    loadChildren: () =>
      import('./pages/email-confirmed/email-confirmed.module').then(
        (m) => m.EmailConfirmedPageModule
      ),
  },
  {
    path: 'auth/reset-password',
    loadChildren: () =>
      import('./pages/reset-password/reset-password.module').then(
        (m) => m.ResetPasswordPageModule
      ),
  },
  {
    path: 'exercises/:id',
    loadChildren: () =>
      import('./pages/exercise-detail/exercise-detail.module').then(
        (m) => m.ExerciseDetailPageModule
      ),
  },
  {
    path: 'profile/:id',
    loadChildren: () =>
      import('./pages/public-profile/public-profile.module').then(
        (m) => m.PublicProfilePageModule
      ),
  },
  {
    path: 'programs',
    loadChildren: () =>
      import('./pages/program-builder/program-builder.module').then(
        (m) => m.ProgramBuilderPageModule
      ),
    data: { preload: true },
  },
  {
    path: 'pricing',
    loadChildren: () =>
      import('./pages/pricing/pricing.module').then(
        (m) => m.PricingPageModule
      ),
  },
  {
    path: 'contact',
    loadComponent: () =>
      import('./pages/contact/contact.page').then((m) => m.ContactPage),
  },
  {
    path: 'terms',
    data: { doc: 'terms' },
    loadComponent: () =>
      import('./pages/legal/legal.page').then((m) => m.LegalPage),
  },
  {
    path: 'privacy',
    data: { doc: 'privacy' },
    loadComponent: () =>
      import('./pages/legal/legal.page').then((m) => m.LegalPage),
  },
  {
    path: 'refunds',
    data: { doc: 'refunds' },
    loadComponent: () =>
      import('./pages/legal/legal.page').then((m) => m.LegalPage),
  },
  {
    path: 'home',
    loadComponent: () =>
      import('./pages/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'tabs',
    loadChildren: () =>
      import('./pages/tabs/tabs.module').then((m) => m.TabsPageModule),
  },
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'home',
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      preloadingStrategy: PreloadAllModules,
      onSameUrlNavigation: 'reload',
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
