import { DbExercise } from '../../../models/database.types';
import { MovementCategory } from '../models/generator.types';

/**
 * Supported anatomical injury areas used by the biomechanical exclusion engine.
 * Ordered from highest to lowest typical strength-training prevalence.
 */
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

/**
 * Risk tier assigned to an exercise relative to a user's active injury profile.
 */
export type InjuryRiskLevel = 'safe' | 'caution' | 'excluded';

/**
 * Result of evaluating an exercise against active injuries.
 */
export interface InjuryEvaluation {
  risk: InjuryRiskLevel;
  scoreDelta: number;
}

/**
 * UI metadata describing each selectable joint injury profile.
 */
export interface InjuryProfileOption {
  id: InjuryArea;
  label: string;
  description: string;
}

/**
 * Shared injury profile chips rendered in Program Builder and Manual Builder,
 * ordered top-to-bottom by typical prevalence among lifters.
 */
export const INJURY_PROFILE_OPTIONS: readonly InjuryProfileOption[] = [
  {
    id: 'lower_back',
    label: 'Lower Back',
    description: 'Avoids heavy spinal loading, deadlifts, good mornings, & unsupported bent-over rows.',
  },
  {
    id: 'shoulder',
    label: 'Shoulders',
    description: 'Avoids overhead pressing, dips, & upright rows; favors cables & chest-supported options.',
  },
  {
    id: 'knee',
    label: 'Knees',
    description: 'Avoids plyometrics, deep barbell squats, & lunges; favors joint-friendly leg work.',
  },
  {
    id: 'wrist_forearm',
    label: 'Wrists & Forearms',
    description: 'Avoids wrist curls, front squats, & straight barbell curls; favors cables, straps, & machines.',
  },
  {
    id: 'elbow',
    label: 'Elbows',
    description: 'Avoids skullcrushers, overhead triceps extensions, pull-ups, preacher curls, & dips.',
  },
  {
    id: 'hip',
    label: 'Hips & Groin',
    description: 'Avoids deep squats, deadlifts, lunges, hip thrusts, plyometrics, & adductor/abductor work.',
  },
  {
    id: 'neck',
    label: 'Neck',
    description: 'Avoids heavy shrugs, behind-the-neck lifts, upright rows, & overhead pressing.',
  },
  {
    id: 'ankle_foot',
    label: 'Ankles, Feet & Achilles',
    description: 'Avoids plyometrics, jumping, standing calf work, squats, lunges, & step-ups.',
  },
  {
    id: 'hamstring',
    label: 'Hamstrings',
    description: 'Avoids RDLs, deadlifts, good mornings, leg curls, sprints, & jumping plyometrics.',
  },
  {
    id: 'upper_back',
    label: 'Upper / Mid Back',
    description: 'Avoids heavy bent-over/T-bar rows, shrugs, pull-ups, & behind-the-neck lifts.',
  },
  {
    id: 'chest',
    label: 'Chest / Pecs',
    description: 'Avoids barbell bench presses, pec flyes, pullovers, & dips to protect pec tendons.',
  },
  {
    id: 'core_hernia',
    label: 'Core / Hernia',
    description: 'Avoids direct abdominal flexion, planks, squats, deadlifts, leg presses, & standing heavy bracing.',
  },
];

interface ExerciseEvalContext {
  name: string;
  category: string;
  mechanic: string;
  force: string;
  targets: string[];
  secondaries: string[];
  equipment: Set<string>;
  isSupportedOrMachine: boolean;
  isChestSupported: boolean;
}

interface InjuryRuleSpec {
  isExcluded: (ctx: ExerciseEvalContext) => boolean;
  isCaution: (ctx: ExerciseEvalContext) => boolean;
}

const SUPPORTED_EQUIPMENT_TAGS = new Set<string>([
  'cable',
  'chest-press',
  'pec-fly',
  'shoulder-press',
  'seated-row',
  'leg-press',
  'hack-squat',
  'leg-curl',
  'leg-extension',
  'thigh-abductor',
  'thigh-adductor',
  'bicep-curl-machine',
  'triceps-extension-machine',
  'leverage-machine',
  'smith-machine',
  'calf-machine',
  'ab-machine',
  'bands',
]);

const INJURY_ALIAS_MAP: Record<string, readonly InjuryArea[]> = {
  // Canonical IDs
  lower_back: ['lower_back'],
  'lower-back': ['lower_back'],
  'lower back': ['lower_back'],
  back: ['lower_back'],
  shoulder: ['shoulder'],
  shoulders: ['shoulder'],
  knee: ['knee'],
  knees: ['knee'],
  wrist_forearm: ['wrist_forearm'],
  'wrist-forearm': ['wrist_forearm'],
  'wrists & forearms': ['wrist_forearm'],
  wrist: ['wrist_forearm'],
  wrists: ['wrist_forearm'],
  forearm: ['wrist_forearm'],
  forearms: ['wrist_forearm'],
  elbow: ['elbow'],
  elbows: ['elbow'],
  hip: ['hip'],
  hips: ['hip'],
  groin: ['hip'],
  'hips & groin': ['hip'],
  neck: ['neck'],
  ankle_foot: ['ankle_foot'],
  'ankle-foot': ['ankle_foot'],
  ankle: ['ankle_foot'],
  ankles: ['ankle_foot'],
  foot: ['ankle_foot'],
  feet: ['ankle_foot'],
  achilles: ['ankle_foot'],
  hamstring: ['hamstring'],
  hamstrings: ['hamstring'],
  upper_back: ['upper_back'],
  'upper-back': ['upper_back'],
  'upper back': ['upper_back'],
  'mid back': ['upper_back'],
  'middle back': ['upper_back'],
  chest: ['chest'],
  pec: ['chest'],
  pecs: ['chest'],
  core_hernia: ['core_hernia'],
  'core-hernia': ['core_hernia'],
  hernia: ['core_hernia'],
  abs: ['core_hernia'],
  abdominals: ['core_hernia'],

  // Combined legacy elbow_wrist expands to both areas
  elbow_wrist: ['elbow', 'wrist_forearm'],
  'elbow-wrist': ['elbow', 'wrist_forearm'],
  'elbow & wrist': ['elbow', 'wrist_forearm'],

  // Legacy UI movement-pattern strings mapped to joint profiles
  deadlifts: ['lower_back'],
  deadlift: ['lower_back'],
  'hip-dominant': ['lower_back'],
  hinge: ['lower_back'],
  'deep squats': ['knee'],
  'deep squat': ['knee'],
  squats: ['knee'],
  'knee-dominant': ['knee'],
  'overhead press': ['shoulder'],
  'overhead-press': ['shoulder'],
  'vertical-push': ['shoulder'],
  'vertical push': ['shoulder'],
  'weighted pull-ups': ['elbow'],
  'pull-ups': ['elbow'],
  'vertical-pull': ['elbow'],
  'vertical pull': ['elbow'],
  'horizontal-push': ['chest'],
  'horizontal-pull': ['upper_back'],
  core: ['core_hernia'],
};

const LOWER_BACK_EXCLUDE_NAME =
  /\b(deadlift|rdl|rack pull|good morning|hyperextension|back extension|superman|kettlebell swing|clean|snatch)\b/;
const LOWER_BACK_ROW_NAME = /\b(bent[- ]?over|pendlay|t-bar)\b/;
const LOWER_BACK_SPINAL_SQUAT =
  /\b(barbell|back|front|box|overhead|zercher|anderson)\b.*\bsquat\b/;
const LOWER_BACK_CAUTION_CORE =
  /\b(sit-?up|russian twist|hanging .*leg raise|v-?up|dragon flag|jackknife)\b/;

const KNEE_EXCLUDE_NAME =
  /\b(jump|hop|leap|bound|sprint|sissy squat|pistol squat|box squat|depth|lunge|split squat|bulgarian|step-up)\b/;

const SHOULDER_EXCLUDE_NAME =
  /\b(behind[- ]the[- ]neck|upright row|handstand|pike press|arnold press|push press|overhead press|military press|shoulder press|jerk|snatch|clean|dips?)\b/;
const SHOULDER_CAUTION_CHEST = /\b(incline|fly|flye|flyes|flies|pullover|around the worlds?)\b/;
const SHOULDER_CAUTION_RAISE = /\b(front raise|lateral raise|side raise)\b/;

const WRIST_EXCLUDE_NAME =
  /\b(wrist curl|wrist roller|reverse.*curl|front squat|clean|snatch|handstand)\b/;
const WRIST_CAUTION_NAME = /\b(push[- ]?ups?|plank)\b/;

const ELBOW_EXCLUDE_NAME =
  /\b(skull ?crusher|french press|preacher|pull-?ups?|chin-?ups?|muscle-?ups?)\b/;
const ELBOW_OVERHEAD_TRICEPS = /\boverhead\b.*\b(triceps|extension)\b/;
const ELBOW_GRIP_STRESS_NAME = /\b(underhand|reverse[- ]grip|close[- ]grip)\b/;

const HIP_EXCLUDE_NAME =
  /\b(squat|deadlift|rdl|lunge|split squat|bulgarian|step-up|good morning|hip thrust|glute bridge|kettlebell swing|clean|snatch)\b/;

const NECK_EXCLUDE_NAME =
  /\b(shrug|behind[- ]the[- ]neck|upright row|overhead press|military press|push press|shoulder press|handstand|pike press)\b/;

const ANKLE_EXCLUDE_NAME =
  /\b(jump|hop|leap|bound|sprint|skip|calf|calves|lunge|split squat|bulgarian|step-up|squat|clean|snatch|jerk)\b/;

const HAMSTRING_EXCLUDE_NAME =
  /\b(rdl|deadlift|good morning|leg curl|glute ham|nordic|sprint|kettlebell swing|clean|snatch)\b/;

const UPPER_BACK_EXCLUDE_NAME =
  /\b(shrug|upright row|deadlift|rack pull|clean|snatch|bent[- ]?over|pendlay|t-bar|pull-?ups?|chin-?ups?|muscle-?ups?|behind[- ]the[- ]neck)\b/;
const UPPER_BACK_REHAB_NAME = /\b(face pull|pull[- ]?apart|external rotation)\b/;

const CHEST_EXCLUDE_NAME =
  /\b(fly|flye|flyes|flies|dips?|pullover|around the worlds?|pec deck|wide[- ]grip.*bench)\b/;

const CORE_HERNIA_EXCLUDE_NAME =
  /\b(deadlift|rdl|rack pull|good morning|squat|leg press|hack squat|clean|snatch|jerk|farmer|carry|plank)\b/;

const INJURY_RULES: Record<InjuryArea, InjuryRuleSpec> = {
  lower_back: {
    isExcluded: (ctx) =>
      ctx.targets.includes('lower back') ||
      LOWER_BACK_EXCLUDE_NAME.test(ctx.name) ||
      (LOWER_BACK_ROW_NAME.test(ctx.name) && /\brow\b/.test(ctx.name) && !ctx.isChestSupported) ||
      LOWER_BACK_SPINAL_SQUAT.test(ctx.name) ||
      (ctx.targets.includes('quadriceps') && ctx.equipment.has('barbell') && /\bsquat\b/.test(ctx.name)),
    isCaution: (ctx) =>
      (ctx.secondaries.includes('lower back') && ctx.mechanic === 'compound') ||
      (ctx.targets.includes('abdominals') && LOWER_BACK_CAUTION_CORE.test(ctx.name)) ||
      (ctx.mechanic === 'compound' &&
        /\b(row|squat|press)\b/.test(ctx.name) &&
        !ctx.isChestSupported &&
        (ctx.equipment.has('barbell') || ctx.equipment.has('kettlebells'))),
  },

  shoulder: {
    isExcluded: (ctx) =>
      ctx.category === 'olympic weightlifting' ||
      SHOULDER_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.mechanic === 'compound' && ctx.force === 'push' && ctx.targets.includes('shoulders')) ||
      (ctx.mechanic === 'compound' && ctx.targets.includes('triceps') && /\bdips?\b/.test(ctx.name)),
    isCaution: (ctx) =>
      (ctx.targets.includes('chest') && SHOULDER_CAUTION_CHEST.test(ctx.name)) ||
      (ctx.targets.includes('shoulders') &&
        SHOULDER_CAUTION_RAISE.test(ctx.name) &&
        ctx.equipment.has('barbell')) ||
      (ctx.secondaries.includes('shoulders') && ctx.mechanic === 'compound' && !ctx.isSupportedOrMachine),
  },

  knee: {
    isExcluded: (ctx) =>
      ctx.category === 'plyometrics' ||
      ctx.category === 'olympic weightlifting' ||
      KNEE_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.equipment.has('barbell') && /\bsquat\b/.test(ctx.name)),
    isCaution: (ctx) =>
      (ctx.targets.includes('quadriceps') || ctx.secondaries.includes('quadriceps')) &&
      ctx.mechanic === 'compound',
  },

  wrist_forearm: {
    isExcluded: (ctx) =>
      ctx.targets.includes('forearms') ||
      WRIST_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.targets.includes('biceps') &&
        ctx.equipment.has('barbell') &&
        /\bcurl\b/.test(ctx.name) &&
        !/\b(cable|machine)\b/.test(ctx.name)),
    isCaution: (ctx) =>
      (ctx.secondaries.includes('forearms') && ctx.mechanic === 'compound') ||
      (ctx.equipment.has('barbell') && ctx.mechanic === 'compound' && ctx.force === 'push') ||
      WRIST_CAUTION_NAME.test(ctx.name),
  },

  elbow: {
    isExcluded: (ctx) =>
      ELBOW_EXCLUDE_NAME.test(ctx.name) ||
      ELBOW_OVERHEAD_TRICEPS.test(ctx.name) ||
      (/\bdips?\b/.test(ctx.name) && ctx.mechanic === 'compound') ||
      (ctx.targets.includes('triceps') &&
        /\blying\b/.test(ctx.name) &&
        !/\b(cable|machine)\b/.test(ctx.name)),
    isCaution: (ctx) =>
      ((ctx.targets.includes('biceps') || ctx.targets.includes('triceps')) &&
        !ctx.isSupportedOrMachine) ||
      ELBOW_GRIP_STRESS_NAME.test(ctx.name),
  },

  hip: {
    isExcluded: (ctx) =>
      ctx.category === 'plyometrics' ||
      ctx.category === 'olympic weightlifting' ||
      ctx.targets.includes('adductors') ||
      ctx.targets.includes('abductors') ||
      HIP_EXCLUDE_NAME.test(ctx.name),
    isCaution: (ctx) =>
      ctx.targets.includes('glutes') ||
      ctx.secondaries.includes('glutes') ||
      (ctx.targets.includes('hamstrings') && ctx.mechanic === 'compound'),
  },

  neck: {
    isExcluded: (ctx) =>
      ctx.targets.includes('neck') ||
      NECK_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.mechanic === 'compound' && ctx.force === 'push' && ctx.targets.includes('shoulders')),
    isCaution: (ctx) =>
      ctx.targets.includes('traps') ||
      ctx.secondaries.includes('traps') ||
      ctx.secondaries.includes('neck'),
  },

  ankle_foot: {
    isExcluded: (ctx) =>
      ctx.category === 'plyometrics' ||
      ctx.category === 'olympic weightlifting' ||
      ctx.targets.includes('calves') ||
      ANKLE_EXCLUDE_NAME.test(ctx.name),
    isCaution: (ctx) =>
      ctx.secondaries.includes('calves') ||
      ((ctx.targets.includes('quadriceps') ||
        ctx.targets.includes('hamstrings') ||
        ctx.targets.includes('glutes')) &&
        ctx.mechanic === 'compound'),
  },

  hamstring: {
    isExcluded: (ctx) =>
      ctx.category === 'plyometrics' ||
      ctx.targets.includes('hamstrings') ||
      HAMSTRING_EXCLUDE_NAME.test(ctx.name),
    isCaution: (ctx) =>
      ctx.secondaries.includes('hamstrings') && ctx.mechanic === 'compound',
  },

  upper_back: {
    isExcluded: (ctx) =>
      ctx.targets.includes('traps') ||
      UPPER_BACK_EXCLUDE_NAME.test(ctx.name),
    isCaution: (ctx) =>
      !UPPER_BACK_REHAB_NAME.test(ctx.name) &&
      (ctx.targets.includes('middle back') ||
        ctx.targets.includes('lats') ||
        ctx.secondaries.includes('traps')) &&
      ctx.mechanic === 'compound',
  },

  chest: {
    isExcluded: (ctx) =>
      ctx.targets.includes('chest') ||
      CHEST_EXCLUDE_NAME.test(ctx.name),
    isCaution: (ctx) =>
      ctx.secondaries.includes('chest') && ctx.mechanic === 'compound',
  },

  core_hernia: {
    isExcluded: (ctx) =>
      ctx.targets.includes('abdominals') ||
      CORE_HERNIA_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.equipment.has('barbell') &&
        ctx.mechanic === 'compound' &&
        /\bstanding\b/.test(ctx.name)),
    isCaution: (ctx) =>
      ctx.secondaries.includes('abdominals') ||
      (ctx.mechanic === 'compound' && !ctx.isSupportedOrMachine),
  },
};

const ADJACENT_FALLBACK_MAP: Partial<
  Record<MovementCategory, Partial<Record<InjuryArea, MovementCategory[]>>>
> = {
  legs_quad: {
    knee: ['legs_glutes', 'legs_hamstring', 'legs_calves'],
    lower_back: ['legs_glutes', 'legs_hamstring'],
    hip: ['legs_hamstring', 'legs_calves'],
    ankle_foot: ['legs_hamstring', 'legs_glutes'],
    core_hernia: ['legs_hamstring', 'legs_calves'],
  },
  legs_hamstring: {
    lower_back: ['legs_glutes', 'legs_quad'],
    hamstring: ['legs_glutes', 'legs_quad'],
    hip: ['legs_calves', 'core'],
  },
  legs_glutes: {
    lower_back: ['legs_quad', 'legs_hamstring'],
    knee: ['legs_hamstring', 'legs_calves'],
    hip: ['legs_hamstring', 'legs_calves'],
  },
  legs_calves: {
    ankle_foot: ['legs_hamstring', 'legs_quad', 'core'],
  },
  push_shoulder: {
    shoulder: ['push_chest', 'push_triceps'],
    neck: ['push_chest', 'push_triceps'],
    lower_back: ['push_chest', 'push_triceps'],
    upper_back: ['push_chest', 'push_triceps'],
  },
  push_chest: {
    chest: ['push_triceps', 'push_shoulder'],
    shoulder: ['push_triceps', 'pull_back'],
    elbow: ['push_shoulder', 'core'],
    wrist_forearm: ['push_shoulder', 'core'],
  },
  push_triceps: {
    elbow: ['push_chest', 'push_shoulder'],
    wrist_forearm: ['push_chest', 'push_shoulder'],
    shoulder: ['push_chest', 'core'],
  },
  pull_back: {
    lower_back: ['pull_biceps', 'core'],
    upper_back: ['pull_biceps', 'core'],
    elbow: ['pull_biceps', 'core'],
    shoulder: ['pull_biceps', 'core'],
  },
  pull_biceps: {
    elbow: ['pull_back', 'core'],
    wrist_forearm: ['pull_back', 'core'],
  },
};

const CAUTION_SCORE_PENALTY = -75;
const JOINT_FRIENDLY_SAFE_BONUS = 10;

function toLowerList(values?: string[] | null): string[] {
  if (!values?.length) return [];
  return values.map((v) => v.toLowerCase().trim()).filter(Boolean);
}

function buildEvalContext(ex: DbExercise): ExerciseEvalContext {
  const name = (ex.name ?? '').toLowerCase();
  const equipmentList = [
    ...toLowerList(ex.equipment_tags),
    ...toLowerList(ex.equipments),
  ];
  const equipment = new Set<string>(equipmentList);
  const isSupportedOrMachine =
    equipmentList.some((eq) => SUPPORTED_EQUIPMENT_TAGS.has(eq)) ||
    /\b(machine|cable)\b/.test(name);
  const isChestSupported =
    /\b(chest[- ]?supported|lying|incline|prone|seal)\b/.test(name) ||
    equipment.has('seated-row');

  return {
    name,
    category: (ex.category ?? '').toLowerCase(),
    mechanic: (ex.mechanic ?? '').toLowerCase(),
    force: (ex.force ?? '').toLowerCase(),
    targets: toLowerList(ex.target_muscles),
    secondaries: toLowerList(ex.secondary_muscles),
    equipment,
    isSupportedOrMachine,
    isChestSupported,
  };
}

/**
 * Normalizes arbitrary UI or stored exclusion strings into deduplicated InjuryArea IDs.
 */
export function normalizeInjuryExclusions(excludedMovements?: string[] | null): InjuryArea[] {
  if (!excludedMovements?.length) return [];

  const result: InjuryArea[] = [];
  const seen = new Set<InjuryArea>();

  for (const raw of excludedMovements) {
    const key = raw.toLowerCase().trim();
    const mappedList = INJURY_ALIAS_MAP[key];
    if (!mappedList) continue;

    for (const mapped of mappedList) {
      if (!seen.has(mapped)) {
        seen.add(mapped);
        result.push(mapped);
      }
    }
  }

  return result;
}

/**
 * Evaluates a single exercise against all active injury exclusions.
 * Returns the strictest risk level ('excluded' > 'caution' > 'safe') and score delta.
 */
export function evaluateExerciseForInjuries(
  exercise: DbExercise,
  injuries: InjuryArea[]
): InjuryEvaluation {
  if (!injuries.length) {
    return { risk: 'safe', scoreDelta: 0 };
  }

  const ctx = buildEvalContext(exercise);
  let hasCaution = false;

  for (const injury of injuries) {
    const rule = INJURY_RULES[injury];
    if (rule.isExcluded(ctx)) {
      return { risk: 'excluded', scoreDelta: -1000 };
    }
    if (rule.isCaution(ctx)) {
      hasCaution = true;
    }
  }

  if (hasCaution) {
    return { risk: 'caution', scoreDelta: CAUTION_SCORE_PENALTY };
  }

  // Bias toward supported machines, cables, and isolations when an injury profile is active
  const safeBonus =
    ctx.isSupportedOrMachine || ctx.mechanic === 'isolation' ? JOINT_FRIENDLY_SAFE_BONUS : 0;
  return { risk: 'safe', scoreDelta: safeBonus };
}

/**
 * Returns biomechanically safer fallback categories when an injured user's primary slot
 * cannot be filled after normal equipment fallbacks.
 */
export function getSafeAdjacentCategories(
  category: MovementCategory,
  injuries: InjuryArea[]
): MovementCategory[] {
  if (!injuries.length) return [];

  const byInjury = ADJACENT_FALLBACK_MAP[category];
  if (!byInjury) return [];

  const result: MovementCategory[] = [];
  const seen = new Set<MovementCategory>();

  for (const injury of injuries) {
    const candidates = byInjury[injury] ?? [];
    for (const candidate of candidates) {
      if (!seen.has(candidate)) {
        seen.add(candidate);
        result.push(candidate);
      }
    }
  }

  return result;
}

/**
 * Formats a canonical InjuryArea ID or legacy exclusion string into a readable label.
 */
export function getInjuryProfileLabel(idOrAlias: string): string {
  const mapped = INJURY_ALIAS_MAP[idOrAlias.toLowerCase().trim()];
  if (mapped?.length) {
    const labels = mapped
      .map((id) => INJURY_PROFILE_OPTIONS.find((opt) => opt.id === id)?.label)
      .filter((label): label is string => Boolean(label));
    if (labels.length > 0) return labels.join(', ');
  }
  return idOrAlias.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Numeric sort order for injury risk tiers so safer exercises always rank first.
 */
export function injuryRiskRank(risk: InjuryRiskLevel): number {
  if (risk === 'safe') return 0;
  return risk === 'caution' ? 1 : 2;
}

/**
 * Joins normalized injury IDs into a readable comma-separated summary string.
 */
export function formatInjuryListLabel(injuries: readonly InjuryArea[]): string {
  return injuries.map((id) => getInjuryProfileLabel(id)).join(', ');
}
