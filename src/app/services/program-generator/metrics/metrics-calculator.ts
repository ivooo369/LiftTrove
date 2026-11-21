import { Injectable } from '@angular/core';
import {
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratedProgramMetrics,
  GeneratorSettings,
  GoalType,
  DifficultyType,
  MUSCLE_GROUPS,
  LEVEL_VALUES,
  DIFFICULTY_CAPS,
  computeAdjustedVolumeTargets,
  getSplitVariant,
  getPrimaryVariant,
} from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class MetricsCalculator {
  private readonly WORK_TIME_PER_SET = 60;
  private readonly INTER_EXERCISE_REST_COMPOUND = 180;

  private getDaysPerWeek(settings: GeneratorSettings): number {
    const variant = getSplitVariant(settings.split_type, settings.split_variant) ?? getPrimaryVariant(settings.split_type);
    return variant?.daysPerWeek ?? 4;
  }
  private readonly INTER_EXERCISE_REST_ISOLATION = 60;
  private readonly INTER_EXERCISE_REST_MIXED = 90;

  compute(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): GeneratedProgramMetrics {
    const setsPerMuscle = this.calculateSetsPerMuscle(days, settings);
    const sessionTimes = this.calculateSessionTimes(days, settings);
    const difficultyScore = this.calculateDifficultyScore(days, settings);
    const totalExercises = days.reduce((sum, d) => sum + d.exercises.length, 0);
    const compoundRatio = this.calculateCompoundRatio(days);

    return {
      sets_per_muscle: setsPerMuscle,
      session_times: sessionTimes,
      difficulty_score: difficultyScore,
      total_exercises: totalExercises,
      compound_ratio: compoundRatio,
    };
  }

  private calculateSetsPerMuscle(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): Record<string, { target: number; actual: number; secondary_sets: number }> {
    const primarySets: Record<string, number> = {};
    const secondarySets: Record<string, number> = {};

    const targets = computeAdjustedVolumeTargets(
      settings.goal_category[0] as GoalType ?? 'hypertrophy',
      settings.split_type,
      settings.volume_level ?? 'medium',
      settings.difficulty ?? 'intermediate',
      settings.volume_targets,
      settings.focus_muscles
    );

    // Convert VolumeTargets to Record<string, number>
    const targetMap: Record<string, number> = {};
    for (const muscle of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'] as const) {
      targetMap[muscle] = targets[muscle] ?? 0;
    }

    for (const day of days) {
      for (const ex of day.exercises) {
        const primary = ex.exercise.target_muscles ?? [];
        const secondary = ex.exercise.secondary_muscles ?? [];

        // Deduplicate normalized primary muscles so synonyms don't double-count
        const normalizedPrimary = new Set<string>();
        for (const rawMuscle of primary) {
          normalizedPrimary.add(this.normalizeMuscleName(rawMuscle));
        }
        for (const muscle of normalizedPrimary) {
          primarySets[muscle] = (primarySets[muscle] ?? 0) + ex.sets;
        }

        // Secondary muscles count as 0.5 (exclude any muscle already counted as primary for this exercise)
        const normalizedSecondary = new Set<string>();
        for (const rawMuscle of secondary) {
          const m = this.normalizeMuscleName(rawMuscle);
          if (!normalizedPrimary.has(m)) {
            normalizedSecondary.add(m);
          }
        }
        for (const muscle of normalizedSecondary) {
          secondarySets[muscle] = (secondarySets[muscle] ?? 0) + ex.sets * 0.5;
        }
      }
    }

    // Round secondary sets to nearest 0.5 to avoid .25/.75 fractions
    for (const muscle of Object.keys(secondarySets)) {
      secondarySets[muscle] = Math.round(secondarySets[muscle] * 2) / 2;
    }

    const result: Record<string, { target: number; actual: number; secondary_sets: number }> = {};
    for (const muscle of MUSCLE_GROUPS) {
      const primary = primarySets[muscle] ?? 0;
      const secondary = secondarySets[muscle] ?? 0;
      result[muscle] = {
        target: targetMap[muscle] ?? 0,
        actual: primary,
        secondary_sets: secondary,
      };
    }

    return result;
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

  private calculateSessionTimes(
    days: GeneratedProgramDay[],
    settings?: GeneratorSettings
  ): Record<string, { actual: number; target: number }> {
    const times: Record<string, { actual: number; target: number }> = {};

    const getTargetForDay = (dayIndex: number, dayName: string): number => {
      if (!settings?.session_time_minutes) return 60;
      if (typeof settings.session_time_minutes === 'number') return settings.session_time_minutes;
      const dayKey = String(dayIndex);
      const nameKey = dayName.split(':').pop()?.trim() ?? dayName;
      return settings.session_time_minutes[dayKey] ?? settings.session_time_minutes[nameKey] ?? 60;
    };

    for (let i = 0; i < days.length; i++) {
      const day = days[i];
      let totalSeconds = 0;
      for (let j = 0; j < day.exercises.length; j++) {
        const ex = day.exercises[j];
        const workTime = ex.sets * this.WORK_TIME_PER_SET;
        const restTime = (ex.sets - 1) * ex.rest_seconds;
        totalSeconds += workTime + restTime;

        if (j < day.exercises.length - 1) {
          totalSeconds += this.getInterExerciseRest(ex, day.exercises[j + 1]);
        }

        if (ex.is_warmup) {
          totalSeconds += 120;
        }
      }
      const actualMinutes = Math.round(totalSeconds / 60);
      const targetMinutes = getTargetForDay(i, day.day_name);
      times[day.day_name] = { actual: actualMinutes, target: targetMinutes };
    }

    return times;
  }

  private getInterExerciseRest(prevEx: GeneratedProgramExercise, nextEx: GeneratedProgramExercise): number {
    const prevIsCompound = prevEx.exercise.mechanic === 'compound';
    const nextIsCompound = nextEx.exercise.mechanic === 'compound';

    if (prevEx.superset_group && prevEx.superset_group === nextEx.superset_group) {
      return 0;
    }

    if (prevIsCompound && nextIsCompound) return this.INTER_EXERCISE_REST_COMPOUND;
    if (!prevIsCompound && !nextIsCompound) return this.INTER_EXERCISE_REST_ISOLATION;
    return this.INTER_EXERCISE_REST_MIXED;
  }

  private calculateDifficultyScore(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): number {
    let totalLevel = 0;
    let totalExercises = 0;
    let compoundCount = 0;

    for (const day of days) {
      for (const ex of day.exercises) {
        const level = ex.exercise.level ?? 'intermediate';
        totalLevel += LEVEL_VALUES[level as DifficultyType] ?? 2;
        totalExercises++;
        if (ex.exercise.mechanic === 'compound') compoundCount++;
      }
    }

    if (totalExercises === 0) return 0;

    const avgLevel = totalLevel / totalExercises;
    const compoundRatio = compoundCount / totalExercises;
    const daysPerWeek = Math.max(1, days.length);
    const avgExercises = totalExercises / daysPerWeek;
    const density = Math.min(1, avgExercises / DIFFICULTY_CAPS[settings.difficulty]);
    const goalBias = settings.difficulty === 'beginner' ? 0.7 : settings.difficulty === 'expert' ? 1.15 : 1;
    const score = (avgLevel * 2.2 + compoundRatio * 2.5 + density * 3.5) * goalBias;
    return Math.round(Math.min(10, Math.max(1, score)) * 10) / 10;
  }

  private calculateCompoundRatio(days: GeneratedProgramDay[]): number {
    let total = 0;
    let compound = 0;

    for (const day of days) {
      for (const ex of day.exercises) {
        total++;
        if (ex.exercise.mechanic === 'compound') compound++;
      }
    }

    return total > 0 ? Math.round((compound / total) * 100) / 100 : 0;
  }
}