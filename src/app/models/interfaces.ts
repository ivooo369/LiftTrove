/**
 * Centralized TypeScript `interface` definitions for the entire LiftTrove project.
 */
import type {
  VolumeStatusType,
  MovementCategory,
  SplitType,
  GoalType,
  DifficultyType,
  PhaseType,
  ProgramDurationWeeks,
  PeriodizationModel,
  ProgressionModel,
  DeloadCadence,
  VolumeRampRate,
  ExerciseTypeFilter,
  VolumeLevel,
  PushPullBalance,
  TemplatePattern,
  MuscleGroup,
  InjuryArea,
  InjuryRiskLevel,
  ToastType,
  PaginationItem,
} from './types';

export interface ScoredExercise {
  exercise: DbExercise;
  score: number;
  matchReason: string;
  injuryRisk?: InjuryRiskLevel;
  injuryReason?: string;
}

export interface PlateCount {
  weight: number;
  count: number;
  color: string;
  textColor: string;
  heightPercent: number;
}

export interface BarOption {
  label: string;
  weightKg: number;
  weightLbs: number;
}

export interface MuscleSubpartVolume {
  key: string;
  label: string;
  actual: number;
  secondary_sets: number;
  total: number;
  target: number;
  upper_limit: number;
  status: VolumeStatusType;
}

export interface VolumeStatusInfo {
  status: VolumeStatusType;
  text: string;
  ratioText: string;
  percentText: string;
  breakdown: string;
  label: string;
  icon: string;
  color: string;
  gradient: string;
  percentage: number;
  subparts?: MuscleSubpartVolume[];
}

export interface RepDbImages {
  flat?: {
    start?: string;
    peak?: string;
    main?: string;
  };
}

export interface DbExercise {
  id: string;
  name_en: string;
  description_en?: string | null;
  category: string;
  force_type: string | null;
  mechanic: string | null;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  equipment: string | null;
  body_part: string;
  primary_muscles: string[];
  secondary_muscles: string[];
  goals: string[];
  tags: string[];
  is_unilateral: boolean;
  is_bodyweight: boolean;
  met: number;
  instructions_en: string[];
  tips_en: string[];
  variation_group?: string | null;
  images: RepDbImages;
  popularity: number;
}

export interface FilterCounts {
  equipment?: Record<string, number>;
  muscles?: Record<string, number>;
  secondaryMuscles?: Record<string, number>;
  category?: Record<string, number>;
  difficulty?: Record<string, number>;
  force_type?: Record<string, number>;
  mechanic?: Record<string, number>;
  goals?: Record<string, number>;
  metTier?: Record<string, number>;
  unilateral?: Record<string, number>;
  bodyPart?: Record<string, number>;
}

export interface ExerciseFilterOptions {
  muscles: string[];
  secondaryMuscles: string[];
  equipment: string[];
  equipmentCounts?: Record<string, number>;
  force_type: string[];
  difficulty: string[];
  mechanic: string[];
  category: string[];
  goals?: string[];
  bodyPart?: string[];
  counts?: FilterCounts;
}

export interface DbWorkoutProgram {
  id: string;
  title: string;
  description: string | null;
  cover_color: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  goal_category: string[];
  author_id: string;
  is_public: boolean;
  is_archived?: boolean;
  clone_count: number;
  generator_settings: DbGeneratorSettings | null;
  tags: string[];
  schedule_days: string[];
  ai_critique?: any | null;
  ai_summary?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbGeneratorSettings {
  days_per_week?: number;
  split_variant?: string;
  selected_days?: string[];
  split_type?: 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
  phases?: 'single' | 'hypertrophy-strength' | 'strength-power' | 'custom-12';
  duration_weeks?: ProgramDurationWeeks;
  periodization_model?: PeriodizationModel;
  progression_model?: ProgressionModel;
  deload_cadence?: DeloadCadence;
  volume_ramp?: VolumeRampRate;
  rotate_accessories_per_block?: boolean;
  progression_plan?: ProgressionWeek[];
  mesocycle_blocks?: MesocycleBlock[];

  session_time_minutes?: number;
  default_rest_seconds?: number;
  one_rep_max?: Record<string, string | number>;
  equipment?: string[];
  focus_muscles?: string[];
  volume_level?: 'low' | 'medium' | 'high';
  volume_targets?: Record<string, number>;
  exercise_type?: 'all' | 'compound' | 'isolation';
  push_pull_balance?: 'balanced' | 'push' | 'pull';
  supersets?: boolean;
  amrap_final?: boolean;
  rpe_targets?: boolean;
  swap_exercises?: boolean;
  tempo?: boolean;
  include_warmup?: boolean;
  excluded_movements?: string[];
  program_tags?: string[];
  schedule_days?: string[];
  difficulty?: DifficultyType;
  goal_category?: GoalType[];
}

export interface DbWorkoutProgramWithStats extends DbWorkoutProgram {
  author_name: string | null;
  author_username?: string | null;
  author_avatar: string | null;
  author_tier?: string | null;
  day_count: number;
  exercise_count: number;
  bookmark_count: number;
}

export interface DbWorkoutDay {
  id: string;
  program_id: string;
  day_name: string;
  day_notes: string | null;
  day_order: number;
  created_at: string;
}

export interface DbWorkoutExercise {
  id: string;
  day_id: string;
  exercise_id: string | null;
  sets: number;
  reps: string | null;
  rest_seconds: number;
  notes: string | null;
  sort_order: number;
  is_warmup?: boolean;
  created_at: string;
}

export interface DbDayWithExercises extends DbWorkoutDay {
  exercises: (DbWorkoutExercise & { exercise: DbExercise | null })[];
}

export interface DbBookmark {
  id: string;
  user_id: string;
  program_id: string;
  created_at: string;
}

export interface DbReport {
  id: string;
  user_id: string;
  target_type?: 'program' | 'profile';
  program_id: string | null;
  reported_user_id?: string | null;
  category?: 'inappropriate' | 'harassment' | 'spam' | 'impersonation' | 'other';
  reason: string;
  status?: 'open' | 'reviewed' | 'dismissed' | 'action_taken';
  created_at: string;
}

export interface DbSubscription {
  id: string;
  user_id?: string;
  provider: 'paddle' | 'revenuecat';
  plan_key: 'monthly' | 'annual' | 'lifetime';
  status: 'active' | 'trialing' | 'past_due' | 'paused' | 'canceled' | 'expired' | 'refunded';
  store: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  updated_at?: string;
}

export interface DbProfile {
  id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  units: string | null;
  gender: string | null;
  birth_date?: string | null;
  height?: number | null;
  weight?: number | null;
  equipment?: string[];
  subscription_tier?: string | null;
  avatar_locked?: boolean;
  username_locked?: boolean;
  strike_count?: number;
  banned_until?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DbProfileWithStats extends DbProfile {
  followers_count: number;
  following_count: number;
  programs_count: number;
  total_clone_count: number;
  is_following?: boolean;
}

export interface DbFollow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface DbWorkoutLoggedSet {
  set_number: number;
  set_type: 'warmup' | 'normal' | 'drop' | 'failure';
  weight: number;
  reps: number;
  rpe?: number;
  e1rm: number;
  completed: boolean;
}

export interface DbWorkoutLoggedExercise {
  exercise_id: string;
  exercise_name: string;
  primary_muscles?: string[];
  sets: DbWorkoutLoggedSet[];
}

export interface DbWorkoutLog {
  id: string;
  user_id: string;
  program_id: string | null;
  program_title: string;
  day_name: string;
  duration_seconds: number;
  total_volume: number;
  completed_sets: number;
  total_sets: number;
  unit: 'kg' | 'lbs';
  notes?: string | null;
  rating?: number | null;
  sets: DbWorkoutLoggedExercise[];
  started_at: string;
  completed_at: string;
  created_at?: string;
}

export interface DbUserExercisePr {
  id?: string;
  user_id: string;
  exercise_id: string;
  exercise_name: string;
  best_weight: number;
  best_weight_reps: number;
  best_weight_date: string;
  best_e1rm: number;
  best_e1rm_weight: number;
  best_e1rm_reps: number;
  best_e1rm_date: string;
  best_volume_set: number;
  unit: 'kg' | 'lbs';
  updated_at?: string;
}

export interface DbExerciseProgressionPoint {
  date: string;
  formattedDate: string;
  workoutLogId: string;
  programTitle: string;
  maxWeight: number;
  repsAtMax: number;
  bestE1rm: number;
  totalVolume: number;
  completedSets: number;
}

export interface DbWorkoutHistoryExport {
  version: number;
  exported_at: string;
  user_id: string;
  summary: {
    total_workouts: number;
    total_volume: number;
    total_sets: number;
    total_prs: number;
  };
  prs: DbUserExercisePr[];
  workouts: DbWorkoutLog[];
}

export interface ManualDay {
  id?: string;
  day_name: string;
  day_notes?: string;
  exercises: DbExercise[];
  sets: Record<string, number>;
  reps: Record<string, string>;
  rest_seconds: Record<string, number>;
  rpe: Record<string, string>;
  tempo: Record<string, string>;
  notes: Record<string, string>;
  equipment: string[];
  is_superset: Record<string, boolean>;
  superset_group: Record<string, number>;
  is_warmup?: Record<string, boolean>;
}

export interface PricingPlan {
  id: 'monthly' | 'annual' | 'lifetime';
  name: string;
  badge: string;
  tagline: string;
  priceDisplay: string;
  periodDisplay: string;
  monthlyEquivalent?: string;
  billingDetail: string;
  savingsNote?: string;
  ctaText: string;
}

export interface BuilderDay {
  id?: string;
  day_name: string;
  exercises: DbExercise[];
  sets: Record<string, number>;
  reps: Record<string, string>;
  rest_seconds: Record<string, number>;
  notes: Record<string, string>;
}

export interface SvgChartPoint {
  x: number;
  y: number;
  data: DbExerciseProgressionPoint;
  val: number;
}

export interface AiScoreBreakdownItem {
  label: string;
  score: number;
  max: number;
}

export interface AiProgramCritique {
  summary: string;
  score: number;
  volumeBalance: string;
  scoreBreakdown?: AiScoreBreakdownItem[];
  strengths: string[];
  improvements: string[];
  fatigueRecoveryNote: string;
}

export interface AiPolishedMetadata {
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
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
  duration_weeks?: ProgramDurationWeeks;
  periodization_model?: PeriodizationModel;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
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
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  split_type: 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
  days: AiImportedDay[];
}

export interface DbBodyweightLog {
  id: string;
  user_id: string;
  weight: number;
  unit: 'kg' | 'lbs';
  logged_at: string;
  notes?: string;
}

export interface ExerciseQuery {
  page: number;
  pageSize: number;
  search: string;
  muscle: string[];
  secondaryMuscle: string[];
  equipment: string[];
  force_type: string[];
  difficulty: string[];
  mechanic: string[];
  category: string[];
  bodyPart?: string[];
  goals?: string[];
  metTier?: string[];
  unilateral?: 'all' | 'unilateral' | 'bilateral';
  partnerMode?: 'all' | 'solo' | 'partner';
  sortBy: string;
  sortAsc: boolean;
}

export interface ExercisePage {
  exercises: DbExercise[];
  total: number;
}

export interface ExportableExercise {
  name: string;
  primary_muscles?: string[];
  equipment?: string[];
  sets: number;
  reps: string | number | null;
  rest_seconds: number;
  notes?: string | null;
  rpe?: number | string | null;
  tempo?: string | null;
  is_amrap?: boolean;
  weight_kg?: number;
  weight_percentage?: number;
  superset_group?: number;
}

export interface ExportableDay {
  day_name: string;
  weekday?: string;
  day_notes?: string | null;
  exercises: ExportableExercise[];
}

export interface ExportableProgram {
  title: string;
  description?: string | null;
  difficulty?: string;
  goal_category?: string[];
  split_type?: string | null;
  author_name?: string | null;
  days: ExportableDay[];
  created_at?: string | null;
}

export interface GeneratorSettings {
  days_per_week?: number;
  split_type: SplitType;
  split_variant: string;
  selected_days: string[];
  phases?: 'single' | 'hypertrophy-strength' | 'strength-power' | 'custom-12';
  duration_weeks?: ProgramDurationWeeks;
  periodization_model?: PeriodizationModel;
  progression_model?: ProgressionModel;
  deload_cadence?: DeloadCadence;
  volume_ramp?: VolumeRampRate;
  rotate_accessories_per_block?: boolean;
  progression_plan?: ProgressionWeek[];
  mesocycle_blocks?: MesocycleBlock[];

  session_time_minutes: number;
  default_rest_seconds?: number;
  one_rep_max?: Record<string, string | number>;
  equipment: string[];
  focus_muscles?: string[];
  volume_level: VolumeLevel;
  volume_targets?: Record<string, number>;
  exercise_type?: ExerciseTypeFilter;
  push_pull_balance?: PushPullBalance;
  supersets?: boolean;
  amrap_final?: boolean;
  rpe_targets?: boolean;
  swap_exercises?: boolean;
  tempo?: boolean;
  include_warmup?: boolean;
  excluded_movements?: string[];
  program_tags?: string[];
  schedule_days?: string[];
  difficulty: DifficultyType;
  goal_category: GoalType[];
}

export interface DayTemplate {
  split_type: SplitType;
  goal: GoalType;
  difficulty: DifficultyType;
  day_name: string;
  category: MovementCategory;
  exercise_count: number;
  sets: number;
  reps: string;
  rest_seconds: number;
}

export interface TemplateSlot {
  category: MovementCategory;
  count: number;
  sets: number;
  reps: string;
  rest_seconds: number;
}

export interface DayTemplateGroup {
  day_name: string;
  slots: TemplateSlot[];
}

export interface ExercisePoolEntry {
  exercise: DbExercise;
  category: MovementCategory;
  is_compound: boolean;
  popularity: number;
  only_fallback_equipment?: boolean;
  is_bodyweight_only?: boolean;
  is_strength_category?: boolean;
  injury_risk?: 'safe' | 'caution';
  injury_score_delta?: number;
}

export interface GeneratedProgramExercise {
  exercise: DbExercise;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string;
  rpe?: number;
  tempo?: string;
  is_warmup?: boolean;
  is_amrap?: boolean;
  superset_group?: number;
  rotation_group?: number;
  weight_percentage?: number;
  weight_kg?: number | undefined;
}

export interface GeneratedProgramDay {
  day_name: string;
  exercises: GeneratedProgramExercise[];
  slots?: TemplateSlot[];
}

export interface GeneratedProgramMetrics {
  sets_per_muscle: Record<
    string,
    {
      target: number;
      actual: number;
      secondary_sets: number;
      subparts?: MuscleSubpartVolume[];
    }
  >;
  session_times: Record<string, { actual: number; target: number }>;
  difficulty_score: number;
  total_exercises: number;
  compound_ratio: number;
}

export interface MesocycleBlock {
  block: number;
  label: string;
  phase: PhaseType;
  week_start: number;
  week_end: number;
  days: GeneratedProgramDay[];
}

export interface GeneratedProgram {
  title: string;
  description: string;
  days: GeneratedProgramDay[];
  metrics: GeneratedProgramMetrics;
  generator_settings?: GeneratorSettings;
  progression_plan?: ProgressionWeek[];
  mesocycle_blocks?: MesocycleBlock[];
}

export interface ProgressionWeek {
  week: number;
  block?: number;
  phase: PhaseType;
  volume_multiplier?: number;
  intensity_multiplier?: number;
  target_rpe?: number;
  rep_adjustment?: string;
  load_change_pct?: number;
  notes: string;
  weight_adjustments: Record<string, number>;
}

export interface ProgressionStrategy {
  calculateStartingWeights(prevPrograms: GeneratedProgram[], currentProgram: GeneratedProgram): Record<string, number>;
  getProgressionPlan(weeks: number, phase: PhaseType): ProgressionWeek[];
}

export interface VolumeTargets {
  chest: number;
  back: number;
  shoulders: number;
  biceps: number;
  triceps: number;
  quads: number;
  hamstrings: number;
  glutes: number;
  calves: number;
  abs: number;
}

export interface FallbackChain {
  from_tag: string;
  to_tag: string;
  priority: number;
}

export interface RecencyData {
  exercise_ids: string[];
  updated_at: string;
}

export interface ExercisePrescription {
  sets: number;
  reps: string;
  rest: number;
  rpe: number;
}

export interface SplitVariant {
  key: string;
  label: string;
  daysPerWeek: number;
  description: string;
  isPrimary: boolean;
}

export interface SplitConfig {
  key: SplitType;
  name: string;
  baseFrequency: number;
  validDays: number[];
  primaryDays: number;
  templatePattern: TemplatePattern;
  requiresVariations: boolean;
  description: string;
  variants: SplitVariant[];
  sortOrder: number;
}

export interface InjuryEvaluation {
  risk: InjuryRiskLevel;
  scoreDelta: number;
  reason?: string;
}

export interface InjuryProfileOption {
  id: InjuryArea;
  label: string;
  description: string;
}

export type ProgramSortBy =
  | 'newest'
  | 'oldest'
  | 'recently_updated'
  | 'most_cloned'
  | 'most_bookmarked'
  | 'title_asc'
  | 'title_desc'
  | 'days_desc'
  | 'days_asc'
  | 'exercises_desc';

export interface DiscoveryFilterOptions {
  total: number;
  goals: Record<string, number>;
  difficulty: Record<string, number>;
  durations: Record<string, number>;
  daysBucket: Record<string, number>;
  splitType: Record<string, number>;
  equipment: Record<string, number>;
  focusMuscles: Record<string, number>;
  volumeLevel: Record<string, number>;
  sessionLength: Record<string, number>;
  exerciseVolume: Record<string, number>;
  features: Record<string, number>;
  creatorTier: Record<string, number>;
}

export interface ProgramQuery {
  page: number;
  pageSize: number;
  search: string;
  difficulty: string[];
  goal: string[];
  durations?: number[];
  daysBuckets?: string[];
  splitTypes?: string[];
  equipment?: string[];
  focusMuscles?: string[];
  volumeLevels?: string[];
  sessionLengths?: string[];
  exerciseVolumes?: string[];
  features?: string[];
  creatorTiers?: string[];
  authorId?: string;
  authorIds?: string[];
  savedByCurrentUser?: boolean;
  bookmarked?: boolean;
  sortBy: ProgramSortBy;
  sortAsc: boolean;
}

export interface ProgramPage {
  programs: DbWorkoutProgramWithStats[];
  total: number;
}

export interface NewProgramData {
  title: string;
  description: string | null;
  cover_color: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  goal_category: string[];
  is_public: boolean;
  generator_settings?: DbGeneratorSettings | GeneratorSettings | null;
  days: { day_name: string; day_notes?: string }[];
}

export interface MatchedExerciseResult {
  extracted: AiImportedExercise;
  matchedExercise: DbExercise;
  matchConfidence: number;
  isExactMatch: boolean;
}

export interface MatchedDayResult {
  day_name: string;
  day_notes?: string;
  exercises: MatchedExerciseResult[];
}

export interface ImportRoutineResult {
  rawProgram: AiImportedRoutine;
  matchedDays: MatchedDayResult[];
  generatedProgram: GeneratedProgram;
}

export interface ActiveWorkoutSet {
  setNumber: number;
  targetWeight?: number;
  targetReps?: string | number;
  weight: number;
  reps: number;
  isCompleted: boolean;
  completedAt?: string;
}

export interface ActiveWorkoutExercise {
  exerciseId: string;
  exercise: DbExercise;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  notes?: string;
  sets: ActiveWorkoutSet[];
}

export interface ActiveWorkoutSummary {
  programTitle: string;
  dayName: string;
  durationSeconds: number;
  formattedDuration: string;
  totalVolume: number;
  completedSets: number;
  totalSets: number;
  exerciseCount: number;
  unit: 'kg' | 'lbs';
}

export interface EquipmentCategoryGroup {
  label: string;
  items: string[];
  alwaysAvailable?: boolean;
  primary?: boolean;
}

export interface WeekDayMeta {
  short: string;
  full: string;
}

export interface WeekDaySlot<T = any> {
  dayShort: string;
  dayFull: string;
  isWorkout: boolean;
  workoutDayIndex?: number;
  workoutDayName?: string;
  exerciseCount?: number;
  estDuration?: number;
  day?: T;
}

export interface DetailedScheduleItem<T = any> {
  type: 'workout' | 'rest';
  weekdayFull: string;
  weekdayShort: string;
  workoutDayIndex?: number;
  cleanTitle?: string;
  day?: T;
}

export interface Step {
  title: string;
  desc: string;
}

export interface ExerciseEvalContext {
  name: string;
  category: string;
  mechanic: string;
  force: string;
  bodyPart: string;
  isUnilateral: boolean;
  isBodyweight: boolean;
  tags: Set<string>;
  goals: Set<string>;
  targets: Set<string>;
  secondaries: Set<string>;
  equipment: Set<string>;
  isSupportedOrMachine: boolean;
  isChestSupported: boolean;
  isGentleRehabOrStretch: boolean;
  isLowImpactSeatedCardio: boolean;
}

export interface InjuryRuleSpec {
  isExcluded: (ctx: ExerciseEvalContext) => boolean;
  isCaution: (ctx: ExerciseEvalContext) => boolean;
  excludeReason: string;
  cautionReason: string;
  safetyTag?: string;
}

export interface PdfScheduleItem {
  type: 'workout' | 'rest';
  weekday: string;
  day?: ExportableDay;
}

export interface CritiqueRequest {
  action: "critique_program";
  programId?: string;
  forceRefresh?: boolean;
  programData: {
    title: string;
    difficulty: string;
    goalCategory: string[];
    days: Array<{
      name: string;
      dayOfWeek?: string;
      exercises: Array<{
        name: string;
        sets: number;
        reps: string;
        isWarmup?: boolean;
        targetMuscles?: string[];
      }>;
    }>;
  };
}

export interface PolishRequest {
  action: "polish_metadata";
  programData: {
    days: Array<{
      name: string;
      exercises: Array<{
        name: string;
        sets: number;
        targetMuscles?: string[];
      }>;
    }>;
  };
}

export interface SwapRequest {
  action: "recommend_exercise_swap";
  currentExercise: any;
  candidateExercises: any[];
  injuryAreas?: string[];
  equipmentFilter?: string;
}

export interface ParsePromptRequest {
  action: "parse_prompt_to_program";
  prompt: string;
}

export interface ImportRoutineRequest {
  action: "import_routine";
  rawText?: string;
  imageBase64?: string;
  mimeType?: string;
}
