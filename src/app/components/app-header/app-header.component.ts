import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
  standalone: false,
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  activeTab = 'discovery';
  avatarUrl = '';
  private sub?: Subscription;
  private subAvatar?: Subscription;

  constructor(
    private router: Router,
    private navCtrl: NavController,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.updateActiveTab(this.router.url);

    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateActiveTab(e.urlAfterRedirects);
        this.cdr.markForCheck();
      });
    this.subAvatar = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
    });
  }

  private updateActiveTab(url: string) {
    const match = url.match(/\/tabs\/([\w-]+)/);
    if (match) {
      this.activeTab = match[1];
    } else {
      this.activeTab = '';
    }
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.subAvatar?.unsubscribe();
  }

  get isOnProgramCreation(): boolean {
    return this.router.url.startsWith('/programs');
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  get displayName() {
    const meta = this.authService.user?.user_metadata;
    return meta?.['full_name'] ?? meta?.['username'] ?? '';
  }

  async goHome() {
    this.navCtrl.navigateRoot('/tabs/discovery');
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
  }

  async navigateToCreateProgram(event: MouseEvent) {
    event.preventDefault();
    const target = event.target as HTMLElement;
    target?.blur?.();
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
    document.body.focus();
    await new Promise(r => setTimeout(r, 50));
    try {
      await this.authService.refreshSession();
    } catch {}
    await this.router.navigate(['/programs', 'new']);
  }
}
