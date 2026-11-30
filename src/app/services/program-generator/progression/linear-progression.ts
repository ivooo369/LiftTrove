import { Injectable } from '@angular/core';
import { ProgressionStrategy, ProgressionWeek, GeneratedProgram } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class LinearProgression implements ProgressionStrategy {
  calculateStartingWeights(
    prevPrograms: GeneratedProgram[],
    currentProgram: GeneratedProgram
  ): Record<string, number> {
    return {};
  }

  getProgressionPlan(weeks: number, phase: string): ProgressionWeek[] {
    const plan: ProgressionWeek[] = [];
    const isDeload = phase === 'deload';

    for (let week = 1; week <= weeks; week++) {
      if (isDeload && week === weeks) {
        plan.push({
          week,
          phase: 'deload' as any,
          notes: 'Deload week: reduce volume by 40-50% (fewer working sets), keep load at 85-90% to preserve neural adaptations while dissipating fatigue.',
          weight_adjustments: {},
        });
      } else {
        plan.push({
          week,
          phase: phase as any,
          notes: `Week ${week}: Progressively overload +1-2.5kg (or +1 rep in target bracket) on upper lifts, +2.5-5kg on lower lifts.`,
          weight_adjustments: {},
        });
      }
    }

    return plan;
  }

  private getExerciseKey(exercise: any): string {
    const name = (exercise?.name_en ?? '').toLowerCase();

    // Map to base movement patterns
    const patterns: Record<string, string[]> = {
      bench_press: ['bench press', 'bench'],
      squat: ['squat'],
      deadlift: ['deadlift', 'dead lift', 'romanian deadlift', 'rdl'],
      overhead_press: ['overhead press', 'military press', 'shoulder press', 'ohp'],
      barbell_row: ['barbell row', 'bent over row', 'row', 'pendlay row'],
      pull_up: ['pull up', 'chin up', 'pull-up', 'chin-up'],
    };

    for (const [key, aliases] of Object.entries(patterns)) {
      if (aliases.some((alias) => name.includes(alias))) {
        return key;
      }
    }

    // Fallback: use first word + muscle group
    return name.replace(/\s+/g, '_');
  }

  private estimateWeight(ex: any): number {
    return 0;
  }
}