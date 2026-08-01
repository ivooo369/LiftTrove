import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { DiscoveryPageRoutingModule } from './discovery-routing.module';
import { DiscoveryPage } from './discovery.page';

@NgModule({
  imports: [CommonModule, IonicModule, DiscoveryPageRoutingModule],
  declarations: [DiscoveryPage],
})
export class DiscoveryPageModule {}
