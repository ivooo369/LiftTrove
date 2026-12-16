import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-email-confirmed',
  templateUrl: './email-confirmed.page.html',
  styleUrls: ['./email-confirmed.page.scss'],
  standalone: false,
})
export class EmailConfirmedPage implements OnInit {
  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private route: ActivatedRoute,
    private toastService: ToastService
  ) {}

  async ngOnInit() {
    // The "Confirm signup" email template sends the token hash directly to this
    // page (token_hash=...&type=email). verifyOtp exchanges it for a session in
    // one call - no PKCE code_verifier involved.
    // For old PKCE-redirected links we fall back to polling the session while
    // supabase-js completes the code exchange on boot.
    const params = new URLSearchParams(window.location.search);
    const tokenHash = this.route.snapshot.queryParamMap.get('token_hash') || params.get('token_hash');
    const type = this.route.snapshot.queryParamMap.get('type') || params.get('type');

    let session = this.authService.session;
    if (tokenHash && type === 'email') {
      const { data, error } = await this.authService.verifyEmailTokenHash(
        tokenHash
      );
      if (!error) {
        session = data.session;
      }
    }

    for (let i = 0; i < 12 && !session; i++) {
      await this.delay(500);
      session = await this.authService.refreshSession();
    }

    if (!session) {
      await this.toastService.error(
        'This confirmation link is invalid or has expired. If your email is already confirmed, just sign in - otherwise sign up again to receive a new link.'
      );
      this.navCtrl.navigateRoot('/auth/sign-in');
      return;
    }

    await this.authService.processPendingAvatar();
    await this.toastService.success('Email confirmed! Welcome to LiftTrove.');
    this.navCtrl.navigateRoot('/tabs/discovery');
  }

  private delay(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}