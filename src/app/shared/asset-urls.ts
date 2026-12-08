// LiftTrove - Public CDN Asset Resolver for RepDB Equipment and Muscle Illustrations
// All assets hosted on Cloudflare R2: https://pub-61168dfb3b184776898d87e0633f3ef7.r2.dev/

export const R2_BASE_URL = 'https://pub-61168dfb3b184776898d87e0633f3ef7.r2.dev/';

const REPDB_EQUIPMENT_SET = new Set([
  'ab-crunch-machine',
  'ab-wheel',
  'air-bike',
  'assisted-pullup-machine',
  'back-extension-machine',
  'barbell',
  'battle-rope',
  'bicep-curl-machine',
  'bicycle',
  'bosu-ball',
  'cable',
  'chest-fly-machine',
  'chest-press-machine',
  'climbing-rope',
  'dip-machine',
  'dip-station',
  'donkey-calf-raise-machine',
  'dumbbell',
  'elliptical',
  'ez-bar',
  'flat-bench',
  'glute-ham-developer',
  'hack-squat',
  'hip-abduction-machine',
  'hip-adduction-machine',
  'hip-thrust-machine',
  'jump-rope',
  'kettlebell',
  'lat-pulldown-machine',
  'leg-curl',
  'leg-extension',
  'leg-press',
  'loop-band',
  'medicine-ball',
  'pec-deck',
  'plate-loaded-dip-machine',
  'plate-loaded-lateral-raise-machine',
  'plates',
  'plyo-box',
  'preacher-curl-machine',
  'pull-up-bar',
  'resistance-band',
  'reverse-fly-machine',
  'rings',
  'rower',
  'sandbag',
  'seated-calf-raise-machine',
  'seated-row-machine',
  'shoulder-press-machine',
  'shrug-machine',
  'ski-erg',
  'slam-ball',
  'sled',
  'smith-machine',
  'stability-ball',
  'stair-climber',
  'standing-calf-raise-machine',
  'stationary-bike',
  'suspension-trainer',
  'trap-bar',
  'treadmill',
  'tricep-extension-machine',
  'wall-ball',
  'wrist-roller',
]);

const REPDB_MUSCLE_SET = new Set([
  'abductors',
  'adductors',
  'anterior-deltoid',
  'biceps-brachii',
  'brachialis',
  'brachioradialis',
  'erector-spinae',
  'forearm-extensors',
  'forearm-flexors',
  'gastrocnemius',
  'gluteus-maximus',
  'gluteus-medius',
  'hamstrings',
  'hip-flexors',
  'infraspinatus-teres-minor',
  'lateral-deltoid',
  'latissimus-dorsi',
  'obliques',
  'pectoralis-major',
  'posterior-deltoid',
  'quadriceps',
  'rectus-abdominis',
  'rhomboids',
  'serratus-anterior',
  'soleus',
  'supraspinatus',
  'tibialis-anterior',
  'transverse-abdominis',
  'trapezius',
  'triceps-brachii',
]);

const MUSCLE_IMAGE_MAP: Record<string, string> = {
  chest: 'pectoralis-major',
  back: 'latissimus-dorsi',
  lats: 'latissimus-dorsi',
  traps: 'trapezius',
  'lower-back': 'erector-spinae',
  lower_back: 'erector-spinae',
  shoulders: 'lateral-deltoid',
  delts: 'lateral-deltoid',
  deltoids: 'lateral-deltoid',
  biceps: 'biceps-brachii',
  triceps: 'triceps-brachii',
  forearms: 'forearm-flexors',
  abs: 'rectus-abdominis',
  core: 'rectus-abdominis',
  glutes: 'gluteus-maximus',
  quads: 'quadriceps',
  calves: 'gastrocnemius',
  quadratus_lumborum: 'erector-spinae',
  'quadratus-lumborum': 'erector-spinae',
};

/**
 * Returns the public Cloudflare R2 URL for a given RepDB equipment slug, or null if bodyweight/unknown.
 */
export function getEquipmentImageUrl(eq: string | null | undefined): string | null {
  if (!eq) return null;
  const slug = eq.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (slug === 'bodyweight' || slug === 'none') {
    return null;
  }
  if (REPDB_EQUIPMENT_SET.has(slug)) {
    return `${R2_BASE_URL}images/equipment/${slug}.webp`;
  }
  return null;
}

/**
 * Returns the public Cloudflare R2 URL for a given RepDB anatomical muscle name.
 */
export function getMuscleImageUrl(muscle: string | null | undefined): string | null {
  if (!muscle) return null;
  const raw = muscle.trim().toLowerCase();
  const slug = raw.replace(/[\s_]+/g, '-');
  const target = MUSCLE_IMAGE_MAP[raw] ?? MUSCLE_IMAGE_MAP[slug] ?? (REPDB_MUSCLE_SET.has(slug) ? slug : null);
  if (target && REPDB_MUSCLE_SET.has(target)) {
    return `${R2_BASE_URL}images/muscles/${target}.webp`;
  }
  return null;
}
