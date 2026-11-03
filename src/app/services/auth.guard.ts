import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class AuthGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  async canActivate(): Promise<boolean> {
    if (this.authService.session) {
      return true;
    }

    let session = await this.authService.refreshSession();
    if (session) {
      return true;
    }

    await new Promise((r) => setTimeout(r, 300));
    session = await this.authService.refreshSession();
    if (session) {
      return true;
    }

    await new Promise((r) => setTimeout(r, 500));
    session = await this.authService.refreshSession();
    if (session) {
      return true;
    }

    await this.router.navigate(['/auth/sign-in']);
    return false;
  }
}
