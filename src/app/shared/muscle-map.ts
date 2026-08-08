import { BodyState, createBodyPartState, FRONT_MUSCLES, BACK_MUSCLES } from 'body-muscles';

// free-exercise-db muscle names -> body-muscles region ids (front + back views)
export const MUSCLE_MAP: Record<string, string[]> = {
  abdominals: ['abs-upper-left', 'abs-upper-right', 'abs-lower-left', 'abs-lower-right'],
  abductors: ['gluteus-medius-left', 'gluteus-medius-right'],
  adductors: ['adductors-left', 'adductors-right'],
  biceps: ['biceps-left', 'biceps-right'],
  calves: [
    'calves-gastroc-medial-left',
    'calves-gastroc-lateral-left',
    'calves-soleus-left',
    'calves-gastroc-medial-right',
    'calves-gastroc-lateral-right',
    'calves-soleus-right',
  ],
  chest: ['chest-upper-left', 'chest-upper-right', 'chest-lower-left', 'chest-lower-right'],
  forearms: [
    'forearm-left',
    'forearm-right',
    'forearm-flexors-left',
    'forearm-flexors-right',
    'forearm-extensors-left',
    'forearm-extensors-right',
  ],
  glutes: ['gluteus-maximus-left', 'gluteus-maximus-right'],
  hamstrings: [
    'hamstrings-medial-left',
    'hamstrings-lateral-left',
    'hamstrings-medial-right',
    'hamstrings-lateral-right',
  ],
  lats: [
    'lats-upper-left',
    'lats-mid-left',
    'lats-lower-left',
    'lats-upper-right',
    'lats-mid-right',
    'lats-lower-right',
  ],
  'lower back': ['lower-back-erectors-left', 'lower-back-ql-left', 'lower-back-erectors-right', 'lower-back-ql-right'],
  'middle back': ['traps-mid-left', 'traps-mid-right', 'traps-lower-left', 'traps-lower-right'],
  neck: ['neck-left', 'neck-right'],
  quadriceps: ['quads-left', 'quads-right'],
  shoulders: [
    'shoulder-front-left',
    'shoulder-front-right',
    'shoulder-side-left',
    'shoulder-side-right',
    'deltoid-rear-left',
    'deltoid-rear-right',
  ],
  traps: ['traps-upper-left', 'traps-upper-right', 'traps-mid-left', 'traps-mid-right', 'traps-lower-left', 'traps-lower-right'],
  triceps: [
    'triceps-long-left',
    'triceps-lateral-left',
    'triceps-long-right',
    'triceps-lateral-right',
  ],
};

const ID_TO_MUSCLE: Record<string, string> = {};
for (const [name, ids] of Object.entries(MUSCLE_MAP)) {
  for (const id of ids) {
    ID_TO_MUSCLE[id] = name;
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

// Anatomical display name for ANY region (used for hover tooltips)
export function muscleDisplayName(id: string): string {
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
