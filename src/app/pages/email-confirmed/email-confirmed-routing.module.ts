import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { EmailConfirmedPage } from './email-confirmed.page';

const routes: Routes = [
  { path: '', component: EmailConfirmedPage },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class EmailConfirmedPageRoutingModule {}