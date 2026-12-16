import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  ViewChild,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { IonPopover, IonicModule, NavController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  barbell,
  barbellOutline,
  compass,
  compassOutline,
  home,
  homeOutline,
  logInOutline,
  logOutOutline,
  mailOutline,
  person,
  personAddOutline,
  personOutline,
  pulseOutline,
  ribbon,
  ribbonOutline,
  shieldCheckmarkOutline,
  statsChartOutline,
} from 'ionicons/icons';
import { filter } from 'rxjs/operators';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { ProBadgeComponent } from '../pro-badge/pro-badge.component';

@Component({
  selector: 'app-mobile-bottom-nav',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, ProBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!hidden()) {
      <nav class="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          class="mbn-item"
          [class.is-active]="activeTab() === 'home'"
          [attr.aria-current]="activeTab() === 'home' ? 'page' : null"
          (pointerdown)="onNavPointerDown($event)"
          (pointerup)="onNavPointerUp($event, goHomeAction)"
          (click)="onNavClick($event, goHomeAction)"
        >
          <ion-icon [name]="activeTab() === 'home' ? 'home' : 'home-outline'"></ion-icon>
          <span>Home</span>
        </button>

        <button
          type="button"
          class="mbn-item"
          [class.is-active]="activeTab() === 'discovery'"
          [attr.aria-current]="activeTab() === 'discovery' ? 'page' : null"
          (pointerdown)="onNavPointerDown($event)"
          (pointerup)="onNavPointerUp($event, goDiscoverAction)"
          (click)="onNavClick($event, goDiscoverAction)"
        >
          <ion-icon [name]="activeTab() === 'discovery' ? 'compass' : 'compass-outline'"></ion-icon>
          <span>Discover</span>
        </button>

        <button
          type="button"
          class="mbn-create-btn"
          [class.is-active]="isCreateRoute()"
          (pointerdown)="onNavPointerDown($event)"
          (pointerup)="onNavPointerUp($event, goCreateAction)"
          (click)="onNavClick($event, goCreateAction)"
          aria-label="Create Program"
          title="Create Program"
        >
          <span class="mbn-create-circle">
            <ion-icon name="add"></ion-icon>
          </span>
          <span class="mbn-create-label">Create</span>
        </button>

        <button
          type="button"
          class="mbn-item"
          [class.is-active]="activeTab() === 'exercises'"
          [attr.aria-current]="activeTab() === 'exercises' ? 'page' : null"
          (pointerdown)="onNavPointerDown($event)"
          (pointerup)="onNavPointerUp($event, goExercisesAction)"
          (click)="onNavClick($event, goExercisesAction)"
        >
          <ion-icon [name]="activeTab() === 'exercises' ? 'barbell' : 'barbell-outline'"></ion-icon>
          <span>Exercises</span>
        </button>

        <button
          id="mobile-profile-trigger"
          type="button"
          class="mbn-item"
          [class.is-active]="activeTab() === 'profile' || activeTab() === 'history' || activeTab() === 'achievements' || activeTab() === 'contact' || profileMenuOpen()"
          [attr.aria-expanded]="profileMenuOpen()"
          aria-label="Profile menu"
        >
          <ion-icon [name]="activeTab() === 'profile' || activeTab() === 'history' || activeTab() === 'achievements' ? 'person' : 'person-outline'"></ion-icon>
          <span>Profile</span>
        </button>
      </nav>

      <ion-popover
        #mobileProfilePopover
        trigger="mobile-profile-trigger"
        triggerAction="click"
        side="top"
        alignment="end"
        reference="trigger"
        [arrow]="false"
        [showBackdrop]="true"
        (willPresent)="profileMenuOpen.set(true); syncAuthState()"
        (didDismiss)="profileMenuOpen.set(false)"
        cssClass="profile-menu-popover profile-menu-popover--top"
      >
        <ng-template>
          <div class="program-context-menu">
            <div class="context-menu-header">
              <span>{{ isLoggedIn() ? (profileLabel() || 'Athlete Profile') : 'Account' }}</span>
              @if (isLoggedIn()) {
                <app-pro-badge size="xs" [tier]="aiService.subscriptionTier()" />
              }
            </div>
            <div class="context-menu-items">
              @if (isLoggedIn()) {
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'profile' && activeProfileTab() === 'profile'"
                  (click)="goToProfileTab('profile')"
                >
                  <ion-icon name="person-outline"></ion-icon>
                  <span>Personal Information</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'profile' && activeProfileTab() === 'science'"
                  (click)="goToProfileTab('science')"
                >
                  <ion-icon name="pulse-outline"></ion-icon>
                  <span>Physiology &amp; Nutrition</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'profile' && activeProfileTab() === 'equipment'"
                  (click)="goToProfileTab('equipment')"
                >
                  <ion-icon name="barbell-outline"></ion-icon>
                  <span>My Equipment</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'history'"
                  (click)="goToRoute('/tabs/history')"
                >
                  <ion-icon name="stats-chart-outline"></ion-icon>
                  <span>Logbook &amp; Analytics</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'achievements'"
                  (click)="goToRoute('/tabs/achievements')"
                >
                  <ion-icon name="ribbon-outline"></ion-icon>
                  <span>Achievements &amp; Badges</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'profile' && activeProfileTab() === 'security'"
                  (click)="goToProfileTab('security')"
                >
                  <ion-icon name="shield-checkmark-outline"></ion-icon>
                  <span>Account &amp; Security</span>
                </button>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'contact'"
                  (click)="goToRoute('/contact')"
                >
                  <ion-icon name="mail-outline"></ion-icon>
                  <span>Contact &amp; Support</span>
                </button>
                <div class="context-menu-divider"></div>
                <button type="button" class="context-menu-item danger" (click)="logout()">
                  <ion-icon name="log-out-outline"></ion-icon>
                  <span>Sign Out</span>
                </button>
              } @else {
                <button type="button" class="context-menu-item" (click)="goToRoute('/auth/sign-in')">
                  <ion-icon name="log-in-outline"></ion-icon>
                  <span>Sign In</span>
                </button>
                <button type="button" class="context-menu-item" (click)="goToRoute('/auth/sign-up')">
                  <ion-icon name="person-add-outline"></ion-icon>
                  <span>Sign Up</span>
                </button>
                <div class="context-menu-divider"></div>
                <button
                  type="button"
                  class="context-menu-item"
                  [class.is-active]="activeTab() === 'contact'"
                  (click)="goToRoute('/contact')"
                >
                  <ion-icon name="mail-outline"></ion-icon>
                  <span>Contact &amp; Support</span>
                </button>
              }
            </div>
          </div>
        </ng-template>
      </ion-popover>
    }
  `,
  styles: [`
    :host {
      display: contents;
    }

    .mobile-bottom-nav {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 980;
      height: calc(4rem + env(safe-area-inset-bottom, 0px));
      padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
      background: rgba(22, 22, 31, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-top: 1px solid rgba(229, 177, 58, 0.24);
      box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.48);
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      align-items: center;
      box-sizing: border-box;
    }

    @media (min-width: 48rem) {
      .mobile-bottom-nav {
        display: none;
      }
    }

    .mbn-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.2rem;
      min-width: 0;
      height: 100%;
      padding: 0.25rem 0.125rem;
      margin: 0;
      background: transparent;
      border: none;
      font-family: inherit;
      cursor: pointer;
      text-decoration: none;
      color: rgba(240, 240, 245, 0.62);
      font-size: 0.65rem;
      font-weight: 600;
      letter-spacing: 0.01em;
      border-radius: 0.625rem;
      transition: color 0.16s ease, background 0.16s ease, transform 0.16s ease;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;

      ion-icon {
        font-size: 1.3rem;
        transition: transform 0.16s ease, filter 0.16s ease;
      }

      span {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      @media (hover: hover) and (pointer: fine) {
        &:hover {
          color: #f0f0f5;
          background: rgba(255, 255, 255, 0.06);

          ion-icon {
            transform: translateY(-1px) scale(1.06);
          }
        }
      }

      &.is-active {
        color: #e5b13a;
        font-weight: 700;

        ion-icon {
          transform: translateY(-1px);
          filter: drop-shadow(0 0 8px rgba(229, 177, 58, 0.42));
        }

        @media (hover: hover) and (pointer: fine) {
          &:hover {
            color: #ffd56b;
            background: rgba(229, 177, 58, 0.1);
          }
        }
      }

      &:active {
        transform: scale(0.94);
      }
    }

    .mbn-create-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.2rem;
      height: 100%;
      padding: 0.25rem 0.125rem;
      background: transparent;
      border: none;
      border-radius: 0.625rem;
      margin-top: 0;
      cursor: pointer;
      color: #e5b13a;
      transition: background 0.16s ease;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;

      .mbn-create-circle {
        width: 1.875rem;
        height: 1.875rem;
        border-radius: 999px;
        background: linear-gradient(135deg, #f0c250 0%, #ca9728 100%);
        color: #14141f;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 10px rgba(229, 177, 58, 0.35);
        transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;

        ion-icon {
          font-size: 1.2rem;
          font-weight: 800;
        }
      }

      .mbn-create-label {
        font-size: 0.65rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        color: rgba(240, 240, 245, 0.78);
        transition: color 0.16s ease;
      }

      @media (hover: hover) and (pointer: fine) {
        &:hover {
          background: rgba(229, 177, 58, 0.08);

          .mbn-create-circle {
            transform: translateY(-1px) scale(1.06);
            box-shadow: 0 4px 14px rgba(229, 177, 58, 0.55);
            filter: brightness(1.06);
          }

          .mbn-create-label {
            color: #f8d477;
          }
        }
      }

      &.is-active .mbn-create-circle {
        box-shadow: 0 3px 14px rgba(229, 177, 58, 0.58);
        transform: translateY(-1px);
      }

      &.is-active .mbn-create-label {
        color: #e5b13a;
      }

      &:active .mbn-create-circle {
        transform: scale(0.93);
      }
    }

    @media (max-width: 22.5rem) {
      .mbn-item {
        font-size: 0.59rem;

        ion-icon {
          font-size: 1.2rem;
        }
      }

      .mbn-create-btn .mbn-create-circle {
        width: 1.75rem;
        height: 1.75rem;

        ion-icon {
          font-size: 1.125rem;
        }
      }

      .mbn-create-btn .mbn-create-label {
        font-size: 0.59rem;
      }
    }
  `],
})
export class MobileBottomNavComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly navCtrl = inject(NavController);
  private readonly authService = inject(AuthService);
  readonly aiService = inject(AiService);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('mobileProfilePopover') mobileProfilePopover?: IonPopover;

  private touchStartPos: { id: number; x: number; y: number } | null = null;
  private skipNextClickUntil = 0;

  readonly goHomeAction = () => this.navigateTopTab('home', '/home');
  readonly goDiscoverAction = () => this.navigateTopTab('discovery', '/tabs/discovery');
  readonly goExercisesAction = () => this.navigateTopTab('exercises', '/tabs/exercises');
  readonly goCreateAction = () => this.navigateToCreateProgram();

  readonly activeTab = signal('');
  readonly activeProfileTab = signal('profile');
  readonly isCreateRoute = signal(false);
  readonly hidden = signal(false);
  readonly isLoggedIn = signal(!!this.authService.session);
  readonly profileLabel = signal('');
  readonly profileMenuOpen = signal(false);

  constructor() {
    addIcons({
      homeOutline,
      home,
      compassOutline,
      compass,
      add,
      barbellOutline,
      barbell,
      personOutline,
      person,
      pulseOutline,
      ribbonOutline,
      ribbon,
      statsChartOutline,
      shieldCheckmarkOutline,
      logOutOutline,
      logInOutline,
      mailOutline,
      personAddOutline,
    });
    effect(() => {
      this.authService.currentUserId();
      untracked(() => this.syncAuthState());
    });
  }

  ngOnInit(): void {
    this.syncAuthState();
    this.syncRouteState(this.router.url);

    this.authService.avatarUrl$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.syncAuthState();
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => {
        void this.mobileProfilePopover?.dismiss();
        this.profileMenuOpen.set(false);
        this.syncAuthState();
        this.syncRouteState(e.urlAfterRedirects);
      });
  }

  ngOnDestroy(): void {
    document.body.classList.remove('has-mobile-bottom-nav');
  }

  syncAuthState(): void {
    this.isLoggedIn.set(!!this.authService.session);
    const user = this.authService.user;
    if (!user) {
      this.profileLabel.set('');
      void this.aiService.loadCredits(undefined);
      return;
    }
    if (this.aiService.subscriptionTier() === null) {
      void this.aiService.loadCredits(user.id);
    }
    const rawUsername = user.user_metadata?.['username'];
    if (typeof rawUsername === 'string' && rawUsername.trim()) {
      this.profileLabel.set(`@${rawUsername.trim().replace(/^@/, '')}`);
    } else if (user.email) {
      this.profileLabel.set(`@${user.email.split('@')[0]}`);
    } else {
      this.profileLabel.set('Athlete Profile');
    }
  }

  private syncRouteState(url: string): void {
    const [pathPart, queryPart] = url.split('#')[0].split('?');
    const isAuth = /^\/auth(\/|$)/.test(pathPart);
    this.hidden.set(isAuth);
    document.body.classList.toggle('has-mobile-bottom-nav', !isAuth);

    const tabMatch = pathPart.match(/\/tabs\/([\w-]+)/);
    if (tabMatch) {
      this.activeTab.set(tabMatch[1]);
    } else if (pathPart === '/home' || pathPart === '/') {
      this.activeTab.set('home');
    } else if (pathPart.startsWith('/contact')) {
      this.activeTab.set('contact');
    } else {
      this.activeTab.set('');
    }

    const params = new URLSearchParams(queryPart || '');
    const pTab = params.get('tab');
    this.activeProfileTab.set(
      pTab === 'science' || pTab === 'equipment' || pTab === 'security' ? pTab : 'profile'
    );

    const isBuilder =
      pathPart === '/programs' ||
      pathPart.startsWith('/programs/new') ||
      pathPart.startsWith('/programs/generator') ||
      pathPart.startsWith('/programs/manually') ||
      pathPart.includes('/edit');
    this.isCreateRoute.set(isBuilder);
  }

  onNavPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.touchStartPos = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }

  onNavPointerUp(event: PointerEvent, action: () => void): void {
    if (event.pointerType !== 'touch' || !this.touchStartPos || this.touchStartPos.id !== event.pointerId) {
      return;
    }
    const dx = Math.abs(event.clientX - this.touchStartPos.x);
    const dy = Math.abs(event.clientY - this.touchStartPos.y);
    this.touchStartPos = null;
    if (dx <= 18 && dy <= 18) {
      this.skipNextClickUntil = Date.now() + 450;
      action();
    }
  }

  onNavClick(event: MouseEvent, action: () => void): void {
    event.preventDefault();
    if (Date.now() < this.skipNextClickUntil) {
      return;
    }
    action();
  }

  private dismissPopoverFast(): void {
    if (this.profileMenuOpen()) {
      this.profileMenuOpen.set(false);
      void this.mobileProfilePopover?.dismiss().catch(() => {});
    }
  }

  private navigateTopTab(tab: 'home' | 'discovery' | 'exercises', path: string): void {
    this.dismissPopoverFast();
    this.isCreateRoute.set(false);
    this.activeTab.set(tab);
    void this.navCtrl.navigateRoot(path, { animated: false });
  }

  async goToProfileTab(tab: 'profile' | 'science' | 'equipment' | 'security'): Promise<void> {
    this.dismissPopoverFast();
    await this.router.navigate(['/tabs/profile'], { queryParams: { tab } });
  }

  async goToRoute(path: string): Promise<void> {
    this.dismissPopoverFast();
    await this.navCtrl.navigateRoot(path, { animated: false });
  }

  async logout(): Promise<void> {
    this.dismissPopoverFast();
    await this.authService.signOut();
    await this.navCtrl.navigateRoot('/auth/sign-in', { animated: false });
  }

  navigateToCreateProgram(): void {
    this.dismissPopoverFast();
    this.activeTab.set('');
    this.isCreateRoute.set(true);
    void this.router.navigate(['/programs', 'new']);
  }
}
