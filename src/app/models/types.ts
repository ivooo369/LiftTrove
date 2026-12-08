/**
 * Centralized TypeScript `type` aliases for the entire LiftTrove project.
 */
import type { Session, User } from '@supabase/supabase-js';
import type {
  DbDayWithExercises,
  DbExercise,
  DbWorkoutExercise,
  DbWorkoutProgram,
} from './interfaces';

export type VolumeStatusType = 'low' | 'approaching' | 'optimal' | 'high' | 'excessive';

export type MovementCategory =
  | 'push_chest'
  | 'push_shoulder'
  | 'push_triceps'
  | 'pull_back'
  | 'pull_biceps'
  | 'legs_quad'
  | 'legs_hamstring'
  | 'legs_glutes'
  | 'legs_calves'
  | 'core'
  | 'full_body'
  | 'cardio';

export type SplitType = 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
export type GoalType = 'strength' | 'hypertrophy' | 'fat-loss' | 'endurance' | 'power' | 'general-fitness';
export type DifficultyType = 'beginner' | 'intermediate' | 'advanced';
export type PhaseType = 'prep' | 'build' | 'peak' | 'deload';
export type ProgramDurationWeeks = 1 | 4 | 8 | 12;
export type PeriodizationModel = 'linear' | 'block' | 'undulating';
export type ProgressionModel = 'double_progression' | 'linear_load' | 'rpe_ramp';
export type DeloadCadence = 'every_4' | 'final_week' | 'off';
export type VolumeRampRate = 'conservative' | 'standard' | 'aggressive';
export type ExerciseTypeFilter = 'all' | 'compound' | 'isolation';
export type VolumeLevel = 'low' | 'medium' | 'high';
export type PushPullBalance = 'balanced' | 'push' | 'pull';
export type TemplatePattern = 'fixed' | 'cycling' | 'alternating';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs';

export type InjuryArea =
  | 'lower_back'
  | 'shoulder'
  | 'knee'
  | 'wrist_forearm'
  | 'elbow'
  | 'hip'
  | 'neck'
  | 'ankle_foot'
  | 'hamstring'
  | 'upper_back'
  | 'chest'
  | 'core_hernia';

export type InjuryRiskLevel = 'safe' | 'caution' | 'excluded';

export type ToastType = 'success' | 'error' | 'info';

export type PaginationItem =
  | { type: 'page'; page: number; key: string }
  | { type: 'ellipsis'; position: 'left' | 'right'; suggestedPage: number; key: string };

export type ProgramWithDays = DbWorkoutProgram & {
  days: DbDayWithExercises[];
  author_name?: string | null;
  author_username?: string | null;
  author_avatar?: string | null;
  author_tier?: string | null;
};

export type DbWorkoutExerciseWithExercise = DbWorkoutExercise & { exercise: DbExercise | null };

export type SignUpResult = {
  data: { user: User | null; session: Session | null } | null;
  error: { message: string } | null;
  accountExists?: boolean;
};

import type {
  CritiqueRequest,
  PolishRequest,
  SwapRequest,
  ParsePromptRequest,
  ImportRoutineRequest,
} from "./interfaces.ts";

export type AiRequestBody =
  | CritiqueRequest
  | PolishRequest
  | SwapRequest
  | ParsePromptRequest
  | ImportRoutineRequest;
