export interface DbExercise {
  id: string;
  name: string;
  gif_url: string | null;
  images: string[];
  target_muscles: string[];
  secondary_muscles: string[];
  equipments: string[];
  equipment_tags: string[];
  instructions: string[];
  level: string | null;
  mechanic: string | null;
  force: string | null;
  category: string | null;
  movement_category: string | null;
  popularity: number;
  requires_partner?: boolean;
}

export interface ExerciseFilterOptions {
  muscles: string[];
  secondaryMuscles: string[];
  equipment: string[];
  force: string[];
  level: string[];
  mechanic: string[];
  category: string[];
}

export interface DbWorkoutProgram {
  id: string;
  title: string;
  description: string | null;
  cover_color: string;
  difficulty: 'beginner' | 'intermediate' | 'expert';
  goal_category: string[];
  author_id: string;
  is_public: boolean;
  clone_count: number;
  generator_settings: GeneratorSettings | null;
  tags: string[];
  schedule_days: string[];
  ai_critique?: any | null;
  ai_summary?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GeneratorSettings {
  days_per_week?: number;
  split_variant?: string;
  selected_days?: string[];
  split_type?: 'ppl' | 'upper-lower' | 'full-body' | 'arnold' | 'phul' | 'bro';
  phases?: 'single' | 'hypertrophy-strength' | 'strength-power' | 'custom-12';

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
  excluded_movements?: string[];
  has_partner?: boolean;
  program_tags?: string[];
  schedule_days?: string[];
}

export interface DbWorkoutProgramWithStats extends DbWorkoutProgram {
  author_name: string | null;
  author_username?: string | null;
  author_avatar: string | null;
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
  program_id: string;
  reason: string;
  created_at: string;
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
  target_muscles?: string[];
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
