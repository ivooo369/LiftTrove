import { Injectable } from '@angular/core';
import {
  ProgressionStrategy,
  GeneratedProgram,
  ProgressionWeek,
  GeneratorSettings,
  PhaseType,
  ProgressionModel,
  VolumeRampRate,
} from '../models/generator.types';
import { LinearProgression } from './linear-progression';
import { PhasePlannerService } from '../phase/phase-planner.service';

@Injectable({ providedIn: 'root' })
export class ProgressionFactory {
  constructor(
    private linearProgression: LinearProgression,
    private phasePlanner: PhasePlannerService
  ) {}

  getStrategy(type: string): ProgressionStrategy {
    return this.linearProgression;
  }

  async applyProgression(
    settings: GeneratorSettings,
    prevPrograms: GeneratedProgram[],
    currentProgram: GeneratedProgram
  ): Promise<GeneratedProgram> {
    void prevPrograms;
    const duration = settings.duration_weeks ?? 1;
    if (duration <= 1) {
      return currentProgram;
    }

    const plan = this.buildMultiWeekPlan(settings, duration);
    const updatedSettings: GeneratorSettings = {
      ...(currentProgram.generator_settings ?? settings),
      duration_weeks: duration,
      progression_plan: plan,
    };

    return {
      ...currentProgram,
      generator_settings: updatedSettings,
      progression_plan: plan,
    };
  }

  buildMultiWeekPlan(settings: GeneratorSettings, durationWeeks: number): ProgressionWeek[] {
    const progModel: ProgressionModel = settings.progression_model ?? this.defaultProgressionForGoal(settings);
    const ramp: VolumeRampRate = settings.volume_ramp ?? 'standard';
    const goal = settings.goal_category?.[0] ?? 'hypertrophy';
    const has1Rm = Boolean(settings.one_rep_max && Object.values(settings.one_rep_max).some((v) => Number(v) > 0));
    const plan: ProgressionWeek[] = [];

    let workingWeekInBlock = 0;

    for (let weekIdx = 0; weekIdx < durationWeeks; weekIdx++) {
      const week = weekIdx + 1;
      const block = this.phasePlanner.getBlockNumber(weekIdx);
      const phase = this.phasePlanner.getPhaseForWeek(settings, weekIdx);

      if (phase === 'deload') {
        workingWeekInBlock = 0;
        const deloadLoad = -20;
        plan.push({
          week,
          block,
          phase,
          volume_multiplier: 0.6,
          intensity_multiplier: 0.8,
          target_rpe: 6.5,
          rep_adjustment: 'Keep 3-4 reps in reserve',
          load_change_pct: deloadLoad,
          weight_adjustments: this.buildWeightAdjustments(settings, deloadLoad, has1Rm),
          notes: 'Deload week: cut working sets by ~40% and drop load ~20% to clear fatigue and supercompensate.',
        });
        continue;
      }

      workingWeekInBlock++;
      const cyclePos = ((workingWeekInBlock - 1) % 4) + 1;
      const difficulty = settings.difficulty ?? 'intermediate';
      const volumeMult = this.computeWeekVolumeMultiplier(phase, cyclePos, ramp, goal, progModel);
      const targetRpe = this.computeWeekRpe(phase, cyclePos, progModel);
      const loadChangePct = this.computeLoadChangePct(
        weekIdx,
        block,
        cyclePos,
        phase,
        progModel,
        goal,
        difficulty
      );
      const intensityMult = Math.round((1 + loadChangePct / 100) * 100) / 100;
      const repAdjustment = this.computeRepGuidance(phase, progModel, goal, cyclePos);
      const notes = this.buildWeekNote(week, block, phase, progModel, volumeMult, targetRpe, loadChangePct);

      plan.push({
        week,
        block,
        phase,
        volume_multiplier: volumeMult,
        intensity_multiplier: intensityMult,
        target_rpe: targetRpe,
        rep_adjustment: repAdjustment,
        load_change_pct: loadChangePct,
        weight_adjustments: this.buildWeightAdjustments(settings, loadChangePct, has1Rm),
        notes,
      });
    }

    return plan;
  }

  private defaultProgressionForGoal(settings: GeneratorSettings): ProgressionModel {
    const goal = settings.goal_category?.[0] ?? 'hypertrophy';
    if (goal === 'strength' || goal === 'power') return 'linear_load';
    return 'double_progression';
  }

  private computeWeekVolumeMultiplier(
    phase: PhaseType,
    cyclePos: number,
    ramp: VolumeRampRate,
    goal: string,
    model: ProgressionModel
  ): number {
    // Strength/power or linear-load Peak tapers volume slightly so maximal intensity/RPE can peak safely
    const isStrengthPeak =
      phase === 'peak' && (goal === 'strength' || goal === 'power' || model === 'linear_load');
    if (isStrengthPeak) {
      if (cyclePos <= 1) return 0.95;
      if (cyclePos === 2) return 0.9;
      return 0.85;
    }

    const rampMap: Record<VolumeRampRate, [number, number, number]> = {
      conservative: [0.9, 1.0, 1.05],
      standard: [0.85, 1.0, 1.15],
      aggressive: [0.85, 1.05, 1.25],
    };
    const [w1, w2, w3] = rampMap[ramp];
    // Week 4 consolidation when deload is 'off' backs off slightly to avoid 10-week flat overreaching
    if (cyclePos >= 4) {
      return 0.9;
    }
    return cyclePos <= 1 ? w1 : cyclePos === 2 ? w2 : w3;
  }

  private computeWeekRpe(phase: PhaseType, cyclePos: number, model: ProgressionModel): number {
    if (phase === 'prep') return cyclePos <= 1 ? 7.0 : 7.5;
    if (phase === 'peak') return cyclePos >= 3 ? 9.0 : 8.5;
    if (cyclePos >= 4) return 7.5;
    if (model === 'rpe_ramp') {
      return Math.min(9.5, 7.5 + (cyclePos - 1) * 0.5);
    }
    return cyclePos <= 1 ? 7.5 : cyclePos === 2 ? 8.0 : 8.5;
  }

  private computeLoadChangePct(
    weekIdx: number,
    block: number,
    cyclePos: number,
    phase: PhaseType,
    model: ProgressionModel,
    goal: string,
    difficulty: string
  ): number {
    if (weekIdx === 0) return 0;
    const difficultyScale = difficulty === 'beginner' ? 1.15 : difficulty === 'advanced' ? 0.75 : 1.0;
    const step = (model === 'linear_load' || goal === 'strength' || goal === 'power') ? 2.0 : 1.5;
    const inBlockIdx = cyclePos >= 4 ? 1 : Math.min(2, cyclePos - 1);
    const blockCarry = (block - 1) * 2.5 * difficultyScale;
    const inBlock = inBlockIdx * step * difficultyScale;
    const phaseBonus = phase === 'peak' ? 2.0 * difficultyScale : 0;
    const total = Math.min(16, blockCarry + inBlock + phaseBonus);
    return Math.round(total * 10) / 10;
  }

  private computeRepGuidance(
    phase: PhaseType,
    model: ProgressionModel,
    goal: string,
    workingWeekInBlock: number
  ): string {
    if (model === 'double_progression') {
      return workingWeekInBlock === 1
        ? 'Aim for bottom-mid of rep range cleanly'
        : 'Add +1-2 reps/set; once at top of range, increase weight';
    }
    if (model === 'rpe_ramp') {
      return `Target RPE ${this.computeWeekRpe(phase, workingWeekInBlock, model)}`;
    }
    if (phase === 'peak' && (goal === 'strength' || goal === 'power')) {
      return 'Tighten to lower end of rep range with heavier load';
    }
    return 'Maintain target reps while adding small load increments';
  }

  private buildWeightAdjustments(
    settings: GeneratorSettings,
    pctDelta: number,
    has1Rm: boolean
  ): Record<string, number> {
    if (pctDelta === 0) return {};
    const keys = has1Rm && settings.one_rep_max
      ? Object.entries(settings.one_rep_max)
          .filter(([, v]) => Number(v) > 0)
          .map(([k]) => k)
      : ['Compounds', 'Accessories'];

    const out: Record<string, number> = {};
    for (const k of keys.slice(0, 4)) {
      const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      out[label] = pctDelta;
    }
    return out;
  }

  private buildWeekNote(
    week: number,
    block: number,
    phase: PhaseType,
    model: ProgressionModel,
    volumeMult: number,
    rpe: number,
    loadPct: number
  ): string {
    const phaseTitle =
      phase === 'prep' ? 'Technique & Base' : phase === 'build' ? 'Volume Accumulation' : 'Intensification / Peak';
    const methodNote =
      model === 'double_progression'
        ? 'Double progression (+reps first, then +weight)'
        : model === 'linear_load'
          ? `Linear load (${loadPct >= 0 ? '+' : ''}${loadPct}% target intensity)`
          : `RPE ramp (target RPE ${rpe})`;
    return `Block ${block} (${phaseTitle}): ${Math.round(volumeMult * 100)}% working sets, RPE ${rpe}. ${methodNote}.`;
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