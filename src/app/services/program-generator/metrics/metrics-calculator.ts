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
  normalizeToMuscleGroup,
  calculateExerciseMuscleContributions,
  calculateExerciseMuscleSubpartContributions,
  computeAdjustedVolumeTargets,
  getSplitVariant,
  getPrimaryVariant,
} from '../models/generator.types';
import type { MuscleSubpartVolume } from '../../../models/interfaces';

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
    const totalExercises = days.reduce(
      (sum, d) => sum + d.exercises.filter((ex) => !ex.is_warmup).length,
      0
    );
    const compoundRatio = this.calculateCompoundRatio(days);

    return {
      sets_per_muscle: setsPerMuscle,
      session_times: sessionTimes,
      difficulty_score: difficultyScore,
      total_exercises: totalExercises,
      compound_ratio: compoundRatio,
    };
  }

  private static readonly CORE_SUBPARTS: Record<
    string,
    Array<{
      key: string;
      label: string;
      baseTarget: number;
      baseUpperLimit: number;
      alwaysShowWhenParentActive?: boolean;
    }>
  > = {
    chest: [
      { key: 'upper_chest', label: 'Upper Chest', baseTarget: 6, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
      { key: 'mid_chest', label: 'Mid Chest', baseTarget: 8, baseUpperLimit: 14, alwaysShowWhenParentActive: true },
      { key: 'lower_chest', label: 'Lower Chest', baseTarget: 4, baseUpperLimit: 10, alwaysShowWhenParentActive: true },
    ],
    shoulders: [
      { key: 'front_delt', label: 'Front Delts', baseTarget: 8, baseUpperLimit: 14, alwaysShowWhenParentActive: true },
      { key: 'side_delt', label: 'Side Delts', baseTarget: 10, baseUpperLimit: 20, alwaysShowWhenParentActive: true },
      { key: 'rear_delt', label: 'Rear Delts', baseTarget: 8, baseUpperLimit: 18, alwaysShowWhenParentActive: true },
    ],
    back: [
      { key: 'lats', label: 'Lats', baseTarget: 10, baseUpperLimit: 18, alwaysShowWhenParentActive: true },
      { key: 'rhomboids', label: 'Mid-Back', baseTarget: 10, baseUpperLimit: 18, alwaysShowWhenParentActive: true },
      { key: 'traps', label: 'Traps', baseTarget: 6, baseUpperLimit: 14 },
      { key: 'lower_back', label: 'Lower Back', baseTarget: 3, baseUpperLimit: 8 },
    ],
    biceps: [
      { key: 'biceps_brachii', label: 'Biceps', baseTarget: 10, baseUpperLimit: 18, alwaysShowWhenParentActive: true },
      { key: 'brachialis', label: 'Lower / Outer Biceps', baseTarget: 4, baseUpperLimit: 10, alwaysShowWhenParentActive: true },
      { key: 'forearms', label: 'Forearms', baseTarget: 4, baseUpperLimit: 12 },
    ],
    triceps: [
      { key: 'long_head', label: 'Long Head', baseTarget: 6, baseUpperLimit: 14, alwaysShowWhenParentActive: true },
      { key: 'lateral_head', label: 'Lateral Head', baseTarget: 8, baseUpperLimit: 16, alwaysShowWhenParentActive: true },
      { key: 'medial_head', label: 'Medial Head', baseTarget: 6, baseUpperLimit: 14, alwaysShowWhenParentActive: true },
    ],
    quads: [
      { key: 'vasti', label: 'Vasti (Outer, Inner & Deep)', baseTarget: 12, baseUpperLimit: 20, alwaysShowWhenParentActive: true },
      { key: 'rectus_femoris', label: 'Central Front Thigh', baseTarget: 3, baseUpperLimit: 10, alwaysShowWhenParentActive: true },
    ],
    hamstrings: [
      { key: 'upper_hamstrings', label: 'Upper Hamstrings', baseTarget: 8, baseUpperLimit: 14, alwaysShowWhenParentActive: true },
      { key: 'lower_hamstrings', label: 'Lower Hamstrings', baseTarget: 6, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
    ],
    glutes: [
      { key: 'glute_max', label: 'Main Glutes', baseTarget: 10, baseUpperLimit: 18, alwaysShowWhenParentActive: true },
      { key: 'glute_med', label: 'Side Glutes', baseTarget: 4, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
    ],
    calves: [
      { key: 'gastroc', label: 'Upper Calves', baseTarget: 6, baseUpperLimit: 16, alwaysShowWhenParentActive: true },
      { key: 'soleus', label: 'Lower Calves', baseTarget: 4, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
    ],
    abs: [
      { key: 'rectus_abs', label: 'Front Abs', baseTarget: 6, baseUpperLimit: 16, alwaysShowWhenParentActive: true },
      { key: 'deep_core', label: 'Deep Core', baseTarget: 4, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
      { key: 'obliques', label: 'Side Abs', baseTarget: 4, baseUpperLimit: 12, alwaysShowWhenParentActive: true },
    ],
  };

  private calculateSetsPerMuscle(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): Record<string, { target: number; actual: number; secondary_sets: number; subparts?: MuscleSubpartVolume[] }> {
    const primarySets: Record<string, number> = {};
    const secondarySets: Record<string, number> = {};
    const subpartAcc = new Map<
      string,
      { parent: string; key: string; label: string; actual: number; secondary: number }
    >();

    const targets = computeAdjustedVolumeTargets(
      settings.goal_category[0] as GoalType ?? 'hypertrophy',
      settings.split_type,
      settings.volume_level ?? 'medium',
      settings.difficulty ?? 'intermediate',
      settings.volume_targets,
      settings.focus_muscles
    );

    const targetMap: Record<string, number> = {};
    for (const muscle of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'] as const) {
      targetMap[muscle] = targets[muscle] ?? 0;
    }

    for (const day of days) {
      for (const ex of day.exercises) {
        const cat = ex.exercise?.category;
        if (ex.is_warmup || cat === 'warmup' || cat === 'stretching' || cat === 'cardio') continue;
        const contributions = calculateExerciseMuscleContributions(ex.exercise);
        for (const [muscle, weights] of Object.entries(contributions)) {
          if (weights.direct > 0) {
            primarySets[muscle] = (primarySets[muscle] ?? 0) + ex.sets * weights.direct;
          }
          if (weights.indirect > 0) {
            secondarySets[muscle] = (secondarySets[muscle] ?? 0) + ex.sets * weights.indirect;
          }
        }

        const subContribs = calculateExerciseMuscleSubpartContributions(ex.exercise);
        for (const sc of subContribs) {
          const mapKey = `${sc.parent}:${sc.key}`;
          const entry = subpartAcc.get(mapKey) ?? {
            parent: sc.parent,
            key: sc.key,
            label: sc.label,
            actual: 0,
            secondary: 0,
          };
          // Preserve specific label (e.g. 'Forearms' if dynamic vs 'Forearms (Grip)')
          if (sc.label === 'Forearms') entry.label = 'Forearms';
          entry.actual += ex.sets * sc.direct;
          entry.secondary += ex.sets * sc.indirect;
          subpartAcc.set(mapKey, entry);
        }
      }
    }

    const roundHalf = (n: number) => Math.round(n * 2) / 2;

    for (const muscle of Object.keys(primarySets)) {
      primarySets[muscle] = roundHalf(primarySets[muscle]);
    }
    for (const muscle of Object.keys(secondarySets)) {
      secondarySets[muscle] = roundHalf(secondarySets[muscle]);
    }

    // Calibrate combined Shoulders target across trained deltoid heads (Front/Side/Rear)
    // so balanced 3-head routines aren't falsely flagged red against a single-muscle 12-set target.
    const shoulderHeads = ['front_delt', 'side_delt', 'rear_delt'];
    const directShoulderHeads = shoulderHeads.filter((k) => {
      const e = subpartAcc.get(`shoulders:${k}`);
      return e && e.actual >= 2;
    }).length;
    if (directShoulderHeads >= 3 && targetMap['shoulders'] > 0) {
      targetMap['shoulders'] = Math.round(targetMap['shoulders'] * 1.65);
    } else if (directShoulderHeads === 2 && targetMap['shoulders'] > 0) {
      targetMap['shoulders'] = Math.round(targetMap['shoulders'] * 1.35);
    }

    const diff = settings.difficulty ?? 'intermediate';
    const diffMult = diff === 'beginner' ? 0.7 : diff === 'advanced' ? 1.15 : 1.0;
    const volLevel = settings.volume_level ?? 'medium';
    const volMult = volLevel === 'low' ? 0.75 : volLevel === 'high' ? 1.25 : 1.0;
    const primaryGoal = (settings.goal_category?.[0] ?? 'hypertrophy') as GoalType;
    const goalScaleMap: Record<GoalType, number> = {
      hypertrophy: 1.0,
      strength: 0.85,
      power: 0.75,
      'fat-loss': 0.9,
      endurance: 0.95,
      'general-fitness': 1.0,
    };
    const goalScale = goalScaleMap[primaryGoal] ?? 1.0;
    const focusSet = new Set((settings.focus_muscles ?? []).map((m) => normalizeToMuscleGroup(m)));

    const result: Record<
      string,
      { target: number; actual: number; secondary_sets: number; subparts?: MuscleSubpartVolume[] }
    > = {};

    for (const muscle of MUSCLE_GROUPS) {
      const primary = primarySets[muscle] ?? 0;
      const secondary = secondarySets[muscle] ?? 0;
      const defs = MetricsCalculator.CORE_SUBPARTS[muscle] ?? [];
      const subparts: MuscleSubpartVolume[] = [];

      const focusMult = focusSet.has(muscle) ? 1.2 : 1.0;
      const targetScale = Math.min(diffMult * focusMult, 1.35) * volMult * goalScale;
      const mrvScale = diff === 'beginner' ? 0.75 : diff === 'advanced' ? 1.15 : 1.0;

      if (primary + secondary > 0 || defs.some((d) => (subpartAcc.get(`${muscle}:${d.key}`)?.actual ?? 0) + (subpartAcc.get(`${muscle}:${d.key}`)?.secondary ?? 0) > 0)) {
        for (const def of defs) {
          const rec = subpartAcc.get(`${muscle}:${def.key}`);
          const a = roundHalf(rec?.actual ?? 0);
          const s = roundHalf(rec?.secondary ?? 0);
          const total = roundHalf(a + s);
          if (total > 0 || def.alwaysShowWhenParentActive) {
            const subTarget = Math.max(1, Math.round(def.baseTarget * targetScale));
            const upperLimit = Math.max(subTarget + 2, Math.round(def.baseUpperLimit * mrvScale));
            const ratio = subTarget > 0 ? total / subTarget : 0;
            const status =
              ratio < 0.7
                ? 'low'
                : ratio < 0.9
                ? 'approaching'
                : total <= upperLimit
                ? 'optimal'
                : total <= Math.round(upperLimit * 1.2)
                ? 'high'
                : 'excessive';
            subparts.push({
              key: def.key,
              label: rec?.label ?? def.label,
              actual: a,
              secondary_sets: s,
              total,
              target: subTarget,
              upper_limit: upperLimit,
              status,
            });
          }
        }
      }

      result[muscle] = {
        target: targetMap[muscle] ?? 0,
        actual: primary,
        secondary_sets: secondary,
        ...(subparts.length > 0 ? { subparts } : {}),
      };
    }

    return result;
  }

  private normalizeMuscleName(m: string): string {
    return normalizeToMuscleGroup(m);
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
        if (ex.is_warmup) {
          const warmupWork = ex.sets === 1 ? 90 : ex.sets * 40;
          const warmupRest = Math.max(0, ex.sets - 1) * Math.min(ex.rest_seconds || 30, 30);
          totalSeconds += warmupWork + warmupRest;
          if (j < day.exercises.length - 1) {
            totalSeconds += 30;
          }
          continue;
        }

        const workTime = ex.sets * this.WORK_TIME_PER_SET;
        const restTime = Math.max(0, ex.sets - 1) * ex.rest_seconds;
        totalSeconds += workTime + restTime;

        if (j < day.exercises.length - 1) {
          totalSeconds += this.getInterExerciseRest(ex, day.exercises[j + 1]);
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
        const cat = ex.exercise?.category;
        if (ex.is_warmup || cat === 'warmup' || cat === 'stretching' || cat === 'cardio') continue;
        const diff = ex.exercise.difficulty ?? 'intermediate';
        totalLevel += LEVEL_VALUES[diff as DifficultyType] ?? 2;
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
    const goalBias = settings.difficulty === 'beginner' ? 0.7 : settings.difficulty === 'advanced' ? 1.15 : 1;
    const score = (avgLevel * 2.2 + compoundRatio * 2.5 + density * 3.5) * goalBias;
    return Math.round(Math.min(10, Math.max(1, score)) * 10) / 10;
  }

  private calculateCompoundRatio(days: GeneratedProgramDay[]): number {
    let total = 0;
    let compound = 0;

    for (const day of days) {
      for (const ex of day.exercises) {
        const cat = ex.exercise?.category;
        if (ex.is_warmup || cat === 'warmup' || cat === 'stretching' || cat === 'cardio') continue;
        total++;
        if (ex.exercise.mechanic === 'compound') compound++;
      }
    }

    return total > 0 ? Math.round((compound / total) * 100) / 100 : 0;
  }
}