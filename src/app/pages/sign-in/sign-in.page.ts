import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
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
    private route: ActivatedRoute,
    private toastService: ToastService
  ) {
    // If already signed in, skip this page
    if (authService.session) {
      this.navCtrl.navigateRoot(this.resolveReturnUrl());
    }
  }

  private resolveReturnUrl(): string {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl') || '';
    return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/tabs/discovery';
  }

  get signUpQueryParams(): Record<string, string> | null {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl') || '';
    return raw.startsWith('/') && !raw.startsWith('//') ? { returnUrl: raw } : null;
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
      this.navCtrl.navigateRoot(this.resolveReturnUrl());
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
      const returnUrl = this.resolveReturnUrl();
      const { error } = await this.authService.signInWithGoogle(
        returnUrl !== '/tabs/discovery' ? returnUrl : undefined
      );
      if (error) {
        await this.toastService.error(error.message);
      }
    } finally {
      this.busy = null;
    }
  }
}
