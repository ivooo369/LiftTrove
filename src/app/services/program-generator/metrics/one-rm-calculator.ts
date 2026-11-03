import { Injectable } from '@angular/core';
import { GeneratedProgramDay, GeneratedProgramExercise, GeneratorSettings, GoalType, GOAL_1RM_PERCENTAGES } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class OneRMCalculator {
  applyPercentages(
    days: GeneratedProgramDay[],
    oneRepMax: Record<string, string | number>,
    goal: GoalType
  ): GeneratedProgramDay[] {
    if (!oneRepMax || Object.keys(oneRepMax).length === 0) {
      return days;
    }

    const config = GOAL_1RM_PERCENTAGES[goal] ?? GOAL_1RM_PERCENTAGES.hypertrophy;
    const percentage = config.percentage;

    const exercise1RMMap = this.build1RMMap(oneRepMax);

    return days.map((day) => ({
      ...day,
      exercises: day.exercises.map((ex) => {
        const oneRM = this.find1RMForExercise(ex.exercise, exercise1RMMap);
        if (!oneRM) return ex;

        const weight = Math.round(oneRM * percentage);
        const weightPercentage = Math.round(percentage * 100);

        return {
          ...ex,
          ...(weight !== undefined ? { weight_kg: weight } : {}),
          weight_percentage: weightPercentage,
          notes: `${ex.notes ? ex.notes + '; ' : ''}${weightPercentage}% 1RM (${weight}kg)`,
        };
      }),
    }));
  }

  private build1RMMap(oneRepMax: Record<string, string | number>): Record<string, number> {
    const map: Record<string, number> = {};
    for (const [key, value] of Object.entries(oneRepMax)) {
      const num = Number(value);
      if (!isNaN(num) && num > 0) {
        map[key] = num;
      }
    }
    return map;
  }

  private find1RMForExercise(exercise: any, oneRMMap: Record<string, number>): number | null {
    const name = exercise.name.toLowerCase();

    // Check direct key match first (e.g., "bench press" matches "bench_press")
    for (const [key, value] of Object.entries(oneRMMap)) {
      const keyName = key.replace(/_/g, ' ');
      if (name.includes(keyName)) {
        return value;
      }
    }

    // Check common exercise name patterns
    const patterns: Record<string, string[]> = {
      bench_press: ['bench press', 'bench'],
      squat: ['squat'],
      deadlift: ['deadlift', 'dead lift', 'romanian deadlift', 'rdl'],
      overhead_press: ['overhead press', 'military press', 'shoulder press', 'ohp'],
      barbell_row: ['barbell row', 'bent over row', 'row', 'pendlay row'],
      pull_up: ['pull up', 'chin up', 'pull-up', 'chin-up'],
    };

    for (const [key, aliases] of Object.entries(patterns)) {
      if (oneRMMap[key] && aliases.some((alias) => name.includes(alias))) {
        return oneRMMap[key];
      }
    }

    // Fallback to muscle-based estimation (90% of main lift 1RM)
    if (exercise.target_muscles && Array.isArray(exercise.target_muscles)) {
      const lowerMuscles = exercise.target_muscles.map((m: string) => m.toLowerCase());
      if (lowerMuscles.includes('chest') && oneRMMap['bench_press']) {
        return oneRMMap['bench_press'] * 0.9;
      }
      if (lowerMuscles.includes('shoulders') && oneRMMap['overhead_press']) {
        return oneRMMap['overhead_press'] * 0.9;
      }
      if (lowerMuscles.includes('back') && oneRMMap['barbell_row']) {
        return oneRMMap['barbell_row'] * 0.9;
      }
      if ((lowerMuscles.includes('quads') || lowerMuscles.includes('quadriceps') || lowerMuscles.includes('legs')) && oneRMMap['squat']) {
        return oneRMMap['squat'] * 0.9;
      }
      if (lowerMuscles.includes('hamstrings') && oneRMMap['deadlift']) {
        return oneRMMap['deadlift'] * 0.9;
      }
    }

    return null;
  }
}