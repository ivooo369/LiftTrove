import { Injectable } from '@angular/core';
import { GeneratedProgramDay, GeneratedProgramExercise, GeneratorSettings, GoalType, GOAL_1RM_PERCENTAGES } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class OneRMCalculator {
  applyPercentages(
    days: GeneratedProgramDay[],
    oneRepMax: Record<string, string | number>,
    goal: GoalType,
    unit: 'kg' | 'lbs' = 'kg'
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

        const displayWeight = Math.round(oneRM * percentage);
        const weightKg = unit === 'lbs' ? Math.round(displayWeight * 0.45359237) : displayWeight;
        const weightPercentage = Math.round(percentage * 100);

        return {
          ...ex,
          ...(weightKg > 0 ? { weight_kg: weightKg } : {}),
          weight_percentage: weightPercentage,
          notes: `${ex.notes ? ex.notes + '; ' : ''}${weightPercentage}% 1RM (${displayWeight}${unit})`,
        };
      }),
    }));
  }

  private build1RMMap(oneRepMax: Record<string, string | number>): Record<string, number> {
    const map: Record<string, number> = {};
    for (const [key, value] of Object.entries(oneRepMax)) {
      // pull_up captures max reps, not external load in kg/lbs
      if (key === 'pull_up') continue;
      const num = Number(value);
      if (!isNaN(num) && num > 0) {
        map[key] = num;
      }
    }
    return map;
  }

  private find1RMForExercise(exercise: any, oneRMMap: Record<string, number>): number | null {
    // Only apply 1RM load percentages to compound multi-joint movements
    if (exercise.mechanic === 'isolation') {
      return null;
    }

    const name = (exercise?.name_en || '').toLowerCase();

    // Check direct key match first (e.g., "bench press" matches "bench_press")
    for (const [key, value] of Object.entries(oneRMMap)) {
      const keyName = key.replace(/_/g, ' ');
      if (name === keyName || name.startsWith(keyName + ' ') || name.endsWith(' ' + keyName)) {
        return value;
      }
    }

    // Specific compound barbell / dumbbell variations
    if (oneRMMap['bench_press']) {
      if (name.includes('barbell bench press') || name === 'bench press' || name.includes('flat bench press')) {
        return oneRMMap['bench_press'];
      }
      if (name.includes('incline bench press') || name.includes('close-grip bench press')) {
        return Math.round(oneRMMap['bench_press'] * 0.85);
      }
    }

    if (oneRMMap['squat']) {
      if (name.includes('back squat') || name.includes('barbell squat') || name === 'squat') {
        return oneRMMap['squat'];
      }
      if (name.includes('front squat')) {
        return Math.round(oneRMMap['squat'] * 0.80);
      }
    }

    if (oneRMMap['deadlift']) {
      if (name.includes('barbell deadlift') || name === 'deadlift' || name.includes('sumo deadlift')) {
        return oneRMMap['deadlift'];
      }
      if (name.includes('romanian deadlift') || name.includes('rdl')) {
        return Math.round(oneRMMap['deadlift'] * 0.70);
      }
    }

    if (oneRMMap['overhead_press']) {
      if (name.includes('overhead press') || name.includes('military press') || name.includes('standing barbell press')) {
        return oneRMMap['overhead_press'];
      }
      if (name.includes('seated dumbbell press') || name.includes('dumbbell shoulder press')) {
        return Math.round(oneRMMap['overhead_press'] * 0.80);
      }
    }

    if (oneRMMap['barbell_row']) {
      if (name.includes('barbell row') || name.includes('bent over row') || name.includes('bent-over row') || name.includes('pendlay row')) {
        return oneRMMap['barbell_row'];
      }
    }

    return null;
  }
}