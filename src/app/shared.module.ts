import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { AppFooterComponent } from './components/app-footer/app-footer.component';
import { ProgramCardComponentModule } from './components/program-card/program-card.component';

@NgModule({
  imports: [CommonModule, RouterModule, IonicModule, ProgramCardComponentModule],
  declarations: [AppHeaderComponent, AppFooterComponent],
  exports: [AppHeaderComponent, AppFooterComponent, ProgramCardComponentModule],
})
export class SharedModule {}

