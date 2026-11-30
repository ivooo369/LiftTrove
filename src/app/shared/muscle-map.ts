import { BodyState, createBodyPartState, FRONT_MUSCLES, BACK_MUSCLES } from 'body-muscles';

// RepDB anatomical muscle names + legacy aliases -> body-muscles region ids (front + back views)
export const MUSCLE_MAP: Record<string, string[]> = {
  // Shoulders (RepDB Deltoid Heads)
  anterior_deltoid: ['shoulder-front-left', 'shoulder-front-right'],
  lateral_deltoid: ['shoulder-side-left', 'shoulder-side-right'],
  posterior_deltoid: ['deltoid-rear-left', 'deltoid-rear-right'],
  shoulders: [
    'shoulder-front-left',
    'shoulder-front-right',
    'shoulder-side-left',
    'shoulder-side-right',
    'deltoid-rear-left',
    'deltoid-rear-right',
  ],

  // Chest & Rib Cage
  pectoralis_major: ['chest-upper-left', 'chest-upper-right', 'chest-lower-left', 'chest-lower-right'],
  chest: ['chest-upper-left', 'chest-upper-right', 'chest-lower-left', 'chest-lower-right'],
  serratus_anterior: ['serratus-anterior-left', 'serratus-anterior-right'],

  // Arms
  biceps_brachii: ['biceps-left', 'biceps-right'],
  biceps: ['biceps-left', 'biceps-right'],
  brachialis: ['biceps-left', 'biceps-right'],
  brachioradialis: [
    'forearm-left',
    'forearm-right',
    'forearm-extensors-left',
    'forearm-extensors-right',
  ],
  forearm_flexors: [
    'forearm-left',
    'forearm-right',
    'forearm-flexors-left',
    'forearm-flexors-right',
  ],
  forearm_extensors: ['forearm-extensors-left', 'forearm-extensors-right'],
  forearms: [
    'forearm-left',
    'forearm-right',
    'forearm-flexors-left',
    'forearm-flexors-right',
    'forearm-extensors-left',
    'forearm-extensors-right',
  ],
  triceps_brachii: [
    'triceps-long-left',
    'triceps-lateral-left',
    'triceps-long-right',
    'triceps-lateral-right',
  ],
  triceps: [
    'triceps-long-left',
    'triceps-lateral-left',
    'triceps-long-right',
    'triceps-lateral-right',
  ],

  // Back & Traps
  trapezius: [
    'traps-upper-left',
    'traps-upper-right',
    'traps-mid-left',
    'traps-mid-right',
    'traps-lower-left',
    'traps-lower-right',
  ],
  traps: [
    'traps-upper-left',
    'traps-upper-right',
    'traps-mid-left',
    'traps-mid-right',
    'traps-lower-left',
    'traps-lower-right',
  ],
  infraspinatus_teres_minor: ['traps-lower-left', 'traps-lower-right'],
  supraspinatus: ['traps-upper-left', 'traps-upper-right'],

  // Back
  latissimus_dorsi: [
    'lats-upper-left',
    'lats-mid-left',
    'lats-lower-left',
    'lats-upper-right',
    'lats-mid-right',
    'lats-lower-right',
  ],
  lats: [
    'lats-upper-left',
    'lats-mid-left',
    'lats-lower-left',
    'lats-upper-right',
    'lats-mid-right',
    'lats-lower-right',
  ],
  rhomboids: ['traps-mid-left', 'traps-mid-right'],
  erector_spinae: ['lower-back-erectors-left', 'lower-back-erectors-right'],
  quadratus_lumborum: ['lower-back-ql-left', 'lower-back-ql-right'],
  neck: ['neck-left', 'neck-right'],

  // Core
  rectus_abdominis: ['abs-upper-left', 'abs-upper-right', 'abs-lower-left', 'abs-lower-right'],
  obliques: ['obliques-left', 'obliques-right'],
  transverse_abdominis: ['abs-lower-left', 'abs-lower-right'],

  // Legs, Hips & Glutes
  quadriceps: ['quads-left', 'quads-right'],
  hamstrings: [
    'hamstrings-medial-left',
    'hamstrings-lateral-left',
    'hamstrings-medial-right',
    'hamstrings-lateral-right',
  ],
  gluteus_maximus: ['gluteus-maximus-left', 'gluteus-maximus-right'],
  gluteus_medius: ['gluteus-medius-left', 'gluteus-medius-right'],
  glutes: ['gluteus-maximus-left', 'gluteus-maximus-right'],
  abductors: ['gluteus-medius-left', 'gluteus-medius-right'],
  adductors: ['adductors-left', 'adductors-right'],
  hip_flexors: ['hip-flexor-left', 'hip-flexor-right'],

  // Calves & Shin
  gastrocnemius: [
    'calves-gastroc-medial-left',
    'calves-gastroc-lateral-left',
    'calves-gastroc-medial-right',
    'calves-gastroc-lateral-right',
  ],
  soleus: ['calves-soleus-left', 'calves-soleus-right'],
  calves: [
    'calves-gastroc-medial-left',
    'calves-gastroc-lateral-left',
    'calves-soleus-left',
    'calves-gastroc-medial-right',
    'calves-gastroc-lateral-right',
    'calves-soleus-right',
  ],
  tibialis_anterior: ['tibialis-anterior-left', 'tibialis-anterior-right'],
};

const ID_TO_MUSCLE: Record<string, string> = {};
for (const [name, ids] of Object.entries(MUSCLE_MAP)) {
  for (const id of ids) {
    if (!ID_TO_MUSCLE[id]) {
      ID_TO_MUSCLE[id] = name;
    }
  }
}

// body-muscles region id -> anatomical display name (all 80+ regions)
const ID_TO_DISPLAY: Record<string, string> = {};
for (const def of [...FRONT_MUSCLES, ...BACK_MUSCLES]) {
  ID_TO_DISPLAY[def.id] = def.name;
}

// body-muscles region id -> canonical exercise muscle name (for click-to-filter)
export function muscleNameFromId(id: string): string {
  if (ID_TO_MUSCLE[id]) {
    return ID_TO_MUSCLE[id];
  }
  const base = id.replace(/-(left|right)$/, '');
  return ID_TO_MUSCLE[base] ?? '';
}

// Friendly display name for ANY region (used for hover tooltips)
export function muscleDisplayName(id: string): string {
  const canonical = muscleNameFromId(id);
  if (canonical) {
    return formatMuscleName(canonical);
  }
  return ID_TO_DISPLAY[id] ?? id;
}

// Primary muscles -> intensity 9, secondary -> intensity 5
export function buildBodyState(target: string[], secondary: string[]): BodyState {
  const state: BodyState = {};
  for (const [muscle, ids] of Object.entries(MUSCLE_MAP)) {
    const isPrimary = target.includes(muscle);
    const isSecondary = secondary.includes(muscle);
    if (!isPrimary && !isSecondary) {
      continue;
    }
    const intensity = isPrimary ? 9 : 5;
    for (const id of ids) {
      state[id] = createBodyPartState(intensity, true);
    }
  }
  return state;
}

// User-friendly muscle names mapping (scientific -> common gym terms)
export const MUSCLE_FRIENDLY_NAMES: Record<string, string> = {
  // Chest
  pectoralis_major: 'Chest',
  chest: 'Chest',
  serratus_anterior: 'Serratus',

  // Shoulders & Rotator Cuff
  anterior_deltoid: 'Front Delts',
  lateral_deltoid: 'Side Delts',
  posterior_deltoid: 'Rear Delts',
  shoulders: 'Shoulders',
  deltoids: 'Delts',
  infraspinatus_teres_minor: 'Rear Rotator Cuff',
  supraspinatus: 'Upper Rotator Cuff',

  // Back
  latissimus_dorsi: 'Lats',
  lats: 'Lats',
  trapezius: 'Traps',
  traps: 'Traps',
  rhomboids: 'Rhomboids',
  erector_spinae: 'Lower Back',
  quadratus_lumborum: 'Deep Lower Back',
  neck: 'Neck',

  // Arms & Forearms
  biceps_brachii: 'Biceps',
  biceps: 'Biceps',
  triceps_brachii: 'Triceps',
  triceps: 'Triceps',
  brachialis: 'Brachialis',
  brachioradialis: 'Top Forearm',
  forearm_flexors: 'Forearm Flexors',
  forearm_extensors: 'Forearm Extensors',
  forearms: 'Forearms',

  // Core & Abs
  rectus_abdominis: 'Abs',
  abs: 'Abs',
  obliques: 'Obliques',
  transverse_abdominis: 'Deep Core',

  // Hips & Glutes
  gluteus_maximus: 'Glutes',
  glutes: 'Glutes',
  gluteus_medius: 'Side Glutes',
  abductors: 'Hip Abductors',
  adductors: 'Inner Thighs',
  hip_flexors: 'Hip Flexors',

  // Legs
  quadriceps: 'Quads',
  quads: 'Quads',
  hamstrings: 'Hamstrings',

  // Calves & Shins
  gastrocnemius: 'Upper Calves',
  soleus: 'Lower Calves',
  calves: 'Calves',
  tibialis_anterior: 'Shins',
};

/**
 * Returns user-friendly name for a muscle (e.g. 'pectoralis_major' -> 'Chest')
 */
export function formatMuscleName(muscle: string | null | undefined): string {
  if (!muscle) return '';
  const key = muscle.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (MUSCLE_FRIENDLY_NAMES[key]) {
    return MUSCLE_FRIENDLY_NAMES[key];
  }
  return muscle
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Maps a list of muscles to friendly names and removes duplicates.
 */
export function formatMuscleList(muscles: string[] | null | undefined): string[] {
  if (!muscles || !muscles.length) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of muscles) {
    const formatted = formatMuscleName(m);
    if (formatted && !seen.has(formatted)) {
      seen.add(formatted);
      result.push(formatted);
    }
  }
  return result;
}

/**
 * Formats secondary muscles, removing duplicates and any muscle already present in primary.
 */
export function formatSecondaryMuscles(
  secondary: string[] | null | undefined,
  primary: string[] | null | undefined
): string[] {
  const primarySet = new Set(formatMuscleList(primary));
  const result: string[] = [];
  const seen = new Set<string>();
  for (const m of secondary || []) {
    const formatted = formatMuscleName(m);
    if (formatted && !primarySet.has(formatted) && !seen.has(formatted)) {
      seen.add(formatted);
      result.push(formatted);
    }
  }
  return result;
}
