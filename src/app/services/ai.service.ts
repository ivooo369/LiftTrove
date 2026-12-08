import { Injectable, effect, inject, signal, untracked } from '@angular/core';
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

  readonly loading = signal<boolean>(false);
  readonly creditsRemaining = signal<number>(5);
  readonly resetAt = signal<string | null>(null);
  readonly subscriptionTier = signal<string | null>(null);
  readonly lastInvokeError = signal<string | null>(null);
  readonly totalCredits = 5;
  private lastUserId: string | null = null;

  constructor() {
    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        if (uid !== this.lastUserId) {
          this.lastUserId = uid;
          this.creditsRemaining.set(this.totalCredits);
          this.resetAt.set(null);
          this.subscriptionTier.set(null);
          if (uid) {
            void this.loadCredits(uid);
          }
        }
      });
    });
  }

  private recordSuccessfulAiResponse(data: any): void {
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
    this.achievementsService.markAiFeatureUsed();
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
        await this.toast.error(msg);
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
          await this.toast.error(
            `You have reached your daily AI limit (${this.totalCredits}/day).`
          );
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
          await this.toast.error(
            `You have reached your daily AI limit (${this.totalCredits}/day).`
          );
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

      this.recordSuccessfulAiResponse({
        creditsRemaining: data.credits_remaining,
        resetAt: data.reset_at,
        isPro: data.is_pro,
      });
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
      .select('ai_credits_remaining, ai_credits_reset_at, subscription_tier')
      .eq('id', uid)
      .single();

    if (error && error.message?.toLowerCase().includes('subscription_tier')) {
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
