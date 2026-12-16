import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  Input,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { IonicModule, ModalController } from '@ionic/angular';
import type { BillingPlanKey, PaddleCheckoutSummary } from '../../services/billing.service';

interface PlanFallbackMeta {
  name: string;
  price: number;
  periodLabel: string;
  recurringNote: string;
}

const PLAN_FALLBACKS: Record<BillingPlanKey, PlanFallbackMeta> = {
  monthly: {
    name: 'Monthly Pro',
    price: 4.99,
    periodLabel: '/month',
    recurringNote: 'Billed monthly • Cancel anytime',
  },
  annual: {
    name: 'Annual Pro',
    price: 29.99,
    periodLabel: '/year',
    recurringNote: 'Billed annually • Cancel anytime',
  },
  lifetime: {
    name: 'Lifetime Pro',
    price: 59.99,
    periodLabel: 'one-time',
    recurringNote: 'Single one-time payment • Never billed again',
  },
};

@Component({
  selector: 'app-paddle-checkout-modal',
  templateUrl: './paddle-checkout-modal.component.html',
  styleUrls: ['./paddle-checkout-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaddleCheckoutModalComponent implements AfterViewInit, OnDestroy {
  private readonly modalCtrl = inject(ModalController);

  @Input({ required: true }) transactionId!: string;
  @Input({ required: true }) planKey!: BillingPlanKey;
  @Input() summarySignal = signal<PaddleCheckoutSummary | null>(null);
  @Input() frameReady = signal(false);
  @Input() mountFailed = signal(false);
  @Input() mountFrame!: (frameSelector: string) => Promise<void>;
  @Input() fallbackCheckoutUrl = '';

  readonly frameClassName = `paddle-inline-frame-${Math.random().toString(36).slice(2, 9)}`;

  private mountTimer: ReturnType<typeof setTimeout> | null = null;
  private readyFallbackTimer: ReturnType<typeof setTimeout> | null = null;

  readonly fallbackMeta = computed(() => PLAN_FALLBACKS[this.planKey] ?? PLAN_FALLBACKS.monthly);

  readonly displaySummary = computed(() => {
    const live = this.summarySignal();
    const meta = this.fallbackMeta();
    const currency = live?.currencyCode || 'USD';

    const total = live ? live.total : meta.price;
    const subtotal = live ? live.subtotal : meta.price;
    const tax = live ? live.tax : 0;
    const discount = live ? live.discount : 0;

    return {
      planName: live?.itemName || meta.name,
      quantity: live?.quantity || 1,
      periodLabel: meta.periodLabel,
      recurringNote: meta.recurringNote,
      totalFormatted: this.formatMoney(total, currency),
      subtotalFormatted: this.formatMoney(subtotal, currency),
      taxFormatted: this.formatMoney(tax, currency),
      discountFormatted: this.formatMoney(discount, currency),
      hasDiscount: discount > 0,
      hasLiveTotals: live !== null,
      currency,
    };
  });

  ngAfterViewInit(): void {
    // Allow Ionic modal content to finish attaching to the DOM before Paddle injects the iframe
    this.mountTimer = setTimeout(() => {
      void this.initializeInlineFrame();
    }, 50);

    // Ensure loader state cannot hang even if Paddle suppresses checkout.loaded
    this.readyFallbackTimer = setTimeout(() => {
      this.frameReady.set(true);
    }, 2500);
  }

  ngOnDestroy(): void {
    if (this.mountTimer) clearTimeout(this.mountTimer);
    if (this.readyFallbackTimer) clearTimeout(this.readyFallbackTimer);
  }

  private async initializeInlineFrame(): Promise<void> {
    try {
      await this.mountFrame(this.frameClassName);
    } catch (err) {
      console.warn('Inline Paddle checkout failed to mount:', err);
      this.mountFailed.set(true);
      this.frameReady.set(true);
    }
  }

  markFrameReady(): void {
    this.frameReady.set(true);
  }

  openHostedFallback(): void {
    if (this.fallbackCheckoutUrl) {
      window.open(this.fallbackCheckoutUrl, '_blank', 'noopener');
    }
    void this.dismiss();
  }

  dismiss(): void {
    void this.modalCtrl.dismiss(null, 'cancel');
  }

  private formatMoney(amount: number, currency: string): string {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `$${amount.toFixed(2)}`;
    }
  }
}
