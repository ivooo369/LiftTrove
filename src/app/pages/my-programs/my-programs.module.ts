import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { MyProgramsPageRoutingModule } from './my-programs-routing.module';
import { MyProgramsPage } from './my-programs.page';

@NgModule({
  imports: [CommonModule, IonicModule, MyProgramsPageRoutingModule],
  declarations: [MyProgramsPage],
})
export class MyProgramsPageModule {}
