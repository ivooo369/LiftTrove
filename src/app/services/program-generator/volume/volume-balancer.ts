import { Injectable } from '@angular/core';
import {
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratorSettings,
  GoalType,
  MUSCLE_GROUPS,
  ExercisePoolEntry,
  MovementCategory,
  computeVolumeTargets,
  computeAdjustedVolumeTargets,
  VolumeTargets,
  DIFFICULTY_CAPS,
  prescriptionFor,
  resolveProgrammingGoal,
  FALLBACK_ONLY_EQUIPMENT,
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
      if (actual > target * 1.2) {
        this.reduceSetsForMuscle(result, muscle, actual - target);
      } else if (actual < target * 0.75) {
        this.addSetsForMuscle(result, muscle, target - actual, settings, pool);
      }
    }

    return result;
  }

  private weeklyPrimarySets(days: GeneratedProgramDay[], muscle: string): number {
    let total = 0;
    for (const day of days) {
      for (const ex of day.exercises) {
        const primary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        const secondary = (ex.exercise.secondary_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
        if (primary) total += ex.sets;
        else if (secondary) total += ex.sets * 0.5;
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
      if (item.ex.sets >= 5) continue;
      const add = Math.round(Math.min(5 - item.ex.sets, remaining));
      item.ex.sets += add;
      remaining -= add;
    }

    if (remaining <= 0) return;

    const isolations = this.exercisesForMuscle(days, muscle, true);
    for (const item of isolations) {
      if (remaining <= 0) break;
      if (item.ex.sets >= 4) continue;
      const add = Math.round(Math.min(4 - item.ex.sets, remaining));
      item.ex.sets += add;
      remaining -= add;
    }

    if (remaining >= 3) {
      this.tryAddAccessory(days, muscle, settings, pool);
    }
  }

  private tryAddAccessory(
    days: GeneratedProgramDay[],
    muscle: string,
    settings: GeneratorSettings,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    forceSlot = false
  ): void {
    const cap = DIFFICULTY_CAPS[settings.difficulty];
    const category = this.categoryForMuscle(muscle);
    const candidates = pool.get(category) ?? [];
    const used = new Set<string>();
    for (const day of days) {
      for (const ex of day.exercises) {
        used.add(ex.exercise.id);
      }
    }

    const dayIndex = days.findIndex((day) => {
      if (!forceSlot && day.exercises.length >= cap) return false;
      if (forceSlot && day.exercises.length >= cap + 1) return false;
      const muscles = this.getMusclesForDayName(day.day_name);
      return muscles.includes(muscle) || (muscle === 'abs');
    });
    if (dayIndex === -1) return;

    const dayEquipment = settings.equipment ?? ['bodyweight'];
    const equipmentSet = new Set(dayEquipment);

    const next = candidates.find((c) => {
      if (used.has(c.exercise.id)) return false;
      // Avoid adding caution-flagged exercises solely to pad accessory volume
      if (c.injury_risk === 'caution') return false;
      if (!this.targetsMuscle(c.exercise, muscle)) return false;
      const tags = c.exercise.equipment_tags?.length ? c.exercise.equipment_tags : c.exercise.equipments ?? [];
      if (tags.length === 0) return true;
      const fallbackSet = new Set<string>(FALLBACK_ONLY_EQUIPMENT as unknown as string[]);
      const mustHave = tags.filter((tag) => !fallbackSet.has(tag));
      if (mustHave.length > 0) {
        return mustHave.some((tag) => equipmentSet.has(tag));
      }
      return tags.some((tag) => equipmentSet.has(tag));
    });
    if (!next) return;

    const host = days[dayIndex];
    const goal = resolveProgrammingGoal((settings.goal_category[0] as GoalType) ?? 'hypertrophy', host.day_name);
    const rx = prescriptionFor(goal, next.exercise.mechanic, category, settings.volume_level, settings.difficulty);
    host.exercises.push({
      exercise: next.exercise,
      sets: Math.min(3, rx.sets),
      reps: rx.reps,
      rest_seconds: rx.rest,
      notes: '',
    });
  }

  private directExercisesForMuscle(
    days: GeneratedProgramDay[],
    muscle: string,
    isolation: boolean
  ): { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] {
    const items: { day: GeneratedProgramDay; ex: GeneratedProgramExercise }[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        const isPrimary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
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
        const isPrimary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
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
        const primary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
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
    // Hard ceiling: 145% of target ensures all volume strictly stays below the 160% Red Zone threshold
    const MAX_ALLOWED_RATIO = 1.45;
    // Lower floor: 75% of target ensures all muscles reach at least Moderate/Optimal stimulation
    const MIN_DESIRED_RATIO = 0.75;

    // PASS 1: Upper Ceiling Enforcement (strictly prevent any muscle from ever entering Red Zone)
    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target || target <= 0) continue;

      let actual = this.weeklyPrimarySets(days, muscle);
      const maxAllowedSets = Math.floor(target * MAX_ALLOWED_RATIO);

      if (actual > maxAllowedSets) {
        let excess = actual - maxAllowedSets;

        // Find exercises where this muscle is a DIRECT PRIMARY target
        const directList: { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isIso: boolean }[] = [];
        for (const day of days) {
          for (const ex of day.exercises) {
            const isPrimary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
            if (isPrimary) {
              const isCompound = ex.exercise.mechanic === 'compound';
              const isIso = ex.exercise.mechanic === 'isolation' || (!isCompound && ['triceps', 'biceps', 'calves', 'abs'].includes(muscle));
              directList.push({ day, ex, isIso });
            }
          }
        }

        // Sort isolation exercises first so main compounds are preserved
        directList.sort((a, b) => (b.isIso ? 1 : 0) - (a.isIso ? 1 : 0));

        // Step 1: Reduce direct sets down towards 2
        for (const item of directList) {
          if (excess <= 0) break;
          if (item.ex.sets > 2) {
            const drop = Math.min(item.ex.sets - 2, Math.ceil(excess));
            item.ex.sets -= drop;
            excess -= drop;
          }
        }

        // Step 2: If still exceeding and we have multiple direct exercises, remove redundant direct isolation
        if (excess >= 2 && directList.length > 1) {
          const redundant = directList[0];
          const idx = redundant.day.exercises.indexOf(redundant.ex);
          if (idx !== -1) {
            excess -= redundant.ex.sets;
            redundant.day.exercises.splice(idx, 1);
          }
        }

        // Step 3: If still exceeding, allow reducing direct exercise down to 1 set
        if (excess > 0) {
          for (const item of directList) {
            if (excess <= 0) break;
            if (item.ex.sets > 1) {
              const drop = Math.min(item.ex.sets - 1, Math.ceil(excess));
              item.ex.sets -= drop;
              excess -= drop;
            }
          }
        }
      }
    }

    // PASS 2: Lower Floor Enforcement (ensure no muscle is left in deep blue <70%)
    for (const muscle of MUSCLE_GROUPS) {
      const target = targets[muscle];
      if (!target || target <= 0) continue;

      let actual = this.weeklyPrimarySets(days, muscle);
      const minDesiredSets = Math.ceil(target * MIN_DESIRED_RATIO);

      if (actual < minDesiredSets) {
        let deficit = minDesiredSets - actual;

        // Try to increase sets on existing direct exercises up to 4 sets
        for (const day of days) {
          for (const ex of day.exercises) {
            if (deficit <= 0) break;
            const isPrimary = (ex.exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === muscle);
            if (isPrimary && ex.sets < 4) {
              const add = Math.min(4 - ex.sets, Math.ceil(deficit));
              ex.sets += add;
              deficit -= add;
            }
          }
        }

        // If still in deficit (e.g. Abs has 3 sets, needs 6+), add an accessory exercise
        if (deficit >= 2) {
          this.tryAddAccessory(days, muscle, settings, pool, true);
        }
      }
    }

    return days;
  }

  private targetsMuscle(exercise: DbExercise, muscle: string): boolean {
    const normalized = this.normalizeMuscleName(muscle);
    return (exercise.target_muscles ?? []).some((m) => this.normalizeMuscleName(m) === normalized)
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
      while (exercises.length > 3 && this.calculateDayTime({ ...day, exercises }) > maxSeconds) {
        const isoIndex = [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => {
          const m = (x.e.exercise.target_muscles ?? [])[0];
          const norm = m ? this.normalizeMuscleName(m) : '';
          if (norm === 'abs' || norm === 'calves') return false;
          return x.e.exercise.mechanic === 'isolation' || (!x.e.exercise.mechanic && ['triceps', 'biceps'].includes(norm));
        });
        if (isoIndex) {
          exercises.splice(isoIndex.i, 1);
        } else {
          const nonCore = [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => {
            const m = (x.e.exercise.target_muscles ?? [])[0];
            return m && this.normalizeMuscleName(m) !== 'abs';
          });
          if (nonCore) {
            exercises.splice(nonCore.i, 1);
          } else {
            exercises.pop();
          }
        }
      }

      while (this.calculateDayTime({ ...day, exercises }) > maxSeconds) {
        const adjustable = [...exercises].reverse().find((e) => {
          const m = (e.exercise.target_muscles ?? [])[0];
          const norm = m ? this.normalizeMuscleName(m) : '';
          if (norm === 'abs' && e.sets <= 3) return false;
          return e.sets > 2;
        });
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
    const name = (ex.name || '').toLowerCase();
    const targets = (ex.target_muscles || []).map((m) => m.toLowerCase());
    const isExplicitIso = ex.mechanic === 'isolation';
    const isArmOrAccessory = ['biceps', 'triceps', 'calves', 'abs', 'abdominals', 'obliques'].some((m) => targets.includes(m));

    // Core / Abs are always scheduled as session finishers
    if (targets.some((m) => ['abs', 'abdominals', 'obliques', 'rectus abdominis'].includes(m)) || ex.movement_category === 'core') {
      return 10;
    }

    // Calves come right before core
    if (targets.some((m) => ['calves', 'calf'].includes(m)) || ex.movement_category === 'legs_calves') {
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
    const a = new Set((ex1.target_muscles ?? []).map((m) => m.toLowerCase()));
    return (ex2.target_muscles ?? []).some((m) => a.has(m.toLowerCase()));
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

  private normalizeMuscleName(m: string): string {
    const key = m.toLowerCase().trim();
    const map: Record<string, string> = {
      'quadriceps': 'quads', 'quad': 'quads', 'legs': 'quads',
      'lats': 'back', 'latissimus': 'back', 'trapezius': 'back', 'traps': 'back', 'rhomboids': 'back', 'rhomboid': 'back',
      'gluteus': 'glutes', 'gluteus maximus': 'glutes', 'glute medius': 'glutes',
      'abdominals': 'abs', 'abdominal': 'abs', 'obliques': 'abs', 'rectus abdominis': 'abs',
      'hamstring': 'hamstrings', 'hams': 'hamstrings',
      'bicep': 'biceps', 'tricep': 'triceps',
      'shoulder': 'shoulders', 'deltoid': 'shoulders', 'delts': 'shoulders',
      'calf': 'calves',
      'erector spinae': 'back', 'spinal erectors': 'back',
      'forearms': 'biceps', 'forearm': 'biceps',
      'adductors': 'glutes', 'abductors': 'glutes',
    };
    return map[key] ?? key;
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
    if (typeof sessionTime === 'number') return sessionTime * 60;
    const dayKey = String(dayIndex);
    const nameKey = dayName.split(':').pop()?.trim() ?? dayName;
    return (sessionTime[dayKey] ?? sessionTime[nameKey] ?? 60) * 60;
  }
}
