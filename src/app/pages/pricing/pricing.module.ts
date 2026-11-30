import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared.module';
import { PricingPageRoutingModule } from './pricing-routing.module';
import { PricingPage } from './pricing.page';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    SharedModule,
    PricingPageRoutingModule,
  ],
  declarations: [PricingPage],
})
export class PricingPageModule {}
