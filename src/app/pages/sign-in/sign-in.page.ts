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
  showPassword = false;
busy: 'email' | 'google' | null = null;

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
    if (this.busy) {
      return;
    }
    const cleanEmail = this.email.trim().toLowerCase();
    if (!cleanEmail) {
      await this.toastService.error('Please enter your email address.');
      return;
    }
    if (!this.password) {
      await this.toastService.error('Please enter your password.');
      return;
    }
    this.busy = 'email';
    try {
      const { error } = await this.authService.signIn(cleanEmail, this.password);
      if (error) {
        if (/not confirmed/i.test(error.message)) {
          await this.toastService.error(
            'Email not verified yet. Check your inbox for the confirmation link.'
          );
          return;
        }
        if (/invalid login credentials/i.test(error.message)) {
          await this.toastService.error(
            'Wrong email or password. Try Forgot password? - or Continue with Google if you signed up with Google.'
          );
          return;
        }
        await this.toastService.error(error.message);
        return;
      }
      this.navCtrl.navigateRoot('/tabs/discovery');
    } finally {
      this.busy = null;
    }
  }

  async signInWithGoogle() {
    if (this.busy) {
      return;
    }
    this.busy = 'google';
    try {
      const { error } = await this.authService.signInWithGoogle();
      if (error) {
        await this.toastService.error(error.message);
      }
    } finally {
      this.busy = null;
    }
  }
}
