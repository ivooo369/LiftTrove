import { Injectable } from '@angular/core';
import { DbExercise } from '../../../models/database.types';
import { GeneratedProgramExercise } from '../../../models/interfaces';
import { ExerciseCatalogService } from '../../exercise-catalog.service';
import { evaluateExerciseForInjuries, normalizeInjuryExclusions } from './injury-rules';

export interface WarmupGenerationOptions {
  equipment?: string[];
  excludedMovements?: string[];
  excludeIds?: string[];
}

type WarmupRole = 'pulse' | 'mobility' | 'activation';

const EXCLUDED_WARMUP_IDS = new Set([
  'burpees',
  'battle-ropes',
  'battle-rope-double-slam',
  'treadmill-running',
  'running',
  'db-somersault-squat',
  'one-arm-kettlebell-bottoms-up-press',
  'balance-dome-push-up',
  'cycling',
  'stair-climber',
]);

const PULSE_RAISER_IDS = new Set([
  'jumping-jacks',
  'high-knees',
  'heel-flicks',
  'inchworm',
  'mountain-climbers',
  'walking',
  'incline-treadmill-walk',
  'jump-rope',
  'rowing-machine',
  'stationary-bike',
  'air-bike',
  'elliptical-trainer',
  'ski-erg',
]);

const ACTIVATION_IDS = new Set([
  'band-pull-apart',
  'band-shoulder-external-rotation',
  'banded-clamshell',
  'banded-glute-bridge',
  'banded-lateral-walk',
  'banded-sumo-walk',
  'banded-terminal-knee-extension',
  'bird-dog',
  'dead-bug',
  'dumbbell-windmill',
  'kettlebell-halo',
  'ring-face-pull',
  'side-lying-hip-abduction',
  'stability-ball-hip-bridge',
  'standing-hip-abduction',
  'superman',
  'trx-face-pull',
  'trx-y-fly',
]);

const LOWER_BODY_PARTS = new Set(['upper_legs', 'lower_legs']);
const UPPER_PUSH_MUSCLES = new Set([
  'pectoralis_major',
  'anterior_deltoid',
  'lateral_deltoid',
  'triceps_brachii',
]);
const UPPER_PULL_MUSCLES = new Set([
  'latissimus_dorsi',
  'rhomboids',
  'trapezius',
  'posterior_deltoid',
  'biceps_brachii',
  'erector_spinae',
]);
const LOWER_MUSCLES = new Set([
  'quadriceps',
  'hamstrings',
  'gluteus_maximus',
  'gluteus_medius',
  'adductors',
  'abductors',
  'gastrocnemius',
  'soleus',
  'tibialis_anterior',
]);

interface DayMovementProfile {
  hasLower: boolean;
  hasUpperPush: boolean;
  hasUpperPull: boolean;
  hasCoreOrAxial: boolean;
  targetMuscles: Set<string>;
  targetBodyParts: Set<string>;
}

/**
 * Generates a logical, non-random warm-up sequence for a workout day
 * based on the upcoming working exercises' muscles, body parts, equipment, and injury exclusions.
 */
@Injectable({ providedIn: 'root' })
export class WarmupGeneratorService {
  constructor(private catalogService: ExerciseCatalogService) {}

  async generateWarmupForDay(
    upcomingExercises: DbExercise[],
    options: WarmupGenerationOptions = {}
  ): Promise<GeneratedProgramExercise[]> {
    if (!upcomingExercises || upcomingExercises.length === 0) {
      return [];
    }

    const catalog = await this.catalogService.getAll();
    const profile = this.analyzeDay(upcomingExercises);
    const upcomingIds = new Set([
      ...upcomingExercises.map((e) => e.id),
      ...(options.excludeIds ?? []),
    ]);
    const userEquip = this.normalizeEquipmentSet(options.equipment);
    const activeInjuries = normalizeInjuryExclusions(options.excludedMovements);

    const candidates = catalog.filter((ex) => {
      if (upcomingIds.has(ex.id) || EXCLUDED_WARMUP_IDS.has(ex.id)) {
        return false;
      }
      if (!this.isEquipmentAvailable(ex, userEquip)) {
        return false;
      }
      if (activeInjuries.length > 0 && evaluateExerciseForInjuries(ex, activeInjuries).risk === 'excluded') {
        return false;
      }
      return this.isWarmupCandidate(ex);
    });

    if (candidates.length === 0) {
      return [];
    }

    const picked: GeneratedProgramExercise[] = [];
    const usedIds = new Set<string>();

    const pulse = this.pickBestForRole('pulse', candidates, profile, usedIds);
    if (pulse) {
      usedIds.add(pulse.id);
      picked.push(this.toWarmupExercise(pulse, 'pulse', profile));
    }

    const mobility = this.pickBestForRole('mobility', candidates, profile, usedIds);
    if (mobility) {
      usedIds.add(mobility.id);
      picked.push(this.toWarmupExercise(mobility, 'mobility', profile));
    }

    const activation = this.pickBestForRole('activation', candidates, profile, usedIds);
    if (activation) {
      usedIds.add(activation.id);
      picked.push(this.toWarmupExercise(activation, 'activation', profile));
    }

    return picked;
  }

  private isWarmupCandidate(ex: DbExercise): boolean {
    if (PULSE_RAISER_IDS.has(ex.id) || ACTIVATION_IDS.has(ex.id)) {
      return true;
    }
    const tags = ex.tags ?? [];
    if (ex.category === 'stretching' && ex.force_type === 'dynamic') {
      return true;
    }
    if (tags.includes('warm_up') && ex.force_type !== 'static') {
      return true;
    }
    return false;
  }

  private analyzeDay(exercises: DbExercise[]): DayMovementProfile {
    const targetMuscles = new Set<string>();
    const targetBodyParts = new Set<string>();
    let hasLower = false;
    let hasUpperPush = false;
    let hasUpperPull = false;
    let hasCoreOrAxial = false;

    for (const ex of exercises) {
      if (ex.body_part) {
        targetBodyParts.add(ex.body_part);
        if (LOWER_BODY_PARTS.has(ex.body_part)) hasLower = true;
        if (ex.body_part === 'core') hasCoreOrAxial = true;
      }
      // Analyze primary_muscles & body_part only so secondary stabilizers (e.g. quads on Push Press) don't misclassify Upper days as Leg days
      for (const m of ex.primary_muscles ?? []) {
        targetMuscles.add(m);
        if (LOWER_MUSCLES.has(m)) hasLower = true;
        if (UPPER_PUSH_MUSCLES.has(m)) hasUpperPush = true;
        if (UPPER_PULL_MUSCLES.has(m)) hasUpperPull = true;
        if (m === 'erector_spinae' || m === 'rectus_abdominis' || m === 'obliques') {
          hasCoreOrAxial = true;
        }
      }
      if (ex.mechanic === 'compound' && !ex.tags?.includes('no_axial_load')) {
        hasCoreOrAxial = true;
      }
    }

    return { hasLower, hasUpperPush, hasUpperPull, hasCoreOrAxial, targetMuscles, targetBodyParts };
  }

  private pickBestForRole(
    role: WarmupRole,
    candidates: DbExercise[],
    profile: DayMovementProfile,
    usedIds: Set<string>
  ): DbExercise | null {
    const roleCandidates = candidates.filter((ex) => {
      if (usedIds.has(ex.id)) return false;
      if (role === 'pulse') return PULSE_RAISER_IDS.has(ex.id);
      if (role === 'activation') {
        return ACTIVATION_IDS.has(ex.id) || ex.tags?.includes('shoulder_stability');
      }
      return ex.category === 'stretching' && ex.force_type === 'dynamic';
    });

    if (roleCandidates.length === 0) return null;

    let best: DbExercise | null = null;
    let bestScore = -Infinity;

    for (const ex of roleCandidates) {
      const score = this.scoreCandidate(ex, role, profile);
      if (score > bestScore) {
        bestScore = score;
        best = ex;
      }
    }

    return best;
  }

  private scoreCandidate(ex: DbExercise, role: WarmupRole, profile: DayMovementProfile): number {
    let score = 0;
    const tags = new Set(ex.tags ?? []);
    const muscles = [...(ex.primary_muscles ?? []), ...(ex.secondary_muscles ?? [])];

    if (tags.has('warm_up')) score += 15;
    if (ex.force_type === 'dynamic') score += 10;

    // Direct muscle overlap with today's working exercises
    for (const m of ex.primary_muscles ?? []) {
      if (profile.targetMuscles.has(m)) score += 12;
    }
    for (const m of ex.secondary_muscles ?? []) {
      if (profile.targetMuscles.has(m)) score += 5;
    }

    // Body part & movement pattern alignment
    if (profile.targetBodyParts.has(ex.body_part)) score += 10;

    if (role === 'pulse') {
      if (profile.hasUpperPull && (ex.id === 'rowing-machine' || ex.id === 'ski-erg')) score += 20;
      if (profile.hasLower && (ex.id === 'stationary-bike' || ex.id === 'air-bike' || ex.id === 'high-knees' || ex.id === 'heel-flicks')) score += 16;
      if (!profile.hasLower) {
        if (ex.id === 'jumping-jacks' || ex.id === 'rowing-machine' || ex.id === 'ski-erg' || ex.id === 'elliptical-trainer') {
          score += 20;
        }
        if (ex.id === 'inchworm' || ex.id === 'high-knees' || ex.id === 'heel-flicks') {
          score -= 20;
        }
      }
      if (ex.equipment && ex.equipment !== 'bodyweight') score += 4;
    }

    if (role === 'mobility') {
      if (profile.hasLower && (LOWER_BODY_PARTS.has(ex.body_part) || tags.has('leg_day'))) score += 18;
      if (profile.hasLower && profile.hasCoreOrAxial && ex.id === 'worlds-greatest-stretch') score += 22;
      if ((profile.hasUpperPush || profile.hasUpperPull) && (ex.body_part === 'back' || ex.body_part === 'core')) {
        score += 18;
      }
      if ((profile.hasUpperPush || profile.hasUpperPull) && ex.id === 'thread-the-needle-flow') score += 15;
    }

    if (role === 'activation') {
      if (profile.hasUpperPush && (tags.has('shoulder_stability') || ex.id === 'band-pull-apart' || ex.id === 'band-shoulder-external-rotation' || ex.id === 'kettlebell-halo')) {
        score += 24;
      }
      if (profile.hasUpperPull && (ex.id === 'band-pull-apart' || ex.id === 'trx-face-pull' || ex.id === 'face-pull' || ex.id === 'trx-y-fly' || ex.id === 'superman')) {
        score += 22;
      }
      if (profile.hasLower && (muscles.includes('gluteus_medius') || muscles.includes('gluteus_maximus') || ex.id === 'banded-terminal-knee-extension')) {
        score += 22;
      }
      if (profile.hasCoreOrAxial && (ex.id === 'bird-dog' || ex.id === 'dead-bug')) {
        score += 14;
      }
    }

    // Slight tie-breaker by popularity so familiar drills win ties deterministically
    score += Math.min((ex.popularity ?? 0) / 100, 5);
    return score;
  }

  private toWarmupExercise(
    ex: DbExercise,
    role: WarmupRole,
    profile: DayMovementProfile
  ): GeneratedProgramExercise {
    let sets = 2;
    let reps = '10-12';
    let note = 'Warm-up';

    if (role === 'pulse') {
      sets = 1;
      const isMachineOrWalk = ex.equipment && ex.equipment !== 'bodyweight' && ex.equipment !== 'jump_rope';
      reps = isMachineOrWalk ? '3 min' : '45 sec';
      note = 'Warm-up: Pulse raiser';
    } else if (role === 'mobility') {
      sets = 2;
      reps = ex.is_unilateral ? '6-8 / side' : '8-10';
      note = profile.hasLower
        ? 'Warm-up: Hip & lower-body mobility'
        : 'Warm-up: Thoracic & upper-body mobility';
    } else {
      sets = 2;
      reps = ex.is_unilateral ? '10 / side' : '12-15';
      note = profile.hasLower
        ? 'Warm-up: Glute & knee activation'
        : 'Warm-up: Scapular & shoulder activation';
    }

    return {
      exercise: ex,
      sets,
      reps,
      rest_seconds: 30,
      notes: note,
      is_warmup: true,
    };
  }

  private normalizeEquipmentSet(equipment?: string[]): Set<string> | null {
    if (!equipment || equipment.length === 0) return null;
    const set = new Set(equipment.map((e) => e.toLowerCase().replace(/[-_\s]+/g, '_')));
    set.add('bodyweight');
    return set;
  }

  private isEquipmentAvailable(ex: DbExercise, userEquip: Set<string> | null): boolean {
    const eq = (ex.equipment ?? 'bodyweight').toLowerCase().replace(/[-_\s]+/g, '_');
    if (eq === 'bodyweight' || ex.is_bodyweight) return true;
    if (!userEquip) return false;
    return userEquip.has(eq);
  }
}
