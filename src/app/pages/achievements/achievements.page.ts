import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookmark,
  calendarOutline,
  flame,
  openOutline,
  ribbon,
  ribbonOutline,
  syncOutline,
  trophy,
} from 'ionicons/icons';
import { AchievementMedalComponent } from '../../components/achievement-medal/achievement-medal.component';
import {
  ACHIEVEMENT_CATEGORIES,
  BadgeCategory,
  BadgeTier,
  EvaluatedBadge,
} from '../../models/achievement.models';
import { AchievementsService } from '../../services/achievements.service';
import { AuthService } from '../../services/auth.service';
import { SharedModule } from '../../shared.module';

export type BadgeUnlockFilter = 'all' | 'unlocked' | 'locked';

@Component({
  selector: 'app-achievements',
  templateUrl: './achievements.page.html',
  styleUrls: ['./achievements.page.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule, SharedModule, AchievementMedalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AchievementsPage implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  readonly achievementsService = inject(AchievementsService);

  readonly badgeCategories = ACHIEVEMENT_CATEGORIES;
  readonly selectedCategory = signal<'all' | BadgeCategory>('all');
  readonly unlockFilter = signal<BadgeUnlockFilter>('all');

  readonly filteredBadges = computed<EvaluatedBadge[]>(() => {
    const cat = this.selectedCategory();
    const status = this.unlockFilter();
    return this.achievementsService.badges().filter((badge) => {
      if (cat !== 'all' && badge.definition.category !== cat) return false;
      if (status === 'unlocked' && !badge.unlocked) return false;
      if (status === 'locked' && badge.unlocked) return false;
      return true;
    });
  });

  readonly lockedCount = computed(() =>
    this.achievementsService.badges().length - this.achievementsService.unlockedCount()
  );

  constructor() {
    addIcons({
      ribbonOutline,
      ribbon,
      flame,
      trophy,
      calendarOutline,
      bookmark,
      syncOutline,
      openOutline,
    });
  }

  ngOnInit(): void {
    void this.achievementsService.refreshContextStats(true);
  }

  setCategory(cat: 'all' | BadgeCategory): void {
    this.selectedCategory.set(cat);
  }

  setUnlockFilter(filter: BadgeUnlockFilter): void {
    this.unlockFilter.set(filter);
  }

  refreshStats(): void {
    void this.achievementsService.refreshContextStats(true);
  }

  togglePinBadge(badgeId: string): void {
    void this.achievementsService.togglePin(badgeId);
  }

  onPinKeydown(event: Event, badgeId: string, unlocked = true): void {
    if (!unlocked) return;
    event.preventDefault();
    this.togglePinBadge(badgeId);
  }

  tierLabel(tier: BadgeTier): string {
    return tier.charAt(0).toUpperCase() + tier.slice(1);
  }

  openPublicProfile(): void {
    const uid = this.authService.user?.id;
    if (uid) {
      void this.router.navigate(['/profile', uid]);
    }
  }
}
