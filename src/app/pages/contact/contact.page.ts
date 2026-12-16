import { CommonModule } from '@angular/common';
import { Component, OnDestroy, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ContactCategory, ContactService } from '../../services/contact.service';
import { ToastService } from '../../services/toast.service';
import { SharedModule } from '../../shared.module';

interface ContactCategoryOption {
  value: ContactCategory;
  label: string;
  icon: string;
  hint: string;
}

@Component({
  selector: 'app-contact',
  templateUrl: './contact.page.html',
  styleUrls: ['./contact.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, RouterModule, SharedModule],
})
export class ContactPage implements OnDestroy {
  private authService = inject(AuthService);
  private contactService = inject(ContactService);
  private toastService = inject(ToastService);

  readonly categories: ContactCategoryOption[] = [
    {
      value: 'question',
      label: 'Question',
      icon: 'help-circle-outline',
      hint: 'General help with LiftTrove features or training tools',
    },
    {
      value: 'bug',
      label: 'Bug / Problem',
      icon: 'bug-outline',
      hint: 'Something is broken, loading slowly, or behaving unexpectedly',
    },
    {
      value: 'account',
      label: 'Account / Login',
      icon: 'person-circle-outline',
      hint: 'Sign-in trouble, password resets, or profile issues',
    },
    {
      value: 'billing',
      label: 'Billing / Pro',
      icon: 'sparkles-outline',
      hint: 'LiftTrove Pro plans, Sparks, or subscription questions',
    },
    {
      value: 'feature',
      label: 'Feature Idea',
      icon: 'bulb-outline',
      hint: 'Suggestions for new exercises, charts, or builder tools',
    },
    {
      value: 'other',
      label: 'Other',
      icon: 'chatbubble-ellipses-outline',
      hint: 'Anything else on your mind',
    },
  ];

  name = '';
  email = '';
  category: ContactCategory = 'question';
  subject = '';
  message = '';
  // Hidden honeypot trap for automated spam bots
  website = '';

  readonly submitting = signal(false);
  readonly sentTicketId = signal<string | null>(null);
  readonly sentEmail = signal<string>('');
  readonly rateLimitError = signal<string | null>(null);
  readonly cooldownSeconds = signal(0);

  private userPrefilledName = false;
  private userPrefilledEmail = false;
  private cooldownTimer?: ReturnType<typeof setInterval>;

  constructor() {
    effect(() => {
      // Trigger prefill whenever auth state resolves
      this.authService.currentUserId();
      this.prefillFromUser();
    });
  }

  ngOnDestroy(): void {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
    }
  }

  get selectedCategoryOption(): ContactCategoryOption {
    return (
      this.categories.find((c) => c.value === this.category) ?? this.categories[0]
    );
  }

  get isSignedIn(): boolean {
    return !!this.authService.user;
  }

  private prefillFromUser(): void {
    const user = this.authService.user;
    if (!user) return;
    if (!this.email.trim() && user.email && !this.userPrefilledEmail) {
      this.email = user.email;
      this.userPrefilledEmail = true;
    }
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName = String(meta['full_name'] || meta['username'] || '').trim();
    if (!this.name.trim() && fullName && !this.userPrefilledName) {
      this.name = fullName.slice(0, 80);
      this.userPrefilledName = true;
    }
  }

  selectCategory(cat: ContactCategory): void {
    this.category = cat;
  }

  startNewMessage(): void {
    this.sentTicketId.set(null);
    this.subject = '';
    this.message = '';
    this.rateLimitError.set(null);
  }

  private startCooldown(seconds: number): void {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
    }
    const initial = Math.max(1, Math.min(3600, Math.round(seconds)));
    this.cooldownSeconds.set(initial);
    this.cooldownTimer = setInterval(() => {
      const next = this.cooldownSeconds() - 1;
      if (next <= 0) {
        this.cooldownSeconds.set(0);
        this.rateLimitError.set(null);
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = undefined;
      } else {
        this.cooldownSeconds.set(next);
      }
    }, 1000);
  }

  async submit(): Promise<void> {
    if (this.submitting() || this.cooldownSeconds() > 0) {
      return;
    }

    const cleanName = this.name.trim();
    const cleanEmail = this.email.trim().toLowerCase();
    const cleanSubject = this.subject.trim();
    const cleanMessage = this.message.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      await this.toastService.error('Please enter your name (2–80 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
      await this.toastService.error('Please enter a valid email address so we can reply.');
      return;
    }
    if (cleanSubject.length < 3 || cleanSubject.length > 140) {
      await this.toastService.error('Please enter a subject (3–140 characters).');
      return;
    }
    if (cleanMessage.length < 1 || cleanMessage.length > 3000) {
      await this.toastService.error('Please enter a message (up to 3,000 characters).');
      return;
    }

    this.submitting.set(true);
    this.rateLimitError.set(null);

    try {
      const platform =
        typeof navigator !== 'undefined'
          ? `${navigator.platform || 'Web'} • ${window.innerWidth}x${window.innerHeight}`
          : 'Web';

      const result = await this.contactService.submitMessage({
        name: cleanName,
        email: cleanEmail,
        category: this.category,
        subject: cleanSubject,
        message: cleanMessage,
        website: this.website,
        pageContext: platform,
      });

      if (!result.success) {
        const msg = result.error || 'Could not send message. Please try again later.';
        this.rateLimitError.set(msg);
        if (typeof result.retryAfterSeconds === 'number' && result.retryAfterSeconds > 0) {
          this.startCooldown(result.retryAfterSeconds);
        }
        await this.toastService.error(msg);
        return;
      }

      this.sentEmail.set(cleanEmail);
      this.sentTicketId.set(result.ticketId || 'received');
      this.startCooldown(60);
      await this.toastService.success('Message sent! We will get back to you soon.');
    } finally {
      this.submitting.set(false);
    }
  }
}
