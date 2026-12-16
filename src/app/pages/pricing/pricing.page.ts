import { Component, OnInit, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { BillingPlanKey, BillingService } from '../../services/billing.service';
import { ToastService } from '../../services/toast.service';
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
  readonly billingService = inject(BillingService);
  private alertCtrl = inject(AlertController);
  private toast = inject(ToastService);

  expandedFaq: number | null = null;
  readonly userTier = this.billingService.effectiveTier;
  readonly subscription = this.billingService.subscription;
  readonly activeProvider = this.billingService.activeProvider;
  readonly activePlanKey = this.billingService.activePlanKey;
  readonly isProcessing = computed(() => this.billingService.busyAction() !== null);

  readonly renewalDateLabel = computed(() => {
    const end = this.subscription()?.current_period_end;
    if (!end) return '';
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(end));
    } catch {
      return end.slice(0, 10);
    }
  });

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
      id: 'annual',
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
      name: 'Lifetime Pro',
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
      q: 'How does Lifetime Pro work?',
      a: 'Lifetime Pro is a single, one-time payment of $59.99. You will never be billed again. You get immediate, permanent access to all current Pro features and all future updates and additions across Android and Web.',
    },
    {
      q: 'Can I upgrade from Monthly to Annual or Lifetime later?',
      a: 'Yes! You can upgrade anytime. Any remaining unused time on your monthly plan is automatically credited toward your upgrade.',
    },
  ];

  async ngOnInit() {
    await Promise.all([
      this.billingService.refreshSubscriptionState(),
      this.billingService.loadMobileStorePrices(),
    ]);
  }

  async ionViewWillEnter() {
    await Promise.all([
      this.billingService.refreshSubscriptionState(),
      this.billingService.loadMobileStorePrices(),
    ]);
  }

  storePrice(planKey: PricingPlan['id']): string | null {
    return this.billingService.storePrices()[planKey as BillingPlanKey] ?? null;
  }

  toggleFaq(index: number) {
    this.expandedFaq = this.expandedFaq === index ? null : index;
  }

  isCrossPlatformLocked(planKey?: BillingPlanKey): boolean {
    const owner = this.activeProvider();
    if (!owner) return false;
    const isCrossPlatform =
      (!this.billingService.isNative && owner === 'revenuecat') ||
      (this.billingService.isNative && owner === 'paddle');
    if (!isCrossPlatform) return false;
    if (planKey === 'lifetime' && this.subscription()?.cancel_at_period_end) {
      return false;
    }
    return true;
  }

  isPlanDisabled(planKey: BillingPlanKey): boolean {
    if (this.isProcessing() || this.userTier() === 'lifetime') return true;
    if (this.isCrossPlatformLocked(planKey)) return true;
    const sub = this.subscription();
    if (this.activePlanKey() === planKey && !sub?.cancel_at_period_end) return true;
    return false;
  }

  planCtaText(plan: PricingPlan): string {
    const planKey = plan.id as BillingPlanKey;
    if (this.userTier() === 'lifetime') {
      return planKey === 'lifetime' ? 'Current Plan (Active)' : 'Included in Lifetime';
    }
    if (this.isCrossPlatformLocked(planKey)) {
      return this.activeProvider() === 'revenuecat' ? 'Managed on Google Play' : 'Managed on Web';
    }
    const currentKey = this.activePlanKey();
    const sub = this.subscription();
    if (currentKey === planKey) {
      return sub?.cancel_at_period_end ? 'Resume Plan' : 'Current Plan (Active)';
    }
    if (currentKey === 'monthly' && planKey === 'annual') {
      return 'Switch to Annual Pro';
    }
    if (currentKey === 'annual' && planKey === 'monthly') {
      return 'Switch to Monthly Pro';
    }
    return plan.ctaText;
  }

  async selectPlan(plan: PricingPlan) {
    const planKey = plan.id as BillingPlanKey;
    if (this.isPlanDisabled(planKey)) return;

    if (!this.authService.session) {
      await this.toast.info('Please sign in or create an account to activate your subscription.');
      void this.router.navigate(['/auth/sign-in'], {
        queryParams: { returnUrl: '/pricing', plan: plan.id },
      });
      return;
    }

    const sub = this.subscription();
    if (this.activePlanKey() === planKey && sub?.cancel_at_period_end) {
      if (sub.provider === 'paddle') {
        await this.billingService.resumePaddleSubscription();
        return;
      }
      if (sub.provider === 'revenuecat') {
        await this.billingService.openGooglePlayManagement();
        return;
      }
    }

    const currentKey = this.activePlanKey();
    if (this.userTier() === 'pro' && (sub?.provider === 'paddle' || sub?.provider === 'revenuecat')) {
      if (sub.provider === 'paddle' && sub.status === 'past_due' && planKey !== 'lifetime') {
        await this.toast.error('Your current payment is past due. Opening Billing Portal to update your card.');
        await this.billingService.openCustomerPortal();
        return;
      }

      if (
        (currentKey === 'monthly' && planKey === 'annual') ||
        (currentKey === 'annual' && planKey === 'monthly') ||
        planKey === 'lifetime'
      ) {
        const confirmed = await this.confirmPlanTransition(currentKey, planKey, sub.provider);
        if (!confirmed) return;
      }
    }

    await this.billingService.startPlanCheckout(planKey);
  }

  private async confirmPlanTransition(
    currentKey: BillingPlanKey | 'free',
    targetKey: BillingPlanKey,
    provider: 'paddle' | 'revenuecat'
  ): Promise<boolean> {
    let header = 'Confirm Plan Change';
    let message = '';
    let confirmText = 'Confirm Switch';

    if (currentKey === 'monthly' && targetKey === 'annual') {
      header = 'Switch to Annual Pro?';
      message =
        provider === 'revenuecat'
          ? 'You will upgrade to Annual Pro ($29.99/year) via Google Play. Google Play automatically prorates your unused monthly time.'
          : 'You will upgrade to Annual Pro ($29.99/year). Any unused time from your current Monthly cycle is automatically credited toward the prorated balance.';
    } else if (currentKey === 'annual' && targetKey === 'monthly') {
      header = 'Switch to Monthly Pro?';
      message =
        provider === 'revenuecat'
          ? 'Your plan will switch to Monthly Pro ($4.99/month) at the end of your current annual billing cycle on Google Play.'
          : 'Your plan will switch to Monthly Pro ($4.99/month). Any unused value from your Annual plan is automatically added as credit toward your upcoming monthly renewals.';
    } else if (targetKey === 'lifetime') {
      header = 'Upgrade to Lifetime Pro?';
      message =
        provider === 'revenuecat'
          ? 'Lifetime Pro is a one-time $59.99 purchase. Buying a one-time product on Google Play does not automatically cancel an active recurring Monthly or Annual subscription — remember to cancel your recurring plan in Google Play afterwards.'
          : 'Lifetime Pro is a one-time $59.99 payment. Your recurring Monthly or Annual renewal is canceled automatically right after payment (unused recurring time is not refunded).';
      confirmText = 'Continue to Checkout';
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (val: boolean) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      void this.alertCtrl
        .create({
          header,
          message,
          cssClass: 'custom-alert',
          buttons: [
            {
              text: 'Cancel',
              role: 'cancel',
              handler: () => done(false),
            },
            {
              text: confirmText,
              handler: () => done(true),
            },
          ],
        })
        .then((alert) => {
          void alert.onDidDismiss().then(() => done(false));
          void alert.present();
        });
    });
  }
}
