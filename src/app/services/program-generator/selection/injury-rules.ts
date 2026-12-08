import { DbExercise } from '../../../models/database.types';
import { MovementCategory } from '../models/generator.types';
import type { InjuryEvaluation, InjuryProfileOption, ExerciseEvalContext, InjuryRuleSpec } from '../../../models/interfaces';
import type { InjuryArea, InjuryRiskLevel } from '../../../models/types';
export type { InjuryEvaluation, InjuryProfileOption } from '../../../models/interfaces';
export type { InjuryArea, InjuryRiskLevel } from '../../../models/types';


/**
 * Shared injury profile chips rendered in Program Builder and Manual Builder,
 * ordered top-to-bottom by typical prevalence among lifters.
 */
export const INJURY_PROFILE_OPTIONS: readonly InjuryProfileOption[] = [
  {
    id: 'lower_back',
    label: 'Lower Back',
    description: 'Avoids axial spinal loading, deadlifts, good mornings, & unsupported rows; prefers no_axial_load & lower_back_safe.',
  },
  {
    id: 'shoulder',
    label: 'Shoulders',
    description: 'Avoids overhead pressing, dips, & upright rows; favors shoulder_safe cables, machines, & cuff stability.',
  },
  {
    id: 'knee',
    label: 'Knees',
    description: 'Avoids plyometrics, deep barbell squats, & lunges; favors knee_safe machines, cycling, & PT rehab.',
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
    description: 'Avoids deep squats, deadlifts, lunges, hip thrusts, plyometrics, & hip-flexor/adductor loading.',
  },
  {
    id: 'neck',
    label: 'Neck',
    description: 'Avoids heavy shrugs, behind-the-neck lifts, upright rows, & overhead pressing.',
  },
  {
    id: 'ankle_foot',
    label: 'Ankles, Feet & Achilles',
    description: 'Avoids plyometrics, jumping, standing calf work, squats, lunges, sprints, & step-ups.',
  },
  {
    id: 'hamstring',
    label: 'Hamstrings',
    description: 'Avoids RDLs, deadlifts, good mornings, leg curls, sprints, & jumping plyometrics.',
  },
  {
    id: 'upper_back',
    label: 'Upper / Mid Back',
    description: 'Avoids heavy bent-over/T-bar rows, shrugs, pull-ups, & behind-the-neck lifts; allows rehab stability.',
  },
  {
    id: 'chest',
    label: 'Chest / Pecs',
    description: 'Avoids bench presses, pec flyes, pullovers, & dips to protect pec tendons.',
  },
  {
    id: 'core_hernia',
    label: 'Core / Hernia',
    description: 'Avoids direct abdominal flexion, planks, squats, deadlifts, leg presses, & heavy axial bracing.',
  },
];

const SUPPORTED_EQUIPMENT_TAGS = new Set<string>([
  'cable',
  'chest_press_machine',
  'chest_fly_machine',
  'pec_deck',
  'reverse_fly_machine',
  'shoulder_press_machine',
  'seated_row_machine',
  'lat_pulldown_machine',
  'leg_press',
  'hack_squat',
  'leg_curl',
  'leg_extension',
  'hip_abduction_machine',
  'hip_adduction_machine',
  'hip_thrust_machine',
  'bicep_curl_machine',
  'preacher_curl_machine',
  'tricep_extension_machine',
  'dip_machine',
  'assisted_pullup_machine',
  'smith_machine',
  'standing_calf_raise_machine',
  'seated_calf_raise_machine',
  'donkey_calf_raise_machine',
  'ab_crunch_machine',
  'back_extension_machine',
  'plate_loaded_dip_machine',
  'plate_loaded_lateral_raise_machine',
  'resistance_band',
  'loop_band',
]);

const LOW_IMPACT_SEATED_CARDIO_EQUIPMENT = new Set<string>([
  'stationary_bike',
  'bicycle',
  'air_bike',
  'rower',
]);

const INJURY_ALIAS_MAP: Record<string, readonly InjuryArea[]> = {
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
  chest: ['chest'],
  pec: ['chest'],
  pecs: ['chest'],
  core_hernia: ['core_hernia'],
  'core-hernia': ['core_hernia'],
  hernia: ['core_hernia'],
  abs: ['core_hernia'],

  // Legacy composite / pattern aliases
  elbow_wrist: ['elbow', 'wrist_forearm'],
  'elbow-wrist': ['elbow', 'wrist_forearm'],
  'elbow & wrist': ['elbow', 'wrist_forearm'],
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
  /\b(jump|hop|leap|bound|sprint|sissy squat|pistol squat|box squat|depth|lunge|split squat|bulgarian|step[- ]?ups?)\b/;

const SHOULDER_EXCLUDE_NAME =
  /\b(behind[- ]the[- ]neck|upright row|handstand|pike press|arnold press|push press|overhead press|military press|shoulder press|jerk|snatch|clean|dips?)\b/;
const SHOULDER_CAUTION_CHEST = /\b(incline|fly|flye|flyes|flies|pullover|around the worlds?)\b/;
const SHOULDER_CAUTION_RAISE = /\b(front raise|lateral raise|side raise)\b/;
const SHOULDER_REHAB_SAFE_NAME = /\b(external rotation|face pull|pull[- ]?apart|band pull apart)\b/;

const WRIST_EXCLUDE_NAME =
  /\b(wrist curl|wrist roller|reverse.*curl|front squat|clean|snatch|handstand|planche)\b/;
const WRIST_CAUTION_NAME = /\b(push[- ]?ups?|plank|hammer curl)\b/;

const ELBOW_EXCLUDE_NAME =
  /\b(skull ?crusher|french press|preacher|pull-?ups?|chin-?ups?|muscle-?ups?)\b/;
const ELBOW_OVERHEAD_TRICEPS = /\boverhead\b.*\b(triceps?|extension)\b/;
const ELBOW_GRIP_STRESS_NAME = /\b(underhand|reverse[- ]grip|close[- ]grip)\b/;

const HIP_EXCLUDE_NAME =
  /\b(squat|deadlift|rdl|lunge|split squat|bulgarian|step[- ]?ups?|good morning|hip thrust|glute bridge|kettlebell swing|clean|snatch)\b/;

const NECK_EXCLUDE_NAME =
  /\b(shrug|behind[- ]the[- ]neck|upright row|overhead press|military press|push press|shoulder press|handstand|pike press)\b/;

const ANKLE_EXCLUDE_NAME =
  /\b(jump|hop|leap|bound|sprint|skip|running|calf|calves|lunge|split squat|bulgarian|step[- ]?ups?|squat|clean|snatch|jerk)\b/;

const HAMSTRING_EXCLUDE_NAME =
  /\b(rdl|deadlift|good morning|leg curl|glute ham|nordic|sprint|kettlebell swing|clean|snatch|heel flick)\b/;

const UPPER_BACK_EXCLUDE_NAME =
  /\b(shrug|upright row|deadlift|rack pull|clean|snatch|bent[- ]?over|pendlay|t-bar|pull-?ups?|chin-?ups?|muscle-?ups?|behind[- ]the[- ]neck)\b/;
const UPPER_BACK_REHAB_NAME = /\b(face pull|pull[- ]?apart|external rotation)\b/;

const CHEST_EXCLUDE_NAME =
  /\b(bench press|chest press|push[- ]?up|fly|flye|flyes|flies|dips?|pullover|around the worlds?|pec deck|wide[- ]grip.*bench)\b/;

const CORE_HERNIA_EXCLUDE_NAME =
  /\b(deadlift|rdl|rack pull|good morning|squat|leg press|hack squat|clean|snatch|jerk|farmer|carry|plank)\b/;

const INJURY_RULES: Record<InjuryArea, InjuryRuleSpec> = {
  lower_back: {
    safetyTag: 'lower_back_safe',
    excludeReason: 'High axial spine or lumbar shear load',
    cautionReason: 'Moderate core bracing or lower-back involvement',
    isExcluded: (ctx) => {
      if (ctx.isGentleRehabOrStretch && !LOWER_BACK_EXCLUDE_NAME.test(ctx.name)) {
        return false;
      }
      if (ctx.category === 'stretching' && /child|cat|twist|cobra/.test(ctx.name)) {
        return false;
      }
      return (
        ((ctx.targets.has('erector_spinae') || ctx.targets.has('quadratus_lumborum')) && !ctx.isGentleRehabOrStretch) ||
        LOWER_BACK_EXCLUDE_NAME.test(ctx.name) ||
        (LOWER_BACK_ROW_NAME.test(ctx.name) && /\brow\b/.test(ctx.name) && !ctx.isChestSupported) ||
        LOWER_BACK_SPINAL_SQUAT.test(ctx.name) ||
        (ctx.targets.has('quadriceps') && ctx.equipment.has('barbell') && /\bsquat\b/.test(ctx.name))
      );
    },
    isCaution: (ctx) => {
      if (ctx.tags.has('lower_back_safe') && ctx.tags.has('no_axial_load')) {
        return ctx.targets.has('erector_spinae') || ctx.targets.has('quadratus_lumborum');
      }
      return (
        ((ctx.secondaries.has('erector_spinae') || ctx.secondaries.has('quadratus_lumborum')) &&
          ctx.mechanic === 'compound') ||
        (ctx.targets.has('rectus_abdominis') && LOWER_BACK_CAUTION_CORE.test(ctx.name)) ||
        (ctx.mechanic === 'compound' &&
          /\b(row|squat|press)\b/.test(ctx.name) &&
          !ctx.isChestSupported &&
          (ctx.equipment.has('barbell') || ctx.equipment.has('kettlebell')))
      );
    },
  },

  shoulder: {
    safetyTag: 'shoulder_safe',
    excludeReason: 'Overhead impingement or heavy glenohumeral joint shear',
    cautionReason: 'Anterior delt stretch or unsupported shoulder load',
    isExcluded: (ctx) => {
      if (SHOULDER_REHAB_SAFE_NAME.test(ctx.name) || ctx.targets.has('infraspinatus_teres_minor')) {
        return false;
      }
      return (
        ctx.category === 'olympic' ||
        SHOULDER_EXCLUDE_NAME.test(ctx.name) ||
        (ctx.mechanic === 'compound' &&
          ctx.force === 'push' &&
          (ctx.targets.has('anterior_deltoid') || ctx.targets.has('lateral_deltoid')) &&
          !ctx.targets.has('pectoralis_major')) ||
        (ctx.targets.has('triceps_brachii') && ctx.mechanic === 'compound' && /\bdips?\b/.test(ctx.name))
      );
    },
    isCaution: (ctx) => {
      if (SHOULDER_REHAB_SAFE_NAME.test(ctx.name) || ctx.targets.has('infraspinatus_teres_minor')) {
        return false;
      }
      if (ctx.tags.has('shoulder_safe') && (ctx.isSupportedOrMachine || /\bfloor press\b/.test(ctx.name))) {
        return false;
      }
      return (
        (ctx.targets.has('pectoralis_major') && SHOULDER_CAUTION_CHEST.test(ctx.name)) ||
        ((ctx.targets.has('anterior_deltoid') || ctx.targets.has('lateral_deltoid')) &&
          SHOULDER_CAUTION_RAISE.test(ctx.name) &&
          ctx.equipment.has('barbell')) ||
        ((ctx.secondaries.has('anterior_deltoid') || ctx.secondaries.has('supraspinatus')) &&
          ctx.mechanic === 'compound' &&
          !ctx.isSupportedOrMachine)
      );
    },
  },

  knee: {
    safetyTag: 'knee_safe',
    excludeReason: 'High patellar shear, deep knee flexion, or plyometric impact',
    cautionReason: 'Controlled knee flexion under load',
    isExcluded: (ctx) => {
      if (ctx.isLowImpactSeatedCardio && ctx.tags.has('knee_safe')) return false;
      if (ctx.isGentleRehabOrStretch && ctx.mechanic !== 'compound') return false;
      return (
        ctx.category === 'plyometrics' ||
        ctx.category === 'olympic' ||
        ctx.tags.has('ballistic') ||
        KNEE_EXCLUDE_NAME.test(ctx.name) ||
        (ctx.equipment.has('barbell') && /\bsquat\b/.test(ctx.name))
      );
    },
    isCaution: (ctx) => {
      if (ctx.isLowImpactSeatedCardio && ctx.tags.has('knee_safe')) return false;
      if (ctx.isGentleRehabOrStretch && ctx.mechanic !== 'compound') return false;
      return (ctx.targets.has('quadriceps') || ctx.secondaries.has('quadriceps')) && ctx.mechanic === 'compound';
    },
  },

  wrist_forearm: {
    safetyTag: 'no_axial_load',
    excludeReason: 'Direct wrist extension/flexion or heavy straight-bar grip torque',
    cautionReason: 'Substantial wrist bracing or forearm grip demand',
    isExcluded: (ctx) =>
      ctx.targets.has('forearm_flexors') ||
      ctx.targets.has('forearm_extensors') ||
      ctx.targets.has('forearms') ||
      WRIST_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.targets.has('biceps_brachii') &&
        ctx.equipment.has('barbell') &&
        /\bcurl\b/.test(ctx.name) &&
        !ctx.isSupportedOrMachine),
    isCaution: (ctx) =>
      ctx.targets.has('brachioradialis') ||
      ((ctx.secondaries.has('forearm_flexors') ||
        ctx.secondaries.has('forearm_extensors') ||
        ctx.secondaries.has('forearms') ||
        ctx.secondaries.has('brachioradialis')) &&
        ctx.mechanic === 'compound') ||
      (ctx.equipment.has('barbell') && ctx.mechanic === 'compound' && ctx.force === 'push') ||
      WRIST_CAUTION_NAME.test(ctx.name),
  },

  elbow: {
    excludeReason: 'High medial/lateral epicondyle shear or full-flexion stretch load',
    cautionReason: 'Direct unsupported biceps/triceps or supinated grip tension',
    isExcluded: (ctx) =>
      ELBOW_EXCLUDE_NAME.test(ctx.name) ||
      ELBOW_OVERHEAD_TRICEPS.test(ctx.name) ||
      (/\bdips?\b/.test(ctx.name) && ctx.mechanic === 'compound') ||
      (ctx.targets.has('triceps_brachii') && /\blying\b/.test(ctx.name) && !ctx.isSupportedOrMachine),
    isCaution: (ctx) =>
      ((ctx.targets.has('biceps_brachii') ||
        ctx.targets.has('brachialis') ||
        ctx.targets.has('triceps_brachii')) &&
        !ctx.isSupportedOrMachine) ||
      ELBOW_GRIP_STRESS_NAME.test(ctx.name),
  },

  hip: {
    safetyTag: 'no_axial_load',
    excludeReason: 'Deep hip flexion, hinge, or adductor/hip-flexor strain',
    cautionReason: 'Glute/hip stabilizer involvement',
    isExcluded: (ctx) => {
      if (ctx.isGentleRehabOrStretch && !HIP_EXCLUDE_NAME.test(ctx.name)) {
        return false;
      }
      return (
        ctx.category === 'plyometrics' ||
        ctx.category === 'olympic' ||
        ctx.targets.has('adductors') ||
        ctx.targets.has('abductors') ||
        ctx.targets.has('hip_flexors') ||
        HIP_EXCLUDE_NAME.test(ctx.name)
      );
    },
    isCaution: (ctx) =>
      (ctx.isGentleRehabOrStretch &&
        (ctx.targets.has('adductors') ||
          ctx.targets.has('abductors') ||
          ctx.targets.has('hip_flexors') ||
          ctx.targets.has('gluteus_medius'))) ||
      ctx.targets.has('gluteus_maximus') ||
      ctx.targets.has('gluteus_medius') ||
      ctx.secondaries.has('gluteus_maximus') ||
      (ctx.targets.has('hamstrings') && ctx.mechanic === 'compound'),
  },

  neck: {
    safetyTag: 'no_axial_load',
    excludeReason: 'Cervical compression or upper-trap shrug tension',
    cautionReason: 'Secondary trapezius / cervical stabilizer tension',
    isExcluded: (ctx) => {
      if (ctx.isGentleRehabOrStretch && !NECK_EXCLUDE_NAME.test(ctx.name)) {
        return false;
      }
      return (
        NECK_EXCLUDE_NAME.test(ctx.name) ||
        (ctx.mechanic === 'compound' &&
          ctx.force === 'push' &&
          (ctx.targets.has('anterior_deltoid') || ctx.targets.has('lateral_deltoid')))
      );
    },
    isCaution: (ctx) =>
      ctx.targets.has('trapezius') || ctx.secondaries.has('trapezius') || ctx.isGentleRehabOrStretch && /neck|chin tuck/.test(ctx.name),
  },

  ankle_foot: {
    safetyTag: 'knee_safe',
    excludeReason: 'Loaded ankle dorsiflexion, Achilles calf loading, or foot impact',
    cautionReason: 'Standing lower-body balance or mild ankle flexion',
    isExcluded: (ctx) => {
      if (ctx.isLowImpactSeatedCardio) return false;
      if (ctx.isGentleRehabOrStretch && ctx.category === 'stretching') return false;
      return (
        ctx.category === 'plyometrics' ||
        ctx.category === 'olympic' ||
        ctx.tags.has('ballistic') ||
        ((ctx.targets.has('gastrocnemius') || ctx.targets.has('soleus') || ctx.targets.has('tibialis_anterior')) &&
          !ctx.isGentleRehabOrStretch) ||
        ANKLE_EXCLUDE_NAME.test(ctx.name)
      );
    },
    isCaution: (ctx) => {
      if (ctx.isLowImpactSeatedCardio) return false;
      return (
        ctx.secondaries.has('gastrocnemius') ||
        ctx.secondaries.has('soleus') ||
        (ctx.isGentleRehabOrStretch &&
          (ctx.targets.has('gastrocnemius') || ctx.targets.has('soleus') || ctx.targets.has('tibialis_anterior'))) ||
        ((ctx.targets.has('quadriceps') || ctx.targets.has('hamstrings') || ctx.targets.has('gluteus_maximus')) &&
          ctx.mechanic === 'compound')
      );
    },
  },

  hamstring: {
    excludeReason: 'Eccentric hamstring stretch or sprint/hinge strain',
    cautionReason: 'Secondary hamstring tension or gentle mobility stretch',
    isExcluded: (ctx) => {
      if (ctx.category === 'stretching') return false;
      return (
        ctx.category === 'plyometrics' ||
        ctx.tags.has('ballistic') ||
        ctx.targets.has('hamstrings') ||
        HAMSTRING_EXCLUDE_NAME.test(ctx.name)
      );
    },
    isCaution: (ctx) =>
      (ctx.category === 'stretching' && ctx.targets.has('hamstrings')) ||
      (ctx.secondaries.has('hamstrings') && ctx.mechanic === 'compound'),
  },

  upper_back: {
    excludeReason: 'Heavy scapular / trapezius loading or spinal pulling',
    cautionReason: 'Moderate upper/mid-back compound involvement',
    isExcluded: (ctx) => {
      if (UPPER_BACK_REHAB_NAME.test(ctx.name) || ctx.tags.has('shoulder_stability')) {
        return false;
      }
      return ctx.targets.has('trapezius') || UPPER_BACK_EXCLUDE_NAME.test(ctx.name);
    },
    isCaution: (ctx) =>
      !UPPER_BACK_REHAB_NAME.test(ctx.name) &&
      !ctx.tags.has('shoulder_stability') &&
      (ctx.targets.has('rhomboids') || ctx.targets.has('latissimus_dorsi') || ctx.secondaries.has('trapezius')) &&
      ctx.mechanic === 'compound',
  },

  chest: {
    excludeReason: 'Heavy pectoralis stretch or pressing tendon load',
    cautionReason: 'Secondary pectoral involvement or gentle pec mobility stretch',
    isExcluded: (ctx) => {
      if (ctx.category === 'stretching') return false;
      return ctx.targets.has('pectoralis_major') || CHEST_EXCLUDE_NAME.test(ctx.name);
    },
    isCaution: (ctx) =>
      (ctx.category === 'stretching' && ctx.targets.has('pectoralis_major')) ||
      (ctx.secondaries.has('pectoralis_major') && ctx.mechanic === 'compound'),
  },

  core_hernia: {
    safetyTag: 'no_axial_load',
    excludeReason: 'Direct abdominal pressure, spinal bracing, or heavy axial load',
    cautionReason: 'Unsupported standing/compound core stabilization',
    isExcluded: (ctx) =>
      ctx.targets.has('rectus_abdominis') ||
      ctx.targets.has('obliques') ||
      ctx.targets.has('transverse_abdominis') ||
      CORE_HERNIA_EXCLUDE_NAME.test(ctx.name) ||
      (ctx.equipment.has('barbell') && ctx.mechanic === 'compound' && /\bstanding\b/.test(ctx.name)),
    isCaution: (ctx) =>
      ctx.secondaries.has('rectus_abdominis') ||
      ctx.secondaries.has('obliques') ||
      ctx.secondaries.has('transverse_abdominis') ||
      (ctx.mechanic === 'compound' && !ctx.isSupportedOrMachine && !ctx.tags.has('no_axial_load')),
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
const REPDB_SAFETY_TAG_BONUS = 8;
const REHAB_STABILITY_BONUS = 6;

function toLowerSet(values?: string[] | null): Set<string> {
  const out = new Set<string>();
  if (!values?.length) return out;
  for (const v of values) {
    const clean = v.toLowerCase().trim();
    if (clean) out.add(clean);
  }
  return out;
}

function buildEvalContext(ex: DbExercise): ExerciseEvalContext {
  const name = (ex.name_en ?? '').toLowerCase();
  const category = (ex.category ?? '').toLowerCase();
  const mechanic = (ex.mechanic ?? '').toLowerCase();
  const equipStr = (ex.equipment ?? '').toLowerCase().trim();
  const equipment = new Set<string>(equipStr ? [equipStr] : []);
  const tags = toLowerSet(ex.tags);
  const goals = toLowerSet(ex.goals);

  const isSupportedOrMachine =
    SUPPORTED_EQUIPMENT_TAGS.has(equipStr) ||
    /\b(machine|cable)\b/.test(name) ||
    equipStr.includes('machine') ||
    equipStr.includes('cable');

  const isChestSupported =
    /\b(chest[- ]?supported|lying|incline|prone|seal)\b/.test(name) ||
    equipment.has('seated_row_machine') ||
    equipment.has('reverse_fly_machine');

  const isGentleRehabOrStretch =
    category === 'stretching' ||
    tags.has('rehab') ||
    tags.has('mobility') ||
    tags.has('shoulder_stability') ||
    goals.has('rehabilitation');

  const isLowImpactSeatedCardio =
    category === 'cardio' && LOW_IMPACT_SEATED_CARDIO_EQUIPMENT.has(equipStr);

  return {
    name,
    category,
    mechanic,
    force: (ex.force_type ?? '').toLowerCase(),
    bodyPart: (ex.body_part ?? '').toLowerCase(),
    isUnilateral: Boolean(ex.is_unilateral),
    isBodyweight: Boolean(ex.is_bodyweight),
    tags,
    goals,
    targets: toLowerSet(ex.primary_muscles),
    secondaries: toLowerSet(ex.secondary_muscles),
    equipment,
    isSupportedOrMachine,
    isChestSupported,
    isGentleRehabOrStretch,
    isLowImpactSeatedCardio,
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
 * Evaluates a single exercise against all active injury exclusions using RepDB anatomy & tags.
 * Returns the strictest risk level ('excluded' > 'caution' > 'safe'), score delta, and explanation.
 */
export function evaluateExerciseForInjuries(
  exercise: DbExercise,
  injuries: InjuryArea[]
): InjuryEvaluation {
  if (!injuries.length) {
    return { risk: 'safe', scoreDelta: 0 };
  }

  const ctx = buildEvalContext(exercise);
  let cautionReason: string | undefined;

  for (const injury of injuries) {
    const rule = INJURY_RULES[injury];
    if (rule.isExcluded(ctx)) {
      return {
        risk: 'excluded',
        scoreDelta: -1000,
        reason: `${getInjuryProfileLabel(injury)}: ${rule.excludeReason}`,
      };
    }
    if (!cautionReason && rule.isCaution(ctx)) {
      cautionReason = `${getInjuryProfileLabel(injury)}: ${rule.cautionReason}`;
    }
  }

  if (cautionReason) {
    return { risk: 'caution', scoreDelta: CAUTION_SCORE_PENALTY, reason: cautionReason };
  }

  // Reward supported machines/cables, explicit RepDB safety tags, and rehab/stability drills
  let safeBonus = 0;
  const safeNotes: string[] = [];

  if (ctx.isSupportedOrMachine || ctx.mechanic === 'isolation') {
    safeBonus += JOINT_FRIENDLY_SAFE_BONUS;
    safeNotes.push('Supported / controlled joint path');
  }

  const matchedSafetyTag = injuries.some((inj) => {
    const safetyTag = INJURY_RULES[inj].safetyTag;
    return safetyTag ? ctx.tags.has(safetyTag) : false;
  });
  if (matchedSafetyTag) {
    safeBonus += REPDB_SAFETY_TAG_BONUS;
    safeNotes.push('Joint-friendly profile');
  }

  if (ctx.tags.has('rehab') || ctx.tags.has('shoulder_stability') || ctx.goals.has('rehabilitation')) {
    safeBonus += REHAB_STABILITY_BONUS;
    safeNotes.push('Rehab / stability friendly');
  }

  return {
    risk: 'safe',
    scoreDelta: safeBonus,
    reason: safeNotes[0],
  };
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
