import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';
import type { AiProgramCritique, AiPolishedMetadata, AiExerciseSwapRecommendation, AiParsedPrompt, AiImportedExercise, AiImportedDay, AiImportedRoutine } from '../models/interfaces';
export type { AiProgramCritique, AiPolishedMetadata, AiExerciseSwapRecommendation, AiParsedPrompt, AiImportedExercise, AiImportedDay, AiImportedRoutine } from '../models/interfaces';


@Injectable({
  providedIn: 'root',
})
export class AiService {
  private supabase = inject(SupabaseService).supabase;
  private toast = inject(ToastService);

  readonly loading = signal<boolean>(false);
  readonly creditsRemaining = signal<number>(5);
  readonly resetAt = signal<string | null>(null);
  readonly totalCredits = 5;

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
      return;
    }

    const { data, error } = await this.supabase
      .from('profiles')
      .select('ai_credits_remaining, ai_credits_reset_at')
      .eq('id', uid)
      .single();

    if (error || !data) return;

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
      days: Array<{
        name: string;
        exercises: Array<{
          name: string;
          sets: number;
          reps: string;
          targetMuscles?: string[];
        }>;
      }>;
    },
    programId?: string,
    forceRefresh = false
  ): Promise<AiProgramCritique | null> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', {
        body: {
          action: 'critique_program',
          programId,
          programData,
          forceRefresh,
        },
      });

      if (error) {
        throw error;
      }

      if (data?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (data.resetAt) this.resetAt.set(data.resetAt);
        await this.toast.error(data.message || `You have reached your daily AI limit (${this.totalCredits}/day).`);
        return null;
      }

      if (data?.cached) {
        return data.critique as AiProgramCritique;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
        }
        if (data.resetAt) {
          this.resetAt.set(data.resetAt);
        }
        return data.data as AiProgramCritique;
      }

      throw new Error(data?.error || 'Failed to generate critique.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI service unavailable';
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Automatically generate an inspiring title, 3-sentence executive resume,
   * difficulty rating, and goal tags based on the routine's exercises, volume, and builder criteria.
   */
  async polishMetadata(programData: {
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
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', {
        body: {
          action: 'polish_metadata',
          programData,
        },
      });

      if (error) {
        throw error;
      }

      if (data?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (data.resetAt) this.resetAt.set(data.resetAt);
        await this.toast.error(data.message || `You have reached your daily AI limit (${this.totalCredits}/day).`);
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
        }
        if (data.resetAt) {
          this.resetAt.set(data.resetAt);
        }
        return data.data as AiPolishedMetadata;
      }

      throw new Error(data?.error || 'Failed to polish metadata.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI service unavailable';
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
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
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', {
        body: {
          action: 'recommend_exercise_swap',
          ...payload,
        },
      });

      if (error) {
        throw error;
      }

      if (data?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (data.resetAt) this.resetAt.set(data.resetAt);
        await this.toast.error(data.message || `You have reached your daily AI limit (${this.totalCredits}/day).`);
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
        }
        if (data.resetAt) {
          this.resetAt.set(data.resetAt);
        }
        return data.data as AiExerciseSwapRecommendation;
      }

      throw new Error(data?.error || 'Failed to get recommendation.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI Coach unavailable';
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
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

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', {
        body: {
          action: 'parse_prompt_to_program',
          prompt: prompt.trim(),
        },
      });

      if (error) {
        throw error;
      }

      if (data?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (data.resetAt) this.resetAt.set(data.resetAt);
        await this.toast.error(data.message || `You have reached your daily AI limit (${this.totalCredits}/day).`);
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
        }
        if (data.resetAt) {
          this.resetAt.set(data.resetAt);
        }
        return data.data as AiParsedPrompt;
      }

      throw new Error(data?.error || 'Failed to interpret prompt.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI Prompt Parser unavailable';
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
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

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke('ai-coach', {
        body: {
          action: 'import_routine',
          rawText: payload.rawText?.trim() || undefined,
          imageBase64: payload.imageBase64 || undefined,
          mimeType: payload.mimeType || 'image/jpeg',
        },
      });

      if (error) {
        throw error;
      }

      if (data?.error === 'OUT_OF_CREDITS') {
        this.creditsRemaining.set(0);
        if (data.resetAt) this.resetAt.set(data.resetAt);
        await this.toast.error(data.message || `You have reached your daily AI limit (${this.totalCredits}/day).`);
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
        }
        if (data.resetAt) {
          this.resetAt.set(data.resetAt);
        }
        return data.data as AiImportedRoutine;
      }

      throw new Error(data?.error || 'Failed to extract routine.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI routine parser unavailable';
      await this.toast.error(msg);
      return null;
    } finally {
      this.loading.set(false);
    }
  }
}
