import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { ExerciseService } from './exercise.service';

import {
  GeneratorSettings,
  GeneratedProgram,
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratedProgramMetrics,
  DayTemplateGroup,
  TemplateSlot,
  MovementCategory,
  GoalType,
  DifficultyType,
  SplitVariant,
  MesocycleBlock,
  getSplitVariant,
  getPrimaryVariant,
} from './program-generator/models/generator.types';
import { PhasePlannerService } from './program-generator/phase/phase-planner.service';

export {
  GeneratorSettings,
  GeneratedProgram,
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratedProgramMetrics,
};
import { DayTemplatesService } from './program-generator/templates/day-templates.service';
import { ExercisePoolService } from './program-generator/selection/exercise-pool.service';
import { ExerciseSelector } from './program-generator/selection/exercise-selector';
import { WarmupGeneratorService } from './program-generator/selection/warmup-generator.service';
import { VolumeBalancer } from './program-generator/volume/volume-balancer';
import { OneRMCalculator } from './program-generator/metrics/one-rm-calculator';
import { MetricsCalculator } from './program-generator/metrics/metrics-calculator';
import { RecencyTracker } from './program-generator/recency/recency-tracker';
import { ProgressionFactory } from './program-generator/progression/progression-factory';
import { LinearProgression } from './program-generator/progression/linear-progression';

export { ProgressionFactory, LinearProgression };

@Injectable({ providedIn: 'root' })
export class ProgramGeneratorService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
    private exerciseService: ExerciseService,
    private dayTemplatesService: DayTemplatesService,
    private exercisePoolService: ExercisePoolService,
    private exerciseSelector: ExerciseSelector,
    private volumeBalancer: VolumeBalancer,
    private oneRMCalculator: OneRMCalculator,
    private metricsCalculator: MetricsCalculator,
    private recencyTracker: RecencyTracker,
    private progressionFactory: ProgressionFactory,
    private warmupGenerator: WarmupGeneratorService,
    private phasePlanner: PhasePlannerService
  ) {}

  async generate(settings: GeneratorSettings, userId: string): Promise<GeneratedProgram> {
    return this.buildProgram(settings, userId, []);
  }

  async regenerate(settings: GeneratorSettings, userId: string, excludeIds: string[]): Promise<GeneratedProgram> {
    return this.buildProgram(settings, userId, excludeIds);
  }

  private async buildProgram(
    settings: GeneratorSettings,
    userId: string,
    excludeIds: string[]
  ): Promise<GeneratedProgram> {
    const normalizedSettings = this.normalizeSettings(settings);
    const variant =
      getSplitVariant(normalizedSettings.split_type, normalizedSettings.split_variant) ??
      getPrimaryVariant(normalizedSettings.split_type);

    const { days, pool } = await this.generateCycleDays(normalizedSettings, userId, excludeIds, variant.daysPerWeek, 0);
    const metrics = this.metricsCalculator.compute(days, normalizedSettings);

    try {
      const allExerciseIds = days.reduce(
        (acc, d) => acc.concat(d.exercises.filter((ex) => !ex.is_warmup).map((ex) => ex.exercise.id)),
        [] as string[]
      );
      await this.recencyTracker.updateRecency(userId, allExerciseIds);
    } catch (e) {
      console.warn('Failed to update generator recency:', e);
    }

    let mesocycleBlocks: MesocycleBlock[] | undefined;
    const durationWeeks = normalizedSettings.duration_weeks ?? 1;
    if (durationWeeks >= 8 && normalizedSettings.rotate_accessories_per_block) {
      mesocycleBlocks = await this.buildMesocycleBlocks(normalizedSettings, userId, excludeIds, variant.daysPerWeek, days);
      normalizedSettings.mesocycle_blocks = mesocycleBlocks;
    }

    const program: GeneratedProgram = {
      title: this.generateTitle(normalizedSettings),
      description: this.generateDescription(normalizedSettings),
      days,
      metrics,
      generator_settings: normalizedSettings,
      mesocycle_blocks: mesocycleBlocks,
    };

    const previousPrograms = await this.getPreviousPrograms(userId);
    return this.progressionFactory.applyProgression(
      normalizedSettings,
      previousPrograms,
      program
    );
  }

  private async generateCycleDays(
    normalizedSettings: GeneratorSettings,
    userId: string,
    excludeIds: string[],
    daysPerWeek: number,
    weekIndex: number
  ): Promise<{ days: GeneratedProgramDay[]; pool: Map<MovementCategory, any[]> }> {
    const pool = await this.exercisePoolService.buildPool(normalizedSettings, userId, excludeIds);
    const templates = await this.dayTemplatesService.getTemplates(
      normalizedSettings.split_type,
      normalizedSettings.goal_category[0] as GoalType,
      normalizedSettings.difficulty as DifficultyType,
      normalizedSettings.split_variant,
      normalizedSettings.volume_level ?? 'medium'
    );

    let days = await this.exerciseSelector.fillSlots(
      this.convertTemplatesToDays(templates),
      pool,
      normalizedSettings,
      weekIndex
    );

    days = this.volumeBalancer.balanceVolume(days, normalizedSettings, pool, weekIndex);

    if (normalizedSettings.one_rep_max && Object.keys(normalizedSettings.one_rep_max).length > 0) {
      const preferredUnit: 'kg' | 'lbs' =
        this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg';
      days = this.oneRMCalculator.applyPercentages(
        days,
        normalizedSettings.one_rep_max,
        normalizedSettings.goal_category[0] as GoalType,
        preferredUnit
      );
    }

    days = this.mapDaysToSelectedDays(days, normalizedSettings.selected_days, daysPerWeek);
    days = await this.prependWarmupsIfEnabled(days, normalizedSettings);
    return { days, pool };
  }

  private async buildMesocycleBlocks(
    normalizedSettings: GeneratorSettings,
    userId: string,
    baseExcludeIds: string[],
    daysPerWeek: number,
    block1Days: GeneratedProgramDay[]
  ): Promise<MesocycleBlock[]> {
    const duration = normalizedSettings.duration_weeks ?? 8;
    const blockCount = Math.ceil(duration / 4);
    const blocks: MesocycleBlock[] = [
      {
        block: 1,
        label: this.phasePlanner.getBlockLabel(1, this.phasePlanner.getPhaseForWeek(normalizedSettings, 0)),
        phase: this.phasePlanner.getPhaseForWeek(normalizedSettings, 0),
        week_start: 1,
        week_end: Math.min(4, duration),
        days: block1Days,
      },
    ];

    // Rotate non-primary isolation/accessory lifts in subsequent 4-week blocks while keeping core compound pillars
    let rotatingExcludes = [...baseExcludeIds];
    let prevBlockDays = block1Days;
    for (let b = 2; b <= blockCount; b++) {
      const weekStart = (b - 1) * 4 + 1;
      const weekEnd = Math.min(b * 4, duration);
      const blockPhase = this.phasePlanner.getPhaseForWeek(normalizedSettings, weekStart - 1);

      const prevAccessories = prevBlockDays.reduce<string[]>((acc, d) => {
        for (const ex of d.exercises) {
          if (!ex.is_warmup && ex.exercise.mechanic === 'isolation') {
            acc.push(ex.exercise.id);
          }
        }
        return acc;
      }, []);
      rotatingExcludes = Array.from(new Set([...baseExcludeIds, ...prevAccessories]));

      const { days: nextDays } = await this.generateCycleDays(
        normalizedSettings,
        userId,
        rotatingExcludes,
        daysPerWeek,
        weekStart - 1
      );
      blocks.push({
        block: b,
        label: this.phasePlanner.getBlockLabel(b, blockPhase),
        phase: blockPhase,
        week_start: weekStart,
        week_end: weekEnd,
        days: nextDays,
      });
      prevBlockDays = nextDays;
    }

    return blocks;
  }

  private normalizeSettings(settings: GeneratorSettings): GeneratorSettings {
    const normalizedEquipment = (settings.equipment?.length ? settings.equipment : ['bodyweight'])
      .map((e) => e.trim().toLowerCase().replace(/[\s-]+/g, '_'))
      .filter(Boolean);

    return {
      split_type: settings.split_type ?? 'ppl',
      split_variant: settings.split_variant ?? 'ppl-6',
      selected_days: settings.selected_days ?? [],
      phases: settings.phases ?? 'single',
      duration_weeks: settings.duration_weeks ?? 1,
      periodization_model: settings.periodization_model ?? 'linear',
      progression_model: settings.progression_model ?? 'double_progression',
      deload_cadence: settings.deload_cadence ?? 'every_4',
      volume_ramp: settings.volume_ramp ?? 'standard',
      rotate_accessories_per_block: settings.rotate_accessories_per_block ?? false,
      session_time_minutes: settings.session_time_minutes ?? 60,
      one_rep_max: settings.one_rep_max,
      equipment: normalizedEquipment.length > 0 ? Array.from(new Set(normalizedEquipment)) : ['bodyweight'],
      focus_muscles: settings.focus_muscles ?? [],
      volume_level: settings.volume_level ?? 'medium',
      volume_targets: settings.volume_targets,
      exercise_type: settings.exercise_type ?? 'all',
      push_pull_balance: settings.push_pull_balance ?? 'balanced',
      supersets: settings.supersets ?? false,
      amrap_final: settings.amrap_final ?? false,
      rpe_targets: settings.rpe_targets ?? false,
      swap_exercises: settings.swap_exercises ?? false,
      tempo: settings.tempo ?? false,
      include_warmup: settings.include_warmup ?? false,
      excluded_movements: settings.excluded_movements ?? [],
      difficulty: settings.difficulty ?? 'intermediate',
      goal_category: settings.goal_category?.length ? settings.goal_category : ['hypertrophy'],
    };
  }

  private getDaysPerWeek(settings: GeneratorSettings): number {
    const variant = getSplitVariant(settings.split_type, settings.split_variant) ?? getPrimaryVariant(settings.split_type);
    return variant?.daysPerWeek ?? 4;
  }

  private convertTemplatesToDays(templates: DayTemplateGroup[]): GeneratedProgramDay[] {
    return templates.map((t) => ({
      day_name: t.day_name,
      exercises: [],
      slots: t.slots,
    }));
  }

  private async getPreviousPrograms(userId: string): Promise<GeneratedProgram[]> {
    return [];
  }

  private convertDbProgramToGenerated(dbProgram: any): GeneratedProgram {
    return {
      title: dbProgram.title,
      description: dbProgram.description ?? '',
      days: dbProgram.days.map((day: any) => ({
        day_name: day.day_name,
        exercises: day.exercises.map((ex: any) => ({
          exercise: ex.exercise,
          sets: ex.sets,
          reps: ex.reps,
          rest_seconds: ex.rest_seconds,
          notes: ex.notes ?? '',
        })),
      })),
      metrics: {} as GeneratedProgramMetrics,
      generator_settings: dbProgram.generator_settings,
    };
  }

  private generateTitle(settings: GeneratorSettings): string {
    const goal = settings.goal_category[0] ?? 'hypertrophy';
    const split = settings.split_type ?? 'ppl';
    const difficulty = settings.difficulty ?? 'intermediate';
    const duration = settings.duration_weeks ?? 1;
    const durationPrefix = duration > 1 ? `${duration}-Week ` : '';
    return `${durationPrefix}${this.capitalize(goal)} ${this.capitalize(split)} (${this.capitalize(difficulty)})`;
  }

  private generateDescription(settings: GeneratorSettings): string {
    const goal = settings.goal_category[0] ?? 'hypertrophy';
    const split = settings.split_type ?? 'ppl';
    const days = this.getDaysPerWeek(settings);
    const duration = settings.duration_weeks ?? 1;
    if (duration > 1) {
      const model = settings.periodization_model ?? 'linear';
      return `A ${duration}-week ${model}-periodized ${days}-day ${split} program for ${goal}, ${settings.difficulty} level.`;
    }
    return `A ${days}-day ${split} program for ${goal}, ${settings.difficulty} level.`;
  }

  private capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1).replace(/-/g, ' ');
  }

  private mapDaysToSelectedDays(days: GeneratedProgramDay[], selectedDays: string[], daysPerWeek: number): GeneratedProgramDay[] {
    // Slice to match days_per_week (template may have more days than needed)
    const slicedDays = days.slice(0, daysPerWeek);
    
    if (!selectedDays || selectedDays.length === 0) {
      return slicedDays;
    }

    return slicedDays.map((day, index) => {
      const dayIndex = index % selectedDays.length;
      const selectedDay = selectedDays[dayIndex];
      return {
        ...day,
        day_name: `${selectedDay}: ${day.day_name}`,
      };
    });
  }

  private async prependWarmupsIfEnabled(
    days: GeneratedProgramDay[],
    settings: GeneratorSettings
  ): Promise<GeneratedProgramDay[]> {
    if (!settings.include_warmup) {
      return days;
    }

    const weekWorkingIds = days.reduce(
      (acc, d) => acc.concat(d.exercises.filter((ex) => !ex.is_warmup).map((ex) => ex.exercise.id)),
      [] as string[]
    );

    return Promise.all(
      days.map(async (day) => {
        const upcoming = day.exercises.filter((ex) => !ex.is_warmup).map((ex) => ex.exercise);
        const warmups = await this.warmupGenerator.generateWarmupForDay(upcoming, {
          equipment: settings.equipment,
          excludedMovements: settings.excluded_movements,
          excludeIds: weekWorkingIds,
        });
        if (warmups.length === 0) return day;
        return {
          ...day,
          exercises: [...warmups, ...day.exercises],
        };
      })
    );
  }

  private async shouldSuggestDeload(userId: string, settings: GeneratorSettings): Promise<boolean> {
    return false;
  }
}
