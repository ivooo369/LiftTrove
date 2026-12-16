import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { AdMob, RewardAdPluginEvents, type AdMobRewardItem } from '@capacitor-community/admob';
import { AlertController, ModalController } from '@ionic/angular';
import { environment } from '../../environments/environment';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { AchievementsService } from './achievements.service';
import type { AiProgramCritique, AiPolishedMetadata, AiExerciseSwapRecommendation, AiParsedPrompt, AiImportedExercise, AiImportedDay, AiImportedRoutine } from '../models/interfaces';
export type { AiProgramCritique, AiPolishedMetadata, AiExerciseSwapRecommendation, AiParsedPrompt, AiImportedExercise, AiImportedDay, AiImportedRoutine } from '../models/interfaces';


@Injectable({
  providedIn: 'root',
})
export class AiService {
  private supabase = inject(SupabaseService).supabase;
  private authService = inject(AuthService);
  private toast = inject(ToastService);
  private achievementsService = inject(AchievementsService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private router = inject(Router);

  readonly loading = signal<boolean>(false);
  readonly creditsRemaining = signal<number>(5);
  readonly resetAt = signal<string | null>(null);
  readonly subscriptionTier = signal<string | null>(null);
  readonly adCooldownUntil = signal<string | null>(null);
  readonly adCooldownSecondsLeft = signal<number>(0);
  readonly watchingRewardedAd = signal<boolean>(false);
  readonly lastInvokeError = signal<string | null>(null);
  readonly totalCredits = 5;
  readonly isProMember = computed(
    () => this.subscriptionTier() === 'pro' || this.subscriptionTier() === 'lifetime'
  );
  readonly canWatchRewardedAd = computed(() => {
    if (this.isProMember()) return false;
    if (Capacitor.isNativePlatform()) {
      return Boolean(environment.admob?.androidRewardedAdId);
    }
    return Boolean(environment.admob?.webAdSenseClient);
  });

  private lastUserId: string | null = null;
  private admobInitialized = false;
  private webAdsScriptPromise: Promise<boolean> | null = null;
  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        if (uid !== this.lastUserId) {
          this.lastUserId = uid;
          this.creditsRemaining.set(this.totalCredits);
          this.resetAt.set(null);
          this.subscriptionTier.set(null);
          this.setAdCooldownUntil(null);
          if (uid) {
            void this.loadCredits(uid);
          }
        }
      });
    });
  }

  private setAdCooldownUntil(iso: string | null): void {
    this.adCooldownUntil.set(iso);
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }

    const computeRemaining = (): number => {
      if (!iso) return 0;
      const ms = new Date(iso).getTime() - Date.now();
      return ms > 0 ? Math.ceil(ms / 1000) : 0;
    };

    const initial = computeRemaining();
    this.adCooldownSecondsLeft.set(initial);
    if (initial <= 0) {
      return;
    }

    this.cooldownTimer = setInterval(() => {
      const rem = computeRemaining();
      this.adCooldownSecondsLeft.set(rem);
      if (rem <= 0 && this.cooldownTimer) {
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
    }, 1000);
  }

  private recordSuccessfulAiResponse(data: any, markAiAchievement = true): void {
    if (typeof data?.creditsRemaining === 'number') {
      this.creditsRemaining.set(data.creditsRemaining);
    }
    if (data?.resetAt) {
      this.resetAt.set(data.resetAt);
    }
    if (typeof data?.subscriptionTier === 'string') {
      this.subscriptionTier.set(data.subscriptionTier);
    } else if (typeof data?.isPro === 'boolean') {
      if (data.isPro) {
        if (this.subscriptionTier() !== 'lifetime') {
          this.subscriptionTier.set('pro');
        }
      } else {
        this.subscriptionTier.set('free');
      }
    }
    if (markAiAchievement) {
      this.achievementsService.markAiFeatureUsed();
    }
  }

  private formatCountdownSeconds(seconds: number): string {
    const s = Math.max(1, Math.round(seconds));
    if (s < 60) return `${s}s`;
    if (s < 3600) {
      const mins = Math.floor(s / 60);
      const rem = s % 60;
      return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
    }
    const hrs = Math.floor(s / 3600);
    const mins = Math.ceil((s % 3600) / 60);
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }

  private async extractInvokeErrorPayload(error: any, data: any): Promise<any> {
    if (data && typeof data === 'object' && data.error) {
      return data;
    }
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

  private async invokeAiCoach<T>(
    body: Record<string, unknown>,
    fallbackError: string,
    allowCachedCritique = false
  ): Promise<T | null> {
    this.loading.set(true);
    this.lastInvokeError.set(null);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', { body });
      const errPayload = await this.extractInvokeErrorPayload(error, data);

      if (errPayload?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (errPayload.resetAt) this.resetAt.set(errPayload.resetAt);
        const msg =
          errPayload.message || `You have reached your daily AI limit (${this.totalCredits}/day).`;
        this.lastInvokeError.set(msg);
        const earned = await this.promptSparkRecovery('this AI action');
        if (earned) {
          return this.invokeAiCoach<T>(body, fallbackError, allowCachedCritique);
        }
        return null;
      }

      if (errPayload?.error === 'RATE_LIMITED') {
        const countdown =
          typeof errPayload.retryAfterSeconds === 'number'
            ? this.formatCountdownSeconds(errPayload.retryAfterSeconds)
            : '';
        const msg =
          errPayload.message ||
          (countdown
            ? `Fair-use rate limit reached. Try again in ${countdown}.`
            : 'Rate limit reached. Please try again shortly.');
        this.lastInvokeError.set(msg);
        await this.toast.error(msg);
        return null;
      }

      if (error) {
        throw new Error(errPayload?.error || errPayload?.message || error.message || fallbackError);
      }

      if (allowCachedCritique && data?.cached) {
        return data.critique as T;
      }

      if (data?.success && data?.data) {
        this.recordSuccessfulAiResponse(data);
        return data.data as T;
      }

      throw new Error(data?.error || fallbackError);
    } catch (err: unknown) {
      void this.loadCredits();
      const msg = err instanceof Error ? err.message : fallbackError;
      this.lastInvokeError.set(msg);
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Check whether the user can spend a Spark without deducting it upfront.
   * Falls back to reserve_ai_quota if check_ai_quota is not yet migrated.
   */
  async preflightSpark(action: string, userId?: string): Promise<{ allowed: boolean; usedLegacyReserve: boolean }> {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await this.supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid) {
      await this.toast.error('Please sign in to use Sparks.');
      return { allowed: false, usedLegacyReserve: false };
    }

    this.loading.set(true);
    try {
      let usedLegacyReserve = false;
      let { data, error } = await this.supabase.rpc('check_ai_quota', {
        p_user_uuid: uid,
        p_action: action,
      });

      if (error && /check_ai_quota|could not find|does not exist/i.test(error.message || '')) {
        usedLegacyReserve = true;
        const legacyRes = await this.supabase.rpc('reserve_ai_quota', {
          p_user_uuid: uid,
          p_action: action,
        });
        data = legacyRes.data;
        error = legacyRes.error;
      }

      if (error) {
        await this.toast.error(error.message || 'Failed to verify Sparks balance. Please try again.');
        return { allowed: false, usedLegacyReserve: false };
      }

      if (!data?.allowed) {
        if (data?.error === 'OUT_OF_CREDITS') {
          this.creditsRemaining.set(0);
          if (data.reset_at) this.resetAt.set(data.reset_at);
          const earned = await this.promptSparkRecovery('this tool');
          if (earned) {
            return this.preflightSpark(action, uid);
          }
          return { allowed: false, usedLegacyReserve: false };
        }

        if (data?.error === 'RATE_LIMITED') {
          const countdown =
            typeof data.retry_after_seconds === 'number'
              ? this.formatCountdownSeconds(data.retry_after_seconds)
              : '';
          await this.toast.error(
            countdown
              ? `Fair-use rate limit reached. Try again in ${countdown}.`
              : 'Rate limit reached. Please try again shortly.'
          );
          return { allowed: false, usedLegacyReserve: false };
        }

        await this.toast.error(data?.error || 'Could not verify Sparks balance. Please try again.');
        return { allowed: false, usedLegacyReserve: false };
      }

      if (usedLegacyReserve) {
        this.recordSuccessfulAiResponse({
          creditsRemaining: data.credits_remaining,
          resetAt: data.reset_at,
          isPro: data.is_pro,
          subscriptionTier: data.subscription_tier,
        });
      }
      return { allowed: true, usedLegacyReserve };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to verify Sparks balance.';
      await this.toast.error(msg);
      return { allowed: false, usedLegacyReserve: false };
    } finally {
      this.loading.set(false);
    }
  }

  /** Commit 1 Spark deduction only after generation succeeds. */
  async commitSpark(userId?: string): Promise<void> {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await this.supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid) return;

    const { data, error } = await this.supabase.rpc('commit_ai_credit', {
      p_user_uuid: uid,
    });
    if (!error && data) {
      this.recordSuccessfulAiResponse({
        creditsRemaining: data.credits_remaining,
        resetAt: data.reset_at,
        isPro: data.is_pro,
        subscriptionTier: data.subscription_tier,
      });
    } else {
      void this.loadCredits(uid);
    }
  }

  /**
   * Atomically reserve/consume 1 Spark for client-side generator actions (free tier)
   * using the server-side reserve_ai_quota RPC. Pro users pass with 0 Sparks deducted.
   */
  async consumeSpark(action: string, userId?: string): Promise<boolean> {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await this.supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid) {
      await this.toast.error('Please sign in to use Sparks.');
      return false;
    }

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.rpc('reserve_ai_quota', {
        p_user_uuid: uid,
        p_action: action,
      });

      if (error) {
        await this.toast.error(error.message || 'Failed to verify Sparks balance. Please try again.');
        return false;
      }

      if (!data?.allowed) {
        if (data?.error === 'OUT_OF_CREDITS') {
          this.creditsRemaining.set(0);
          if (data.reset_at) this.resetAt.set(data.reset_at);
          const earned = await this.promptSparkRecovery(
            action === 'export_pdf'
              ? 'PDF export'
              : action === 'export_csv'
                ? 'CSV export'
                : 'this action'
          );
          if (earned) {
            return this.consumeSpark(action, uid);
          }
          return false;
        }

        if (data?.error === 'RATE_LIMITED') {
          const countdown =
            typeof data.retry_after_seconds === 'number'
              ? this.formatCountdownSeconds(data.retry_after_seconds)
              : '';
          await this.toast.error(
            countdown
              ? `Fair-use rate limit reached. Try again in ${countdown}.`
              : 'Rate limit reached. Please try again shortly.'
          );
          return false;
        }

        await this.toast.error(data?.error || 'Could not consume a Spark. Please try again.');
        return false;
      }

      this.recordSuccessfulAiResponse(
        {
          creditsRemaining: data.credits_remaining,
          resetAt: data.reset_at,
          isPro: data.is_pro,
        },
        !action.startsWith('export_')
      );
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to verify Sparks balance.';
      await this.toast.error(msg);
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Load the user's current daily Sparks balance & next refill timestamp from profiles.
   * Mirrors the server-side 24h rolling refill logic in consume_ai_credit().
   */
  async loadCredits(userId?: string): Promise<void> {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await this.supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid) {
      this.creditsRemaining.set(this.totalCredits);
      this.resetAt.set(null);
      this.subscriptionTier.set(null);
      return;
    }

    let { data, error } = await this.supabase
      .from('profiles')
      .select('ai_credits_remaining, ai_credits_reset_at, subscription_tier, ad_cooldown_until')
      .eq('id', uid)
      .single();

    if (error && /subscription_tier|ad_cooldown_until/i.test(error.message || '')) {
      const fallback = await this.supabase
        .from('profiles')
        .select('ai_credits_remaining, ai_credits_reset_at')
        .eq('id', uid)
        .single();
      data = fallback.data as any;
      error = fallback.error;
    }

    if (error || !data) return;

    this.subscriptionTier.set(((data as any).subscription_tier as string | null) ?? null);
    this.setAdCooldownUntil(((data as any).ad_cooldown_until as string | null) ?? null);

    const resetIso = (data as any).ai_credits_reset_at as string | null;
    let remaining = typeof (data as any).ai_credits_remaining === 'number'
      ? (data as any).ai_credits_remaining
      : this.totalCredits;

    if (remaining < this.totalCredits && resetIso && Date.now() >= new Date(resetIso).getTime()) {
      const elapsedDays = Math.floor((Date.now() - new Date(resetIso).getTime()) / (24 * 60 * 60 * 1000)) + 1;
      remaining = Math.min(this.totalCredits, remaining + elapsedDays);
    }

    this.creditsRemaining.set(remaining);
    this.resetAt.set(resetIso);
  }

  formattedResetTime(): string {
    const remaining = this.creditsRemaining();
    const resetIso = this.resetAt();
    if (remaining >= this.totalCredits) {
      return '';
    }
    if (!resetIso) {
      return 'Next +1 Spark in 24h';
    }
    const msLeft = new Date(resetIso).getTime() - Date.now();
    if (msLeft <= 0) {
      return 'Refill ready (+1 Spark)';
    }
    const hrs = Math.floor(msLeft / (1000 * 60 * 60));
    const mins = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));
    return `Next +1 Spark in ${hrs}h ${mins}m`;
  }

  /** Consume 1 Spark for PDF/CSV export on Free tier (Pro/Lifetime = 0 Sparks deducted). */
  async consumeExportSpark(action: 'export_pdf' | 'export_csv'): Promise<boolean> {
    return this.consumeSpark(action);
  }

  /** Show a contextual Out-of-Sparks prompt offering Rewarded Ad (+1 Spark) or Pro upgrade. */
  async promptSparkRecovery(actionLabel = 'this action'): Promise<boolean> {
    const canAd = this.canWatchRewardedAd();
    const cooldown = this.adCooldownSecondsLeft();
    const resetText = this.formattedResetTime();

    const message = canAd
      ? `You have 0 Sparks remaining for ${actionLabel}.${resetText ? ` (${resetText})` : ''} Watch a short video ad for +1 banked Spark, or upgrade to Pro for unlimited zero-cooldown access.`
      : `You have 0 Sparks remaining for ${actionLabel}.${resetText ? ` (${resetText})` : ''} Upgrade to LiftTrove Pro for unlimited Sparks, PDF/CSV exports, and zero ads.`;

    return new Promise<boolean>((resolve) => {
      let resolved = false;
      const finish = (val: boolean) => {
        if (!resolved) {
          resolved = true;
          resolve(val);
        }
      };

      const buttons: any[] = [];
      if (canAd) {
        buttons.push({
          text: cooldown > 0 ? `Watch Ad (${cooldown}s)` : 'Watch Ad (+1 Spark)',
          handler: () => {
            void this.watchRewardedAdForSpark().then((earned) => finish(earned));
          },
        });
      }
      buttons.push({
        text: 'Upgrade to Pro',
        handler: () => {
          finish(false);
          void this.modalCtrl.getTop().then((m) => m?.dismiss()).catch(() => {});
          void this.router.navigate(['/pricing']);
        },
      });
      buttons.push({
        text: 'Cancel',
        role: 'cancel',
        handler: () => finish(false),
      });

      void this.alertCtrl
        .create({
          header: 'Out of Sparks',
          message,
          cssClass: 'custom-alert',
          buttons,
        })
        .then((alert) => {
          void alert.onDidDismiss().then(() => finish(false));
          return alert.present();
        });
    });
  }

  /** Ensure Google AdSense H5 Games Ads script is loaded in browser context. */
  private ensureWebH5AdsScript(clientId: string, isTesting: boolean): Promise<boolean> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(false);
    }
    const w = window as any;
    if (typeof w.adBreak === 'function' && w.__ltH5AdsLoaded) {
      return Promise.resolve(true);
    }
    if (this.webAdsScriptPromise) {
      return this.webAdsScriptPromise;
    }

    w.adsbygoogle = w.adsbygoogle || [];
    w.adBreak =
      w.adBreak ||
      ((o: any) => {
        w.adsbygoogle.push(o);
      });
    w.adConfig =
      w.adConfig ||
      ((o: any) => {
        w.adsbygoogle.push(o);
      });

    this.webAdsScriptPromise = new Promise<boolean>((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-lt-h5-ads="1"]');
      if (existing) {
        w.__ltH5AdsLoaded = true;
        resolve(true);
        return;
      }

      const script = document.createElement('script');
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      script.crossOrigin = 'anonymous';
      script.setAttribute('data-lt-h5-ads', '1');
      if (isTesting) {
        script.setAttribute('data-adbreak-test', 'on');
      }

      const timer = setTimeout(() => {
        this.webAdsScriptPromise = null;
        resolve(false);
      }, 6000);

      script.onload = () => {
        clearTimeout(timer);
        w.__ltH5AdsLoaded = true;
        try {
          w.adConfig({ preloadAdBreaks: 'on' });
        } catch {
          // Ignore adConfig initialization warnings
        }
        resolve(true);
      };

      script.onerror = () => {
        clearTimeout(timer);
        this.webAdsScriptPromise = null;
        resolve(false);
      };

      document.head.appendChild(script);
    });

    return this.webAdsScriptPromise;
  }

  /** Play Google H5 Games Rewarded Ad on Web (with dev-only fallback if adblocker blocks localhost test SDK). */
  private async showWebRewardedAd(clientId: string, isTesting: boolean): Promise<{ earned: boolean; errorMessage?: string }> {
    const scriptReady = await this.ensureWebH5AdsScript(clientId, isTesting);
    const w = window as any;

    if (scriptReady && typeof w.adBreak === 'function') {
      const result = await new Promise<{ earned: boolean; fallbackEligible: boolean; dismissed?: boolean }>((resolve) => {
        let settled = false;
        let rewardCalled = false;
        let dismissed = false;
        let earned = false;

        const finish = (fallbackEligible: boolean) => {
          if (!settled) {
            settled = true;
            resolve({ earned, fallbackEligible, dismissed });
          }
        };

        const timeout = setTimeout(() => finish(!rewardCalled), 5000);

        try {
          w.adBreak({
            type: 'reward',
            name: 'lifttrove_spark_reward',
            beforeReward: (showAdFn: () => void) => {
              rewardCalled = true;
              clearTimeout(timeout);
              showAdFn();
            },
            adViewed: () => {
              earned = true;
            },
            adDismissed: () => {
              dismissed = true;
            },
            adBreakDone: (placementInfo: any) => {
              clearTimeout(timeout);
              const status = placementInfo?.breakStatus;
              if (status === 'viewed') {
                earned = true;
              }
              finish(!rewardCalled && status !== 'dismissed' && status !== 'viewed');
            },
          });
        } catch {
          clearTimeout(timeout);
          finish(true);
        }
      });

      if (result.earned) {
        return { earned: true };
      }
      if (result.dismissed) {
        return { earned: false };
      }
      if (!result.fallbackEligible || !isTesting) {
        return {
          earned: false,
          errorMessage: 'No rewarded video is available right now (or an ad blocker prevented playback). Please disable ad blockers or try again shortly.',
        };
      }
    }

    if (!isTesting) {
      return {
        earned: false,
        errorMessage: 'Rewarded video ads are blocked or unavailable. Please disable ad blockers and try again.',
      };
    }

    // Dev/Testing sandbox only (strictly disabled in environment.prod.ts):
    // Allows full end-to-end Spark + 60s cooldown testing locally if ad blockers or localhost block Google's script.
    const earnedInTestModal = await this.runDevTestRewardCountdownModal();
    return { earned: earnedInTestModal };
  }

  private runDevTestRewardCountdownModal(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let cancelled = false;
      let secondsLeft = 5;
      let intervalId: ReturnType<typeof setInterval> | null = null;

      const finish = (val: boolean) => {
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      void this.alertCtrl
        .create({
          header: 'Test Rewarded Ad (Dev Sandbox)',
          message: `Simulating 5s rewarded video playback (${secondsLeft}s remaining). Keep open to earn +1 Spark.`,
          backdropDismiss: false,
          cssClass: 'custom-alert',
          buttons: [
            {
              text: 'Cancel (No Reward)',
              role: 'cancel',
              handler: () => {
                cancelled = true;
                finish(false);
              },
            },
          ],
        })
        .then((alert) => {
          void alert.present().then(() => {
            intervalId = setInterval(() => {
              secondsLeft -= 1;
              if (cancelled) {
                finish(false);
                return;
              }
              if (secondsLeft <= 0) {
                if (intervalId) {
                  clearInterval(intervalId);
                  intervalId = null;
                }
                void alert.dismiss().then(() => finish(true));
              } else {
                alert.message = `Simulating 5s rewarded video playback (${secondsLeft}s remaining). Keep open to earn +1 Spark.`;
              }
            }, 1000);
          });
          void alert.onDidDismiss().then(() => finish(false));
        });
    });
  }

  /**
   * Show an AdMob (Android) or H5 Games (Web) Rewarded Video and claim +1 permanent banked Spark via RPC
   * (enforcing a 60-second global cooldown in Postgres).
   */
  async watchRewardedAdForSpark(userId?: string): Promise<boolean> {
    if (this.watchingRewardedAd()) return false;

    let uid = userId;
    if (!uid) {
      const { data: { user } } = await this.supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid) {
      await this.toast.error('Please sign in to earn Sparks.');
      return false;
    }

    if (this.isProMember()) {
      await this.toast.info('You already have unlimited Pro Sparks with zero ads.');
      return false;
    }

    const activeCooldown = this.adCooldownSecondsLeft();
    if (activeCooldown > 0) {
      await this.toast.info(`Please wait ${activeCooldown}s before watching another rewarded video.`);
      return false;
    }

    const isNative = Capacitor.isNativePlatform();
    if (!isNative) {
      const webClient = environment.admob?.webAdSenseClient;
      if (!webClient) {
        await this.toast.info('Web rewarded video ads are not configured in this build, or upgrade to Pro.');
        return false;
      }

      this.watchingRewardedAd.set(true);
      try {
        const webRes = await this.showWebRewardedAd(webClient, Boolean(environment.admob?.isTesting));
        if (!webRes.earned) {
          if (webRes.errorMessage) {
            await this.toast.error(webRes.errorMessage);
          } else {
            await this.toast.info('Finish watching the video ad to earn +1 Spark.');
          }
          return false;
        }
        return await this.claimRewardedAdSparkRpc(uid);
      } finally {
        this.watchingRewardedAd.set(false);
      }
    }

    const adUnitId = environment.admob?.androidRewardedAdId;
    if (!adUnitId) {
      await this.toast.error('Rewarded video ads are not configured in this build.');
      return false;
    }

    this.watchingRewardedAd.set(true);
    let rewardHandle: { remove: () => Promise<void> } | null = null;
    try {
      if (!this.admobInitialized) {
        await AdMob.initialize({
          initializeForTesting: Boolean(environment.admob?.isTesting),
        });
        this.admobInitialized = true;
      }

      let rewardEarned = false;
      rewardHandle = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        rewardEarned = true;
      });

      await AdMob.prepareRewardVideoAd({
        adId: adUnitId,
        isTesting: Boolean(environment.admob?.isTesting),
      });

      const rewardItem: AdMobRewardItem | undefined = await AdMob.showRewardVideoAd();
      if (rewardItem && Number(rewardItem.amount || 0) > 0) {
        rewardEarned = true;
      }

      if (!rewardEarned) {
        await this.toast.info('Finish watching the video ad to earn +1 Spark.');
        return false;
      }

      return await this.claimRewardedAdSparkRpc(uid);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load video ad right now.';
      await this.toast.error(msg);
      return false;
    } finally {
      await rewardHandle?.remove().catch(() => {});
      this.watchingRewardedAd.set(false);
    }
  }

  private async claimRewardedAdSparkRpc(uid: string): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('claim_rewarded_ad_spark', {
      p_user_uuid: uid,
    });

    if (error) {
      await this.toast.error(error.message || 'Could not claim Spark reward.');
      return false;
    }

    if (!data?.granted) {
      if (data?.cooldown_until) {
        this.setAdCooldownUntil(data.cooldown_until);
      }
      if (typeof data?.credits_remaining === 'number') {
        this.creditsRemaining.set(data.credits_remaining);
      }
      if (data?.error === 'AD_COOLDOWN_ACTIVE') {
        await this.toast.info(
          `Please wait ${data.retry_after_seconds || 60}s before claiming another ad Spark.`
        );
        return false;
      }
      await this.toast.error(data?.error || 'Could not claim Spark reward.');
      return false;
    }

    if (typeof data.credits_remaining === 'number') {
      this.creditsRemaining.set(data.credits_remaining);
    }
    if (data.reset_at) {
      this.resetAt.set(data.reset_at);
    }
    if (data.cooldown_until) {
      this.setAdCooldownUntil(data.cooldown_until);
    }

    await this.toast.success('+1 Banked Spark earned! Thank you for supporting LiftTrove.');
    return true;
  }

  /**
   * Request an AI analysis & critique for a workout program.
   * If programId is supplied and a cached critique already exists in the DB,
   * it returns immediately without consuming an AI credit or calling Gemini.
   */
  async critiqueProgram(
    programData: {
      title: string;
      difficulty: string;
      goalCategory: string[];
      multiWeek?: {
        durationWeeks: number;
        periodizationModel?: string;
        progressionModel?: string;
        deloadCadence?: string;
        volumeRamp?: string;
        rotateAccessoriesPerBlock?: boolean;
        mesocycleBlocksCount?: number;
        progressionSummary?: Array<{
          week: number;
          block?: number;
          phase: string;
          volumePct: number;
          targetRpe?: number;
          loadChangePct?: number;
        }>;
        blockSummary?: Array<{
          block: number;
          label: string;
          phase: string;
          weekStart: number;
          weekEnd: number;
          swappedExercises?: Array<{ day: string; from: string; to: string }>;
        }>;
      };
      days: Array<{
        name: string;
        dayOfWeek?: string;
        exercises: Array<{
          id?: string;
          name: string;
          sets: number;
          reps: string;
          restSeconds?: number;
          isWarmup?: boolean;
          targetMuscles?: string[];
          secondaryMuscles?: string[];
          mechanic?: string | null;
          forceType?: string | null;
          equipment?: string | null;
        }>;
      }>;
    },
    programId?: string,
    forceRefresh = false
  ): Promise<AiProgramCritique | null> {
    return this.invokeAiCoach<AiProgramCritique>(
      {
        action: 'critique_program',
        programId,
        programData,
        forceRefresh,
      },
      'AI service unavailable',
      true
    );
  }

  /**
   * Automatically generate an inspiring title, 3-sentence executive resume,
   * difficulty rating, and goal tags based on the routine's exercises, volume, and builder criteria.
   */
  async polishMetadata(programData: {
    durationWeeks?: number;
    periodizationModel?: string;
    progressionModel?: string;
    deloadCadence?: string;
    days: Array<{
      name: string;
      exercises: Array<{
        name: string;
        sets: number;
        targetMuscles?: string[];
      }>;
    }>;
    equipment?: string[];
    sessionTimeMinutes?: number;
    defaultRestSeconds?: number;
    focusMuscles?: string[];
    exerciseType?: string;
    pushPullBalance?: string;
    supersets?: boolean;
    rpeTargets?: boolean;
    tempo?: boolean;
    splitType?: string;
  }): Promise<AiPolishedMetadata | null> {
    return this.invokeAiCoach<AiPolishedMetadata>(
      {
        action: 'polish_metadata',
        programData,
      },
      'AI service unavailable'
    );
  }

  /**
   * Request an intelligent exercise substitute recommendation from the AI Coach.
   * Considers biomechanics, injury exclusions, target muscles, and equipment availability.
   */
  async recommendExerciseSwap(payload: {
    currentExercise: {
      name_en: string;
      primary_muscles?: string[];
      equipment?: string | null;
      mechanic?: string | null;
      tags?: string[] | null;
    };
    candidateExercises: Array<{
      id: string;
      name_en: string;
      primary_muscles?: string[];
      equipment?: string | null;
      mechanic?: string | null;
      tags?: string[] | null;
    }>;
    injuryAreas?: string[];
    equipmentFilter?: string;
  }): Promise<AiExerciseSwapRecommendation | null> {
    return this.invokeAiCoach<AiExerciseSwapRecommendation>(
      {
        action: 'recommend_exercise_swap',
        ...payload,
      },
      'AI Coach unavailable'
    );
  }

  /**
   * Parse a natural language routine request (e.g. "4-day dumbbell-only upper/lower split focusing on shoulders, 45 min")
   * into structured generator parameters to auto-configure and generate a complete routine.
   */
  async parsePromptToProgram(prompt: string): Promise<AiParsedPrompt | null> {
    if (!prompt?.trim()) {
      await this.toast.error('Please enter a description for your workout routine.');
      return null;
    }

    return this.invokeAiCoach<AiParsedPrompt>(
      {
        action: 'parse_prompt_to_program',
        prompt: prompt.trim(),
      },
      'AI Prompt Parser unavailable'
    );
  }

  /**
   * Smart Natural Language & Image Routine Importer
   * Extracts days, exercises, sets, reps, and notes from unstructured text or workout screenshots.
   */
  async importRoutine(payload: {
    rawText?: string;
    imageBase64?: string;
    mimeType?: string;
  }): Promise<AiImportedRoutine | null> {
    if (!payload.rawText?.trim() && !payload.imageBase64) {
      await this.toast.error('Please provide workout notes or upload an image.');
      return null;
    }

    return this.invokeAiCoach<AiImportedRoutine>(
      {
        action: 'import_routine',
        rawText: payload.rawText?.trim() || undefined,
        imageBase64: payload.imageBase64 || undefined,
        mimeType: payload.mimeType || 'image/jpeg',
      },
      'AI routine parser unavailable'
    );
  }
}
