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
    const isolations = this.exercisesForMuscle(days, muscle, true);
    for (const item of isolations) {
      if (remaining <= 0) break;
      if (item.ex.sets <= 2) continue;
      const drop = Math.round(Math.min(item.ex.sets - 2, remaining));
      item.ex.sets -= drop;
      remaining -= drop;
    }

    if (remaining <= 0) return;
    const compounds = this.exercisesForMuscle(days, muscle, false);
    for (const item of compounds) {
      if (remaining <= 0) break;
      if (item.ex.sets <= 3) continue;
      const drop = Math.round(Math.min(item.ex.sets - 3, remaining));
      item.ex.sets -= drop;
      remaining -= drop;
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
    pool: Map<MovementCategory, ExercisePoolEntry[]>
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
      if (day.exercises.length >= cap) return false;
      const muscles = this.getMusclesForDayName(day.day_name);
      return muscles.includes(muscle);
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

  private exercisesForMuscle(
    days: GeneratedProgramDay[],
    muscle: string,
    isolation: boolean
  ): { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isPrimary: boolean }[] {
    const items: { day: GeneratedProgramDay; ex: GeneratedProgramExercise; isPrimary: boolean }[] = [];
    for (const day of days) {
      for (const ex of day.exercises) {
        const isIso = ex.exercise.mechanic === 'isolation';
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
        const isoIndex = [...exercises].map((e, i) => ({ e, i })).reverse().find((x) => x.e.exercise.mechanic === 'isolation');
        if (isoIndex) {
          exercises.splice(isoIndex.i, 1);
        } else {
          exercises.pop();
        }
      }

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
      const aCompound = a.exercise.mechanic === 'compound' ? 1 : 0;
      const bCompound = b.exercise.mechanic === 'compound' ? 1 : 0;
      return bCompound - aCompound;
    });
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
    if (name.includes('push')) return ['chest', 'shoulders', 'triceps'];
    if (name.includes('pull')) return ['back', 'biceps'];
    if (name.includes('leg')) return ['quads', 'hamstrings', 'glutes', 'calves'];
    if (name.includes('upper')) return ['chest', 'shoulders', 'back', 'biceps', 'triceps'];
    if (name.includes('lower')) return ['quads', 'hamstrings', 'glutes', 'calves'];
    if (name.includes('full body') || name.includes('full-body')) {
      return ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves'];
    }
    if (name.includes('chest') && name.includes('back')) return ['chest', 'back', 'shoulders', 'biceps'];
    if (name.includes('chest')) return ['chest', 'triceps'];
    if (name.includes('back')) return ['back', 'biceps'];
    if (name.includes('shoulder')) return ['shoulders', 'triceps'];
    if (name.includes('arm')) return ['biceps', 'triceps'];
    if (name.includes('glute')) return ['glutes', 'hamstrings'];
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
