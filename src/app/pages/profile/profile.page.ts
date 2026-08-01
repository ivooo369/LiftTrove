import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: false,
})
export class ProfilePage {
  constructor(
    private authService: AuthService,
    private navCtrl: NavController
  ) {}

  get user() {
    return this.authService.user;
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
  }
}
