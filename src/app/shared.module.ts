import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppHeaderComponent } from './components/app-header/app-header.component';

@NgModule({
  imports: [CommonModule, RouterModule, IonicModule],
  declarations: [AppHeaderComponent],
  exports: [AppHeaderComponent],
})
export class SharedModule {}
