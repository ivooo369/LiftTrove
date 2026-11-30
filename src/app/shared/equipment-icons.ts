import { addIcons } from 'ionicons';
import type { EquipmentCategoryGroup } from '../models/interfaces';
export type { EquipmentCategoryGroup } from '../models/interfaces';


/**
 * Canonical RepDB equipment categories shared by Sign-Up, Profile, and Program Builder.
 * Every slug matches `exercises.equipment` in RepDB v3.
 */
export const REPDB_EQUIPMENT_CATEGORIES: EquipmentCategoryGroup[] = [
  {
    label: 'Essentials',
    items: ['bodyweight', 'barbell', 'dumbbell', 'flat_bench', 'pull_up_bar'],
    alwaysAvailable: true,
    primary: true,
  },
  {
    label: 'Common Additions',
    items: ['kettlebell', 'resistance_band', 'loop_band', 'cable', 'dip_station', 'plates', 'ez_bar'],
    alwaysAvailable: false,
    primary: true,
  },
  {
    label: 'Benches & Functional Rigs',
    items: ['rings', 'suspension_trainer', 'plyo_box', 'ab_wheel', 'trap_bar'],
    alwaysAvailable: false,
  },
  {
    label: 'Plate-Loaded Machines',
    items: [
      'smith_machine',
      'leg_press',
      'hack_squat',
      'hip_thrust_machine',
      'plate_loaded_dip_machine',
      'plate_loaded_lateral_raise_machine',
      'donkey_calf_raise_machine',
      'shrug_machine',
    ],
    alwaysAvailable: false,
  },
  {
    label: 'Selectorized Machines',
    items: [
      'chest_press_machine',
      'pec_deck',
      'chest_fly_machine',
      'reverse_fly_machine',
      'lat_pulldown_machine',
      'seated_row_machine',
      'shoulder_press_machine',
      'leg_curl',
      'leg_extension',
      'standing_calf_raise_machine',
      'seated_calf_raise_machine',
      'ab_crunch_machine',
      'back_extension_machine',
      'hip_abduction_machine',
      'hip_adduction_machine',
      'bicep_curl_machine',
      'tricep_extension_machine',
      'preacher_curl_machine',
      'dip_machine',
      'assisted_pullup_machine',
      'glute_ham_developer',
    ],
    alwaysAvailable: false,
  },
  {
    label: 'Cardio & Conditioning',
    items: [
      'treadmill',
      'stationary_bike',
      'air_bike',
      'rower',
      'elliptical',
      'stair_climber',
      'ski_erg',
      'bicycle',
      'jump_rope',
    ],
    alwaysAvailable: false,
  },
  {
    label: 'Balls, Sleds & Grips',
    items: [
      'sled',
      'battle_rope',
      'climbing_rope',
      'medicine_ball',
      'stability_ball',
      'bosu_ball',
      'slam_ball',
      'wall_ball',
      'sandbag',
      'wrist_roller',
    ],
    alwaysAvailable: false,
  },
];

function toEquipmentSlug(eq: string | null | undefined): string {
  if (!eq) return 'bodyweight';
  return eq.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

let customEquipmentIconsRegistered = false;

/**
 * Registers custom local SVG equipment icons once for Ionicons across the entire app.
 */
export function registerCustomEquipmentIcons(): void {
  if (customEquipmentIconsRegistered) return;
  customEquipmentIconsRegistered = true;
  addIcons({
    'bench-outline': 'assets/images/bench-outline.svg',
    'dumbbell-outline': 'assets/images/dumbbell-outline.svg',
    'kettlebell-outline': 'assets/images/kettlebell-outline.svg',
    'pull-up-bar-outline': 'assets/images/pull-up-bar-outline.svg',
    'band-outline': 'assets/images/band-outline.svg',
    'sled-outline': 'assets/images/sled-outline.svg',
  });
}

const EQUIPMENT_ICONS: Record<string, string> = {
  bodyweight: 'body-outline',
  cable: 'git-network-outline',
  medicine_ball: 'basketball-outline',
  stability_ball: 'ellipse-outline',
  bosu_ball: 'ellipse-outline',
  slam_ball: 'bowling-ball-outline',
  wall_ball: 'basketball-outline',
  dumbbell: 'dumbbell-outline',
  barbell: 'barbell-outline',
  ez_bar: 'barbell-outline',
  trap_bar: 'barbell-outline',
  kettlebell: 'kettlebell-outline',
  plates: 'disc-outline',
  sandbag: 'bag-outline',
  wrist_roller: 'refresh-circle-outline',
  resistance_band: 'band-outline',
  loop_band: 'band-outline',
  suspension_trainer: 'git-branch-outline',
  rings: 'infinite-outline',
  battle_rope: 'pulse-outline',
  climbing_rope: 'swap-vertical-outline',
  jump_rope: 'repeat-outline',
  ab_wheel: 'disc-outline',
  plyo_box: 'cube-outline',
  sled: 'sled-outline',
  treadmill: 'walk-outline',
  stationary_bike: 'bicycle-outline',
  air_bike: 'bicycle-outline',
  bicycle: 'bicycle-outline',
  elliptical: 'footsteps-outline',
  rower: 'boat-outline',
  stair_climber: 'trending-up-outline',
  ski_erg: 'snow-outline',
  flat_bench: 'bench-outline',
  pull_up_bar: 'pull-up-bar-outline',
  dip_station: 'reorder-two-outline',
  smith_machine: 'settings-outline',
  leg_press: 'settings-outline',
  hack_squat: 'settings-outline',
  hip_thrust_machine: 'settings-outline',
  chest_press_machine: 'settings-outline',
  chest_fly_machine: 'settings-outline',
  pec_deck: 'settings-outline',
  reverse_fly_machine: 'settings-outline',
  seated_row_machine: 'settings-outline',
  lat_pulldown_machine: 'settings-outline',
  assisted_pullup_machine: 'settings-outline',
  leg_curl: 'settings-outline',
  leg_extension: 'settings-outline',
  shoulder_press_machine: 'settings-outline',
  shrug_machine: 'settings-outline',
  bicep_curl_machine: 'settings-outline',
  preacher_curl_machine: 'settings-outline',
  tricep_extension_machine: 'settings-outline',
  dip_machine: 'settings-outline',
  plate_loaded_dip_machine: 'settings-outline',
  plate_loaded_lateral_raise_machine: 'settings-outline',
  ab_crunch_machine: 'settings-outline',
  back_extension_machine: 'settings-outline',
  glute_ham_developer: 'settings-outline',
  hip_abduction_machine: 'settings-outline',
  hip_adduction_machine: 'settings-outline',
  standing_calf_raise_machine: 'settings-outline',
  seated_calf_raise_machine: 'settings-outline',
  donkey_calf_raise_machine: 'settings-outline',
};

export function equipmentIcon(eq: string): string {
  if (!eq) return 'barbell-outline';
  return EQUIPMENT_ICONS[toEquipmentSlug(eq)] ?? 'barbell-outline';
}

const EQUIPMENT_FRIENDLY_NAMES: Record<string, string> = {
  ab_crunch_machine: 'Ab Crunch Machine',
  ab_wheel: 'Ab Wheel Roller',
  air_bike: 'Air Bike',
  assisted_pullup_machine: 'Assisted Pull-Up Machine',
  back_extension_machine: 'Back Extension Bench',
  barbell: 'Barbell',
  battle_rope: 'Battle Ropes',
  bicep_curl_machine: 'Bicep Curl Machine',
  bicycle: 'Bicycle',
  bodyweight: 'Bodyweight',
  bosu_ball: 'BOSU Ball',
  cable: 'Cable Machine',
  chest_fly_machine: 'Chest Fly Machine',
  chest_press_machine: 'Chest Press Machine',
  climbing_rope: 'Climbing Rope',
  dip_machine: 'Dip Machine',
  dip_station: 'Dip Station',
  donkey_calf_raise_machine: 'Donkey Calf Machine',
  dumbbell: 'Dumbbell',
  elliptical: 'Elliptical Trainer',
  ez_bar: 'EZ-Bar',
  flat_bench: 'Flat Bench',
  glute_ham_developer: 'Glute Ham Developer (GHD)',
  hack_squat: 'Hack Squat Machine',
  hip_abduction_machine: 'Hip Abduction Machine',
  hip_adduction_machine: 'Hip Adduction Machine',
  hip_thrust_machine: 'Hip Thrust Machine',
  jump_rope: 'Jump Rope',
  kettlebell: 'Kettlebell',
  lat_pulldown_machine: 'Lat Pulldown Machine',
  leg_curl: 'Leg Curl Machine',
  leg_extension: 'Leg Extension Machine',
  leg_press: 'Leg Press Machine',
  loop_band: 'Loop Resistance Band',
  medicine_ball: 'Medicine Ball',
  pec_deck: 'Pec Deck Machine',
  plate_loaded_dip_machine: 'Plate-Loaded Dip Machine',
  plate_loaded_lateral_raise_machine: 'Plate-Loaded Lateral Raise Machine',
  plates: 'Weight Plates',
  plyo_box: 'Plyometric Box',
  preacher_curl_machine: 'Preacher Curl Bench / Machine',
  pull_up_bar: 'Pull-Up Bar',
  resistance_band: 'Resistance Band',
  reverse_fly_machine: 'Reverse Fly Machine',
  rings: 'Gymnastic Rings',
  rower: 'Rowing Machine',
  sandbag: 'Sandbag',
  seated_calf_raise_machine: 'Seated Calf Raise Machine',
  seated_row_machine: 'Seated Cable Row Machine',
  shoulder_press_machine: 'Shoulder Press Machine',
  shrug_machine: 'Shrug Machine',
  ski_erg: 'SkiErg',
  slam_ball: 'Slam Ball',
  sled: 'Weight Sled / Prowler',
  smith_machine: 'Smith Machine',
  stability_ball: 'Stability Ball',
  stair_climber: 'Stair Climber',
  standing_calf_raise_machine: 'Standing Calf Raise Machine',
  stationary_bike: 'Stationary Bike',
  suspension_trainer: 'Suspension Trainer (TRX)',
  trap_bar: 'Trap Bar (Hex Bar)',
  treadmill: 'Treadmill',
  tricep_extension_machine: 'Tricep Extension Machine',
  wall_ball: 'Wall Ball',
  wrist_roller: 'Wrist Roller',
};

/**
 * Returns human-friendly title-cased name for an equipment slug (e.g. 'pull_up_bar' -> 'Pull-Up Bar')
 */
export function formatEquipmentName(eq: string | null | undefined): string {
  if (!eq) return 'Bodyweight';
  const slug = toEquipmentSlug(eq);
  if (EQUIPMENT_FRIENDLY_NAMES[slug]) {
    return EQUIPMENT_FRIENDLY_NAMES[slug];
  }
  return slug
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Detects whether an exercise requires auxiliary support apparatus (e.g. Flat Bench, Incline Bench, Preacher Bench).
 */
export function getAuxiliaryEquipment(
  ex: { name_en?: string | null; tags?: string[] | null; equipment?: string | null } | null | undefined
): string | null {
  if (!ex || !ex.tags || !ex.tags.includes('requires_bench')) {
    return null;
  }
  if (ex.equipment === 'flat_bench') {
    return null;
  }
  const n = (ex.name_en || '').toLowerCase();
  if (n.includes('preacher')) return 'Preacher Bench';
  if (n.includes('incline')) return 'Incline Bench';
  if (n.includes('decline')) return 'Decline Bench';
  return 'Flat Bench';
}
