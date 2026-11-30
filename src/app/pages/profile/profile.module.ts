import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared.module';
import { ProfilePageRoutingModule } from './profile-routing.module';
import { ProfilePage } from './profile.page';
import { EquipmentCategoryGridComponent } from '../../components/equipment-category-grid/equipment-category-grid.component';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, SharedModule, ProfilePageRoutingModule, EquipmentCategoryGridComponent],
  declarations: [ProfilePage],
})
export class ProfilePageModule {}
