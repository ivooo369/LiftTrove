import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared.module';
import { DiscoveryPageRoutingModule } from './discovery-routing.module';
import { DiscoveryPage } from './discovery.page';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, SharedModule, DiscoveryPageRoutingModule],
  declarations: [DiscoveryPage],
})
export class DiscoveryPageModule {}
