import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared.module';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-program-create-choice',
  templateUrl: './program-create-choice.component.html',
  styleUrls: ['./program-create-choice.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [IonicModule, SharedModule],
})
export class ProgramCreateChoiceComponent {
  private navigating = false;

  constructor(private router: Router, private authService: AuthService) {}

  async goToGenerator(event?: MouseEvent) {
    event?.preventDefault();
    if (this.navigating) return;
    this.navigating = true;
    try {
      const target = event?.target as HTMLElement;
      target?.blur?.();
      document.activeElement instanceof HTMLElement && document.activeElement.blur();
      document.body.focus();
      await new Promise(r => setTimeout(r, 50));
      await this.authService.refreshSession();
      await this.router.navigate(['/programs', 'generator', 'new']);
    } finally {
      this.navigating = false;
    }
  }

  async goToManual(event?: MouseEvent) {
    event?.preventDefault();
    if (this.navigating) return;
    this.navigating = true;
    try {
      const target = event?.target as HTMLElement;
      target?.blur?.();
      document.activeElement instanceof HTMLElement && document.activeElement.blur();
      document.body.focus();
      await new Promise(r => setTimeout(r, 50));
      await this.authService.refreshSession();
      await this.router.navigate(['/programs', 'manually']);
    } finally {
      this.navigating = false;
    }
  }
}
