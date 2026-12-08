import { Injectable } from '@angular/core';
import {
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratorSettings,
  GoalType,
  MUSCLE_GROUPS,
  ExercisePoolEntry,
  MovementCategory,
  computeAdjustedVolumeTargets,
  VolumeTargets,
  DIFFICULTY_CAPS,
  prescriptionFor,
  resolveProgrammingGoal,
  FALLBACK_ONLY_EQUIPMENT,
  exerciseFitsEquipment,
  normalizeToMuscleGroup,
  calculateExerciseMuscleContributions,
  isVerticalPullExercise,
  isHorizontalRowExercise,
  isAxialHingeExercise,
  isSeatedCalfExercise,
} from '../models/generator.types';
import { DbExercise } from '../../../models/database.types';

@Injectable({ providedIn: 'root' })
export class VolumeBalancer {
  private readonly WORK_TIME_PER_SET = 60;
  private readonly INTER_EXERCISE_REST_COMPOUND = 180;
  private readonly INTER_EXERCISE_REST_ISOLATION = 60;
  private readonly INTER_EXERCISE_REST_MIXED = 90;

  balanceVolume(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    weekIndex: number = 0
  ): GeneratedProgramDay[] {
    void weekIndex;
    let balanced = days.map((day) => ({ ...day, exercises: [...day.exercises] }));
    balanced = this.scaleToWeeklyTargets(balanced, settings, pool);
    balanced = this.fillUnderfilledDays(balanced, settings, pool);
    balanced = this.capExercisesPerDay(balanced, settings);
    balanced = this.trimToSessionTime(balanced, settings);
    balanced = this.clampVolumeToSafeSpectrum(balanced, settings, pool);
    balanced = this.orderExercises(balanced, settings);
    return balanced;
  }

  private scaleToWeeklyTargets(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>
  ): GeneratedProgramDay[] {
    const targets = this.getMuscleTargets(settings);
    const result = days.map((day) => ({ ...day, exercises: day.exercises.map((ex) => ({ ...ex })) }));

    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target) continue;

      let actual = this.weeklyPrimarySets(result, muscle);
      const desiredRatio = this.isFocusMuscle(muscle, settings) ? 0.92 : 0.75;
      if (actual > target * 1.2) {
        this.reduceSetsForMuscle(result, muscle, actual - target);
      } else if (actual < target * desiredRatio) {
        this.addSetsForMuscle(result, muscle, target - actual, settings, pool);
      }
    }

    return result;
  }

  private weeklyPrimarySets(days: GeneratedProgramDay[], muscle: string): number {
    let total = 0;
    for (const day of days) {
      for (const ex of day.exercises) {
        const contrib = calculateExerciseMuscleContributions(ex.exercise)[muscle];
        if (contrib) {
          total += ex.sets * (contrib.direct + contrib.indirect);
        }
      }
    }
    return total;
  }

  private reduceSetsForMuscle(days: GeneratedProgramDay[], muscle: string, extraSets: number): void {
    let remaining = extraSets;

    // Priority 1: Direct exercises for this muscle (isolations first)
    const directIsolations = this.directExercisesForMuscle(days, muscle, true);
    for (const item of directIsolations) {
      if (remaining <= 0) break;
      if (item.ex.sets <= 2) continue;
      const drop = Math.round(Math.min(item.ex.sets - 2, remaining));
      item.ex.sets -= drop;
      remaining -= drop;
    }

    if (remaining <= 0) return;
    const directCompounds = this.directExercisesForMuscle(days, muscle, false);
    for (const item of directCompounds) {
      if (remaining <= 0) break;
      if (item.ex.sets <= 3) continue;
      const drop = Math.round(Math.min(item.ex.sets - 3, remaining));
      item.ex.sets -= drop;
      remaining -= drop;
    }

    if (remaining <= 0) return;
    // Priority 2: Only if no direct exercises exist or can be reduced further, gently reduce secondary exercises
    const secondaryExercises = this.secondaryExercisesForMuscle(days, muscle);
    for (const item of secondaryExercises) {
      if (remaining <= 0) break;
      if (item.ex.sets <= 3) continue;
      const drop = Math.round(Math.min(item.ex.sets - 3, remaining));
      item.ex.sets -= drop;
      remaining -= drop * 0.5;
    }
  }

  private getMaxSetsForExercise(ex: GeneratedProgramExercise, settings: GeneratorSettings): number {
    const isCompound = ex.exercise.mechanic === 'compound';
    if (!isCompound) {
      return settings.volume_level === 'high' ? 4 : 3;
    }

    const goal = settings.goal_category?.[0] ?? 'hypertrophy';
    const isStrengthOrPower = goal === 'strength' || goal === 'power';
    const repStart = parseInt(String(ex.reps || '8'), 10);
    const isLowRep = !isNaN(repStart) && repStart <= 6;

    // 5 sets is reserved for low-rep strength/power compounds (or advanced heavy work)
    if (isStrengthOrPower && isLowRep) {
      return 5;
    }
    return 4;
  }

  private addSetsForMuscle(
    days: GeneratedProgramDay[],
    muscle: string,
    missing: number,
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>
  ): void {
    let remaining = Math.round(missing);
    const compounds = this.exercisesForMuscle(days, muscle, false);
    for (const item of compounds) {
      if (remaining <= 0) break;
      const cap = this.getMaxSetsForExercise(item.ex, settings);
      if (item.ex.sets >= cap) continue;
      const add = Math.round(Math.min(cap - item.ex.sets, remaining));
      item.ex.sets += add;
      remaining -= add;
    }

    if (remaining <= 0) return;

    const isolations = this.exercisesForMuscle(days, muscle, true);
    for (const item of isolations) {
      if (remaining <= 0) break;
      const cap = this.getMaxSetsForExercise(item.ex, settings);
      if (item.ex.sets >= cap) continue;
      const add = Math.round(Math.min(cap - item.ex.sets, remaining));
      item.ex.sets += add;
      remaining -= add;
    }

    const isFocus = this.isFocusMuscle(muscle, settings);
    const minAddThreshold = isFocus ? 1 : 2;
    const maxAdditions = isFocus ? 2 : 1;
    let added = 0;
    while (remaining >= minAddThreshold && added < maxAdditions) {
      const delta = this.tryAddAccessory(days, muscle, settings, pool, isFocus);
      if (delta <= 0) break;
      remaining -= delta;
      added++;
    }
  }

  private tryAddAccessory(
    days: GeneratedProgramDay[],
    muscle: string,
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    forceSlot = false
  ): number {
    const cap = DIFFICULTY_CAPS[settings.difficulty];
    const category = this.categoryForMuscle(muscle);
    const candidates = pool.get(category) ?? [];
    const used = new Set<string>();
    const weekExercises: DbExercise[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        used.add(ex.exercise.id);
        weekExercises.push(ex.exercise);
      }
    }

    const maxLen = forceSlot ? cap + 1 : cap;
    let eligibleDays = days
      .map((day, idx) => ({
        day,
        idx,
        maxSeconds: this.getTimeLimitForDay(settings, idx, day.day_name),
        currentTime: this.calculateDayTime(day),
      }))
      .filter(({ day }) => {
        if (day.exercises.length >= maxLen) return false;
        const muscles = this.getMusclesForDayName(day.day_name);
        return muscles.includes(muscle) || muscle === 'abs';
      });
    if (eligibleDays.length === 0) return 0;

    // Keep abs on lower/leg/core/full-body days when the split has them so upper days don't bloat
    if (muscle === 'abs') {
      const nonUpperDays = eligibleDays.filter(({ day }) => {
        const name = day.day_name.toLowerCase();
        return name.includes('lower') || name.includes('leg') || name.includes('core') || name.includes('full');
      });
      if (nonUpperDays.length > 0) {
        eligibleDays = nonUpperDays;
      }
    }

    // Respect session time budget: prefer days with headroom, skip days already well over budget
    const timeLimitMultiplier = forceSlot ? 1.12 : 1.02;
    const withinBudget = eligibleDays.filter((d) => d.currentTime < d.maxSeconds * timeLimitMultiplier);
    if (withinBudget.length === 0) return 0;
    eligibleDays = withinBudget;

    // Prefer days that don't already have a direct exercise for this muscle, then most time headroom
    const withoutDirect = eligibleDays.filter(
      ({ day }) => !day.exercises.some((ex) => (ex.exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle))
    );
    const orderedDays = (withoutDirect.length > 0 ? withoutDirect : eligibleDays).sort((a, b) => {
      const headroomA = a.maxSeconds - a.currentTime;
      const headroomB = b.maxSeconds - b.currentTime;
      if (Math.abs(headroomB - headroomA) > 120) return headroomB - headroomA;
      return a.day.exercises.length - b.day.exercises.length;
    });

    const dayIndex = orderedDays[0].idx;
    const host = days[dayIndex];

    // Prevent piling a second isolation for the exact same muscle & equipment onto the same day (e.g. 2 standing calf raises)
    const hostDirectForMuscle = host.exercises.filter((ex) =>
      (ex.exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle)
    );
    if (['calves', 'abs', 'biceps', 'triceps'].includes(muscle) && hostDirectForMuscle.length >= 2) {
      return 0;
    }

    const hostEquipForMuscle = new Set(hostDirectForMuscle.map((ex) => ex.exercise.equipment).filter(Boolean));
    const hostVariations = new Set(host.exercises.map((ex) => ex.exercise.variation_group).filter(Boolean));
    const hostHasHinge = host.exercises.some((ex) => isAxialHingeExercise(ex.exercise));
    const hostNameLower = host.day_name.toLowerCase();
    const isPushOnlyDay = hostNameLower.includes('push') && !hostNameLower.includes('pull');
    const isPullOnlyDay = hostNameLower.includes('pull') && !hostNameLower.includes('push');

    const dayEquipment = settings.equipment ?? ['bodyweight'];
    const equipmentSet = new Set(dayEquipment);

    const validCandidates = candidates.filter((c) => {
      if (used.has(c.exercise.id)) return false;
      if (c.injury_risk === 'caution') return false;
      const nameLower = (c.exercise.name_en ?? '').toLowerCase();
      if (nameLower.includes('jefferson curl')) return false;
      // Avoid static holds/carries (e.g. Flexed Arm Hang, Farmer's Walk) in dynamic hypertrophy/strength rep slots
      if (muscle !== 'abs' && c.exercise.force_type === 'static') return false;
      if (hostHasHinge && isAxialHingeExercise(c.exercise)) return false;
      if (isPushOnlyDay && c.exercise.force_type === 'pull') return false;
      if (isPullOnlyDay && c.exercise.force_type === 'push') return false;
      if (c.exercise.variation_group && muscle !== 'calves' && hostVariations.has(c.exercise.variation_group)) return false;
      if (c.exercise.mechanic === 'isolation' && c.exercise.equipment && hostEquipForMuscle.has(c.exercise.equipment)) {
        return false;
      }
      if (!this.targetsMuscle(c.exercise, muscle)) return false;
      return exerciseFitsEquipment(c.exercise.equipment, c.exercise.is_bodyweight, Array.from(equipmentSet));
    });
    if (validCandidates.length === 0) return 0;

    // Prefer candidates where this muscle is primary, maintain pull/calf angle diversity
    const weekHasHorizontal = muscle === 'back' && weekExercises.some((e) => isHorizontalRowExercise(e));
    const weekHasVertical = muscle === 'back' && weekExercises.some((e) => isVerticalPullExercise(e));
    const weekCalves = muscle === 'calves'
      ? weekExercises.filter((e) => (e.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === 'calves'))
      : [];
    const weekHasSeatedCalf = weekCalves.some((e) => isSeatedCalfExercise(e));
    const weekHasStandingCalf = weekCalves.some((e) => !isSeatedCalfExercise(e));

    const isPrimaryForMuscle = (ex: DbExercise) =>
      (ex.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle) ? 1 : 0;
    const angleComplementScore = (ex: DbExercise) => {
      if (muscle === 'back') {
        if (weekHasHorizontal && !weekHasVertical) return isVerticalPullExercise(ex) ? 1 : 0;
        if (weekHasVertical && !weekHasHorizontal) return isHorizontalRowExercise(ex) ? 1 : 0;
      } else if (muscle === 'calves' && weekCalves.length > 0) {
        const seated = isSeatedCalfExercise(ex);
        if (weekHasStandingCalf && !weekHasSeatedCalf) return seated ? 1 : 0;
        if (weekHasSeatedCalf && !weekHasStandingCalf) return !seated ? 1 : 0;
      }
      return 0;
    };

    const scoredCandidates = [...validCandidates].sort((a, b) => {
      const primaryDiff = isPrimaryForMuscle(b.exercise) - isPrimaryForMuscle(a.exercise);
      if (primaryDiff !== 0) return primaryDiff;

      const angleDiff = angleComplementScore(b.exercise) - angleComplementScore(a.exercise);
      if (angleDiff !== 0) return angleDiff;

      return (b.popularity ?? 0) - (a.popularity ?? 0);
    });

    const next = scoredCandidates[0];
    const goal = resolveProgrammingGoal((settings.goal_category[0] as GoalType) ?? 'hypertrophy', host.day_name);
    const rx = prescriptionFor(goal, next.exercise.mechanic, category, settings.volume_level, settings.difficulty);
    const maxAccessorySets = this.isFocusMuscle(muscle, settings) && next.exercise.mechanic === 'compound' ? 4 : 3;
    const sets = Math.max(2, Math.min(maxAccessorySets, rx.sets));
    host.exercises.push({
      exercise: next.exercise,
      sets,
      reps: rx.reps,
      rest_seconds: rx.rest,
      notes: '',
    });
    return sets;
  }

  private fillUnderfilledDays(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>
  ): GeneratedProgramDay[] {
    const cap = DIFFICULTY_CAPS[settings.difficulty];
    const minExercisesPerDay = Math.min(4, cap);
    const equipList = settings.equipment ?? ['bodyweight'];
    const used = new Set<string>();
    for (const day of days) {
      for (const ex of day.exercises) {
        used.add(ex.exercise.id);
      }
    }

    const targets = this.getMuscleTargets(settings);

    for (let i = 0; i < days.length; i++) {
      const day = days[i];
      const maxSeconds = this.getTimeLimitForDay(settings, i, day.day_name);
      if (maxSeconds < 25 * 60) continue;

      const dayLower = day.day_name.toLowerCase();
      const isPushDay = dayLower.includes('push') && !dayLower.includes('pull');
      const isPullDay = dayLower.includes('pull') && !dayLower.includes('push');

      // Prioritize under-target muscles on this day and skip muscles already at >= 95% of target
      const dayMuscles = this.getMusclesForDayName(day.day_name)
        .filter((m) => m !== 'calves' && !(isPushDay && m === 'abs'))
        .filter((m) => {
          const t = targets[m as keyof VolumeTargets] ?? 0;
          return t > 0 && this.weeklyPrimarySets(days, m) < t * 0.95;
        })
        .sort((a, b) => {
          const ta = targets[a as keyof VolumeTargets] || 1;
          const tb = targets[b as keyof VolumeTargets] || 1;
          const deficitA = (ta - this.weeklyPrimarySets(days, a)) / ta;
          const deficitB = (tb - this.weeklyPrimarySets(days, b)) / tb;
          return deficitB - deficitA;
        });
      let attempts = 0;

      while (
        day.exercises.length < minExercisesPerDay &&
        this.calculateDayTime(day) < maxSeconds * 0.72 &&
        attempts < dayMuscles.length
      ) {
        const muscle = dayMuscles[attempts % dayMuscles.length];
        attempts++;

        const category = this.categoryForMuscle(muscle);
        const candidates = pool.get(category) ?? [];
        const hostVariations = new Set(day.exercises.map((ex) => ex.exercise.variation_group).filter(Boolean));

        const next = candidates.find((c) => {
          if (used.has(c.exercise.id)) return false;
          if (c.injury_risk === 'caution') return false;
          if (muscle !== 'abs' && c.exercise.force_type === 'static') return false;
          if (isPushDay && c.exercise.force_type === 'pull') return false;
          if (isPullDay && c.exercise.force_type === 'push') return false;
          if (c.exercise.variation_group && muscle !== 'calves' && hostVariations.has(c.exercise.variation_group)) return false;
          return exerciseFitsEquipment(c.exercise.equipment, c.exercise.is_bodyweight, equipList);
        });

        if (!next) continue;
        used.add(next.exercise.id);
        const goal = resolveProgrammingGoal((settings.goal_category[0] as GoalType) ?? 'hypertrophy', day.day_name);
        const rx = prescriptionFor(goal, next.exercise.mechanic, category, settings.volume_level, settings.difficulty);
        day.exercises.push({
          exercise: next.exercise,
          sets: Math.max(2, Math.min(3, rx.sets)),
          reps: rx.reps,
          rest_seconds: rx.rest,
          notes: '',
        });
      }
    }

    return days;
  }

  private directExercisesForMuscle(
    days: GeneratedProgramDay[],
    muscle: string,
    isolation: boolean
  ): { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] {
    const items: { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        const isPrimary = (ex.exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        if (!isPrimary) continue;
        const isCompound = ex.exercise.mechanic === 'compound';
        const isIso = ex.exercise.mechanic === 'isolation' || (!isCompound && ['triceps', 'biceps', 'calves', 'abs'].includes(muscle));
        if (isolation !== isIso) continue;
        items.push({ day, ex });
      }
    }
    return items;
  }

  private secondaryExercisesForMuscle(
    days: GeneratedProgramDay[],
    muscle: string
  ): { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] {
    const items: { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        const isPrimary = (ex.exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        if (isPrimary) continue;
        const isSecondary = (ex.exercise.secondary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        if (isSecondary) {
          items.push({ day, ex });
        }
      }
    }
    return items;
  }

  private exercisesForMuscle(
    days: GeneratedProgramDay[],
    muscle: string,
    isolation: boolean
  ): { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isPrimary: boolean }[] {
    const items: { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isPrimary: boolean }[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        const isCompound = ex.exercise.mechanic === 'compound';
        const isIso = ex.exercise.mechanic === 'isolation' || (!isCompound && ['triceps', 'biceps', 'calves', 'abs'].includes(muscle));
        if (isolation !== isIso) continue;
        const primary = (ex.exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        const secondary = (ex.exercise.secondary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        if (primary || secondary) {
          items.push({ day, ex, isPrimary: primary });
        }
      }
    }
    return items;
  }

  private clampVolumeToSafeSpectrum(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>
  ): GeneratedProgramDay[] {
    const targets = this.getMuscleTargets(settings);
    // Keep weekly volume within the 70-125% Moderate/Optimal band
    const MAX_ALLOWED_RATIO = 1.25;
    const MIN_DESIRED_RATIO = 0.75;

    // PASS 1: Upper Ceiling Enforcement
    this.enforceUpperCeiling(days, targets, MAX_ALLOWED_RATIO);

    // PASS 2: Lower Floor Enforcement (ensure no muscle is left in deep blue <70%, and focus muscles reach ~90%+)
    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target || target <= 0) continue;

      const isFocus = this.isFocusMuscle(muscle, settings);
      let actual = this.weeklyPrimarySets(days, muscle);
      const minDesiredSets = Math.ceil(target * (isFocus ? 0.9 : MIN_DESIRED_RATIO));

      if (actual < minDesiredSets) {
        let deficit = minDesiredSets - actual;

        // Increase sets on existing direct exercises up to realistic per-exercise caps
        for (const day of days) {
          for (const ex of day.exercises) {
            if (deficit <= 0) break;
            const isDirect = (calculateExerciseMuscleContributions(ex.exercise)[muscle]?.direct ?? 0) > 0;
            const cap = this.getMaxSetsForExercise(ex, settings);
            if (isDirect && ex.sets < cap) {
              const add = Math.min(cap - ex.sets, Math.ceil(deficit));
              ex.sets += add;
              deficit -= add;
            }
          }
        }

        // If still in deficit, add an accessory exercise (and allow 1 more pass for focus muscles)
        const minThreshold = isFocus ? 1 : 2;
        if (deficit >= minThreshold) {
          this.tryAddAccessory(days, muscle, settings, pool, true);
        }
      }
    }

    // PASS 3: Re-enforce ceiling & guarantee no muscle crosses the 160% Recovery Watch threshold
    this.enforceUpperCeiling(days, targets, MAX_ALLOWED_RATIO);
    this.preventRecoveryWatch(days, targets, 1.6);

    return days;
  }

  private preventRecoveryWatch(
    days: GeneratedProgramDay[],
    targets: VolumeTargets,
    hardRatio: number
  ): void {
    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target || target <= 0) continue;

      // Floor to nearest 0.5 so rounded secondary sets never cross >160% in MetricsCalculator
      const hardCap = Math.floor(target * hardRatio * 2) / 2;
      let actual = this.weeklyPrimarySets(days, muscle);
      if (actual <= hardCap) continue;

      // Pass A: Trim sets down to 2 on exercises hitting this muscle (isolations & secondary contributors first)
      const contributors: {
        day: GeneratedProgramDay;
        ex: GeneratedProgramExercise;
        weight: number;
        isIso: boolean;
      }[] = [];

      for (const day of days) {
        for (const ex of day.exercises) {
          const c = calculateExerciseMuscleContributions(ex.exercise)[muscle];
          if (!c) continue;
          const weight = c.direct > 0 ? c.direct : c.indirect;
          const isIso = ex.exercise.mechanic === 'isolation';
          contributors.push({ day, ex, weight, isIso });
        }
      }

      // Prefer trimming secondary contributors and isolations before primary compounds
      contributors.sort((a, b) => {
        if (a.isIso !== b.isIso) return a.isIso ? -1 : 1;
        return a.weight - b.weight;
      });

      for (const item of contributors) {
        if (actual <= hardCap) break;
        while (item.ex.sets > 2 && actual > hardCap) {
          item.ex.sets -= 1;
          actual = this.weeklyPrimarySets(days, muscle);
        }
      }

      // Pass B: If still >155% even at 2 sets each, drop a redundant 3rd+ exercise on a day (preferring non-protected isolations/accessories)
      for (const item of contributors) {
        if (actual <= hardCap) break;
        if (item.day.exercises.length <= 3) continue;
        const p = item.ex.exercise.primary_muscles ?? [];
        const n = (item.ex.exercise.name_en ?? '').toLowerCase();
        const isProtected = p.includes('lateral_deltoid') || n.includes('leg curl') || n.includes('leg extension');
        if (isProtected) continue;
        const idx = item.day.exercises.indexOf(item.ex);
        if (idx !== -1) {
          item.day.exercises.splice(idx, 1);
          actual = this.weeklyPrimarySets(days, muscle);
        }
      }
    }
  }

  private enforceUpperCeiling(
    days: GeneratedProgramDay[],
    targets: VolumeTargets,
    maxAllowedRatio: number
  ): void {
    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target || target <= 0) continue;

      const actual = this.weeklyPrimarySets(days, muscle);
      const maxAllowedSets = Math.floor(target * maxAllowedRatio);

      if (actual > maxAllowedSets) {
        let excess = actual - maxAllowedSets;

        // Find exercises where this muscle receives DIRECT hypertrophy credit (1.0x)
        const directList: { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isIso: boolean }[] = [];
        for (const day of days) {
          for (const ex of day.exercises) {
            const isDirect = (calculateExerciseMuscleContributions(ex.exercise)[muscle]?.direct ?? 0) > 0;
            if (isDirect) {
              const isCompound = ex.exercise.mechanic === 'compound';
              const isIso = ex.exercise.mechanic === 'isolation' || (!isCompound && ['triceps', 'biceps', 'calves', 'abs'].includes(muscle));
              directList.push({ day, ex, isIso });
            }
          }
        }

        // Sort isolation exercises first so main compounds are preserved
        directList.sort((a, b) => (b.isIso ? 1 : 0) - (a.isIso ? 1 : 0));

        // Step 1: Reduce isolations towards 2 sets first, and keep compound lifts at >= 3 sets
        for (const item of directList) {
          if (excess <= 0) break;
          const floor = item.isIso ? 2 : 3;
          if (item.ex.sets > floor) {
            const drop = Math.min(item.ex.sets - floor, Math.ceil(excess));
            item.ex.sets -= drop;
            excess -= drop;
          }
        }

        // Step 2: Only drop a redundant isolation if that day keeps another direct lift for this muscle
        // and never drop key single-joint region exercises (lateral raises, leg curls, leg extensions)
        const protectedIso = directList[0]
          ? (() => {
              const p = directList[0].ex.exercise.primary_muscles ?? [];
              const n = (directList[0].ex.exercise.name_en ?? '').toLowerCase();
              return p.includes('lateral_deltoid') || n.includes('leg curl') || n.includes('leg extension');
            })()
          : false;
        if (excess >= 2 && directList.length > 1 && directList[0].isIso && !protectedIso) {
          const redundant = directList[0];
          const sameDayCount = directList.filter((d) => d.day === redundant.day).length;
          if (sameDayCount > 1) {
            const idx = redundant.day.exercises.indexOf(redundant.ex);
            if (idx !== -1) {
              excess -= redundant.ex.sets;
              redundant.day.exercises.splice(idx, 1);
            }
          }
        }
      }
    }
  }

  private targetsMuscle(exercise: DbExercise, muscle: string): boolean {
    const normalized = this.normalizeMuscleName(muscle);
    return (exercise.primary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === normalized)
      || (exercise.secondary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === normalized);
  }

  private categoryForMuscle(muscle: string): MovementCategory {
    const map: Record<string, MovementCategory> = {
      chest: 'push_chest',
      shoulders: 'push_shoulder',
      triceps: 'push_triceps',
      back: 'pull_back',
      biceps: 'pull_biceps',
      quads: 'legs_quad',
      hamstrings: 'legs_hamstring',
      glutes: 'legs_glutes',
      calves: 'legs_calves',
      abs: 'core',
    };
    return map[muscle] ?? 'full_body';
  }

  private capExercisesPerDay(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): GeneratedProgramDay[] {
    const cap = DIFFICULTY_CAPS[settings.difficulty];
    return days.map((day) => {
      if (day.exercises.length <= cap) return day;
      const sorted = this.orderByRole(day.exercises);
      return { ...day, exercises: sorted.slice(0, cap) };
    });
  }

  private trimToSessionTime(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): GeneratedProgramDay[] {
    return days.map((day, index) => {
      const maxSeconds = this.getTimeLimitForDay(settings, index, day.day_name);
      if (this.calculateDayTime(day) <= maxSeconds) return day;

      const exercises = this.orderByRole([...day.exercises]);

      // Stage 1: Trim inflated set counts (4+ -> 3) on non-focus lifts before deleting finishers like calves/abs
      while (this.calculateDayTime({ ...day, exercises }) > maxSeconds) {
        const excessCompound = [...exercises].reverse().find((e) => {
          const norm = this.normalizeMuscleName((e.exercise.primary_muscles ?? [])[0] ?? '');
          return e.sets > 3 && !this.isFocusMuscle(norm, settings);
        }) ?? [...exercises].reverse().find((e) => e.sets > 3);
        if (!excessCompound) break;
        excessCompound.sets -= 1;
      }

      // Stage 2: Trim lowest-priority finishers (abs/calves -> isolations -> trailing exercises) when still over budget
      while (exercises.length > 3 && this.calculateDayTime({ ...day, exercises }) > maxSeconds) {
        const finisherIdx = [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => {
          const m = (x.e.exercise.primary_muscles ?? [])[0];
          const norm = m ? this.normalizeMuscleName(m) : '';
          return norm === 'abs' || norm === 'calves';
        });
        const isoIdx = finisherIdx ?? [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => {
          const m = (x.e.exercise.primary_muscles ?? [])[0];
          const norm = m ? this.normalizeMuscleName(m) : '';
          if (this.isFocusMuscle(norm, settings)) return false;
          return x.e.exercise.mechanic === 'isolation' || (!x.e.exercise.mechanic && ['triceps', 'biceps'].includes(norm));
        }) ?? [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => {
          const m = (x.e.exercise.primary_muscles ?? [])[0];
          const norm = m ? this.normalizeMuscleName(m) : '';
          return x.e.exercise.mechanic === 'isolation' || (!x.e.exercise.mechanic && ['triceps', 'biceps'].includes(norm));
        });
        if (isoIdx) {
          exercises.splice(isoIdx.i, 1);
        } else {
          exercises.pop();
        }
      }

      // Stage 3: Final set trim down to 2 sets if still over budget
      while (this.calculateDayTime({ ...day, exercises }) > maxSeconds) {
        const adjustable = [...exercises].reverse().find((e) => e.sets > 2);
        if (!adjustable) break;
        adjustable.sets -= 1;
      }

      return { ...day, exercises };
    });
  }

  private orderExercises(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): GeneratedProgramDay[] {
    return days.map((day) => {
      const exercises = this.orderByRole(day.exercises);
      if (settings.supersets) {
        this.repairSupersets(exercises);
      }
      return { ...day, exercises };
    });
  }

  private orderByRole(exercises: GeneratedProgramExercise[]): GeneratedProgramExercise[] {
    return [...exercises].sort((a, b) => {
      const scoreA = this.getExerciseOrderScore(a.exercise);
      const scoreB = this.getExerciseOrderScore(b.exercise);
      return scoreB - scoreA;
    });
  }

  private getExerciseOrderScore(ex: DbExercise): number {
    const name = (ex.name_en || '').toLowerCase();
    const targets = (ex.primary_muscles || []).map((m) => m.toLowerCase());
    const isExplicitIso = ex.mechanic === 'isolation';
    const isArmOrAccessory = ['biceps', 'biceps_brachii', 'brachialis', 'triceps', 'triceps_brachii', 'calves', 'gastrocnemius', 'soleus', 'abs', 'rectus_abdominis', 'transverse_abdominis', 'obliques'].some((m) => targets.includes(m));

    // Core / Abs are always scheduled as session finishers
    if (targets.some((m) => ['abs', 'obliques', 'rectus_abdominis', 'transverse_abdominis'].includes(m)) || ex.body_part === 'core') {
      return 10;
    }

    // Calves come right before core
    if (targets.some((m) => ['calves', 'calf', 'gastrocnemius', 'soleus', 'tibialis_anterior'].includes(m)) || ex.body_part === 'lower_legs') {
      return 25;
    }

    // Single-joint isolation accessories
    if (isExplicitIso || (ex.mechanic == null && isArmOrAccessory)) {
      return 50;
    }

    // Primary heavy multi-joint / axial compound lifts (highest CNS demand)
    const primaryPillars = [
      'barbell squat', 'back squat', 'front squat',
      'deadlift', 'barbell deadlift', 'sumo deadlift',
      'barbell bench press', 'bench press',
      'overhead press', 'military press', 'standing barbell press',
      'barbell row', 'bent over row', 'bent-over row', 'pendlay row'
    ];
    if (primaryPillars.some((p) => name.includes(p))) {
      return 100;
    }

    // Secondary multi-joint compound (dumbbell presses, pullups, dips, leg press, lunges, etc.)
    return 80;
  }

  private repairSupersets(exercises: GeneratedProgramExercise[]): void {
    exercises.forEach((ex) => {
      ex.superset_group = undefined;
    });
    let group = 1;
    for (let i = 0; i < exercises.length - 1; i++) {
      const a = exercises[i];
      const b = exercises[i + 1];
      const overlap = this.musclesOverlap(a.exercise, b.exercise);
      if (overlap) continue;
      a.superset_group = group;
      b.superset_group = group;
      group++;
      i++;
    }
  }

  private musclesOverlap(ex1: DbExercise, ex2: DbExercise): boolean {
    const muscles1 = new Set(
      [...(ex1.primary_muscles ?? []), ...(ex1.secondary_muscles ?? [])].map((m) => m.toLowerCase())
    );
    const hasOverlap = [...(ex2.primary_muscles ?? []), ...(ex2.secondary_muscles ?? [])].some((m) =>
      muscles1.has(m.toLowerCase())
    );
    if (hasOverlap) return true;

    const name1 = (ex1.name_en ?? '').toLowerCase();
    const name2 = (ex2.name_en ?? '').toLowerCase();
    const isHeavyAxial1 = name1.includes('squat') || name1.includes('deadlift');
    const isHeavyAxial2 = name2.includes('squat') || name2.includes('deadlift');
    return isHeavyAxial1 && isHeavyAxial2;
  }

  private getMuscleTargets(settings: GeneratorSettings): VolumeTargets {
    return computeAdjustedVolumeTargets(
      (settings.goal_category[0] as GoalType) ?? 'hypertrophy',
      settings.split_type,
      settings.volume_level ?? 'medium',
      settings.difficulty ?? 'intermediate',
      settings.volume_targets,
      settings.focus_muscles
    );
  }

  private getMusclesForDayName(dayName: string): string[] {
    const name = dayName.toLowerCase();
    if (name.includes('push')) return ['chest', 'shoulders', 'triceps', 'abs'];
    if (name.includes('pull')) return ['back', 'biceps', 'abs'];
    if (name.includes('leg')) return ['quads', 'hamstrings', 'glutes', 'calves', 'abs'];
    if (name.includes('upper')) return ['chest', 'shoulders', 'back', 'biceps', 'triceps', 'abs'];
    if (name.includes('lower')) return ['quads', 'hamstrings', 'glutes', 'calves', 'abs'];
    if (name.includes('full body') || name.includes('full-body')) {
      return ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
    }
    if (name.includes('chest') && name.includes('back')) return ['chest', 'back', 'shoulders', 'biceps', 'abs'];
    if (name.includes('chest')) return ['chest', 'triceps', 'abs'];
    if (name.includes('back')) return ['back', 'biceps', 'abs'];
    if (name.includes('shoulder')) return ['shoulders', 'triceps', 'abs'];
    if (name.includes('arm')) return ['biceps', 'triceps', 'abs'];
    if (name.includes('glute')) return ['glutes', 'hamstrings', 'calves', 'abs'];
    return ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
  }

  private isFocusMuscle(muscle: string, settings: GeneratorSettings): boolean {
    const focus = settings.focus_muscles ?? [];
    return focus.some((m) => normalizeToMuscleGroup(m) === muscle);
  }

  private normalizeMuscleName(m: string): string {
    return normalizeToMuscleGroup(m);
  }

  private calculateDayTime(day: GeneratedProgramDay): number {
    let totalSeconds = 0;
    for (let i = 0; i < day.exercises.length; i++) {
      const ex = day.exercises[i];
      totalSeconds += ex.sets * this.WORK_TIME_PER_SET + Math.max(0, ex.sets - 1) * ex.rest_seconds;
      if (i < day.exercises.length - 1) {
        totalSeconds += this.getInterExerciseRest(ex, day.exercises[i + 1]);
      }
    }
    return totalSeconds;
  }

  private getInterExerciseRest(prevEx: GeneratedProgramExercise, nextEx: GeneratedProgramExercise): number {
    if (prevEx.superset_group && prevEx.superset_group === nextEx.superset_group) return 0;
    const prevIsCompound = prevEx.exercise.mechanic === 'compound';
    const nextIsCompound = nextEx.exercise.mechanic === 'compound';
    if (prevIsCompound && nextIsCompound) return this.INTER_EXERCISE_REST_COMPOUND;
    if (!prevIsCompound && !nextIsCompound) return this.INTER_EXERCISE_REST_ISOLATION;
    return this.INTER_EXERCISE_REST_MIXED;
  }

  private getTimeLimitForDay(settings: GeneratorSettings, dayIndex: number, dayName: string): number {
    const sessionTime = settings.session_time_minutes ?? 60;
    const rawMinutes =
      typeof sessionTime === 'number'
        ? sessionTime
        : (sessionTime[String(dayIndex)] ?? sessionTime[dayName.split(':').pop()?.trim() ?? dayName] ?? 60);
    // Reserve ~6 minutes for the 3-drill warm-up sequence when include_warmup is enabled
    const workingMinutes = settings.include_warmup ? Math.max(12, rawMinutes - 6) : rawMinutes;
    return workingMinutes * 60;
  }
}
