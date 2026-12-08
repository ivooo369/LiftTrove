export type BadgeCategory = 'consistency' | 'strength' | 'creator' | 'profile';

export type BadgeTier = 'locked' | 'bronze' | 'silver' | 'gold' | 'mythic';

export type BadgeFrameType =
  | 'heaterShield'
  | 'facetedHex'
  | 'octaSeal'
  | 'diamondCrest'
  | 'sunburst'
  | 'laurelCrest';

export type BadgePaletteKey =
  | 'crimsonFlame'
  | 'solarAmber'
  | 'magmaCore'
  | 'electricCyan'
  | 'royalCobalt'
  | 'arcticTitanium'
  | 'jadeEmerald'
  | 'royalAmethyst'
  | 'mintTeal'
  | 'goldImperial';

export type BadgeEmblemKey =
  | 'firstSpark'
  | 'barbellGrind'
  | 'infernoFlame'
  | 'chronoIron'
  | 'prTrophy'
  | 'ratioScale'
  | 'tonnageStack'
  | 'fullSpectrum'
  | 'blueprintQuill'
  | 'twinClones'
  | 'ribbonBookmark'
  | 'tribeCrest'
  | 'gearWrench'
  | 'scaleDial'
  | 'aiBolt'
  | 'imperialCrown';

export interface BadgeThresholds {
  bronze: number;
  silver?: number;
  gold?: number;
  mythic?: number;
}

export interface BadgeDefinition {
  id: string;
  category: BadgeCategory;
  name: string;
  description: string;
  tierSummary: string;
  unitSuffix: string;
  isMilestone?: boolean;
  frame: BadgeFrameType;
  palette: BadgePaletteKey;
  emblem: BadgeEmblemKey;
  thresholds: BadgeThresholds;
  displayMultiplier?: number;
}

export interface EvaluatedBadge {
  definition: BadgeDefinition;
  tier: BadgeTier;
  unlocked: boolean;
  currentValue: number;
  nextTarget: number;
  progressPct: number;
  progressLabel: string;
  isPinned: boolean;
  unlockedAt?: string;
}

export interface StreakSummary {
  currentWeeklyStreak: number;
  longestWeeklyStreak: number;
  workoutsThisWeek: number;
  weeklyTarget: number;
}

export interface DbUserAchievement {
  user_id: string;
  badge_id: string;
  tier: Exclude<BadgeTier, 'locked'>;
  progress_value: number;
  is_pinned: boolean;
  unlocked_at: string;
  updated_at: string;
}

export const BADGE_TIER_ORDER: Record<BadgeTier, number> = {
  locked: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
  mythic: 4,
};

export const ACHIEVEMENT_CATEGORIES: ReadonlyArray<{ id: 'all' | BadgeCategory; label: string }> = [
  { id: 'all', label: 'All Badges' },
  { id: 'consistency', label: 'Consistency & Streaks' },
  { id: 'strength', label: 'Strength & PRs' },
  { id: 'creator', label: 'Creator & Social' },
  { id: 'profile', label: 'Tools & Prestige' },
];

export const ACHIEVEMENT_BADGES: readonly BadgeDefinition[] = [
  // Consistency & Streaks
  {
    id: 'first-rep',
    category: 'consistency',
    name: 'Day One',
    description: 'Complete your very first logged workout session.',
    tierSummary: '1 Workout (Milestone)',
    unitSuffix: '',
    isMilestone: true,
    frame: 'facetedHex',
    palette: 'solarAmber',
    emblem: 'firstSpark',
    thresholds: { bronze: 1 },
  },
  {
    id: 'session-grinder',
    category: 'consistency',
    name: 'Session Grinder',
    description: 'Total completed workouts logged across your career.',
    tierSummary: '10 / 25 / 50 / 100 sessions',
    unitSuffix: 'sessions',
    frame: 'heaterShield',
    palette: 'magmaCore',
    emblem: 'barbellGrind',
    thresholds: { bronze: 10, silver: 25, gold: 50, mythic: 100 },
  },
  {
    id: 'iron-streak',
    category: 'consistency',
    name: 'Iron Streak',
    description: 'Consecutive weeks hitting 2+ workouts (rest-day friendly).',
    tierSummary: '2w / 4w / 12w / 26w streaks',
    unitSuffix: 'wks',
    frame: 'sunburst',
    palette: 'crimsonFlame',
    emblem: 'infernoFlame',
    thresholds: { bronze: 2, silver: 4, gold: 12, mythic: 26 },
  },
  {
    id: 'time-under-iron',
    category: 'consistency',
    name: 'Time Under Iron',
    description: 'Cumulative logged training hours across all sessions.',
    tierSummary: '10h / 25h / 60h / 150h',
    unitSuffix: 'hrs',
    frame: 'octaSeal',
    palette: 'magmaCore',
    emblem: 'chronoIron',
    thresholds: { bronze: 10, silver: 25, gold: 60, mythic: 150 },
  },

  // Strength & PRs
  {
    id: 'record-breaker',
    category: 'strength',
    name: 'Record Breaker',
    description: 'Personal records shattered across tracked lifts.',
    tierSummary: '1 / 10 / 25 / 50 PRs',
    unitSuffix: 'PRs',
    frame: 'diamondCrest',
    palette: 'royalCobalt',
    emblem: 'prTrophy',
    thresholds: { bronze: 1, silver: 10, gold: 25, mythic: 50 },
  },
  {
    id: 'pound-for-pound',
    category: 'strength',
    name: 'Pound for Pound',
    description: 'Best verified lift e1RM relative to your bodyweight.',
    tierSummary: '1.0x / 1.5x / 2.0x / 2.5x BW',
    unitSuffix: 'x BW',
    frame: 'facetedHex',
    palette: 'electricCyan',
    emblem: 'ratioScale',
    thresholds: { bronze: 100, silver: 150, gold: 200, mythic: 250 },
    displayMultiplier: 0.01,
  },
  {
    id: 'tonnage',
    category: 'strength',
    name: 'Heavy Metal',
    description: 'Lifetime cumulative weight moved across all working sets.',
    tierSummary: '25t / 100t / 500t / 1,000t',
    unitSuffix: 't',
    frame: 'heaterShield',
    palette: 'arcticTitanium',
    emblem: 'tonnageStack',
    thresholds: { bronze: 25, silver: 100, gold: 500, mythic: 1000 },
  },
  {
    id: 'well-rounded',
    category: 'strength',
    name: 'Full Spectrum',
    description: 'Log working sets across Chest, Back, Shoulders, Legs, Arms & Core.',
    tierSummary: '6 / 6 Muscle Groups',
    unitSuffix: 'groups',
    isMilestone: true,
    frame: 'sunburst',
    palette: 'electricCyan',
    emblem: 'fullSpectrum',
    thresholds: { bronze: 6 },
  },

  // Creator & Social
  {
    id: 'architect',
    category: 'creator',
    name: 'Program Architect',
    description: 'Publish your first public training split to Discover.',
    tierSummary: '1 Public Split (Milestone)',
    unitSuffix: 'splits',
    isMilestone: true,
    frame: 'heaterShield',
    palette: 'jadeEmerald',
    emblem: 'blueprintQuill',
    thresholds: { bronze: 1 },
  },
  {
    id: 'crowd-favorite',
    category: 'creator',
    name: 'Crowd Favorite',
    description: 'Total clones earned across all programs you created.',
    tierSummary: '5 / 25 / 50 / 100 clones',
    unitSuffix: 'clones',
    frame: 'diamondCrest',
    palette: 'royalAmethyst',
    emblem: 'twinClones',
    thresholds: { bronze: 5, silver: 25, gold: 50, mythic: 100 },
  },
  {
    id: 'curator',
    category: 'creator',
    name: 'Split Curator',
    description: 'Bookmark proven community splits into your library.',
    tierSummary: '3 / 10 / 25 / 50 saved',
    unitSuffix: 'saved',
    frame: 'octaSeal',
    palette: 'jadeEmerald',
    emblem: 'ribbonBookmark',
    thresholds: { bronze: 3, silver: 10, gold: 25, mythic: 50 },
  },
  {
    id: 'tribe-leader',
    category: 'creator',
    name: 'Tribe Leader',
    description: 'Athletes following your creator profile on LiftTrove.',
    tierSummary: '5 / 25 / 50 / 100 followers',
    unitSuffix: 'followers',
    frame: 'laurelCrest',
    palette: 'royalAmethyst',
    emblem: 'tribeCrest',
    thresholds: { bronze: 5, silver: 25, gold: 50, mythic: 100 },
  },

  // Tools & Prestige
  {
    id: 'gear-master',
    category: 'profile',
    name: 'Gym Dialed In',
    description: 'Configure your home or commercial gym equipment.',
    tierSummary: 'Equipment Set (Milestone)',
    unitSuffix: 'items',
    isMilestone: true,
    frame: 'octaSeal',
    palette: 'mintTeal',
    emblem: 'gearWrench',
    thresholds: { bronze: 1 },
  },
  {
    id: 'scale-tracker',
    category: 'profile',
    name: 'Bodyweight Check',
    description: 'Consistent bodyweight entries logged in Analytics.',
    tierSummary: '3 / 10 / 30 / 60 check-ins',
    unitSuffix: 'logs',
    frame: 'facetedHex',
    palette: 'arcticTitanium',
    emblem: 'scaleDial',
    thresholds: { bronze: 3, silver: 10, gold: 30, mythic: 60 },
  },
  {
    id: 'spark-explorer',
    category: 'profile',
    name: 'Coach Assisted',
    description: 'Generate a Smart Split or run your first AI Coach Critique.',
    tierSummary: 'First AI Run (Milestone)',
    unitSuffix: '',
    isMilestone: true,
    frame: 'sunburst',
    palette: 'solarAmber',
    emblem: 'aiBolt',
    thresholds: { bronze: 1 },
  },
  {
    id: 'pro-supporter',
    category: 'profile',
    name: 'Founding Lifter',
    description: 'LiftTrove Pro member or early launch-era athlete.',
    tierSummary: 'Founder / Pro Prestige',
    unitSuffix: '',
    isMilestone: true,
    frame: 'laurelCrest',
    palette: 'goldImperial',
    emblem: 'imperialCrown',
    thresholds: { bronze: 1 },
  },
];
