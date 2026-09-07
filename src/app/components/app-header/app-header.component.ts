import { Component, OnInit, OnDestroy } from '@angular/core';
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
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        const match = e.urlAfterRedirects.match(/\/tabs\/(\w+)/);
        if (match) {
          this.activeTab = match[1];
        }
      });
    this.subAvatar = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.subAvatar?.unsubscribe();
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  get displayName() {
    const meta = this.authService.user?.user_metadata;
    return meta?.['full_name'] ?? meta?.['username'] ?? '';
  }

  goHome() {
    this.navCtrl.navigateRoot('/tabs/discovery');
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
  }
}
