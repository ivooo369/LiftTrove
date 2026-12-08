import { DbExercise } from '../../../models/database.types';
import type { GeneratorSettings, DayTemplate, TemplateSlot, DayTemplateGroup, ExercisePoolEntry, GeneratedProgramExercise, GeneratedProgramDay, GeneratedProgramMetrics, GeneratedProgram, ProgressionWeek, ProgressionStrategy, VolumeTargets, FallbackChain, RecencyData, ExercisePrescription, SplitVariant, SplitConfig, MesocycleBlock } from '../../../models/interfaces';
import type { MovementCategory, SplitType, GoalType, DifficultyType, PhaseType, ExerciseTypeFilter, VolumeLevel, PushPullBalance, MuscleGroup, TemplatePattern, ProgramDurationWeeks, PeriodizationModel, ProgressionModel, DeloadCadence, VolumeRampRate } from '../../../models/types';
export type { GeneratorSettings, DayTemplate, TemplateSlot, DayTemplateGroup, ExercisePoolEntry, GeneratedProgramExercise, GeneratedProgramDay, GeneratedProgramMetrics, GeneratedProgram, ProgressionWeek, ProgressionStrategy, VolumeTargets, FallbackChain, RecencyData, ExercisePrescription, SplitVariant, SplitConfig, MesocycleBlock } from '../../../models/interfaces';
export type { MovementCategory, SplitType, GoalType, DifficultyType, PhaseType, ExerciseTypeFilter, VolumeLevel, PushPullBalance, MuscleGroup, TemplatePattern, ProgramDurationWeeks, PeriodizationModel, ProgressionModel, DeloadCadence, VolumeRampRate } from '../../../models/types';


export { DbExercise };


export const FALLBACK_ONLY_EQUIPMENT = [
  'bodyweight',
  'resistance_band',
  'loop_band',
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

const GOAL_VOLUME_SCALES: Record<GoalType, number> = {
  hypertrophy: 1.0,
  strength: 0.85,
  power: 0.75,
  'fat-loss': 0.9,
  endurance: 0.95,
  'general-fitness': 1.0,
};

const UNIFIED_TIER_TARGETS: Record<VolumeLevel, VolumeTargets> = {
  low: {
    chest: 10,
    back: 12,
    shoulders: 8,
    biceps: 8,
    triceps: 8,
    quads: 10,
    hamstrings: 8,
    glutes: 8,
    calves: 6,
    abs: 6,
  },
  medium: {
    chest: 14,
    back: 16,
    shoulders: 12,
    biceps: 12,
    triceps: 12,
    quads: 14,
    hamstrings: 12,
    glutes: 12,
    calves: 8,
    abs: 8,
  },
  high: {
    chest: 18,
    back: 20,
    shoulders: 16,
    biceps: 16,
    triceps: 16,
    quads: 18,
    hamstrings: 16,
    glutes: 16,
    calves: 12,
    abs: 10,
  },
};

function getDifficultyVolumeMult(difficulty: DifficultyType): number {
  return difficulty === 'beginner' ? 0.7 : difficulty === 'advanced' ? 1.15 : 1.0;
}

function buildFocusMuscleSet(focusMuscles?: string[]): Set<MuscleGroup> {
  const result = new Set<MuscleGroup>();
  if (!focusMuscles?.length) return result;
  const aliasMap: Record<string, MuscleGroup> = {
    quadriceps: 'quads', quad: 'quads', legs: 'quads',
    lats: 'back', latissimus: 'back', trapezius: 'back', traps: 'back', rhomboids: 'back',
    gluteus: 'glutes', 'gluteus maximus': 'glutes', 'glute medius': 'glutes',
    abdominals: 'abs', abdominal: 'abs', obliques: 'abs', 'rectus abdominis': 'abs', core: 'abs',
    hamstring: 'hamstrings', hams: 'hamstrings',
    bicep: 'biceps', tricep: 'triceps',
    shoulder: 'shoulders', deltoid: 'shoulders', delts: 'shoulders',
    calf: 'calves',
  };
  for (const rawMuscle of focusMuscles) {
    const lower = rawMuscle.toLowerCase().trim();
    const group = aliasMap[lower] ?? (MUSCLE_GROUPS.includes(lower as MuscleGroup) ? (lower as MuscleGroup) : null);
    if (group) result.add(group);
  }
  return result;
}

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
      calves: 8,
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
      calves: 11,
      abs: 8,
    },
  };

  const baseTargets = { ...TIER_TARGETS[volumeLevel] };
  const goalScale = GOAL_VOLUME_SCALES[goal] ?? 1.0;
  const diffMult = getDifficultyVolumeMult(difficulty);
  const focusSet = buildFocusMuscleSet(focusMuscles);

  for (const muscle of MUSCLE_GROUPS) {
    const focusMult = focusSet.has(muscle) ? 1.25 : 1.0;
    const stackedMult = Math.min(diffMult * focusMult, 1.35);
    baseTargets[muscle] = Math.round(baseTargets[muscle] * stackedMult * goalScale);
    if (split === 'bro' || split === 'full-body') {
      baseTargets[muscle] = Math.min(12, baseTargets[muscle]);
    }
  }

  // Apply custom targets if provided (advanced override)
  if (customTargets) {
    for (const [muscle, value] of Object.entries(customTargets)) {
      if (baseTargets[muscle as MuscleGroup] !== undefined) {
        baseTargets[muscle as MuscleGroup] = value;
      }
    }
  }

  // Ensure minimum of 2 sets per muscle
  for (const muscle of MUSCLE_GROUPS) {
    baseTargets[muscle] = Math.max(2, baseTargets[muscle]);
  }

  return baseTargets as VolumeTargets;
}

export const MUSCLE_SECONDARY_FACTORS: Record<MuscleGroup, number> = {
  chest: 1.1,
  back: 1.15,
  shoulders: 1.2,
  biceps: 1.35,
  triceps: 1.35,
  quads: 1.1,
  hamstrings: 1.25,
  glutes: 1.3,
  calves: 1.05,
  abs: 1.15,
};

/**
 * Returns unified weekly volume targets (1x primary + weighted secondary) directly from
 * UNIFIED_TIER_TARGETS, applying capped Difficulty x Focus before Goal scaling and 1:1 custom overrides.
 */
export function computeAdjustedVolumeTargets(
  goal: GoalType,
  split: SplitType,
  volumeLevel: VolumeLevel,
  difficulty: DifficultyType = 'intermediate',
  customTargets?: Record<string, number>,
  focusMuscles?: string[],
  secondaryFactor?: number
): VolumeTargets {
  const adjusted = { ...UNIFIED_TIER_TARGETS[volumeLevel] };
  const goalScale = GOAL_VOLUME_SCALES[goal] ?? 1.0;
  const diffMult = getDifficultyVolumeMult(difficulty);
  const focusSet = buildFocusMuscleSet(focusMuscles);

  for (const muscle of MUSCLE_GROUPS) {
    const focusMult = focusSet.has(muscle) ? 1.25 : 1.0;
    // Cap stacked Difficulty x Focus at 1.35x before Goal scaling to preserve goal recovery budgets
    const stackedMult = Math.min(diffMult * focusMult, 1.35);
    let val = Math.round(adjusted[muscle] * stackedMult * goalScale);
    if (secondaryFactor !== undefined) {
      val = Math.round(computeVolumeTargets(goal, split, volumeLevel, difficulty, undefined, focusMuscles)[muscle] * secondaryFactor);
    } else if (split === 'bro' || split === 'full-body') {
      // Single-exposure (Bro) and 3-day Full Body guardrail (~12 direct + spillover) prevents junk-volume spikes
      val = Math.min(14, val);
    }
    adjusted[muscle] = Math.max(2, val);
  }

  if (customTargets) {
    for (const [muscle, value] of Object.entries(customTargets)) {
      if (adjusted[muscle as MuscleGroup] !== undefined) {
        adjusted[muscle as MuscleGroup] = Math.max(2, value);
      }
    }
  }
  return adjusted;
}

export const PHASE_MODIFIERS: Record<PhaseType, { volume: number; intensity: number }> = {
  prep: { volume: 0.85, intensity: 1.0 },
  build: { volume: 1.0, intensity: 1.0 },
  peak: { volume: 0.9, intensity: 1.15 },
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

  const isHeavyLowRepCompound = !isolation && (goal === 'strength' || goal === 'power');
  const maxCompoundSets = isHeavyLowRepCompound ? 5 : 4;

  if (volumeLevel === 'low') {
    sets = Math.max(2, sets - 1);
  } else if (volumeLevel === 'high') {
    sets = Math.min(isolation ? 4 : maxCompoundSets, sets + 1);
  }

  if (difficulty === 'beginner') {
    sets = Math.max(2, isolation ? sets : sets - 1);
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
  gluteus_maximus: 'glutes', gluteus_medius: 'glutes', gluteus: 'glutes', glutes: 'glutes', adductors: 'glutes', abductors: 'glutes',
  gastrocnemius: 'calves', soleus: 'calves', tibialis_anterior: 'calves', calves: 'calves', calf: 'calves',
  rectus_abdominis: 'abs', obliques: 'abs', transverse_abdominis: 'abs', hip_flexors: 'abs', abs: 'abs',
};

/** Maps a RepDB anatomical muscle slug to a high-level generator MuscleGroup. */
export function normalizeToMuscleGroup(muscle: string): string {
  const key = muscle.toLowerCase().trim().replace(/[\s-]+/g, '_');
  return REPDB_MUSCLE_GROUP_MAP[key] ?? key;
}

function normalizeMuscleSlug(raw: string): string {
  return raw.toLowerCase().trim().replace(/[\s-]+/g, '_');
}

function extractBiomechanicalContext(ex: DbExercise) {
  const primary = (ex.primary_muscles ?? []).map(normalizeMuscleSlug);
  const secondary = (ex.secondary_muscles ?? []).map(normalizeMuscleSlug);
  const nameLower = (ex.name_en ?? '').toLowerCase();

  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary);
  const allSet = new Set([...primary, ...secondary]);

  const hasQuadPrimary = primarySet.has('quadriceps') || primarySet.has('quads');
  const hasHamstringPrimary = primarySet.has('hamstrings');
  const hasGlutePrimary = primarySet.has('gluteus_maximus') || primarySet.has('glutes');
  const hasChestPrimary = primarySet.has('pectoralis_major') || primarySet.has('chest');
  const hasBackPrimary =
    primarySet.has('latissimus_dorsi') || primarySet.has('lats') || primarySet.has('rhomboids');
  const hasTricepPrimary = primarySet.has('triceps_brachii') || primarySet.has('triceps');
  const hasAnteriorDeltPrimary = primarySet.has('anterior_deltoid');
  const hasLateralDeltPrimary = primarySet.has('lateral_deltoid');
  const hasShoulderPrimary = hasAnteriorDeltPrimary || hasLateralDeltPrimary;
  const hasCorePrimary =
    primarySet.has('rectus_abdominis') ||
    primarySet.has('transverse_abdominis') ||
    primarySet.has('obliques') ||
    primarySet.has('abs');

  const isDeadliftPattern =
    /\b(deadlift|rdl|romanian|good morning|pull-through|pull through|kettlebell swing)\b/.test(
      nameLower
    );
  const isGluteFocusLift =
    nameLower.includes('hip thrust') || nameLower.includes('glute bridge');
  const isQuadKneeCompound = hasQuadPrimary && !isDeadliftPattern;
  const isFrontSquat = nameLower.includes('front squat');
  const isLegPressOnly = nameLower.includes('leg press');
  const isPullover = nameLower.includes('pullover');
  const isKneeCurl =
    /\b(leg curl|hamstring curl|nordic|glute ham|ball leg curl|seated leg curl|lying leg curl)\b/.test(
      nameLower
    );
  const isGluteBiasLegPress =
    hasGlutePrimary &&
    !hasQuadPrimary &&
    !isDeadliftPattern &&
    !isGluteFocusLift &&
    /\b(leg press|squat|lunge|step)\b/.test(nameLower);
  const isCoreOnlyPrimary =
    hasCorePrimary && !hasChestPrimary && !hasQuadPrimary && !hasBackPrimary && !hasShoulderPrimary;
  const isInclineOrOverhead =
    nameLower.includes('incline') || nameLower.includes('overhead') || nameLower.includes('shoulder');

  const isPronated =
    /\b(pull-up|pull-ups|pull up|pull ups|reverse curl|pronated|overhand)\b/.test(nameLower) &&
    !/\b(chin-up|chin-ups|chin up|chin ups|underhand|supinated|reverse-grip)\b/.test(nameLower);
  const isWideOrFlaredRow =
    /\b(chest-supported|t-bar|bent-over|bent over|wide-grip|wide grip|pendlay|seal row|rear delt row|face pull|reverse fly|band pull)\b/.test(
      nameLower
    ) && /\b(row|pull|fly)\b/.test(nameLower);
  const isSupinatedChinUp =
    /\b(chin-ups?|chin ups?|underhand pulldown|reverse-grip pulldown|supinated pulldown)\b/.test(
      nameLower
    );
  const isHorizontalRow = nameLower.includes('row');
  const staticForearmCount = ['forearm_flexors', 'forearm_extensors', 'forearms'].filter((s) =>
    secondarySet.has(s)
  ).length;
  const staticCoreStabilizerCount = ['obliques', 'transverse_abdominis'].filter((s) =>
    secondarySet.has(s)
  ).length;
  const isNarrowSquat =
    nameLower.includes('narrow') ||
    nameLower.includes('close-stance') ||
    nameLower.includes('hack squat');
  const isHipAbduction = /\b(abduction|clamshell|fire hydrant|lateral walk|sumo walk)\b/.test(
    nameLower
  );
  const isBentKneeCalf =
    nameLower.includes('seated') || nameLower.includes('bent-knee') || nameLower.includes('bent knee');
  const hasPairedUpperBackSecondary =
    secondarySet.has('rhomboids') && secondarySet.has('trapezius');
  const hasPairedLateralHip =
    (primarySet.has('gluteus_medius') && primarySet.has('abductors')) ||
    (secondarySet.has('gluteus_medius') && secondarySet.has('abductors'));

  return {
    primary,
    secondary,
    nameLower,
    primarySet,
    secondarySet,
    allSet,
    hasQuadPrimary,
    hasHamstringPrimary,
    hasGlutePrimary,
    hasChestPrimary,
    hasBackPrimary,
    hasTricepPrimary,
    hasAnteriorDeltPrimary,
    hasLateralDeltPrimary,
    hasShoulderPrimary,
    hasCorePrimary,
    isDeadliftPattern,
    isGluteFocusLift,
    isQuadKneeCompound,
    isFrontSquat,
    isLegPressOnly,
    isPullover,
    isKneeCurl,
    isGluteBiasLegPress,
    isCoreOnlyPrimary,
    isInclineOrOverhead,
    isPronated,
    isSupinatedChinUp,
    isWideOrFlaredRow,
    isHorizontalRow,
    staticForearmCount,
    staticCoreStabilizerCount,
    isNarrowSquat,
    isHipAbduction,
    isBentKneeCalf,
    hasPairedUpperBackSecondary,
    hasPairedLateralHip,
    isUnilateral: Boolean(ex.is_unilateral),
  };
}

/**
 * Computes biomechanically calibrated per-set direct/indirect contributions for an exercise,
 * correcting RepDB anatomical tags where stabilizers or synergists would otherwise overcount.
 */
export function calculateExerciseMuscleContributions(
  ex: DbExercise
): Record<string, { direct: number; indirect: number }> {
  const result: Record<string, { direct: number; indirect: number }> = {};
  const ctx = extractBiomechanicalContext(ex);

  const addContribution = (muscleGroup: string, weight: number, isDirect: boolean) => {
    if (weight <= 0) return;
    const entry = result[muscleGroup] ?? { direct: 0, indirect: 0 };
    if (isDirect) {
      entry.direct = Math.max(entry.direct, weight);
      entry.indirect = 0;
    } else if (entry.direct === 0) {
      entry.indirect = Math.max(entry.indirect, weight);
    }
    result[muscleGroup] = entry;
  };

  for (const slug of ctx.primary) {
    const group = normalizeToMuscleGroup(slug);
    const weight = calculateApiMuscleWeight(slug, true, ctx, true);
    const isDirect =
      slug !== 'erector_spinae' &&
      slug !== 'quadratus_lumborum' &&
      !(group === 'glutes' && ctx.isQuadKneeCompound && !ctx.isGluteFocusLift);
    addContribution(group, weight, isDirect);
  }

  for (const slug of ctx.secondary) {
    const group = normalizeToMuscleGroup(slug);
    const weight = calculateApiMuscleWeight(slug, false, ctx, true);
    addContribution(group, weight, false);
  }

  return result;
}

export interface SubpartContributionSpec {
  parent: MuscleGroup;
  key: string;
  label: string;
  direct: number;
  indirect: number;
}

/**
 * Computes scientifically calibrated per-set sub-part (head/region) contributions for an exercise,
 * combining exact RepDB anatomical slugs with biomechanical angle/joint mechanics for broad tags.
 */
export function calculateExerciseMuscleSubpartContributions(
  ex: DbExercise
): SubpartContributionSpec[] {
  const ctx = extractBiomechanicalContext(ex);
  const { nameLower, primarySet, allSet } = ctx;

  const map = new Map<string, SubpartContributionSpec>();
  const addSub = (
    parent: MuscleGroup,
    key: string,
    label: string,
    weight: number,
    isDirect: boolean
  ) => {
    const id = `${parent}:${key}`;
    const existing = map.get(id) ?? { parent, key, label, direct: 0, indirect: 0 };
    if (isDirect) {
      existing.direct = Math.max(existing.direct, weight);
      existing.indirect = 0;
    } else if (existing.direct === 0) {
      existing.indirect = Math.max(existing.indirect, weight);
    }
    map.set(id, existing);
  };

  // Helper to apply regional chest split based on line of pull / torso angle
  const applyChestRegions = (scale: number, isDirect: boolean) => {
    const isPushUp = nameLower.includes('push-up') || nameLower.includes('pushup');
    // Decline push-ups (feet elevated) angle upward -> clavicular/upper chest; incline push-ups (hands high) -> lower chest
    const isUpperAngle =
      (isPushUp && nameLower.includes('decline')) ||
      (!isPushUp && (nameLower.includes('incline') || nameLower.includes('low-to-high') || nameLower.includes('low to high') || nameLower.includes('landmine') || nameLower.includes('reverse grip') || nameLower.includes('reverse-grip')));
    const isLowerAngle =
      (isPushUp && nameLower.includes('incline')) ||
      (!isPushUp &&
        (nameLower.includes('decline') ||
          nameLower.includes('dip') ||
          nameLower.includes('high-to-low') ||
          nameLower.includes('high to low') ||
          ctx.isPullover));

    if (ctx.isPullover) {
      // Pullovers load sternocostal mid-fibers predominantly alongside lower/upper chest
      addSub('chest', 'mid_chest', 'Mid Chest', 1.0 * scale, isDirect);
      addSub('chest', 'lower_chest', 'Lower Chest', 0.45 * scale, false);
      addSub('chest', 'upper_chest', 'Upper Chest', 0.36 * scale, false);
    } else if (isPushUp && nameLower.includes('decline')) {
      // Feet-elevated push-ups increase clavicular flexion demand (45% Upper / 40% Mid / 15% Lower)
      addSub('chest', 'upper_chest', 'Upper Chest', 1.0 * scale, isDirect);
      addSub('chest', 'mid_chest', 'Mid Chest', 0.89 * scale, false);
      addSub('chest', 'lower_chest', 'Lower Chest', 0.33 * scale, false);
    } else if (isUpperAngle) {
      addSub('chest', 'upper_chest', 'Upper Chest', 1.0 * scale, isDirect);
      addSub('chest', 'mid_chest', 'Mid Chest', 0.65 * scale, false);
    } else if (isLowerAngle) {
      addSub('chest', 'lower_chest', 'Lower Chest', 1.0 * scale, isDirect);
      addSub('chest', 'mid_chest', 'Mid Chest', 0.65 * scale, false);
    } else {
      // Sternocostal fibers carry the largest muscle volume (Mid 54%, Lower 24%, Upper 22%)
      addSub('chest', 'mid_chest', 'Mid Chest', 1.0 * scale, isDirect);
      addSub('chest', 'lower_chest', 'Lower Chest', 0.45 * scale, false);
      addSub('chest', 'upper_chest', 'Upper Chest', 0.4 * scale, false);
    }
  };

  // Helper to apply triceps head emphasis across all 3 heads (Maeo et al. 2022/2023; Brandão et al. 2020)
  const applyTricepHeads = (scale: number, isDirect: boolean) => {
    const isOverheadCarry = nameLower.includes('overhead carry');
    const isActiveOverheadExtension =
      !isOverheadCarry &&
      !ctx.isPullover &&
      ex.category !== 'stretching' &&
      (nameLower.includes('overhead') ||
        nameLower.includes('french press') ||
        (nameLower.includes('tricep') &&
          (nameLower.includes('seated') || nameLower.includes('standing')) &&
          nameLower.includes('extension')));
    const isSkullcrusher =
      nameLower.includes('skull') || nameLower.includes('lying tricep');
    const isKickback = nameLower.includes('kickback');

    if (ctx.isPullover) {
      // Pullovers place shoulder-extension stabilization almost exclusively on the biarticular Long Head (60/20/20)
      addSub('triceps', 'long_head', 'Long Head', 1.0 * scale, isDirect);
      addSub('triceps', 'lateral_head', 'Lateral Head', 0.33 * scale, false);
      addSub('triceps', 'medial_head', 'Medial Head', 0.33 * scale, false);
    } else if (isOverheadCarry) {
      // Overhead isometric elbow lockout stabilizes all 3 heads with mild long-head stretch (40/30/30)
      addSub('triceps', 'long_head', 'Long Head', 1.0 * scale, false);
      addSub('triceps', 'lateral_head', 'Lateral Head', 0.75 * scale, false);
      addSub('triceps', 'medial_head', 'Medial Head', 0.75 * scale, false);
    } else if (isActiveOverheadExtension) {
      // Overhead long-head elbow extension yields ~45% Long / 30% Lateral / 25% Medial
      addSub('triceps', 'long_head', 'Long Head', 1.0 * scale, isDirect);
      addSub('triceps', 'lateral_head', 'Lateral Head', 0.67 * scale, false);
      addSub('triceps', 'medial_head', 'Medial Head', 0.55 * scale, false);
    } else if (isSkullcrusher) {
      // Lying elbow extension (~90 deg shoulder flexion) splits evenly between Long & Lateral heads
      addSub('triceps', 'long_head', 'Long Head', 1.0 * scale, isDirect);
      addSub('triceps', 'lateral_head', 'Lateral Head', 1.0 * scale, isDirect);
      addSub('triceps', 'medial_head', 'Medial Head', 0.86 * scale, false);
    } else if (isKickback) {
      // Shoulder hyperextension behind torso recruits Long Head strongly alongside Lateral Head
      addSub('triceps', 'lateral_head', 'Lateral Head', 1.0 * scale, isDirect);
      addSub('triceps', 'long_head', 'Long Head', 0.88 * scale, isDirect);
      addSub('triceps', 'medial_head', 'Medial Head', 0.62 * scale, false);
    } else {
      // Pushdowns, reverse-grip (ulna doesn't pronate/supinate), presses, and dips: 45% Lat / 35% Med / 20% Long
      addSub('triceps', 'lateral_head', 'Lateral Head', 1.0 * scale, isDirect);
      addSub('triceps', 'medial_head', 'Medial Head', 0.78 * scale, false);
      addSub('triceps', 'long_head', 'Long Head', 0.44 * scale, false);
    }
  };

  const applyQuadRegions = (scale: number, isDirect: boolean) => {
    // Vasti comprise ~80% of quad volume vs ~20% Rectus Femoris:
    // Leg extensions: 65% Vasti / 35% RF; squats/presses: 80% Vasti / 20% RF
    const isKneeIsolation = /\b(leg extension|sissy squat)\b/.test(nameLower);
    addSub('quads', 'vasti', 'Vasti (Outer, Inner & Deep)', 1.0 * scale, isDirect);
    addSub(
      'quads',
      'rectus_femoris',
      'Central Front Thigh',
      (isKneeIsolation ? 0.54 : 0.25) * scale,
      isDirect && isKneeIsolation
    );
  };

  const applyHamstringActions = (scale: number, isDirect: boolean) => {
    const isNordicOrGhr = /\b(nordic|glute ham)\b/.test(nameLower);
    const isKneeCurl =
      ctx.isKneeCurl ||
      /\b(leg curl|hamstring curl|ball leg curl|seated leg curl|lying leg curl)\b/.test(nameLower);
    if (isKneeCurl) {
      // Seated curls lengthen biarticular hamstrings at the hip (60/40) vs prone/lying curls (70/30; Maeo et al. 2021)
      const isLongLengthCurl = nameLower.includes('seated') || isNordicOrGhr;
      addSub('hamstrings', 'lower_hamstrings', 'Lower Hamstrings', 1.0 * scale, isDirect);
      addSub(
        'hamstrings',
        'upper_hamstrings',
        'Upper Hamstrings',
        (isLongLengthCurl ? 0.67 : 0.43) * scale,
        false
      );
    } else {
      // Hip hinges & compound lifts: 65% Upper / 35% Lower
      addSub('hamstrings', 'upper_hamstrings', 'Upper Hamstrings', 1.0 * scale, isDirect);
      addSub('hamstrings', 'lower_hamstrings', 'Lower Hamstrings', 0.54 * scale, false);
    }
  };

  const processSlug = (slug: string, isPrimary: boolean) => {
    const baseScale = isPrimary ? 1.0 : 0.5;
    const w = calculateApiMuscleWeight(slug, isPrimary, ctx, true);

    switch (slug) {
      // Chest
      case 'pectoralis_major':
      case 'chest':
        if (!isPrimary && ctx.hasAnteriorDeltPrimary && !ctx.hasChestPrimary) {
          addSub('chest', 'upper_chest', 'Upper Chest', 0.25, false);
        } else {
          applyChestRegions(w, isPrimary);
        }
        break;
      case 'serratus_anterior':
        if (w <= 0) break;
        addSub('chest', 'serratus', 'Serratus (Ribs)', w, isPrimary);
        break;
      // Shoulders
      case 'anterior_deltoid':
        addSub('shoulders', 'front_delt', 'Front Delts', w, isPrimary);
        break;
      case 'lateral_deltoid':
        addSub('shoulders', 'side_delt', 'Side Delts', w, isPrimary);
        break;
      case 'posterior_deltoid':
        addSub('shoulders', 'rear_delt', 'Rear Delts', w, isPrimary);
        break;
      case 'supraspinatus':
      case 'infraspinatus_teres_minor':
        addSub('shoulders', 'rotator_cuff', 'Rotator Cuff', isPrimary ? 1.0 : 0.35, isPrimary);
        break;
      // Back
      case 'latissimus_dorsi':
      case 'lats':
        addSub('back', 'lats', 'Lats', w, isPrimary);
        break;
      case 'rhomboids':
        addSub('back', 'rhomboids', 'Mid-Back', w, isPrimary);
        break;
      case 'trapezius':
      case 'traps':
        addSub('back', 'traps', 'Traps', w, isPrimary);
        break;
      case 'erector_spinae':
      case 'quadratus_lumborum':
        addSub('back', 'lower_back', 'Lower Back', w, false);
        break;
      // Biceps & Forearms
      case 'biceps_brachii':
      case 'biceps':
        addSub('biceps', 'biceps_brachii', 'Biceps', w, isPrimary);
        break;
      case 'brachialis':
        addSub('biceps', 'brachialis', 'Lower / Outer Biceps', w, isPrimary);
        break;
      case 'brachioradialis':
        addSub('biceps', 'forearms', 'Forearms', w, isPrimary);
        break;
      case 'forearm_flexors':
      case 'forearm_extensors':
      case 'forearms':
        addSub('biceps', 'forearms', 'Forearms (Grip)', isPrimary ? 0.75 : 0.25, false);
        break;
      // Triceps
      case 'triceps_brachii':
      case 'triceps':
        applyTricepHeads(w, isPrimary);
        break;
      // Quads & Hamstrings
      case 'quadriceps':
      case 'quads':
        applyQuadRegions(w, isPrimary);
        break;
      case 'hamstrings':
        applyHamstringActions(w, isPrimary);
        break;
      // Glutes
      case 'gluteus_maximus':
      case 'glutes': {
        const gluteDirect =
          isPrimary && !ctx.isFrontSquat && (!ctx.isQuadKneeCompound || ctx.isGluteFocusLift);
        addSub('glutes', 'glute_max', 'Main Glutes', w, gluteDirect);
        break;
      }
      case 'gluteus_medius':
      case 'abductors':
        addSub('glutes', 'glute_med', 'Side Glutes', w, isPrimary);
        break;
      case 'adductors':
        addSub('glutes', 'inner_thigh', 'Inner Thighs', w, isPrimary);
        break;
      // Calves & Shin
      case 'gastrocnemius': {
        const isSeatedBent = nameLower.includes('seated');
        addSub('calves', 'gastroc', 'Upper Calves', w, isPrimary && !isSeatedBent);
        break;
      }
      case 'soleus': {
        const isStandingStraight = allSet.has('gastrocnemius') && !nameLower.includes('seated');
        addSub('calves', 'soleus', 'Lower Calves', w, isPrimary && !isStandingStraight);
        break;
      }
      case 'tibialis_anterior':
        addSub('calves', 'shins', 'Front Shins', baseScale, isPrimary);
        break;
      // Abs
      case 'rectus_abdominis':
      case 'abs':
        addSub('abs', 'rectus_abs', 'Front Abs', baseScale, isPrimary);
        break;
      case 'transverse_abdominis':
        addSub('abs', 'deep_core', 'Deep Core', baseScale, isPrimary);
        break;
      case 'obliques':
        addSub('abs', 'obliques', 'Side Abs', baseScale, isPrimary);
        break;
      case 'hip_flexors':
        addSub('abs', 'hip_flexors', 'Hip Flexors', isPrimary ? 0.75 : 0.25, isPrimary);
        break;
    }
  };

  for (const slug of ctx.primary) processSlug(slug, true);
  for (const slug of ctx.secondary) processSlug(slug, false);

  return Array.from(map.values());
}

export interface ExerciseMuscleSubpartShare {
  key: string;
  label: string;
  percent: number;
}

export interface ExerciseMuscleBreakdownGroup {
  muscle: string;
  label: string;
  percent: number;
  isPrimary: boolean;
  subparts: ExerciseMuscleSubpartShare[];
}

const API_MUSCLE_LABELS: Record<string, string> = {
  pectoralis_major: 'Chest',
  chest: 'Chest',
  serratus_anterior: 'Serratus',
  anterior_deltoid: 'Front Delts',
  lateral_deltoid: 'Side Delts',
  posterior_deltoid: 'Rear Delts',
  shoulders: 'Shoulders',
  deltoids: 'Delts',
  infraspinatus_teres_minor: 'Rear Rotator Cuff',
  supraspinatus: 'Upper Rotator Cuff',
  latissimus_dorsi: 'Lats',
  lats: 'Lats',
  trapezius: 'Traps',
  traps: 'Traps',
  rhomboids: 'Rhomboids',
  erector_spinae: 'Lower Back',
  quadratus_lumborum: 'Deep Lower Back',
  neck: 'Neck',
  biceps_brachii: 'Biceps',
  biceps: 'Biceps',
  triceps_brachii: 'Triceps',
  triceps: 'Triceps',
  brachialis: 'Brachialis',
  brachioradialis: 'Top Forearm',
  forearm_flexors: 'Forearm Flexors',
  forearm_extensors: 'Forearm Extensors',
  forearms: 'Forearms',
  rectus_abdominis: 'Abs',
  abs: 'Abs',
  obliques: 'Obliques',
  transverse_abdominis: 'Deep Core',
  gluteus_maximus: 'Glutes',
  glutes: 'Glutes',
  gluteus_medius: 'Side Glutes',
  abductors: 'Hip Abductors',
  adductors: 'Inner Thighs',
  hip_flexors: 'Hip Flexors',
  quadriceps: 'Quads',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  gastrocnemius: 'Upper Calves',
  soleus: 'Lower Calves',
  calves: 'Calves',
  tibialis_anterior: 'Shins',
};

function formatApiMuscleLabel(slug: string): string {
  return (
    API_MUSCLE_LABELS[slug] ??
    slug.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function calculateApiMuscleWeight(
  slug: string,
  isPrimary: boolean,
  ctx: ReturnType<typeof extractBiomechanicalContext>,
  forVolumeMetrics = false
): number {
  const baseScale = isPrimary ? 1.0 : 0.5;

  switch (slug) {
    case 'erector_spinae':
      if (ctx.isFrontSquat) return 0.2;
      return isPrimary ? (forVolumeMetrics ? 0.35 : 0.65) : 0.25;

    case 'quadratus_lumborum':
      if (ctx.isCoreOnlyPrimary) return isPrimary ? 1.0 : 0.5;
      if (ctx.isUnilateral) return isPrimary ? 0.65 : 0.35;
      return 0.25;

    case 'forearm_flexors':
    case 'forearm_extensors':
    case 'forearms':
      if (isPrimary) return 1.0;
      if (forVolumeMetrics) return 0;
      return Math.round((0.15 / Math.max(1, ctx.staticForearmCount)) * 1000) / 1000;

    case 'brachioradialis':
      if (isPrimary) return 1.0;
      return ctx.isPronated ? 0.65 : 0.5;

    case 'biceps_brachii':
    case 'biceps':
      if (ctx.isSupinatedChinUp) return 0.65;
      if (!isPrimary && ctx.isPronated) return 0.35;
      if (isPrimary && ctx.nameLower.includes('reverse')) return 0.6;
      return baseScale;

    case 'serratus_anterior':
      if (isPrimary) return 1.0;
      if (ctx.allSet.has('pectoralis_major') || ctx.allSet.has('chest')) return 0.2;
      return forVolumeMetrics ? 0 : 0.15;

    case 'pectoralis_major':
    case 'chest':
      if (!isPrimary && ctx.isCoreOnlyPrimary) return 0.2;
      if (!isPrimary && ctx.hasAnteriorDeltPrimary && !ctx.hasChestPrimary) return 0.25;
      if (!isPrimary && ctx.hasTricepPrimary && !ctx.hasChestPrimary) {
        // Pressing variations (Close-Grip Bench) recruit pectorals heavily (~0.70x) vs upright Bench Dips (~0.45x)
        return /\b(bench press|floor press|push-up|pushup|press)\b/.test(ctx.nameLower) ? 0.7 : 0.45;
      }
      if (isPrimary && ctx.isPullover && ctx.hasBackPrimary) return 0.8;
      return baseScale;

    case 'anterior_deltoid':
      if (!isPrimary && ctx.isCoreOnlyPrimary) return 0.2;
      if (!isPrimary && ctx.hasTricepPrimary && !ctx.allSet.has('pectoralis_major') && !ctx.allSet.has('chest')) {
        return 0.15;
      }
      if (
        !isPrimary &&
        ((ctx.hasChestPrimary && !ctx.isInclineOrOverhead) ||
          ctx.hasTricepPrimary ||
          (ctx.hasLateralDeltPrimary && !ctx.hasAnteriorDeltPrimary))
      ) {
        return 0.25;
      }
      return baseScale;

    case 'lateral_deltoid':
      // Overhead presses strongly recruit lateral delts in scapular-plane abduction (0.75x)
      return isPrimary && ctx.hasAnteriorDeltPrimary ? 0.75 : baseScale;

    case 'posterior_deltoid':
      if (!isPrimary && ctx.hasBackPrimary) {
        if (ctx.isWideOrFlaredRow) return 0.55;
        if (ctx.isHorizontalRow) return 0.35;
        return 0.25;
      }
      return baseScale;

    case 'supraspinatus':
    case 'infraspinatus_teres_minor':
      return isPrimary ? 1.0 : 0.25;

    case 'rhomboids':
      if (!isPrimary && ctx.isHorizontalRow) {
        if (ctx.primarySet.has('trapezius')) return 0.25;
        if (ctx.hasBackPrimary && ctx.hasPairedUpperBackSecondary) return 0.35;
      }
      return baseScale;

    case 'trapezius':
    case 'traps':
      if (!isPrimary && ctx.hasShoulderPrimary) return 0.25;
      if (!isPrimary && ctx.isDeadliftPattern) return 0.35;
      if (!isPrimary && ctx.isHorizontalRow) {
        if (ctx.primarySet.has('rhomboids')) return 0.25;
        if (ctx.hasBackPrimary && ctx.hasPairedUpperBackSecondary) return 0.35;
      }
      return baseScale;

    case 'latissimus_dorsi':
    case 'lats':
      return !isPrimary && ctx.isCoreOnlyPrimary ? 0.2 : baseScale;

    case 'triceps_brachii':
    case 'triceps':
      if (!isPrimary && ctx.isCoreOnlyPrimary) return 0.2;
      if (!isPrimary && ctx.isPullover) return 0.25;
      return baseScale;

    case 'quadriceps':
    case 'quads':
      if (!isPrimary && ctx.isCoreOnlyPrimary) return 0.2;
      if (!isPrimary && ctx.isGluteFocusLift) return 0.1;
      if (!isPrimary && ctx.isGluteBiasLegPress) return 0.75;
      return baseScale;

    case 'hamstrings':
      // Squats/lunges/leg-presses exhibit Lombard's paradox (~0% net hypertrophy; Kubo et al. 2019)
      if (!isPrimary && ctx.isQuadKneeCompound) return 0.05;
      if (!isPrimary && ctx.isGluteFocusLift) return 0.25;
      if (!isPrimary && ctx.isGluteBiasLegPress) return 0.25;
      return baseScale;

    case 'gluteus_maximus':
    case 'glutes':
      if (ctx.isFrontSquat) return 0.45;
      if (ctx.isQuadKneeCompound && !ctx.isGluteFocusLift) {
        return ctx.isLegPressOnly ? 0.5 : 0.65;
      }
      if (!isPrimary && ctx.isCoreOnlyPrimary) return 0.2;
      if (!isPrimary && ctx.isKneeCurl) return 0.15;
      return baseScale;

    case 'gluteus_medius':
      if (ctx.hasPairedLateralHip) return isPrimary ? 0.6 : 0.3;
      return baseScale;

    case 'abductors':
      if (ctx.hasPairedLateralHip) return isPrimary ? 0.4 : 0.2;
      return baseScale;

    case 'adductors':
      if (!isPrimary && ctx.isNarrowSquat) return 0.25;
      return baseScale;

    case 'obliques':
    case 'transverse_abdominis':
      if (!isPrimary && !ctx.hasCorePrimary) {
        return Math.round((0.15 / Math.max(1, ctx.staticCoreStabilizerCount)) * 1000) / 1000;
      }
      return baseScale;

    case 'gastrocnemius':
      if (!isPrimary && ctx.isQuadKneeCompound) return 0.1;
      if (
        !isPrimary &&
        (ctx.isKneeCurl || (ctx.hasHamstringPrimary && !ctx.hasQuadPrimary && !ctx.hasGlutePrimary))
      ) {
        return 0.2;
      }
      return ctx.isBentKneeCalf ? 0.25 : baseScale;

    case 'soleus':
      if (!isPrimary && ctx.isQuadKneeCompound) return 0.1;
      if (
        !isPrimary &&
        (ctx.isKneeCurl || (ctx.hasHamstringPrimary && !ctx.hasQuadPrimary && !ctx.hasGlutePrimary))
      ) {
        return 0.1;
      }
      return ctx.allSet.has('gastrocnemius') && !ctx.isBentKneeCalf ? 0.5 : baseScale;

    case 'hip_flexors':
      return isPrimary ? 0.75 : 0.25;

    default:
      return baseScale;
  }
}

function distributeExactPercentages(weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (w / total) * 100);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ frac: v - floored[i], i }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder && k < order.length; k++) {
    floored[order[k].i] += 1;
  }
  return floored;
}

const BROAD_SUBPART_PARENT: Record<string, MuscleGroup> = {
  pectoralis_major: 'chest',
  chest: 'chest',
  triceps_brachii: 'triceps',
  triceps: 'triceps',
  quadriceps: 'quads',
  quads: 'quads',
  hamstrings: 'hamstrings',
};

type WeightedSubpart = { key: string; label: string; weight: number };

function calculateApiMuscleRegionalSubparts(
  slug: string,
  nameLower: string
): WeightedSubpart[] | null {
  const pair = (
    keyA: string,
    labelA: string,
    wA: number,
    keyB: string,
    labelB: string,
    wB: number
  ): WeightedSubpart[] =>
    [
      { key: keyA, label: labelA, weight: wA },
      { key: keyB, label: labelB, weight: wB },
    ].sort((a, b) => b.weight - a.weight);

  const triple = (
    keyA: string,
    labelA: string,
    wA: number,
    keyB: string,
    labelB: string,
    wB: number,
    keyC: string,
    labelC: string,
    wC: number
  ): WeightedSubpart[] =>
    [
      { key: keyA, label: labelA, weight: wA },
      { key: keyB, label: labelB, weight: wB },
      { key: keyC, label: labelC, weight: wC },
    ].sort((a, b) => b.weight - a.weight);

  switch (slug) {
    case 'trapezius':
    case 'traps': {
      if (/\b(overhead press|shoulder press|arnold|behind the neck press|overhead carry)\b/.test(nameLower)) {
        return triple('upper_traps', 'Upper Traps', 0.4, 'lower_traps', 'Lower Traps', 0.35, 'mid_traps', 'Middle Traps', 0.25);
      }
      if (/\b(shrug|farmer|carry)\b/.test(nameLower)) {
        return triple('upper_traps', 'Upper Traps', 0.8, 'mid_traps', 'Middle Traps', 0.15, 'lower_traps', 'Lower Traps', 0.05);
      }
      if (/\b(upright row|clean|snatch|jerk)\b/.test(nameLower)) {
        return triple('upper_traps', 'Upper Traps', 0.6, 'mid_traps', 'Middle Traps', 0.25, 'lower_traps', 'Lower Traps', 0.15);
      }
      if (/\b(y-raise|y raise)\b/.test(nameLower)) {
        return triple('lower_traps', 'Lower Traps', 0.65, 'mid_traps', 'Middle Traps', 0.25, 'upper_traps', 'Upper Traps', 0.1);
      }
      if (/\b(lateral raise|front raise)\b/.test(nameLower)) {
        return triple('upper_traps', 'Upper Traps', 0.5, 'lower_traps', 'Lower Traps', 0.3, 'mid_traps', 'Middle Traps', 0.2);
      }
      if (/\b(deadlift|rack pull|rdl|romanian)\b/.test(nameLower)) {
        return triple('upper_traps', 'Upper Traps', 0.55, 'mid_traps', 'Middle Traps', 0.3, 'lower_traps', 'Lower Traps', 0.15);
      }
      if (/\b(pull-ups?|pull ups?|pulldown|chin-ups?|chin ups?|muscle-ups?)\b/.test(nameLower)) {
        return triple('lower_traps', 'Lower Traps', 0.45, 'mid_traps', 'Middle Traps', 0.35, 'upper_traps', 'Upper Traps', 0.2);
      }
      if (/\b(row|face pull|reverse fly|rear delt|t-raise|w-raise|pull apart|band pull|bench pull)\b/.test(nameLower)) {
        return triple('mid_traps', 'Middle Traps', 0.6, 'lower_traps', 'Lower Traps', 0.25, 'upper_traps', 'Upper Traps', 0.15);
      }
      return triple('upper_traps', 'Upper Traps', 0.34, 'mid_traps', 'Middle Traps', 0.33, 'lower_traps', 'Lower Traps', 0.33);
    }

    case 'biceps_brachii':
    case 'biceps': {
      if (
        /\b(incline|drag curl|behind|bayesian|narrow|close-grip|close grip)\b/.test(nameLower)
      ) {
        return pair('long_head', 'Long Head (Outer)', 1.0, 'short_head', 'Short Head (Inner)', 0.82);
      }
      if (
        /\b(preacher|scott|spider|concentration|wide-grip|wide grip|waiter|chin-ups?|chin ups?|high cable|hercules)\b/.test(
          nameLower
        )
      ) {
        return pair('short_head', 'Short Head (Inner)', 1.0, 'long_head', 'Long Head (Outer)', 0.82);
      }
      return pair('long_head', 'Long Head (Outer)', 1.0, 'short_head', 'Short Head (Inner)', 1.0);
    }

    case 'latissimus_dorsi':
    case 'lats': {
      // Sagittal-plane shoulder extension (pullovers, straight-arm pulldowns) & horizontal rows bias Mid/Lower Lats
      const isSagittalOrRowPull =
        /\b(pullover|row|bench pull|straight-arm|straight arm|kayak|t-bar|pendlay|seal row|underhand|reverse-grip|reverse grip|close-grip|close grip)\b/.test(
          nameLower
        );
      const isVerticalAdductionPull =
        /\b(pull-ups?|pull ups?|pulldown|muscle-ups?|muscle ups?|lat stretch|child)\b/.test(
          nameLower
        );
      if (isSagittalOrRowPull) {
        return pair('lower_lats', 'Mid / Lower Lats', 1.0, 'upper_lats', 'Upper / Outer Lats', 0.54);
      }
      if (isVerticalAdductionPull) {
        return pair('upper_lats', 'Upper / Outer Lats', 1.0, 'lower_lats', 'Mid / Lower Lats', 0.54);
      }
      return pair('upper_lats', 'Upper / Outer Lats', 1.0, 'lower_lats', 'Mid / Lower Lats', 1.0);
    }

    case 'rectus_abdominis':
    case 'abs': {
      if (
        /\b(leg raise|knee raise|reverse crunch|toe-to-bar|toes-to-bar|v-up|v up|flutter|scissor|bicycle|mountain climber|jackknife|pike|leg pull-in|hip lift)\b/.test(
          nameLower
        )
      ) {
        return pair('lower_abs', 'Lower Abs', 1.0, 'upper_abs', 'Upper Abs', 0.82);
      }
      if (
        /\b(crunch|sit-up|sit up|ab machine)\b/.test(nameLower) &&
        !nameLower.includes('reverse') &&
        !nameLower.includes('bicycle')
      ) {
        return pair('upper_abs', 'Upper Abs', 1.0, 'lower_abs', 'Lower Abs', 0.82);
      }
      return pair('upper_abs', 'Upper Abs', 1.0, 'lower_abs', 'Lower Abs', 1.0);
    }

    case 'gluteus_maximus':
    case 'glutes': {
      if (/\b(abduction|clamshell|fire hydrant|lateral walk|sumo walk)\b/.test(nameLower)) {
        return pair('upper_glutes', 'Upper Glutes', 1.0, 'lower_glutes', 'Lower Glutes', 0.54);
      }
      if (
        /\b(hip thrust|glute bridge|kickback|donkey|frog|back extension|hyperextension|pull-through|pull through)\b/.test(
          nameLower
        )
      ) {
        return pair('upper_glutes', 'Upper Glutes', 1.0, 'lower_glutes', 'Lower Glutes', 0.67);
      }
      if (
        /\b(squat|lunge|split squat|step-up|step up|leg press|deadlift|rdl|romanian|good morning)\b/.test(
          nameLower
        )
      ) {
        return pair('lower_glutes', 'Lower Glutes', 1.0, 'upper_glutes', 'Upper Glutes', 0.67);
      }
      return pair('upper_glutes', 'Upper Glutes', 1.0, 'lower_glutes', 'Lower Glutes', 1.0);
    }

    default:
      return null;
  }
}

/**
 * Returns a biomechanically weighted activation breakdown matching the exercise's exact API
 * primary and secondary muscles (summing to 100%), with regional sub-parts on broad muscle tags.
 */
export function calculateExerciseMuscleBreakdown(
  ex: DbExercise | null | undefined
): ExerciseMuscleBreakdownGroup[] {
  if (!ex) return [];

  const ctx = extractBiomechanicalContext(ex);
  const subSpecs = calculateExerciseMuscleSubpartContributions(ex);
  const entryMap = new Map<string, { muscle: string; weight: number; isPrimary: boolean }>();

  for (const slug of ctx.primary) {
    const w = calculateApiMuscleWeight(slug, true, ctx);
    const prev = entryMap.get(slug);
    entryMap.set(slug, {
      muscle: slug,
      weight: Math.max(prev?.weight ?? 0, w),
      isPrimary: true,
    });
  }

  for (const slug of ctx.secondary) {
    if (entryMap.has(slug)) continue;
    const w = calculateApiMuscleWeight(slug, false, ctx);
    entryMap.set(slug, {
      muscle: slug,
      weight: w,
      isPrimary: false,
    });
  }

  const entries = Array.from(entryMap.values())
    .filter((e) => e.weight > 0)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.weight - a.weight);

  if (entries.length === 0) return [];

  const mainPercents = distributeExactPercentages(entries.map((e) => e.weight));
  const isPassiveStretch = ex.category === 'stretching';

  return entries.map((entry, idx) => {
    const parentGroup = BROAD_SUBPART_PARENT[entry.muscle];
    const groupSubs: WeightedSubpart[] = isPassiveStretch
      ? []
      : parentGroup
        ? subSpecs
            .filter(
              (sc) =>
                sc.parent === parentGroup &&
                !(parentGroup === 'chest' && sc.key === 'serratus')
            )
            .map((sc) => ({
              key: sc.key,
              label: sc.label,
              weight: Math.max(sc.direct, sc.indirect),
            }))
            .filter((sc) => sc.weight > 0)
            .sort((a, b) => b.weight - a.weight)
        : (calculateApiMuscleRegionalSubparts(entry.muscle, ctx.nameLower) ?? []);

    const subPercents = distributeExactPercentages(groupSubs.map((s) => s.weight));
    const subparts: ExerciseMuscleSubpartShare[] = groupSubs.map((s, sIdx) => ({
      key: s.key,
      label: s.label,
      percent: subPercents[sIdx],
    }));

    return {
      muscle: entry.muscle,
      label: formatApiMuscleLabel(entry.muscle),
      percent: mainPercents[idx],
      isPrimary: entry.isPrimary,
      subparts,
    };
  });
}

/**
 * Orders an exercise's primary or secondary API muscles in descending biomechanical engagement
 * order so Target Muscles cards match Muscle Engagement Split from highest to lowest %.
 */
export function getOrderedTargetMuscles(
  ex: DbExercise | null | undefined,
  role: 'primary' | 'secondary'
): string[] {
  if (!ex) return [];
  const rawList = (role === 'primary' ? ex.primary_muscles : ex.secondary_muscles) ?? [];
  if (rawList.length <= 1) return rawList;

  const breakdown = calculateExerciseMuscleBreakdown(ex);
  const rankMap = new Map<string, number>(breakdown.map((g, idx) => [g.muscle, idx]));

  return rawList
    .map((raw, origIdx) => ({
      raw,
      rank: rankMap.get(normalizeMuscleSlug(raw)) ?? Number.MAX_SAFE_INTEGER,
      origIdx,
    }))
    .sort((a, b) => a.rank - b.rank || a.origIdx - b.origIdx)
    .map((item) => item.raw);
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

/** Identifies vertical pull movements (pull-ups, chin-ups, lat pulldowns) for pull-pattern balancing. */
export function isVerticalPullExercise(ex: { name_en?: string | null }): boolean {
  const n = (ex.name_en ?? '').toLowerCase();
  return (
    n.includes('pull-up') ||
    n.includes('pullup') ||
    n.includes('pull up') ||
    n.includes('chin-up') ||
    n.includes('chinup') ||
    n.includes('chin up') ||
    n.includes('pulldown') ||
    n.includes('pull-down')
  );
}

/** Identifies horizontal rowing movements for pull-pattern balancing. */
export function isHorizontalRowExercise(ex: { name_en?: string | null }): boolean {
  const n = (ex.name_en ?? '').toLowerCase();
  return /\brow\b/.test(n) || n.includes('rows') || n.includes('bench pull');
}

/** Identifies loaded spinal/hip-hinge movements so sessions do not stack multiple axial hinges. */
export function isAxialHingeExercise(ex: { name_en?: string | null }): boolean {
  const n = (ex.name_en ?? '').toLowerCase();
  return (
    n.includes('deadlift') ||
    n.includes('romanian') ||
    n.includes('stiff-leg') ||
    n.includes('stiff leg') ||
    n.includes('good morning') ||
    n.includes('rack pull') ||
    n.includes('kettlebell swing') ||
    n.includes('jefferson')
  );
}

/** Identifies bent-knee / seated calf movements (soleus-biased) for pairing with straight-knee calf raises. */
export function isSeatedCalfExercise(ex: {
  name_en?: string | null;
  primary_muscles?: string[] | null;
  equipment?: string | null;
}): boolean {
  const n = (ex.name_en ?? '').toLowerCase();
  const eq = (ex.equipment ?? '').toLowerCase();
  const primaries = (ex.primary_muscles ?? []).map((m) => m.toLowerCase());
  return n.includes('seated') || eq.includes('seated_calf') || primaries.includes('soleus');
}

/** Scales an exercise's working sets for a specific week in a multi-week progression plan. */
export function scaleSetsForProgressionWeek(
  baseSets: number,
  week: ProgressionWeek | null | undefined,
  isWarmup?: boolean
): number {
  if (!week || isWarmup || baseSets <= 0) return baseSets;
  if (week.phase === 'deload') {
    return Math.max(1, Math.round(baseSets * (week.volume_multiplier ?? 0.6)));
  }
  const mult = week.volume_multiplier ?? 1.0;
  if (mult >= 1.12) {
    return Math.min(5, Math.max(baseSets + 1, Math.round(baseSets * mult)));
  }
  if (mult <= 0.85 && baseSets >= 4) {
    return Math.max(2, Math.floor(baseSets * mult));
  }
  if (Math.abs(mult - 1.0) < 0.08) return baseSets;
  return Math.max(2, Math.min(5, Math.round(baseSets * mult)));
}

/** Scales an exercise's target reps for a specific week based on phase and progression model. */
export function scaleRepsForProgressionWeek(
  baseReps: string | null | undefined,
  week: ProgressionWeek | null | undefined,
  isWarmup?: boolean,
  periodizationModel?: PeriodizationModel,
  progressionModel?: ProgressionModel
): string {
  const raw = (baseReps || '8-12').trim();
  if (!week || isWarmup) return raw;

  const rangeMatch = raw.match(/^(\d+)\s*[--]\s*(\d+)$/);
  const singleMatch = raw.match(/^(\d+)$/);
  if (!rangeMatch && !singleMatch) return raw;

  const min = rangeMatch ? parseInt(rangeMatch[1], 10) : parseInt(singleMatch![1], 10);
  const max = rangeMatch ? parseInt(rangeMatch[2], 10) : min;

  if (week.phase === 'deload') {
    if (max > min) {
      const cap = Math.max(min, max - 2);
      return cap > min ? `${min}-${cap}` : `${min}`;
    }
    return `${Math.max(4, min - 2)}`;
  }

  const intensityDriven =
    progressionModel === 'linear_load' ||
    periodizationModel === 'block' ||
    periodizationModel === 'undulating';

  if (intensityDriven) {
    if (week.phase === 'prep') {
      return max > min ? `${min + 1}-${max + 1}` : `${min + 2}`;
    }
    if (week.phase === 'peak') {
      const low = min >= 6 ? min - 2 : Math.max(1, min - 1);
      const high = max >= 8 ? max - 3 : Math.max(low, max - 1);
      if (max > min) {
        return low === high ? `${low}` : `${low}-${high}`;
      }
      return `${Math.max(1, min - 2)}`;
    }
    return raw;
  }

  // Double progression / hypertrophy ramp across weeks within a 4-week block
  const stepInBlock = (week.week - 1) % 4;
  if (max > min) {
    const span = max - min;
    if (stepInBlock === 0) {
      const top = Math.min(max, min + Math.max(1, Math.floor(span / 2)));
      return `${min}-${top}`;
    }
    if (stepInBlock === 1) {
      const low = Math.min(max - 1, min + 1);
      const top = Math.max(low + 1, Math.min(max, max - Math.floor(span / 4)));
      return `${low}-${top}`;
    }
    const low = Math.min(max, Math.max(min + 1, max - Math.max(1, Math.floor(span / 2))));
    return low >= max ? `${max}` : `${low}-${max}`;
  }

  if (stepInBlock === 0) return `${Math.max(4, min - 1)}`;
  if (stepInBlock >= 2) return `${min + 1}`;
  return `${min}`;
}

/** Adjusts working rest seconds across heavy Peak vs Deload weeks. */
export function scaleRestForProgressionWeek(
  baseRestSeconds: number,
  week: ProgressionWeek | null | undefined,
  isWarmup?: boolean
): number {
  if (!week || isWarmup || baseRestSeconds <= 0) return baseRestSeconds;
  if (week.phase === 'peak' && baseRestSeconds >= 60) {
    return Math.min(240, baseRestSeconds + 15);
  }
  if (week.phase === 'deload' && baseRestSeconds >= 75) {
    return Math.max(45, baseRestSeconds - 15);
  }
  return baseRestSeconds;
}

/** Scales a prescribed weight (in kg/lbs) for a specific progression week. */
export function scaleWeightForProgressionWeek(
  baseWeight: number | null | undefined,
  week: ProgressionWeek | null | undefined
): number | undefined {
  if (!baseWeight || baseWeight <= 0) return baseWeight ?? undefined;
  const mult = week?.intensity_multiplier ?? 1.0;
  return Math.round((baseWeight * mult) / 2.5) * 2.5;
}

export interface ExerciseWeekDeltaBadge {
  label: string;
  tone: 'increase' | 'deload' | 'rpe' | 'load' | 'swap';
}

export interface ExerciseWeekPoint {
  week: number;
  phase: PhaseType;
  sets: number;
  reps: string;
  restSeconds: number;
  rpe?: number;
  swapped: boolean;
}

/** Returns user-facing progression badges comparing an exercise in `week` against Week 1 baseline. */
export function describeExerciseWeekDelta(params: {
  baseSets: number;
  scaledSets: number;
  baseReps?: string;
  scaledReps?: string;
  baseRest?: number;
  scaledRest?: number;
  week: ProgressionWeek | null | undefined;
  isWarmup?: boolean;
  isBlockSwap?: boolean;
}): ExerciseWeekDeltaBadge[] {
  const {
    baseSets,
    scaledSets,
    baseReps,
    scaledReps,
    baseRest,
    scaledRest,
    week,
    isWarmup,
    isBlockSwap,
  } = params;
  if (!week || isWarmup) return [];

  const badges: ExerciseWeekDeltaBadge[] = [];

  if (isBlockSwap && week.week > 1) {
    badges.push({ label: `Block ${week.block} Swap`, tone: 'swap' });
  }

  const setDiff = scaledSets - baseSets;
  if (week.phase === 'deload') {
    badges.push({
      label: setDiff < 0 ? `${setDiff} sets • Deload` : 'Deload',
      tone: 'deload',
    });
  } else if (setDiff > 0) {
    badges.push({ label: `+${setDiff} set${setDiff > 1 ? 's' : ''} vs W1`, tone: 'increase' });
  } else if (setDiff < 0 && week.week > 1) {
    badges.push({ label: `${setDiff} set${Math.abs(setDiff) > 1 ? 's' : ''} vs W1`, tone: 'deload' });
  }

  if (baseReps && scaledReps && scaledReps !== baseReps && week.week > 1 && week.phase !== 'deload') {
    badges.push({ label: `Reps: ${scaledReps}`, tone: 'increase' });
  }

  if (baseRest && scaledRest && scaledRest !== baseRest && week.week > 1) {
    const restDiff = scaledRest - baseRest;
    badges.push({
      label: `${restDiff > 0 ? '+' : ''}${restDiff}s rest`,
      tone: restDiff > 0 ? 'load' : 'deload',
    });
  }

  if (week.target_rpe) {
    badges.push({ label: `RPE ${week.target_rpe}`, tone: 'rpe' });
  }

  if (week.load_change_pct && week.load_change_pct !== 0) {
    const sign = week.load_change_pct > 0 ? '+' : '';
    badges.push({
      label: `${sign}${week.load_change_pct}% load`,
      tone: week.load_change_pct < 0 ? 'deload' : 'load',
    });
  }

  return badges;
}

/** Resolves total program duration in weeks (defaults to 1 for single-week templates). */
export function getProgramDurationWeeks(gs?: { duration_weeks?: number; progression_plan?: ProgressionWeek[] } | null): number {
  const planLen = gs?.progression_plan?.length ?? 0;
  if (planLen > 1) return planLen;
  const declared = gs?.duration_weeks ?? 1;
  return declared > 1 ? declared : 1;
}