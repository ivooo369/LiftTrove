import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { SignUpPageRoutingModule } from './sign-up-routing.module';
import { SignUpPage } from './sign-up.page';
import { SharedModule } from '../../shared.module';
import { EquipmentCategoryGridComponent } from '../../components/equipment-category-grid/equipment-category-grid.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SignUpPageRoutingModule,
    SharedModule,
    EquipmentCategoryGridComponent,
  ],
  declarations: [SignUpPage],
})
export class SignUpPageModule {}
