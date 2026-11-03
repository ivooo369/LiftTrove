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
  getSplitVariant,
  getPrimaryVariant,
} from './program-generator/models/generator.types';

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
    private progressionFactory: ProgressionFactory
  ) {}

  async generate(settings: GeneratorSettings, userId: string): Promise<GeneratedProgram> {
    console.log('[Generator] Starting generation with settings:', settings);
    const normalizedSettings = this.normalizeSettings(settings);
    console.log('[Generator] Normalized settings:', normalizedSettings);

    console.log('[Generator] Building exercise pool...');
    const pool = await this.exercisePoolService.buildPool(normalizedSettings, userId);
    console.log('[Generator] Pool built, size:', pool.size);

    console.log('[Generator] Fetching templates...');
    const variant = getSplitVariant(normalizedSettings.split_type, normalizedSettings.split_variant) ?? getPrimaryVariant(normalizedSettings.split_type);
    const templates = await this.dayTemplatesService.getTemplates(
      normalizedSettings.split_type,
      normalizedSettings.goal_category[0] as GoalType,
      normalizedSettings.difficulty as DifficultyType,
      normalizedSettings.split_variant,
      normalizedSettings.volume_level ?? 'medium'
    );
    console.log('[Generator] Templates fetched:', templates.length);

    console.log('[Generator] Filling slots...');
    let days = await this.exerciseSelector.fillSlots(
      this.convertTemplatesToDays(templates),
      pool,
      normalizedSettings,
      0
    );
    console.log('[Generator] Slots filled, days:', days.length);

    days = this.volumeBalancer.balanceVolume(days, normalizedSettings, pool, 0);

    if (normalizedSettings.one_rep_max && Object.keys(normalizedSettings.one_rep_max).length > 0) {
      days = this.oneRMCalculator.applyPercentages(
        days,
        normalizedSettings.one_rep_max,
        normalizedSettings.goal_category[0] as GoalType
      );
    }

    // Map days to selected training days
    days = this.mapDaysToSelectedDays(days, normalizedSettings.selected_days, variant.daysPerWeek);

    const metrics = this.metricsCalculator.compute(days, normalizedSettings);

    try {
      const allExerciseIds = days.reduce((acc, d) => acc.concat(d.exercises.map((ex) => ex.exercise.id)), [] as string[]);
      await this.recencyTracker.updateRecency(userId, allExerciseIds);
    } catch (e) {
      console.warn('Failed to update generator recency:', e);
    }

    const program: GeneratedProgram = {
      title: this.generateTitle(normalizedSettings),
      description: this.generateDescription(normalizedSettings),
      days,
      metrics,
      generator_settings: normalizedSettings,
    };

    const previousPrograms = await this.getPreviousPrograms(userId);
    const finalProgram = await this.progressionFactory.applyProgression(
      normalizedSettings,
      previousPrograms,
      program
    );

    console.log('[Generator] Generation complete:', finalProgram);
    return finalProgram;
  }

  async regenerate(settings: GeneratorSettings, userId: string, excludeIds: string[]): Promise<GeneratedProgram> {
    const normalizedSettings = this.normalizeSettings(settings);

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
      0
    );

    days = this.volumeBalancer.balanceVolume(days, normalizedSettings, pool, 0);

    if (normalizedSettings.one_rep_max && Object.keys(normalizedSettings.one_rep_max).length > 0) {
      days = this.oneRMCalculator.applyPercentages(
        days,
        normalizedSettings.one_rep_max,
        normalizedSettings.goal_category[0] as GoalType
      );
    }

    const metrics = this.metricsCalculator.compute(days, normalizedSettings);

    try {
      const allExerciseIds = days.reduce((acc, d) => acc.concat(d.exercises.map((ex) => ex.exercise.id)), [] as string[]);
      await this.recencyTracker.updateRecency(userId, allExerciseIds);
    } catch (e) {
      console.warn('Failed to update generator recency:', e);
    }

    const program: GeneratedProgram = {
      title: this.generateTitle(normalizedSettings),
      description: this.generateDescription(normalizedSettings),
      days,
      metrics,
      generator_settings: normalizedSettings,
    };

    const previousPrograms = await this.getPreviousPrograms(userId);
    const finalProgram = await this.progressionFactory.applyProgression(
      normalizedSettings,
      previousPrograms,
      program
    );

    return finalProgram;
  }

  private normalizeSettings(settings: GeneratorSettings): GeneratorSettings {
    const variant = getSplitVariant(settings.split_type, settings.split_variant) ?? getPrimaryVariant(settings.split_type);
    const daysPerWeek = variant?.daysPerWeek ?? 4;

    return {
      split_type: settings.split_type ?? 'ppl',
      split_variant: settings.split_variant ?? 'ppl-6',
      selected_days: settings.selected_days ?? [],
      phases: settings.phases ?? 'single',
      session_time_minutes: settings.session_time_minutes ?? 60,
      one_rep_max: settings.one_rep_max,
      equipment: settings.equipment?.length ? settings.equipment : ['bodyweight'],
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
    return `${this.capitalize(goal)} ${this.capitalize(split)} (${this.capitalize(difficulty)})`;
  }

  private generateDescription(settings: GeneratorSettings): string {
    const goal = settings.goal_category[0] ?? 'hypertrophy';
    const split = settings.split_type ?? 'ppl';
    const days = this.getDaysPerWeek(settings);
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

  private async shouldSuggestDeload(userId: string, settings: GeneratorSettings): Promise<boolean> {
    return false;
  }
}
