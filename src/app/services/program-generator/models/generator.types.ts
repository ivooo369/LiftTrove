import { DbExercise } from '../../../models/database.types';
import type { GeneratorSettings, DayTemplate, TemplateSlot, DayTemplateGroup, ExercisePoolEntry, GeneratedProgramExercise, GeneratedProgramDay, GeneratedProgramMetrics, GeneratedProgram, ProgressionWeek, ProgressionStrategy, VolumeTargets, FallbackChain, RecencyData, ExercisePrescription, SplitVariant, SplitConfig } from '../../../models/interfaces';
import type { MovementCategory, SplitType, GoalType, DifficultyType, PhaseType, ExerciseTypeFilter, VolumeLevel, PushPullBalance, MuscleGroup, TemplatePattern } from '../../../models/types';
export type { GeneratorSettings, DayTemplate, TemplateSlot, DayTemplateGroup, ExercisePoolEntry, GeneratedProgramExercise, GeneratedProgramDay, GeneratedProgramMetrics, GeneratedProgram, ProgressionWeek, ProgressionStrategy, VolumeTargets, FallbackChain, RecencyData, ExercisePrescription, SplitVariant, SplitConfig } from '../../../models/interfaces';
export type { MovementCategory, SplitType, GoalType, DifficultyType, PhaseType, ExerciseTypeFilter, VolumeLevel, PushPullBalance, MuscleGroup, TemplatePattern } from '../../../models/types';


export { DbExercise };


export const FALLBACK_ONLY_EQUIPMENT = [
  'bodyweight',
  'dip_station',
  'medicine_ball',
  'stability_ball',
  'bosu_ball',
  'slam_ball',
  'wall_ball',
  'sled',
  'rings',
  'suspension_trainer',
  'plates',
  'battle_rope',
  'climbing_rope',
  'jump_rope',
  'plyo_box',
  'sandbag',
  'wrist_roller',
  'ab_wheel',
  'glute_ham_developer',
  'back_extension_machine',
] as const;

export const DEFAULT_VOLUME_TARGETS: VolumeTargets = {
  chest: 12,
  back: 14,
  shoulders: 10,
  biceps: 8,
  triceps: 8,
  quads: 12,
  hamstrings: 10,
  glutes: 10,
  calves: 10,
  abs: 6,
};

export const MUSCLE_GROUPS = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps',
  'quads', 'hamstrings', 'glutes', 'calves', 'abs'
] as const;

export const SPLIT_FREQUENCY: Record<SplitType, number> = {
  ppl: 2,
  'upper-lower': 2,
  'full-body': 3,
  arnold: 2,
  phul: 2,
  bro: 1,
};

export function computeVolumeTargets(
  goal: GoalType,
  split: SplitType,
  volumeLevel: VolumeLevel,
  difficulty: DifficultyType = 'intermediate',
  customTargets?: Record<string, number>,
  focusMuscles?: string[]
): VolumeTargets {
  const TIER_TARGETS: Record<VolumeLevel, VolumeTargets> = {
    low: {
      chest: 8,
      back: 10,
      shoulders: 6,
      biceps: 4,
      triceps: 4,
      quads: 8,
      hamstrings: 6,
      glutes: 6,
      calves: 6,
      abs: 4,
    },
    medium: {
      chest: 12,
      back: 14,
      shoulders: 10,
      biceps: 8,
      triceps: 8,
      quads: 12,
      hamstrings: 10,
      glutes: 10,
      calves: 10,
      abs: 6,
    },
    high: {
      chest: 16,
      back: 18,
      shoulders: 14,
      biceps: 12,
      triceps: 12,
      quads: 16,
      hamstrings: 14,
      glutes: 14,
      calves: 14,
      abs: 10,
    },
  };

  let baseTargets = { ...TIER_TARGETS[volumeLevel] };

  // Apply goal-specific adjustments
  const goalMultipliers: Record<GoalType, Partial<VolumeTargets>> = {
    strength: { chest: 1.1, back: 1.1, shoulders: 1.1, triceps: 1.1, biceps: 0.9, quads: 1.1, hamstrings: 1.1, glutes: 1.0, calves: 0.8, abs: 0.8 },
    hypertrophy: {},
    'fat-loss': { chest: 0.9, back: 1.0, shoulders: 0.9, triceps: 0.9, biceps: 0.9, quads: 1.0, hamstrings: 1.0, glutes: 1.1, calves: 1.0, abs: 1.2 },
    endurance: { chest: 0.8, back: 0.9, shoulders: 0.8, triceps: 0.8, biceps: 0.8, quads: 1.1, hamstrings: 1.1, glutes: 1.1, calves: 1.1, abs: 1.2 },
    power: { chest: 1.2, back: 1.1, shoulders: 1.2, triceps: 1.2, biceps: 0.9, quads: 1.2, hamstrings: 1.1, glutes: 1.1, calves: 0.8, abs: 0.8 },
    'general-fitness': { chest: 0.9, back: 1.0, shoulders: 0.9, triceps: 0.9, biceps: 0.9, quads: 1.0, hamstrings: 1.0, glutes: 1.0, calves: 1.0, abs: 1.0 },
  };

  const goalMult = goalMultipliers[goal] ?? {};
  for (const [muscle, mult] of Object.entries(goalMult)) {
    if (baseTargets[muscle as MuscleGroup] !== undefined) {
      baseTargets[muscle as MuscleGroup] = Math.round(baseTargets[muscle as MuscleGroup] * mult);
    }
  }

  // Apply difficulty scaling
  const diffMult = difficulty === 'beginner' ? 0.75 : difficulty === 'advanced' ? 1.25 : 1.0;
  for (const muscle of MUSCLE_GROUPS) {
    baseTargets[muscle] = Math.round(baseTargets[muscle] * diffMult);
  }

  // Apply custom targets if provided (advanced override)
  if (customTargets) {
    for (const [muscle, value] of Object.entries(customTargets)) {
      if (baseTargets[muscle as MuscleGroup] !== undefined) {
        baseTargets[muscle as MuscleGroup] = value;
      }
    }
  }

  // Apply focus muscles boost
  if (focusMuscles) {
    const normalizeFocus = (m: string): MuscleGroup | null => {
      const lower = m.toLowerCase().trim();
      const map: Record<string, MuscleGroup> = {
        quadriceps: 'quads', quad: 'quads', legs: 'quads',
        lats: 'back', latissimus: 'back', trapezius: 'back', traps: 'back', rhomboids: 'back',
        gluteus: 'glutes', 'gluteus maximus': 'glutes', 'glute medius': 'glutes',
        abdominals: 'abs', abdominal: 'abs', obliques: 'abs', 'rectus abdominis': 'abs', core: 'abs',
        hamstring: 'hamstrings', hams: 'hamstrings',
        bicep: 'biceps', tricep: 'triceps',
        shoulder: 'shoulders', deltoid: 'shoulders', delts: 'shoulders',
        calf: 'calves',
      };
      return map[lower] ?? (MUSCLE_GROUPS.includes(lower as MuscleGroup) ? (lower as MuscleGroup) : null);
    };

    for (const rawMuscle of focusMuscles) {
      const group = normalizeFocus(rawMuscle);
      if (group && baseTargets[group] !== undefined) {
        baseTargets[group] = Math.round(baseTargets[group] * 1.25);
      }
    }
  }

  // Ensure minimum of 2 sets per muscle
  for (const muscle of MUSCLE_GROUPS) {
    baseTargets[muscle] = Math.max(2, baseTargets[muscle]);
  }

  return baseTargets as VolumeTargets;
}

/**
 * Returns volume targets adjusted upward to account for secondary-muscle contributions.
 *
 * The volume balancer counts primary muscles at 1× and secondary muscles at 0.5×.
 * The raw targets in computeVolumeTargets represent *direct* working sets only.
 * When comparing actual vs target we need them on the same scale, so we inflate
 * each target by `secondaryFactor` (default 1.3 - i.e. expect ~30% of a muscle's
 * total weekly sets to come in as secondary contributions from other exercises).
 *
 * Example: back target = 16 direct sets.  With squats, rows being secondary to
 * shoulder/chest work, the "actual" metric typically reads ~16 + 30% ≈ 20-21.
 * The adjusted target is set to 16 × 1.3 = ~21.
 */
export function computeAdjustedVolumeTargets(
  goal: GoalType,
  split: SplitType,
  volumeLevel: VolumeLevel,
  difficulty: DifficultyType = 'intermediate',
  customTargets?: Record<string, number>,
  focusMuscles?: string[],
  secondaryFactor: number = 1.3
): VolumeTargets {
  const base = computeVolumeTargets(goal, split, volumeLevel, difficulty, customTargets, focusMuscles);
  const adjusted = { ...base };
  for (const muscle of MUSCLE_GROUPS) {
    adjusted[muscle] = Math.round(base[muscle] * secondaryFactor);
  }
  return adjusted;
}

export const PHASE_MODIFIERS: Record<PhaseType, { volume: number; intensity: number }> = {
  prep: { volume: 0.8, intensity: 1.0 },
  build: { volume: 1.0, intensity: 1.0 },
  peak: { volume: 1.15, intensity: 1.15 },
  deload: { volume: 0.6, intensity: 0.8 },
};

export const DIFFICULTY_CAPS: Record<DifficultyType, number> = {
  beginner: 5,
  intermediate: 6,
  advanced: 8,
};

export const GOAL_REP_RANGES: Record<GoalType, { sets: number; reps: string; rest: number; rpe: number }> = {
  strength: { sets: 5, reps: '3-5', rest: 240, rpe: 8 },
  hypertrophy: { sets: 3, reps: '8-12', rest: 150, rpe: 9 },
  'fat-loss': { sets: 3, reps: '12-15', rest: 90, rpe: 8 },
  endurance: { sets: 3, reps: '15-20', rest: 60, rpe: 7 },
  power: { sets: 5, reps: '1-3', rest: 240, rpe: 8 },
  'general-fitness': { sets: 3, reps: '10-12', rest: 120, rpe: 8 },
};

export const ISOLATION_REST_MULTIPLIER = 0.5;
export const MIN_REST_SECONDS = 30;

export const ACCESSORY_CATEGORIES: MovementCategory[] = [
  'push_triceps',
  'pull_biceps',
  'legs_calves',
  'core',
];

export function isAccessoryCategory(category: MovementCategory): boolean {
  return ACCESSORY_CATEGORIES.includes(category);
}

export function resolveProgrammingGoal(settingsGoal: GoalType, dayName?: string): GoalType {
  const name = (dayName ?? '').toLowerCase();
  if (name.includes('power')) {
    return settingsGoal === 'hypertrophy' || settingsGoal === 'general-fitness' ? 'strength' : 'power';
  }
  if (name.includes('hypertrophy') && (settingsGoal === 'strength' || settingsGoal === 'power')) {
    return 'hypertrophy';
  }
  return settingsGoal;
}

export function prescriptionFor(
  goal: GoalType,
  mechanic: string | null,
  category?: MovementCategory,
  volumeLevel: VolumeLevel = 'medium',
  difficulty: DifficultyType = 'intermediate'
): ExercisePrescription {
  const base = GOAL_REP_RANGES[goal] ?? GOAL_REP_RANGES.hypertrophy;
  const isolation = mechanic === 'isolation' || (category != null && isAccessoryCategory(category));

  let sets = base.sets;
  let reps = base.reps;
  let rest = base.rest;
  const rpe = isolation ? Math.max(7, base.rpe - 1) : base.rpe;

  if (isolation) {
    if (goal === 'strength' || goal === 'power') {
      sets = 3;
      reps = '8-12';
      rest = 150;
    } else if (goal === 'hypertrophy') {
      sets = 3;
      reps = '10-15';
      rest = 90;
    } else if (goal === 'fat-loss') {
      sets = 3;
      reps = '12-15';
      rest = 60;
    } else if (goal === 'endurance') {
      sets = 2;
      reps = '15-20';
      rest = 30;
    } else {
      sets = 3;
      reps = '10-15';
      rest = 60;
    }
  } else if (goal === 'hypertrophy') {
    sets = 3;
    reps = '8-12';
    rest = 150;
  } else if (goal === 'general-fitness') {
    sets = 3;
    reps = '8-12';
    rest = 120;
  }

  if (volumeLevel === 'low') {
    sets = Math.max(2, sets - 1);
  } else if (volumeLevel === 'high') {
    sets = Math.min(isolation ? 4 : 5, sets + 1);
  }

  if (difficulty === 'beginner') {
    sets = Math.max(2, isolation ? sets : sets - 1);
  } else if (difficulty === 'advanced' && !isolation && (goal === 'hypertrophy' || goal === 'strength')) {
    sets = Math.min(5, sets + (goal === 'hypertrophy' ? 1 : 0));
  }

  return { sets, reps, rest: Math.max(MIN_REST_SECONDS, rest), rpe };
}

export function calculateRestBetweenSets(goal: GoalType, mechanic: string | null): number {
  return prescriptionFor(goal, mechanic).rest;
}

export function exerciseFitsEquipment(
  equipment: string | null | undefined,
  isBodyweight: boolean | null | undefined,
  userEquipment: string[]
): boolean {
  const user = new Set(userEquipment.map((s) => s.trim().toLowerCase().replace(/[\s-]+/g, '_')));

  if (!equipment || equipment === 'bodyweight' || isBodyweight) {
    return user.has('bodyweight') || userEquipment.length > 0;
  }

  const eq = equipment.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (user.has(eq)) return true;

  if (eq === 'loop_band' && user.has('resistance_band')) return true;
  if (eq === 'pull_up_bar' && user.has('bodyweight')) return true;
  if (eq === 'flat_bench' && (user.has('barbell') || user.has('dumbbell'))) return true;

  return false;
}

export const GOAL_1RM_PERCENTAGES: Record<GoalType, { sets: number; reps: number; percentage: number }> = {
  strength: { sets: 3, reps: 5, percentage: 0.80 },
  hypertrophy: { sets: 3, reps: 10, percentage: 0.70 },
  power: { sets: 5, reps: 3, percentage: 0.85 },
  'fat-loss': { sets: 3, reps: 12, percentage: 0.65 },
  endurance: { sets: 3, reps: 15, percentage: 0.60 },
  'general-fitness': { sets: 3, reps: 10, percentage: 0.70 },
};

const REPDB_MUSCLE_GROUP_MAP: Record<string, string> = {
  pectoralis_major: 'chest', pectoralis: 'chest', chest: 'chest', serratus_anterior: 'chest',
  anterior_deltoid: 'shoulders', lateral_deltoid: 'shoulders', posterior_deltoid: 'shoulders', supraspinatus: 'shoulders', infraspinatus_teres_minor: 'shoulders', shoulder: 'shoulders', deltoid: 'shoulders', delts: 'shoulders',
  latissimus_dorsi: 'back', latissimus: 'back', lats: 'back', trapezius: 'back', traps: 'back', rhomboids: 'back', rhomboid: 'back', erector_spinae: 'back', quadratus_lumborum: 'back',
  biceps_brachii: 'biceps', bicep: 'biceps', biceps: 'biceps', brachialis: 'biceps', brachioradialis: 'biceps', forearm_flexors: 'biceps', forearm_extensors: 'biceps', forearms: 'biceps', forearm: 'biceps',
  triceps_brachii: 'triceps', tricep: 'triceps', triceps: 'triceps',
  quadriceps: 'quads', quad: 'quads', legs: 'quads',
  hamstrings: 'hamstrings', hamstring: 'hamstrings', hams: 'hamstrings',
  gluteus_maximus: 'glutes', gluteus_medius: 'glutes', gluteus: 'glutes', glutes: 'glutes', adductors: 'glutes', abductors: 'glutes', hip_flexors: 'glutes',
  gastrocnemius: 'calves', soleus: 'calves', tibialis_anterior: 'calves', calves: 'calves', calf: 'calves',
  rectus_abdominis: 'abs', obliques: 'abs', transverse_abdominis: 'abs', abs: 'abs',
};

/** Maps a RepDB anatomical muscle slug to a high-level generator MuscleGroup. */
export function normalizeToMuscleGroup(muscle: string): string {
  const key = muscle.toLowerCase().trim().replace(/[\s-]+/g, '_');
  return REPDB_MUSCLE_GROUP_MAP[key] ?? key;
}

export const LEVEL_VALUES: Record<DifficultyType, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

export const SPLIT_CONFIGS: Record<SplitType, SplitConfig> = {
  ppl: {
    key: 'ppl',
    name: 'Push/Pull/Legs',
    baseFrequency: 2,
    validDays: [3, 4, 5, 6],
    primaryDays: 6,
    templatePattern: 'cycling',
    requiresVariations: true,
    description: 'High frequency, 2×/muscle at 6 days',
    sortOrder: 1,
    variants: [
      { key: 'ppl-3', label: 'PPL 3-Day', daysPerWeek: 3, description: 'Push / Pull / Legs (1× frequency)', isPrimary: false },
      { key: 'ppl-4', label: 'PPL 4-Day', daysPerWeek: 4, description: 'Push / Pull / Legs / Push (upper emphasis)', isPrimary: false },
      { key: 'ppl-5', label: 'PPL 5-Day', daysPerWeek: 5, description: 'Push / Pull / Legs / Push / Pull', isPrimary: false },
      { key: 'ppl-6', label: 'PPL 6-Day', daysPerWeek: 6, description: 'Push / Pull / Legs × 2 (2× frequency)', isPrimary: true },
    ],
  },
  'upper-lower': {
    key: 'upper-lower',
    name: 'Upper/Lower',
    baseFrequency: 2,
    validDays: [2, 3, 4],
    primaryDays: 4,
    templatePattern: 'alternating',
    requiresVariations: true,
    description: 'Balanced, built-in recovery, A/B variations',
    sortOrder: 2,
    variants: [
      { key: 'ul-2', label: 'UL 2-Day', daysPerWeek: 2, description: 'Upper / Lower (1× frequency)', isPrimary: false },
      { key: 'ul-3', label: 'UL 3-Day', daysPerWeek: 3, description: 'Upper / Lower / Upper', isPrimary: false },
      { key: 'ul-4', label: 'UL 4-Day', daysPerWeek: 4, description: 'Upper A / Lower A / Upper B / Lower B (2× frequency)', isPrimary: true },
    ],
  },
  'full-body': {
    key: 'full-body',
    name: 'Full Body',
    baseFrequency: 3,
    validDays: [2, 3, 4],
    primaryDays: 3,
    templatePattern: 'cycling',
    requiresVariations: true,
    description: 'High frequency, 48h rest between sessions',
    sortOrder: 3,
    variants: [
      { key: 'fb-2', label: 'FB 2-Day', daysPerWeek: 2, description: 'Full Body A / B', isPrimary: false },
      { key: 'fb-3', label: 'FB 3-Day', daysPerWeek: 3, description: 'Full Body A / B / C (classic MWF)', isPrimary: true },
      { key: 'fb-4', label: 'FB 4-Day', daysPerWeek: 4, description: 'Full Body A / B / C / D (upper/lower emphasis)', isPrimary: false },
    ],
  },
  arnold: {
    key: 'arnold',
    name: 'Arnold Split',
    baseFrequency: 2,
    validDays: [3, 4, 5, 6],
    primaryDays: 6,
    templatePattern: 'cycling',
    requiresVariations: true,
    description: 'Antagonist pairing, upper-body emphasis',
    sortOrder: 5,
    variants: [
      { key: 'arnold-3', label: 'Arnold 3-Day', daysPerWeek: 3, description: 'Chest+Back / Shoulders+Arms / Legs (1× frequency)', isPrimary: false },
      { key: 'arnold-4', label: 'Arnold 4-Day', daysPerWeek: 4, description: 'Chest+Back / Shoulders+Arms / Legs / Chest+Back', isPrimary: false },
      { key: 'arnold-5', label: 'Arnold 5-Day', daysPerWeek: 5, description: 'Chest+Back / Shoulders+Arms / Legs / Chest+Back / Shoulders+Arms', isPrimary: false },
      { key: 'arnold-6', label: 'Arnold 6-Day', daysPerWeek: 6, description: 'Chest+Back / Shoulders+Arms / Legs × 2 (2× frequency)', isPrimary: true },
    ],
  },
  phul: {
    key: 'phul',
    name: 'PHUL (Power/Hypertrophy)',
    baseFrequency: 2,
    validDays: [4],
    primaryDays: 4,
    templatePattern: 'fixed',
    requiresVariations: false,
    description: 'Power + Hypertrophy hybrid, rigid 4-day structure',
    sortOrder: 6,
    variants: [
      { key: 'phul-4', label: 'PHUL 4-Day', daysPerWeek: 4, description: 'Upper Power / Lower Power / Upper Hyper / Lower Hyper', isPrimary: true },
    ],
  },
  bro: {
    key: 'bro',
    name: 'Bro Split',
    baseFrequency: 1,
    validDays: [3, 4, 5, 6, 7],
    primaryDays: 5,
    templatePattern: 'fixed',
    requiresVariations: false,
    description: 'One muscle group per day, high volume per session',
    sortOrder: 4,
    variants: [
      { key: 'bro-3', label: 'Bro 3-Day', daysPerWeek: 3, description: 'Upper / Lower / Full Body (condensed)', isPrimary: false },
      { key: 'bro-4', label: 'Bro 4-Day', daysPerWeek: 4, description: 'Chest+Tri / Back+Bi / Legs / Shoulders+Arms', isPrimary: false },
      { key: 'bro-5', label: 'Bro 5-Day', daysPerWeek: 5, description: 'Chest / Back / Legs / Shoulders / Arms (classic)', isPrimary: true },
      { key: 'bro-6', label: 'Bro 6-Day', daysPerWeek: 6, description: 'Chest / Back / Legs / Shoulders / Arms / Weak Points', isPrimary: false },
      { key: 'bro-7', label: 'Bro 7-Day', daysPerWeek: 7, description: 'Daily training with rotation', isPrimary: false },
    ],
  },
};

export function getSplitConfig(split: SplitType): SplitConfig {
  return SPLIT_CONFIGS[split];
}

export function getSplitVariant(split: SplitType, variantKey: string): SplitVariant | undefined {
  const config = SPLIT_CONFIGS[split];
  return config.variants.find(v => v.key === variantKey);
}

export function getPrimaryVariant(split: SplitType): SplitVariant {
  const config = SPLIT_CONFIGS[split];
  return config.variants.find(v => v.isPrimary) ?? config.variants[0];
}

export function validateSplitVariant(split: SplitType, variantKey: string): { valid: boolean; warning?: string } {
  const config = SPLIT_CONFIGS[split];
  const variant = config.variants.find(v => v.key === variantKey);
  if (!variant) {
    return { valid: false, warning: `Invalid variant ${variantKey} for ${split}` };
  }
  if (!variant.isPrimary) {
    return { valid: true, warning: `Non-standard: ${variant.label} (recommended: ${getPrimaryVariant(split).label})` };
  }
  return { valid: true };
}

export function getSplitsInOrder(): SplitConfig[] {
  return Object.values(SPLIT_CONFIGS).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getSplitKeysInOrder(): SplitType[] {
  return getSplitsInOrder().map(c => c.key);
}