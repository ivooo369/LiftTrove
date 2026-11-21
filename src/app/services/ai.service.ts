import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

export interface AiProgramCritique {
  summary: string;
  score: number;
  volumeBalance: string;
  strengths: string[];
  improvements: string[];
  fatigueRecoveryNote: string;
}

export interface AiPolishedMetadata {
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'expert';
  goalTags: string[];
}

export interface AiExerciseSwapRecommendation {
  recommendedExerciseId: string;
  recommendedExerciseName: string;
  coachingTip: string;
  matchReason: string;
}

export interface AiParsedPrompt {
  title: string;
  split_type: 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
  days_per_week: number;
  difficulty: 'beginner' | 'intermediate' | 'expert';
  goal_category: string[];
  session_time_minutes: number;
  equipment: string[];
  focus_muscles: string[];
  volume_level: 'low' | 'medium' | 'high';
  summaryMessage: string;
}

export interface AiImportedExercise {
  name: string;
  raw_name?: string;
  matched_exercise_id?: string;
  matched_exercise_name?: string;
  sets: number;
  reps: string;
  rest_seconds?: number;
  notes?: string;
  target_muscle?: string;
}

export interface AiImportedDay {
  day_name: string;
  day_notes?: string;
  exercises: AiImportedExercise[];
}

export interface AiImportedRoutine {
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'expert';
  split_type: 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
  days: AiImportedDay[];
}

@Injectable({
  providedIn: 'root',
})
export class AiService {
  private supabase = inject(SupabaseService).supabase;
  private toast = inject(ToastService);

  readonly loading = signal<boolean>(false);
  readonly creditsRemaining = signal<number | null>(null);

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
        await this.toast.error(data.message || 'You have reached your daily AI limit (5/day).');
        return null;
      }

      if (data?.cached) {
        return data.critique as AiProgramCritique;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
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
        await this.toast.error(data.message || 'You have reached your daily AI limit (5/day).');
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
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
      name: string;
      target_muscles?: string[];
      equipments?: string[];
      mechanic?: string | null;
    };
    candidateExercises: Array<{
      id: string;
      name: string;
      target_muscles?: string[];
      equipments?: string[];
      mechanic?: string | null;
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
        await this.toast.error(data.message || 'You have reached your daily AI limit (5/day).');
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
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
        await this.toast.error(data.message || 'You have reached your daily AI limit (5/day).');
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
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
        await this.toast.error(data.message || 'You have reached your daily AI limit (5/day).');
        return null;
      }

      if (data?.success && data?.data) {
        if (data.creditsRemaining !== undefined) {
          this.creditsRemaining.set(data.creditsRemaining);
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
