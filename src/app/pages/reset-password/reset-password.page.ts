import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-reset-password',
  templateUrl: './reset-password.page.html',
  styleUrls: ['./reset-password.page.scss'],
  standalone: false,
})
export class ResetPasswordPage implements OnInit, OnDestroy {
  recoveryReady = false;
  expired = false;
  password = '';
  confirmPassword = '';
  showPassword = false;
  showConfirmPassword = false;
  busy = false;

  private recoverySub?: Subscription;
  private destroyed = false;
  private acceptingRecovery = false;

  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private route: ActivatedRoute,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    // Token-hash recovery links (custom template) carry no PKCE session in the
    // URL - verify the link immediately. The SDK
    // fires PASSWORD_RECOVERY on success, handled below via receiveRecovery().
    Promise.resolve(this.tryTokenHash()).then(() => {
      if (this.destroyed) return;
      // The recovery session may have been detected during app boot (before
      // this page loaded) or right now - handle both via flag + stream.
      if (this.authService.recoveryPending) {
        void this.acceptRecovery();
        return;
      }
      this.recoverySub = this.authService.recovery$.subscribe(() =>
        void this.acceptRecovery()
      );
    });
  }

  private async tryTokenHash() {
    const tokenHash =
      this.route.snapshot.queryParamMap.get('token_hash') ||
      new URLSearchParams(window.location.search).get('token_hash');
    if (!tokenHash) {
      return;
    }
    const { error } = await this.authService.verifyRecoveryTokenHash(tokenHash);
    if (error) {
      this.expired = true;
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.recoverySub?.unsubscribe();
  }

  private async acceptRecovery() {
    if (this.recoveryReady || this.acceptingRecovery) {
      return;
    }
    this.acceptingRecovery = true;
    try {
      this.authService.acknowledgeRecovery();
      const session = await this.authService.refreshSession();
      if (!session) {
        this.expired = true;
        return;
      }
      this.recoveryReady = true;
    } finally {
      this.acceptingRecovery = false;
    }
  }

  async setNewPassword() {
    if (this.busy) {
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

    this.busy = true;
    let error: { message?: string } | null = null;
    try {
      const res = await this.authService.updatePassword(this.password);
      error = res.error;
    } finally {
      this.busy = false;
    }

    if (error) {
      await this.toastService.error(
        'Could not set password - the link may have expired. Request a new one.'
      );
      this.navCtrl.navigateRoot('/auth/forgot-password');
      return;
    }

    await this.toastService.success(
      'Password set! You can now sign in with email or Google.'
    );
    this.navCtrl.navigateRoot('/tabs/discovery');
  }
}