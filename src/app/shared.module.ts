import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { AppFooterComponent } from './components/app-footer/app-footer.component';
import { ProgramCardComponentModule } from './components/program-card/program-card.component';
import { ProBadgeComponent } from './components/pro-badge/pro-badge.component';
import { AchievementMedalComponent } from './components/achievement-medal/achievement-medal.component';

@NgModule({
  imports: [CommonModule, RouterModule, IonicModule, ProgramCardComponentModule, ProBadgeComponent, AchievementMedalComponent],
  declarations: [AppHeaderComponent, AppFooterComponent],
  exports: [AppHeaderComponent, AppFooterComponent, ProgramCardComponentModule, ProBadgeComponent, AchievementMedalComponent],
})
export class SharedModule {}

