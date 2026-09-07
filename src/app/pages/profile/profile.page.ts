import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: false,
})
export class ProfilePage implements OnInit, OnDestroy {
  avatarUrl = '';
  private avatarSub?: Subscription;

  constructor(
    private authService: AuthService,
    private navCtrl: NavController
  ) {}

  ngOnInit() {
    this.avatarSub = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
    });
  }

  ngOnDestroy() {
    this.avatarSub?.unsubscribe();
  }

  get user() {
    return this.authService.user;
  }

  get displayName() {
    const meta = this.authService.user?.user_metadata;
    return meta?.['full_name'] ?? meta?.['username'] ?? '';
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
  }
}
