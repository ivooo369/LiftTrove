import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-sign-up',
  templateUrl: './sign-up.page.html',
  styleUrls: ['./sign-up.page.scss'],
  standalone: false,
})
export class SignUpPage {
  email = '';
  password = '';
  confirmPassword = '';
  username = '';

  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private toastService: ToastService
  ) {}

  async signUp() {
    const username = this.username.trim();
    if (username.length < 3) {
      await this.toastService.error('Username must be at least 3 characters.');
      return;
    }
    if (!/\p{L}/u.test(username)) {
      await this.toastService.error('Username must contain at least one letter.');
      return;
    }
    if (!/^\p{L}/u.test(username)) {
      await this.toastService.error('Username must start with a letter.');
      return;
    }
    if (!/^[\p{L}\p{N}_]+$/u.test(username)) {
      await this.toastService.error('Username can only contain letters, numbers and "_".');
      return;
    }

    if (this.password.length < 8) {
      await this.toastService.error('Password must be at least 8 characters.');
      return;
    }

    if (this.password !== this.confirmPassword) {
      await this.toastService.error('Passwords do not match.');
      return;
    }

    const { error } = await this.authService.signUp(
      this.email,
      this.password,
      username
    );
    if (error) {
      await this.toastService.error(error.message);
      return;
    }
    await this.toastService.success('Account created! Welcome to LiftTrove.');
    this.navCtrl.navigateRoot('/tabs/discovery');
  }
}
