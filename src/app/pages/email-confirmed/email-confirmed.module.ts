import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { EmailConfirmedPageRoutingModule } from './email-confirmed-routing.module';
import { EmailConfirmedPage } from './email-confirmed.page';
import { SharedModule } from '../../shared.module';

@NgModule({
  imports: [CommonModule, IonicModule, EmailConfirmedPageRoutingModule, SharedModule],
  declarations: [EmailConfirmedPage],
})
export class EmailConfirmedPageModule {}