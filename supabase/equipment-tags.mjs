// LiftTrove - equipment taxonomy mapping (from workoutshare-requirements.txt).
// Maps each free-exercise-db exercise to the detailed ~40-type taxonomy:
//   - known equipment values (barbell, dumbbell, ...) map 1:1
//   - "machine" and "other" exercises are mapped by name (explicit dicts)
//   - body-only / null exercises get bodyweight, plus name-heuristic tags
//     (bench → flat-bench, dip → dip-station, pull-up/chin-up → pull-up-bar, ...)
//   - niche strongman items (atlas-stone, tire, log, ...) are excluded → []

export const TAXONOMY_TAGS = [
  'bodyweight',
  'barbell',
  'dumbbell',
  'kettlebells',
  'e-z-bar',
  'plates',
  'flat-bench',
  'incline-bench',
  'decline-bench',
  'preacher-bench',
  'pull-up-bar',
  'dip-station',
  'parallel-bars',
  'rings',
  'suspension-trx',
  'landmine',
  'cable',
  'rope',
  'treadmill',
  'stationary-bike',
  'elliptical',
  'rowing-machine',
  'stairmaster',
  'smith-machine',
  'leverage-machine',
  'leg-press',
  'hack-squat',
  'leg-curl',
  'leg-extension',
  'chest-press',
  'pec-fly',
  'shoulder-press',
  'seated-row',
  'dip-machine',
  'glute-ham-raise',
  'calf-machine',
  'ab-machine',
  'back-extension',
  'reverse-hyper',
  'thigh-abductor',
  'thigh-adductor',
  'bicep-curl-machine',
  'triceps-extension-machine',
  'bands',
  'sled',
  'battle-ropes',
  'chains',
  'medicine-ball',
  'stability-ball',
  'foam-roll',
];

const BASE_EQUIPMENT = {
  barbell: ['barbell'],
  dumbbell: ['dumbbell'],
  kettlebells: ['kettlebells'],
  cable: ['cable'],
  bands: ['bands'],
  'medicine ball': ['medicine-ball'],
  'exercise ball': ['stability-ball'],
  'foam roll': ['foam-roll'],
  'e-z curl bar': ['e-z-bar'],
  'body only': ['bodyweight'],
};

// [regex, tag] - applied to the exercise name, in order
const NAME_RULES = [
  [/\bsmith\b/i, 'smith-machine'],
  [/\baxle\b|trap bar/i, 'barbell'],
  [/pull[- ]?ups?|pullups?|chin[- ]?ups?|chinups?/i, 'pull-up-bar'],
  [/\bhanging\b/i, 'pull-up-bar'],
  [/(?<!jerk )\bdips?\b/i, 'dip-station'],
  [/parallel bars?/i, 'parallel-bars'],
  [/\brings?\b/i, 'rings'],
  [/suspension|suspended|\btrx\b/i, 'suspension-trx'],
  [/\blandmine\b/i, 'landmine'],
  [/\brope\b/i, 'rope'],
  [/\bsled\b/i, 'sled'],
  [/\bchain/i, 'chains'],
  [/battling ropes|battle ropes/i, 'battle-ropes'],
  [/\bplates?\b/i, 'plates'],
  [/\bbands?\b/i, 'bands'],
  [/medicine ball/i, 'medicine-ball'],
  [/bosu|exercise ball|stability ball|swiss ball/i, 'stability-ball'],
  [/\bsmr\b|foam roll/i, 'foam-roll'],
  [/\btreadmill\b/i, 'treadmill'],
  [/stationary|recumbent|bicycl/i, 'stationary-bike'],
  [/\belliptical\b/i, 'elliptical'],
  [/\browing\b/i, 'rowing-machine'],
  [/\bstairmaster\b|step mill/i, 'stairmaster'],
  [/glute ham/i, 'glute-ham-raise'],
  [/back extension|hyperextension/i, 'back-extension'],
  [/\be[- ]?z[- ]?bar\b/i, 'e-z-bar'],
  [/\bdumbbells?\b/i, 'dumbbell'],
  [/\bbarbell\b/i, 'barbell'],
];

// bench detection: one tag only (preacher > incline > decline > flat), and
// never when the name says the bench is NOT used (e.g. "no hyperextension bench")
function benchTag(name) {
  if (/\bpreacher\b/i.test(name)) return 'preacher-bench';
  if (/no\s+[a-z-]*\s*bench/i.test(name)) return null;
  if (/\bincline\b/i.test(name) && /\bbench\b/i.test(name)) return 'incline-bench';
  if (/\bdecline\b/i.test(name) && /\bbench\b/i.test(name)) return 'decline-bench';
  if (/\bbench\b/i.test(name)) return 'flat-bench';
  return null;
}

// free-weight exercises are performed on a bench even when the name omits the
// word "bench" (incline/decline/seated/lying work always uses one)
function impliedBenchTag(name) {
  if (/\bincline\b/i.test(name)) return 'incline-bench';
  if (/\bdecline\b/i.test(name)) return 'decline-bench';
  if (/\b(seated|lying|supine|pullover)\b/i.test(name)) return 'flat-bench';
  return null;
}

// equipment "machine" → full tag set by exact exercise name
const MACHINE_TAGS = {
  'Ab Crunch Machine': ['ab-machine'],
  'Bicycling, Stationary': ['stationary-bike'],
  Butterfly: ['pec-fly'],
  'Calf-Machine Shoulder Shrug': ['calf-machine'],
  'Calf Press': ['calf-machine'],
  'Calf Press On The Leg Press Machine': ['calf-machine', 'leg-press'],
  'Chair Squat': ['barbell'],
  'Decline Smith Press': ['smith-machine', 'decline-bench'],
  'Dip Machine': ['dip-machine'],
  'Elliptical Trainer': ['elliptical'],
  'Glute Ham Raise': ['glute-ham-raise'],
  'Hack Squat': ['hack-squat'],
  'Jogging, Treadmill': ['treadmill'],
  'Leg Extensions': ['leg-extension'],
  'Leg Press': ['leg-press'],
  'Leverage Chest Press': ['leverage-machine', 'chest-press'],
  'Leverage Deadlift': ['leverage-machine'],
  'Leverage Decline Chest Press': ['leverage-machine', 'chest-press', 'decline-bench'],
  'Leverage High Row': ['leverage-machine', 'seated-row'],
  'Leverage Incline Chest Press': ['leverage-machine', 'chest-press', 'incline-bench'],
  'Leverage Iso Row': ['leverage-machine', 'seated-row'],
  'Leverage Shoulder Press': ['leverage-machine', 'shoulder-press'],
  'Leverage Shrug': ['leverage-machine'],
  'Lunge Sprint': ['smith-machine'],
  'Lying Leg Curls': ['leg-curl'],
  'Lying Machine Squat': ['leverage-machine'],
  'Lying T-Bar Row': ['seated-row'],
  'Machine Bench Press': ['chest-press', 'flat-bench'],
  'Machine Bicep Curl': ['bicep-curl-machine'],
  'Machine Preacher Curls': ['bicep-curl-machine', 'preacher-bench'],
  'Machine Shoulder (Military) Press': ['shoulder-press'],
  'Machine Triceps Extension': ['triceps-extension-machine'],
  'Narrow Stance Hack Squats': ['hack-squat'],
  'Narrow Stance Leg Press': ['leg-press'],
  'Recumbent Bike': ['stationary-bike'],
  'Reverse Hyperextension': ['reverse-hyper'],
  'Reverse Machine Flyes': ['pec-fly'],
  'Rowing, Stationary': ['rowing-machine'],
  'Running, Treadmill': ['treadmill'],
  'Seated Calf Raise': ['calf-machine'],
  'Seated Leg Curl': ['leg-curl'],
  'Single-Leg Leg Extension': ['leg-extension'],
  'Smith Machine Behind the Back Shrug': ['smith-machine'],
  'Smith Machine Bench Press': ['smith-machine', 'flat-bench'],
  'Smith Machine Bent Over Row': ['smith-machine'],
  'Smith Machine Calf Raise': ['smith-machine', 'calf-machine'],
  'Smith Machine Close-Grip Bench Press': ['smith-machine', 'flat-bench'],
  'Smith Machine Decline Press': ['smith-machine', 'decline-bench'],
  'Smith Machine Hang Power Clean': ['smith-machine'],
  'Smith Machine Hip Raise': ['smith-machine'],
  'Smith Machine Incline Bench Press': ['smith-machine', 'incline-bench'],
  'Smith Machine Leg Press': ['smith-machine', 'leg-press'],
  'Smith Machine One-Arm Upright Row': ['smith-machine'],
  'Smith Machine Overhead Shoulder Press': ['smith-machine', 'shoulder-press'],
  'Smith Machine Pistol Squat': ['smith-machine'],
  'Smith Machine Reverse Calf Raises': ['smith-machine', 'calf-machine'],
  'Smith Machine Squat': ['smith-machine'],
  'Smith Machine Stiff-Legged Deadlift': ['smith-machine'],
  'Smith Machine Upright Row': ['smith-machine'],
  'Smith Single-Leg Split Squat': ['smith-machine'],
  Stairmaster: ['stairmaster'],
  'Standing Calf Raises': ['calf-machine'],
  'Standing Leg Curl': ['leg-curl'],
  'Step Mill': ['stairmaster'],
  'Thigh Abductor': ['thigh-abductor'],
  'Thigh Adductor': ['thigh-adductor'],
  'Walking, Treadmill': ['treadmill'],
};

// equipment "other" → full tag set by exact exercise name
const OTHER_TAGS = {
  'Ab Roller': [],
  'Anterior Tibialis-SMR': ['foam-roll'],
  'Atlas Stone Trainer': [],
  'Atlas Stones': [],
  'Axle Deadlift': ['barbell'],
  'Backward Drag': ['sled'],
  'Balance Board': [],
  'Band Assisted Pull-Up': ['bands', 'pull-up-bar'],
  'Battling Ropes': ['battle-ropes'],
  'Bear Crawl Sled Drags': ['sled'],
  'Behind Head Chest Stretch': ['bodyweight'],
  'Bench Sprint': ['flat-bench'],
  Bicycling: ['stationary-bike'],
  'Bodyweight Mid Row': ['bodyweight'],
  'Box Jump (Multiple Response)': ['bodyweight'],
  'Box Skip': ['bodyweight'],
  'Car Deadlift': [],
  'Chain Handle Extension': ['chains'],
  'Chain Press': ['chains'],
  'Chair Leg Extended Stretch': ['bodyweight'],
  'Chair Upper Body Stretch': ['bodyweight'],
  'Chest And Front Of Shoulder Stretch': ['bodyweight'],
  'Circus Bell': [],
  "Conan's Wheel": [],
  Crucifix: ['dumbbell'],
  'Depth Jump Leap': ['bodyweight'],
  'Dips - Chest Version': ['dip-station'],
  'Donkey Calf Raises': ['calf-machine'],
  'Drop Push': ['bodyweight'],
  "Farmer's Walk": [],
  'Foot-SMR': ['foam-roll'],
  'Forward Drag with Press': ['sled'],
  'Front Box Jump': ['bodyweight'],
  'Front Cone Hops (or hurdle hops)': [],
  'Front Plate Raise': ['plates'],
  'Gironda Sternum Chins': ['pull-up-bar'],
  'Heavy Bag Thrust': [],
  'Hurdle Hops': [],
  'Hyperextensions (Back Extensions)': ['back-extension'],
  'IT Band and Glute Stretch': ['bodyweight'],
  'Incline Push-Up Depth Jump': ['bodyweight'],
  'Intermediate Groin Stretch': ['bodyweight'],
  'Intermediate Hip Flexor and Quad Stretch': ['bodyweight'],
  'Inverted Row with Straps': ['pull-up-bar'],
  'Keg Load': [],
  'Kipping Muscle Up': ['rings', 'pull-up-bar'],
  'Knee/Hip Raise On Parallel Bars': ['parallel-bars'],
  'Lateral Box Jump': ['bodyweight'],
  'Lateral Cone Hops': [],
  'Linear Depth Jump': ['bodyweight'],
  'Log Lift': [],
  'London Bridges': ['rope'],
  'Lying Bent Leg Groin': ['bodyweight'],
  'Lying Face Down Plate Neck Resistance': ['plates'],
  'Lying Face Up Plate Neck Resistance': ['plates'],
  'Lying Hamstring': ['bodyweight'],
  'Mixed Grip Chin': ['pull-up-bar'],
  'Muscle Up': ['rings', 'pull-up-bar'],
  'Neck-SMR': ['foam-roll'],
  'On-Your-Back Quad Stretch': ['bodyweight'],
  'One Arm Chin-Up': ['pull-up-bar'],
  'One Handed Hang': ['pull-up-bar'],
  'Otis-Up': ['plates'],
  'Overhead Lat': ['bodyweight'],
  'Parallel Bar Dip': ['parallel-bars', 'dip-station'],
  'Peroneals Stretch': ['bodyweight'],
  'Plate Pinch': ['plates'],
  'Plate Twist': ['plates'],
  'Platform Hamstring Slides': ['bodyweight'],
  'Posterior Tibialis Stretch': ['bodyweight'],
  'Power Stairs': [],
  'Prowler Sprint': [],
  'Quad Stretch': ['bodyweight'],
  'Quick Leap': ['bodyweight'],
  'Reverse Plate Curls': ['plates'],
  'Rickshaw Carry': [],
  'Rickshaw Deadlift': [],
  'Ring Dips': ['rings', 'dip-station'],
  'Rocky Pull-Ups/Pulldowns': ['pull-up-bar'],
  'Rope Climb': ['rope'],
  'Rope Jumping': [],
  'Round The World Shoulder Stretch': ['bodyweight'],
  'Sandbag Load': [],
  'Seated Band Hamstring Curl': ['bands'],
  'Seated Hamstring and Calf Stretch': ['bodyweight'],
  'Seated Head Harness Neck Resistance': [],
  'Side Hop-Sprint': ['bodyweight'],
  'Side To Side Chins': ['pull-up-bar'],
  'Side to Side Box Shuffle': ['bodyweight'],
  'Single-Cone Sprint Drill': [],
  'Single-Leg High Box Squat': ['bodyweight'],
  'Single-Leg Hop Progression': ['bodyweight'],
  'Single-Leg Lateral Hop': ['bodyweight'],
  'Single-Leg Stride Jump': ['bodyweight'],
  'Single Leg Push-off': ['bodyweight'],
  Skating: ['bodyweight'],
  'Sled Drag - Harness': ['sled'],
  'Sled Overhead Backward Walk': ['sled'],
  'Sled Overhead Triceps Extension': ['sled'],
  'Sled Push': ['sled'],
  'Sled Reverse Flye': ['sled'],
  'Sled Row': ['sled'],
  'Sledgehammer Swings': [],
  'Standing Biceps Stretch': ['bodyweight'],
  'Standing Elevated Quad Stretch': ['bodyweight'],
  'Standing Hamstring and Calf Stretch': ['bodyweight'],
  'Standing Olympic Plate Hand Squeeze': ['plates'],
  'Stride Jump Crossover': ['bodyweight'],
  'Suspended Fallout': ['suspension-trx'],
  'Suspended Push-Up': ['suspension-trx'],
  'Suspended Reverse Crunch': ['suspension-trx'],
  'Suspended Row': ['suspension-trx'],
  'Suspended Split Squat': ['suspension-trx'],
  'Svend Press': ['plates'],
  'Tire Flip': [],
  'Trap Bar Deadlift': ['barbell'],
  'Weighted Bench Dip': ['flat-bench', 'dip-station'],
  'Weighted Pull Ups': ['pull-up-bar'],
  'Weighted Sit-Ups - With Bands': ['bands'],
  'Weighted Squat': ['flat-bench'],
  'Wrist Roller': [],
  'Yoke Walk': [],
};

// extra required equipment by name, for cases the name rules cannot infer
const EXTRAS = {
  'Gorilla Chin/Crunch': ['pull-up-bar'],
  'Inverted Row': ['pull-up-bar'],
  'One-Arm Dumbbell Row': ['flat-bench'],
  'Dumbbell Flyes': ['flat-bench'],
  'Tate Press': ['flat-bench'],
  'Arnold Dumbbell Press': ['flat-bench'],
  'Board Press': ['flat-bench'],
  'Neck Press': ['flat-bench'],
  'JM Press': ['flat-bench'],
  'Incline Cable Flye': ['incline-bench'],
  'Cable Incline Triceps Extension': ['incline-bench'],
  'Cable Incline Pushdown': ['incline-bench'],
};

// full tag-set overrides for names the heuristics mis-tag (name → tags)
const OVERRIDES = {
  'Hanging Bar Good Morning': ['barbell'],
};

export function computeEquipmentTags(exercise) {
  const name = exercise.name ?? '';
  if (name in OVERRIDES) return [...OVERRIDES[name]];
  if (exercise.equipment === 'machine') {
    return [...(MACHINE_TAGS[name] ?? [])];
  }
  if (exercise.equipment === 'other') {
    return [...(OTHER_TAGS[name] ?? [])];
  }
  const tags = new Set(BASE_EQUIPMENT[exercise.equipment] ?? []);
  if (exercise.equipment === null || exercise.equipment === undefined) {
    tags.add('bodyweight');
  }
  const bench = benchTag(name);
  if (bench) tags.add(bench);
  if (exercise.equipment === 'barbell' || exercise.equipment === 'dumbbell' || exercise.equipment === 'e-z curl bar') {
    const implied = impliedBenchTag(name);
    if (implied) tags.add(implied);
  }
  for (const [re, tag] of NAME_RULES) {
    if (re.test(name)) tags.add(tag);
  }
  for (const tag of EXTRAS[name] ?? []) tags.add(tag);
  return [...tags];
}

export function unmappedNames(data) {
  const missing = [];
  for (const e of data) {
    if (e.equipment === 'machine' && !(e.name in MACHINE_TAGS)) missing.push(`${e.name} (machine)`);
    if (e.equipment === 'other' && !(e.name in OTHER_TAGS)) missing.push(`${e.name} (other)`);
  }
  return missing;
}
