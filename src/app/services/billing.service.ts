import { Injectable, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { ModalController } from '@ionic/angular';
import { environment } from '../../environments/environment';
import { PaddleCheckoutModalComponent } from '../components/paddle-checkout-modal/paddle-checkout-modal.component';
import { DbSubscription } from '../models/database.types';
import { AiService } from './ai.service';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

export type BillingPlanKey = 'monthly' | 'annual' | 'lifetime';

export interface PaddleCheckoutSummary {
  currencyCode: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  itemName: string;
  quantity: number;
}

declare global {
  interface Window {
    Paddle?: {
      Environment?: { set?: (env: 'sandbox' | 'production') => void };
      Initialize?: (opts: {
        token: string;
        eventCallback?: (event: { name?: string; data?: any }) => void;
      }) => void;
      Checkout?: {
        open?: (opts: { transactionId: string; settings?: Record<string, unknown> }) => void;
      };
    };
  }
}

@Injectable({
  providedIn: 'root',
})
export class BillingService implements OnDestroy {
  private readonly supabase = inject(SupabaseService).supabase;
  private readonly authService = inject(AuthService);
  private readonly aiService = inject(AiService);
  private readonly modalCtrl = inject(ModalController);
  private readonly toast = inject(ToastService);

  readonly isNative = Capacitor.isNativePlatform();
  readonly platform = Capacitor.getPlatform();

  readonly subscription = signal<DbSubscription | null>(null);
  readonly effectiveTier = signal<'free' | 'pro' | 'lifetime'>('free');
  readonly loading = signal(false);
  readonly storePrices = signal<Partial<Record<BillingPlanKey, string>>>({});
  readonly busyAction = signal<
    'monthly' | 'annual' | 'lifetime' | 'portal' | 'cancel' | 'resume' | 'restore' | null
  >(null);

  readonly activeProvider = computed(() => {
    const sub = this.subscription();
    if (!sub) return null;
    if (sub.plan_key === 'lifetime' && sub.status === 'active') return sub.provider;
    if (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'past_due') {
      return sub.provider;
    }
    if (
      sub.status === 'canceled' &&
      sub.current_period_end &&
      new Date(sub.current_period_end).getTime() > Date.now()
    ) {
      return sub.provider;
    }
    return null;
  });

  readonly activePlanKey = computed<BillingPlanKey | 'free'>(() => {
    if (this.effectiveTier() === 'lifetime') return 'lifetime';
    const sub = this.subscription();
    if (this.effectiveTier() === 'pro' && sub) {
      return sub.plan_key;
    }
    return 'free';
  });

  private paddleScriptPromise: Promise<void> | null = null;
  private paddleInitializedEnv: string | null = null;
  private activeCheckoutModal: HTMLIonModalElement | null = null;
  private readonly checkoutSummary = signal<PaddleCheckoutSummary | null>(null);
  private readonly checkoutFrameReady = signal(false);
  private readonly checkoutMountFailed = signal(false);
  private rcSdkConfigured = false;
  private rcConfiguredForUser: string | null = null;
  private rcAuthChain: Promise<void> = Promise.resolve();
  private capListenerHandle: { remove: () => Promise<void> } | null = null;
  private readonly onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && this.authService.user) {
      void this.refreshSubscriptionState();
    }
  };

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (this.isNative) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive && this.authService.user) {
          void this.refreshSubscriptionState();
        }
      }).then((handle) => {
        this.capListenerHandle = handle;
      });
    }

    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        if (!uid) {
          this.subscription.set(null);
          this.effectiveTier.set('free');
          if (this.isNative) {
            void this.logOutRevenueCat();
          }
          return;
        }
        void this.refreshSubscriptionState();
        if (this.isNative) {
          void this.initRevenueCatForUser(uid);
        }
      });
    });
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    void this.capListenerHandle?.remove();
  }

  async refreshSubscriptionState(transactionId?: string): Promise<void> {
    const user = this.authService.user;
    if (!user) {
      this.subscription.set(null);
      this.effectiveTier.set('free');
      return;
    }

    this.loading.set(true);
    try {
      if (transactionId) {
        const { data, error } = await this.supabase.functions.invoke('paddle-checkout', {
          body: { action: 'refresh_entitlement', transactionId },
        });
        if (!error && data?.success) {
          this.applySyncedPayload(data.tier, data.subscription);
          await this.aiService.loadCredits(user.id);
          // Paddle webhooks can finish provisioning 1-2s after checkout.completed; re-sync if still free
          if (data.tier === 'free') {
            setTimeout(() => {
              if (this.authService.user?.id === user.id) {
                void this.refreshSubscriptionState();
              }
            }, 1800);
          }
          return;
        }
      }

      const { data, error } = await this.supabase.rpc('sync_my_subscription_state');
      if (!error && data) {
        this.applySyncedPayload((data as any).tier, (data as any).subscription);
      } else {
        const [{ data: prof }, { data: subRow }] = await Promise.all([
          this.supabase.from('profiles').select('subscription_tier').eq('id', user.id).maybeSingle(),
          this.supabase
            .from('subscriptions')
            .select('id, provider, plan_key, status, store, current_period_start, current_period_end, cancel_at_period_end, canceled_at, updated_at')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        this.applySyncedPayload(prof?.subscription_tier, subRow);
      }

      await this.aiService.loadCredits(user.id);
    } finally {
      this.loading.set(false);
    }
  }

  private applySyncedPayload(tierRaw: unknown, subRaw: unknown): void {
    const tier =
      tierRaw === 'lifetime' || tierRaw === 'pro' ? tierRaw : 'free';
    this.effectiveTier.set(tier);
    this.aiService.subscriptionTier.set(tier);
    this.subscription.set((subRaw as DbSubscription | null) ?? null);
  }

  async startPlanCheckout(planKey: BillingPlanKey): Promise<boolean> {
    const user = this.authService.user;
    if (!user) {
      await this.toast.info('Please sign in first to choose a plan.');
      return false;
    }

    if (this.effectiveTier() === 'lifetime') {
      await this.toast.info('You already own Lifetime Pro.');
      return false;
    }

    const owner = this.activeProvider();
    const canceledAtEnd = Boolean(this.subscription()?.cancel_at_period_end);
    if (this.isNative && owner === 'paddle') {
      if (!(planKey === 'lifetime' && canceledAtEnd)) {
        await this.toast.info(
          'Your Pro subscription is managed on the Web. Use Profile -> Account -> Manage Subscription on the web to switch plans.'
        );
        return false;
      }
    }
    if (!this.isNative && owner === 'revenuecat') {
      if (!(planKey === 'lifetime' && canceledAtEnd)) {
        await this.toast.info(
          'Your Pro subscription is managed via Google Play. Please manage or cancel it in Google Play first.'
        );
        return false;
      }
    }

    this.busyAction.set(planKey);
    try {
      if (this.isNative) {
        return await this.purchaseWithRevenueCat(planKey, user.id);
      }
      return await this.checkoutWithPaddle(planKey);
    } finally {
      this.busyAction.set(null);
    }
  }

  private async checkoutWithPaddle(planKey: BillingPlanKey): Promise<boolean> {
    const { data, error } = await this.supabase.functions.invoke('paddle-checkout', {
      body: { action: 'create_checkout', planKey },
    });

    const errPayload = await this.extractErrorPayload(error, data);
    if (errPayload) {
      if (
        errPayload.error === 'ALREADY_ON_PLAN' ||
        errPayload.error === 'ALREADY_LIFETIME' ||
        errPayload.error === 'MANAGED_BY_MOBILE_STORE'
      ) {
        void this.refreshSubscriptionState();
      }
      await this.toast.error(errPayload.message || 'Could not start checkout.');
      return false;
    }
    if (error) {
      await this.toast.error(error.message || 'Could not start checkout.');
      return false;
    }

    if (data?.mode === 'switched') {
      await this.refreshSubscriptionState();
      await this.toast.success(`Plan updated to ${planKey === 'annual' ? 'Annual Pro' : 'Monthly Pro'}!`);
      return true;
    }

    const transactionId = typeof data?.transactionId === 'string' ? data.transactionId : '';
    const checkoutUrl = typeof data?.checkoutUrl === 'string' ? data.checkoutUrl : '';
    const paddleEnv = (data?.environment === 'production' ? 'production' : 'sandbox') as 'sandbox' | 'production';
    const clientToken = environment.billing?.paddleClientToken?.trim() || '';

    if (transactionId && clientToken) {
      try {
        await this.ensurePaddleInitialized(paddleEnv, clientToken);
        if (window.Paddle?.Checkout?.open) {
          await this.openInlineCheckoutModal(transactionId, planKey, checkoutUrl);
          return true;
        }
      } catch (err) {
        console.warn('Paddle inline checkout failed, falling back to hosted checkout URL:', err);
      }
    }

    if (checkoutUrl) {
      window.open(checkoutUrl, '_blank', 'noopener');
      await this.toast.info('Complete checkout in the opened tab - your account updates automatically.');
      return true;
    }

    await this.toast.error(
      'Paddle checkout could not open yet. Verify PADDLE_CLIENT_TOKEN and Paddle Price IDs are configured.'
    );
    return false;
  }

  private async openInlineCheckoutModal(
    transactionId: string,
    planKey: BillingPlanKey,
    fallbackCheckoutUrl: string
  ): Promise<void> {
    if (this.activeCheckoutModal) {
      await this.activeCheckoutModal.dismiss().catch(() => {});
      this.activeCheckoutModal = null;
    }

    this.checkoutSummary.set(null);
    this.checkoutFrameReady.set(false);
    this.checkoutMountFailed.set(false);

    const modal = await this.modalCtrl.create({
      component: PaddleCheckoutModalComponent,
      cssClass: 'paddle-checkout-modal',
      componentProps: {
        transactionId,
        planKey,
        summarySignal: this.checkoutSummary,
        frameReady: this.checkoutFrameReady,
        mountFailed: this.checkoutMountFailed,
        fallbackCheckoutUrl,
        mountFrame: async (frameTarget: string) => {
          window.Paddle?.Checkout?.open?.({
            transactionId,
            settings: {
              displayMode: 'inline',
              variant: 'multi-page',
              frameTarget,
              frameInitialHeight: 450,
              frameStyle: 'width: 100%; min-width: 280px; background-color: transparent; border: none;',
              theme: 'dark',
              locale: 'en',
            },
          });
        },
      },
    });

    this.activeCheckoutModal = modal;
    void modal.onDidDismiss().then(() => {
      if (this.activeCheckoutModal === modal) {
        this.activeCheckoutModal = null;
      }
      this.checkoutSummary.set(null);
      this.checkoutFrameReady.set(false);
      this.checkoutMountFailed.set(false);
    });

    await modal.present();
  }

  private parsePaddleEventAmount(raw: unknown, currencyCode: string): number {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw;
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return 0;
      const numeric = Number(trimmed);
      if (!Number.isFinite(numeric)) return 0;
      if (/^\d+$/.test(trimmed)) {
        const zeroDecimal = ['JPY', 'KRW', 'VND', 'CLP', 'HUF'].includes(currencyCode.toUpperCase());
        return zeroDecimal ? numeric : numeric / 100;
      }
      return numeric;
    }
    return 0;
  }

  private updateCheckoutSummaryFromEvent(eventData: any): void {
    const totals = eventData?.totals || eventData?.details?.totals;
    if (!totals) return;

    const currencyCode = String(eventData?.currency_code || 'USD').toUpperCase();
    const firstItem = Array.isArray(eventData?.items) ? eventData.items[0] : null;
    const itemName = String(firstItem?.product?.name || '');
    const quantity = Number(firstItem?.quantity || 1) || 1;

    this.checkoutSummary.set({
      currencyCode,
      subtotal: this.parsePaddleEventAmount(totals.subtotal, currencyCode),
      tax: this.parsePaddleEventAmount(totals.tax, currencyCode),
      discount: this.parsePaddleEventAmount(totals.discount, currencyCode),
      total: this.parsePaddleEventAmount(totals.total, currencyCode),
      itemName,
      quantity,
    });
  }

  private async ensurePaddleInitialized(env: 'sandbox' | 'production', clientToken: string): Promise<void> {
    if (!this.paddleScriptPromise) {
      this.paddleScriptPromise = new Promise<void>((resolve, reject) => {
        if (window.Paddle?.Initialize) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Paddle.js'));
        document.head.appendChild(script);
      });
    }

    await this.paddleScriptPromise;
    if (this.paddleInitializedEnv !== `${env}:${clientToken}`) {
      if (env === 'sandbox') {
        window.Paddle?.Environment?.set?.('sandbox');
      }
      window.Paddle?.Initialize?.({
        token: clientToken,
        eventCallback: (event) => {
          if (event?.name === 'checkout.loaded' || event?.name === 'checkout.updated') {
            this.checkoutFrameReady.set(true);
            this.updateCheckoutSummaryFromEvent(event.data);
          } else if (event?.name === 'checkout.completed') {
            const modalToClose = this.activeCheckoutModal;
            this.activeCheckoutModal = null;
            if (modalToClose) {
              void modalToClose.dismiss(null, 'completed');
            }
            const txnId = event?.data?.transaction_id;
            void this.refreshSubscriptionState(typeof txnId === 'string' ? txnId : undefined).then(() => {
              void this.toast.success('Welcome to LiftTrove Pro! All Pro features are now unlocked.');
            });
          } else if (event?.name === 'checkout.error') {
            this.checkoutFrameReady.set(true);
            this.checkoutMountFailed.set(true);
            const detail = event?.data?.detail || event?.data?.error?.detail;
            if (typeof detail === 'string' && detail.trim()) {
              void this.toast.error(detail.trim());
            }
          } else if (event?.name === 'checkout.closed') {
            const modalToClose = this.activeCheckoutModal;
            this.activeCheckoutModal = null;
            if (modalToClose) {
              void modalToClose.dismiss(null, 'closed');
            }
          }
        },
      });
      this.paddleInitializedEnv = `${env}:${clientToken}`;
    }
  }

  async openCustomerPortal(): Promise<void> {
    if (this.busyAction()) return;
    this.busyAction.set('portal');
    try {
      const { data, error } = await this.supabase.functions.invoke('paddle-checkout', {
        body: { action: 'create_portal_session' },
      });
      const errPayload = await this.extractErrorPayload(error, data);
      if (errPayload) {
        await this.toast.error(errPayload.message || 'Could not open billing portal.');
        return;
      }
      if (error || !data?.portalUrl) {
        await this.toast.error(error?.message || 'Billing portal is not available.');
        return;
      }
      window.open(data.portalUrl, '_blank', 'noopener');
    } finally {
      this.busyAction.set(null);
    }
  }

  async cancelPaddleSubscription(): Promise<boolean> {
    if (this.busyAction()) return false;
    this.busyAction.set('cancel');
    try {
      const { data, error } = await this.supabase.functions.invoke('paddle-checkout', {
        body: { action: 'cancel_subscription' },
      });
      const errPayload = await this.extractErrorPayload(error, data);
      if (errPayload) {
        await this.toast.error(errPayload.message || 'Failed to schedule cancellation.');
        return false;
      }
      if (error) {
        await this.toast.error(error.message || 'Failed to schedule cancellation.');
        return false;
      }
      await this.refreshSubscriptionState();
      await this.toast.success('Cancellation scheduled. You keep Pro access until the end of your current period.');
      return true;
    } finally {
      this.busyAction.set(null);
    }
  }

  async resumePaddleSubscription(): Promise<boolean> {
    if (this.busyAction()) return false;
    this.busyAction.set('resume');
    try {
      const { data, error } = await this.supabase.functions.invoke('paddle-checkout', {
        body: { action: 'resume_subscription' },
      });
      const errPayload = await this.extractErrorPayload(error, data);
      if (errPayload) {
        await this.toast.error(errPayload.message || 'Could not resume subscription.');
        return false;
      }
      if (error) {
        await this.toast.error(error.message || 'Could not resume subscription.');
        return false;
      }
      await this.refreshSubscriptionState();
      await this.toast.success('Auto-renewal resumed!');
      return true;
    } finally {
      this.busyAction.set(null);
    }
  }

  private getRevenueCatApiKey(): string {
    if (this.platform === 'ios') {
      return environment.billing?.revenueCatIosApiKey?.trim() || '';
    }
    return environment.billing?.revenueCatAndroidApiKey?.trim() || '';
  }

  private initRevenueCatForUser(userId: string): Promise<void> {
    const apiKey = this.getRevenueCatApiKey();
    if (!apiKey || this.rcConfiguredForUser === userId) {
      return this.rcAuthChain;
    }

    this.rcAuthChain = this.rcAuthChain.then(async () => {
      if (this.rcConfiguredForUser === userId) return;
      try {
        const { Purchases } = await import('@revenuecat/purchases-capacitor');
        if (!this.rcSdkConfigured) {
          await Purchases.configure({ apiKey, appUserID: userId });
          this.rcSdkConfigured = true;
        } else {
          await Purchases.logIn({ appUserID: userId });
        }
        this.rcConfiguredForUser = userId;
      } catch (err) {
        console.warn('RevenueCat configure skipped:', err);
      }
    });
    return this.rcAuthChain;
  }

  private logOutRevenueCat(): Promise<void> {
    if (!this.rcSdkConfigured && !this.rcConfiguredForUser) {
      return this.rcAuthChain;
    }
    this.rcAuthChain = this.rcAuthChain.then(async () => {
      if (!this.rcSdkConfigured || !this.rcConfiguredForUser) {
        this.rcConfiguredForUser = null;
        return;
      }
      try {
        const { Purchases } = await import('@revenuecat/purchases-capacitor');
        await Purchases.logOut();
      } catch {
        // Ignore if SDK already anonymous
      } finally {
        this.rcConfiguredForUser = null;
      }
    });
    return this.rcAuthChain;
  }

  async loadMobileStorePrices(): Promise<void> {
    if (!this.isNative) return;
    const apiKey = this.getRevenueCatApiKey();
    if (!apiKey) return;
    try {
      const uid = this.authService.user?.id;
      if (uid) {
        await this.initRevenueCatForUser(uid);
      } else if (!this.rcSdkConfigured) {
        this.rcAuthChain = this.rcAuthChain.then(async () => {
          if (this.rcSdkConfigured) return;
          const { Purchases } = await import('@revenuecat/purchases-capacitor');
          await Purchases.configure({ apiKey });
          this.rcSdkConfigured = true;
        });
        await this.rcAuthChain;
      }
      const { Purchases } = await import('@revenuecat/purchases-capacitor');
      const offerings = await Purchases.getOfferings();
      const available = offerings?.current?.availablePackages ?? [];
      const next: Partial<Record<BillingPlanKey, string>> = {};
      for (const key of ['monthly', 'annual', 'lifetime'] as BillingPlanKey[]) {
        const pkg = this.findPackageForPlan(available, key);
        const priceStr = String(pkg?.product?.priceString || '').trim();
        if (priceStr) {
          next[key] = priceStr;
        }
      }
      if (Object.keys(next).length > 0) {
        this.storePrices.set(next);
      }
    } catch {
      // Fall back to default catalog pricing copy if store catalog hasn't loaded yet
    }
  }

  private findPackageForPlan(available: any[], planKey: BillingPlanKey): any {
    return available.find((pkg: any) => {
      const id = String(pkg?.identifier || '').toLowerCase();
      const type = String(pkg?.packageType || '').toLowerCase();
      if (planKey === 'lifetime') return id.includes('lifetime') || type === 'lifetime';
      if (planKey === 'annual') return id.includes('annual') || id.includes('year') || type === 'annual';
      return id.includes('monthly') || id.includes('month') || type === 'monthly';
    });
  }

  private async purchaseWithRevenueCat(planKey: BillingPlanKey, userId: string): Promise<boolean> {
    const apiKey = this.getRevenueCatApiKey();
    if (!apiKey) {
      await this.toast.info(
        'Android in-app purchases will activate once your Google Play products are linked. Any Pro plan activated on Web unlocks automatically here.'
      );
      return false;
    }

    try {
      await this.initRevenueCatForUser(userId);
      const { Purchases, PRORATION_MODE } = await import('@revenuecat/purchases-capacitor');
      const offerings = await Purchases.getOfferings();
      const available = offerings?.current?.availablePackages ?? [];
      const targetPkg = this.findPackageForPlan(available, planKey);

      if (!targetPkg) {
        await this.toast.error('Requested mobile store package is not available right now.');
        return false;
      }

      const activeSub = this.subscription();
      let googleProductChangeInfo:
        | { oldProductIdentifier: string; prorationMode?: typeof PRORATION_MODE[keyof typeof PRORATION_MODE] }
        | undefined;

      if (
        this.platform === 'android' &&
        planKey !== 'lifetime' &&
        activeSub?.provider === 'revenuecat' &&
        (activeSub.plan_key === 'monthly' || activeSub.plan_key === 'annual') &&
        activeSub.plan_key !== planKey
      ) {
        const targetProductId = String(targetPkg?.product?.identifier || '');
        const customerRes = await Purchases.getCustomerInfo().catch(() => null);
        const activePlayId = customerRes?.customerInfo?.activeSubscriptions?.[0];
        const fallbackOldPkg = this.findPackageForPlan(available, activeSub.plan_key);
        const oldProductIdentifier = String(activePlayId || fallbackOldPkg?.product?.identifier || '').trim();
        if (oldProductIdentifier && oldProductIdentifier !== targetProductId) {
          googleProductChangeInfo = {
            oldProductIdentifier,
            prorationMode:
              planKey === 'annual'
                ? PRORATION_MODE.IMMEDIATE_WITH_TIME_PRORATION
                : PRORATION_MODE.DEFERRED,
          };
        }
      }

      await Purchases.purchasePackage({
        aPackage: targetPkg,
        ...(googleProductChangeInfo ? { googleProductChangeInfo } : {}),
      });
      await this.refreshSubscriptionState();
      this.scheduleWebhookFollowUpSync(userId, planKey);
      await this.toast.success('Purchase complete! Welcome to LiftTrove Pro.');
      return true;
    } catch (err: any) {
      if (err?.userCancelled) return false;
      await this.toast.error(err?.message || 'Mobile purchase could not be completed.');
      return false;
    }
  }

  async openGooglePlayManagement(): Promise<void> {
    let targetUrl = 'https://play.google.com/store/account/subscriptions';
    if (this.isNative && this.getRevenueCatApiKey() && this.authService.user?.id) {
      try {
        await this.initRevenueCatForUser(this.authService.user.id);
        const { Purchases } = await import('@revenuecat/purchases-capacitor');
        const res = await Purchases.getCustomerInfo();
        const mgmt = res?.customerInfo?.managementURL;
        if (mgmt && /^https?:\/\//i.test(mgmt)) {
          targetUrl = mgmt;
        }
      } catch {
        // Fall back to standard Google Play subscriptions URL
      }
    }

    if (this.isNative) {
      await Browser.open({ url: targetUrl });
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  }

  private scheduleWebhookFollowUpSync(userId: string, expectedPlan?: BillingPlanKey): void {
    // RevenueCat webhooks can take 1-2s to update Supabase after client purchase/restore resolves
    for (const delayMs of [1600, 3800]) {
      setTimeout(() => {
        if (this.authService.user?.id !== userId) return;
        const stillNeedsSync = expectedPlan
          ? this.activePlanKey() !== expectedPlan
          : this.effectiveTier() === 'free';
        if (stillNeedsSync) {
          void this.refreshSubscriptionState();
        }
      }, delayMs);
    }
  }

  async restoreMobilePurchases(): Promise<void> {
    const user = this.authService.user;
    if (!user || !this.isNative) {
      await this.refreshSubscriptionState();
      return;
    }
    const apiKey = this.getRevenueCatApiKey();
    if (!apiKey) {
      await this.refreshSubscriptionState();
      await this.toast.info('Subscription status synced from your LiftTrove account.');
      return;
    }

    this.busyAction.set('restore');
    try {
      await this.initRevenueCatForUser(user.id);
      const { Purchases } = await import('@revenuecat/purchases-capacitor');
      await Purchases.restorePurchases();
      await this.refreshSubscriptionState();
      this.scheduleWebhookFollowUpSync(user.id);
      await this.toast.success('Purchases restored and synced.');
    } catch (err: any) {
      await this.toast.error(err?.message || 'Could not restore purchases.');
    } finally {
      this.busyAction.set(null);
    }
  }

  private async extractErrorPayload(error: any, data: any): Promise<any> {
    if (data && typeof data === 'object' && data.error) return data;
    const ctx = error?.context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        return await ctx.json();
      } catch {
        return null;
      }
    }
    return null;
  }
}
