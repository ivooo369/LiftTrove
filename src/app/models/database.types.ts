export interface DbUser {
  id: string;
  email: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  generator_unlocked_until: string | null;
  created_at: string;
}

export interface DbExercise {
  id: string;
  name: string;
  gif_url: string | null;
  images: string[];
  target_muscles: string[];
  secondary_muscles: string[];
  body_parts: string[];
  equipments: string[];
  equipment_tags: string[];
  instructions: string[];
  level: string | null;
  mechanic: string | null;
  force: string | null;
  category: string | null;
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
  created_at: string;
  updated_at: string;
}

export interface DbWorkoutDay {
  id: string;
  program_id: string;
  day_name: string;
  day_order: number;
}

export interface DbWorkoutExercise {
  id: string;
  day_id: string;
  exercise_id: string;
  sets: number;
  reps: number;
  rest_seconds: number;
  notes: string | null;
  sort_order: number;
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
