import { Component, OnInit, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { SupabaseService } from '../../services/supabase.service';
import type { PricingPlan } from '../../models/interfaces';
export type { PricingPlan } from '../../models/interfaces';


@Component({
  selector: 'app-pricing',
  templateUrl: './pricing.page.html',
  styleUrls: ['./pricing.page.scss'],
  standalone: false,
})
export class PricingPage implements OnInit {
  private router = inject(Router);
  readonly authService = inject(AuthService);
  private toast = inject(ToastService);
  private supabase = inject(SupabaseService).supabase;

  readonly expandedFaq = signal<number | null>(null);
  readonly userTier = signal<'free' | 'pro' | 'lifetime'>('free');
  readonly isProcessing = signal<boolean>(false);

  readonly plans: PricingPlan[] = [
    {
      id: 'monthly',
      name: 'Monthly Pro',
      badge: 'MONTHLY BILLING',
      tagline: 'Full Pro access with month-to-month flexibility.',
      priceDisplay: '$4.99',
      periodDisplay: '/ month',
      monthlyEquivalent: 'Flexible month-to-month billing',
      billingDetail: 'Billed monthly • Cancel anytime with 1 click',
      savingsNote: 'Month-to-month flexibility',
      ctaText: 'Select Monthly Plan',
    },
    {
      id: 'yearly',
      name: 'Annual Pro',
      badge: 'ANNUAL BILLING',
      tagline: 'Full Pro access billed once per year.',
      priceDisplay: '$29.99',
      periodDisplay: '/ year',
      monthlyEquivalent: '($2.50 / month • Save 50%)',
      billingDetail: 'Billed annually at $29.99 • Cancel anytime',
      savingsNote: 'Save 50% compared to monthly',
      ctaText: 'Select Annual Plan',
    },
    {
      id: 'lifetime',
      name: 'Lifetime Pass',
      badge: 'ONE-TIME PAYMENT',
      tagline: 'Full Pro access forever with a single payment.',
      priceDisplay: '$59.99',
      periodDisplay: 'one-time',
      monthlyEquivalent: '(Pay once • Owned forever)',
      billingDetail: 'Single one-time payment • Never billed again',
      savingsNote: 'No renewals or recurring charges ever',
      ctaText: 'Select Lifetime Plan',
    },
  ];

  readonly comparisonRows = [
    {
      feature: 'Active Workout Programs',
      free: '3 Active Programs',
      pro: 'Unlimited Programs',
    },
    {
      feature: 'AI Sparks & Smart Automation',
      free: '5 Daily (or 1 Ad = +1 Spark)',
      pro: 'Unlimited (0 Sparks Deducted)',
    },
    {
      feature: 'Ads & 60s Cooldown Timers',
      free: 'Clean UI + Rewarded Videos',
      pro: '100% Ad-Free (Zero Cooldowns)',
    },
    {
      feature: 'Workout History & Logbook',
      free: 'Recent 30-Day History',
      pro: 'Lifetime History & PR Charts',
    },
    {
      feature: 'Printable Gym PDF & CSV Export',
      free: '1 Spark per Export',
      pro: 'Unlimited Instant Exports',
    },
    {
      feature: 'Creator Profile Badge',
      free: 'Standard Athlete',
      pro: 'Golden Pro Creator Badge',
    },
    {
      feature: 'AI Execution Priority',
      free: 'Standard Queue',
      pro: 'Priority Execution Queue',
    },
    {
      feature: 'Offline Smart Generator',
      free: 'Included',
      pro: 'Included with Priority Optimization',
    },
  ];

  readonly faqs = [
    {
      q: 'Do all three plans include the same Pro features?',
      a: 'Yes! Whether you choose Monthly, Annual, or Lifetime, you unlock the complete, unrestricted LiftTrove Pro experience. All plans include unlimited AI sparks, zero ads, uncapped active routines, lifetime workout analytics, printable PDF exports, and the Pro Creator badge.',
    },
    {
      q: 'Can I cancel my subscription at any time?',
      a: 'Yes, absolutely. You can cancel your Monthly or Annual plan with a single click from your account profile. Your Pro access remains active until the end of your billing period with zero unexpected charges.',
    },
    {
      q: 'What happens to my workout programs if I cancel or downgrade?',
      a: 'All programs you created or cloned remain safely saved in your account. You will never lose your workout routines, exercise logs, or personal records. If you have more than 3 programs on the Free tier, you can continue viewing and using your existing library, and simply archive or delete to add new ones.',
    },
    {
      q: 'How does the 1-Ad = 1-Spark model work on the Free tier?',
      a: 'Free users receive 5 complimentary sparks every day. If you need more, you can watch a quick 15-30s rewarded video ad to receive +1 permanent banked spark. There is a 60-second cooldown between videos. Pro subscribers bypass all ads and cooldowns completely.',
    },
    {
      q: 'How does the Lifetime Pass work?',
      a: 'The Lifetime Pass is a single, one-time payment of $59.99. You will never be billed again. You get immediate, permanent access to all current Pro features and all future updates and additions across Android and Web.',
    },
    {
      q: 'Can I upgrade from Monthly to Annual or Lifetime later?',
      a: 'Yes! You can upgrade anytime. Any remaining unused time on your monthly plan is automatically credited toward your upgrade.',
    },
  ];

  async ngOnInit() {
    await this.checkCurrentTier();
  }

  async checkCurrentTier() {
    const user = this.authService.user;
    if (!user) {
      this.userTier.set('free');
      return;
    }

    try {
      const { data } = await this.supabase
        .from('profiles')
        .select('subscription_tier')
        .eq('id', user.id)
        .maybeSingle();

      if (data && (data as any).subscription_tier) {
        this.userTier.set((data as any).subscription_tier);
      }
    } catch {
      this.userTier.set('free');
    }
  }

  toggleFaq(index: number) {
    if (this.expandedFaq() === index) {
      this.expandedFaq.set(null);
    } else {
      this.expandedFaq.set(index);
    }
  }

  async selectPlan(plan: PricingPlan) {
    if (this.isProcessing() || this.userTier() === 'lifetime') return;
    if (!this.authService.session) {
      await this.toast.info('Please sign in or create an account to activate your subscription.');
      void this.router.navigate(['/auth/sign-in'], {
        queryParams: { returnUrl: '/pricing', plan: plan.id },
      });
      return;
    }

    this.isProcessing.set(true);
    try {
      await this.toast.success(
        `Selected ${plan.name} (${plan.priceDisplay}). Launching secure checkout...`
      );
    } finally {
      this.isProcessing.set(false);
    }
  }
}
