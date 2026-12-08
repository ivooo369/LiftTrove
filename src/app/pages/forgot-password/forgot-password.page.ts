import { Component } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.page.html',
  styleUrls: ['./forgot-password.page.scss'],
  standalone: false,
})
export class ForgotPasswordPage {
  email = '';
  sent = false;
  busy = false;

  constructor(
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  async send() {
    if (this.busy) {
      return;
    }
    const cleanEmail = this.email.trim().toLowerCase();
    if (!cleanEmail) {
      await this.toastService.error('Enter your email address.');
      return;
    }
    this.busy = true;
    try {
      // Generic message either way - do not reveal whether the email exists
      const { error } = await this.authService.resetPassword(cleanEmail);
      if (error) {
        await this.toastService.error(
          'Something went wrong sending the link. Please try again in a few minutes.'
        );
        return;
      }
      this.email = cleanEmail;
      this.sent = true;
    } finally {
      this.busy = false;
    }
  }
}