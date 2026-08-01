import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.page.html',
  styleUrls: ['./sign-in.page.scss'],
  standalone: false,
})
export class SignInPage {
  email = '';
  password = '';

  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private toastService: ToastService
  ) {
    // If already signed in, skip this page
    if (authService.session) {
      this.navCtrl.navigateRoot('/tabs/discovery');
    }
  }

  async signIn() {
    const { error } = await this.authService.signIn(this.email, this.password);
    if (error) {
      await this.toastService.error(error.message);
      return;
    }
    this.navCtrl.navigateRoot('/tabs/discovery');
  }
}
