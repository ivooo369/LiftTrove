import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared.module';
import { PublicProfilePageRoutingModule } from './public-profile-routing.module';
import { PublicProfilePage } from './public-profile.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SharedModule,
    PublicProfilePageRoutingModule,
  ],
  declarations: [PublicProfilePage],
})
export class PublicProfilePageModule {}
