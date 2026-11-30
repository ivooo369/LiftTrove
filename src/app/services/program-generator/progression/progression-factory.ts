import { Injectable } from '@angular/core';
import { ProgressionStrategy, GeneratedProgram, ProgressionWeek } from '../models/generator.types';
import { LinearProgression } from './linear-progression';

@Injectable({ providedIn: 'root' })
export class ProgressionFactory {
  constructor(private linearProgression: LinearProgression) {}

  getStrategy(type: string): ProgressionStrategy {
    return this.linearProgression;
  }

  async applyProgression(
    settings: any,
    prevPrograms: GeneratedProgram[],
    currentProgram: GeneratedProgram
  ): Promise<GeneratedProgram> {
    return currentProgram;
  }

  private insertDeloadWeeks(basePlan: ProgressionWeek[], deloadFrequency: any): ProgressionWeek[] {
    if (!deloadFrequency || deloadFrequency === 'off') {
      return basePlan;
    }

    const frequency = Number(deloadFrequency);
    if (isNaN(frequency) || frequency < 3) {
      return basePlan;
    }

    const plan: ProgressionWeek[] = [];
    let baseWeekIndex = 0;
    for (let week = 1; week <= 12; week++) {
      if (week % frequency === 0) {
        plan.push({
          week,
          phase: 'deload',
          notes: 'Deload week - reduce weight by 20%, volume by 40%',
          weight_adjustments: {},
        });
      } else {
        const baseWeek = basePlan[baseWeekIndex] || basePlan[basePlan.length - 1];
        plan.push({ ...baseWeek, week });
        baseWeekIndex++;
      }
    }

    return plan;
  }

  private findMatchingWeight(exercise: any, weights: Record<string, number>): number | null {
    const name = (exercise?.name_en || '').toLowerCase();

    // Check direct key match first
    for (const [key, value] of Object.entries(weights)) {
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
      if (weights[key] && aliases.some((alias) => name.includes(alias))) {
        return weights[key];
      }
    }

    // Fallback to muscle-based estimation
    if (exercise.primary_muscles && Array.isArray(exercise.primary_muscles)) {
      const lowerMuscles = exercise.primary_muscles.map((m: string) => m.toLowerCase());
      if ((lowerMuscles.some((m: string) => m.includes('pectoralis') || m.includes('chest')) || exercise.body_part === 'chest') && weights['bench_press']) {
        return weights['bench_press'] * 0.9;
      }
      if ((lowerMuscles.some((m: string) => m.includes('deltoid') || m.includes('shoulder')) || exercise.body_part === 'shoulders') && weights['overhead_press']) {
        return weights['overhead_press'] * 0.9;
      }
      if ((lowerMuscles.some((m: string) => m.includes('latissimus') || m.includes('trapezius') || m.includes('rhomboid') || m.includes('back')) || exercise.body_part === 'back') && weights['barbell_row']) {
        return weights['barbell_row'] * 0.9;
      }
      if ((lowerMuscles.some((m: string) => m.includes('quadriceps') || m.includes('quad')) || exercise.body_part === 'upper_legs') && weights['squat']) {
        return weights['squat'] * 0.9;
      }
      if (lowerMuscles.some((m: string) => m.includes('hamstring') || m.includes('glute')) && weights['deadlift']) {
        return weights['deadlift'] * 0.9;
      }
    }

    return null;
  }
}