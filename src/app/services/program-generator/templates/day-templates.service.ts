import { Injectable } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import {
  DayTemplate,
  DayTemplateGroup,
  TemplateSlot,
  SplitType,
  GoalType,
  DifficultyType,
  MovementCategory,
  SplitConfig,
  SplitVariant,
  getSplitConfig,
  getSplitVariant,
  getPrimaryVariant,
  TemplatePattern,
  VolumeLevel,
} from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class DayTemplatesService {
  constructor(private supabaseService: SupabaseService) {}

  async getTemplates(
    split: SplitType,
    goal: GoalType,
    difficulty: DifficultyType,
    variantKey?: string,
    volumeLevel: VolumeLevel = 'medium'
  ): Promise<DayTemplateGroup[]> {
    const variant = variantKey ? getSplitVariant(split, variantKey) : getPrimaryVariant(split);
    const config = getSplitConfig(split);
    const targetDays = variant?.daysPerWeek ?? config.primaryDays;

    const supabase = this.supabaseService.supabase;

    // Add timeout to prevent infinite loading
    const timeoutPromise = new Promise<DayTemplateGroup[]>((_, reject) => {
      setTimeout(() => reject(new Error('Day templates query timed out')), 10000);
    });

    const queryPromise = supabase
      .from('day_templates')
      .select('*')
      .eq('split_type', split)
      .eq('goal', goal)
      .eq('difficulty', difficulty);

    let result;
    try {
      result = await Promise.race([queryPromise, timeoutPromise]);
    } catch (err) {
      console.error('[DayTemplates] Query timeout or error:', err);
      return this.getFallbackTemplates(split, goal, difficulty, targetDays, config.templatePattern, volumeLevel);
    }

    const { data, error } = result as any;

    if (error) {
      console.error('[DayTemplates] Error:', error);
      throw new Error(`Failed to load day templates: ${error.message}`);
    }

    const templates = (data as DayTemplate[]) ?? [];

    if (templates.length === 0) {
      return this.getFallbackTemplates(split, goal, difficulty, targetDays, config.templatePattern, volumeLevel);
    }

    const sortedTemplates = this.sortTemplatesBySplit(split, templates);
    const grouped = this.groupByDay(sortedTemplates);
    this.normalizeTemplateSlots(grouped, volumeLevel);
    return this.sliceDaysForVariant(grouped, targetDays, config.templatePattern);
  }

  private normalizeTemplateSlots(days: DayTemplateGroup[], volumeLevel: VolumeLevel = 'medium'): void {
    // 1. Ensure core/abs is present in at least 1-2 workout days (e.g. lower body or leg days)
    const hasCore = days.some((d) => d.slots.some((s) => s.category === 'core'));
    if (!hasCore && days.length > 0) {
      const legDays = days.filter((d) => {
        const lower = d.day_name.toLowerCase();
        return lower.includes('leg') || lower.includes('lower') || lower.includes('full body');
      });
      const attachDays = legDays.length > 0 ? legDays : [days[days.length - 1]];
      for (const host of attachDays) {
        if (!host.slots.some((s) => s.category === 'core')) {
          host.slots.push({
            category: 'core',
            count: 1,
            sets: 3,
            reps: '10-15',
            rest_seconds: 60,
          });
        }
      }
    }

    // 2. Balance slot counts per day so Pull/Leg days match Push days in realism
    for (const day of days) {
      const lowerName = day.day_name.toLowerCase();
      for (const slot of day.slots) {
        if (slot.category === 'push_triceps' && slot.count > 1) {
          slot.count = 1;
        }
        // Pull days need at least 2 back movements (vertical + horizontal/rear delt)
        if (lowerName.includes('pull') && slot.category === 'pull_back' && slot.count < 2) {
          slot.count = 2;
        }
      }

      // On medium/high volume pull days, add a 2nd biceps or rear-delt/back slot if total exercises < 4
      const totalSlots = day.slots.reduce((sum, s) => sum + s.count, 0);
      if (lowerName.includes('pull') && volumeLevel !== 'low' && totalSlots < 4) {
        const backSlot = day.slots.find((s) => s.category === 'pull_back');
        if (backSlot && backSlot.count < 3) {
          backSlot.count += 1;
        }
      }

      // On medium/high volume leg days, ensure at least 2 quad movements so Quads reach optimal volume without glute overload
      if ((lowerName.includes('leg') || lowerName.includes('lower')) && volumeLevel !== 'low') {
        const quadSlot = day.slots.find((s) => s.category === 'legs_quad');
        if (quadSlot && quadSlot.count < 2) {
          quadSlot.count = 2;
        }
      }
    }
  }

  private sliceDaysForVariant(
    days: DayTemplateGroup[],
    targetDays: number,
    pattern: TemplatePattern
  ): DayTemplateGroup[] {
    if (days.length === targetDays || days.length === 0) {
      return days;
    }

    if (days.length < targetDays) {
      const extended = days.map((d) => ({
        day_name: d.day_name,
        slots: d.slots.map((s) => ({ ...s })),
      }));
      for (let i = days.length; i < targetDays; i++) {
        const src = days[i % days.length];
        const repeatNum = Math.floor(i / days.length) + 1;
        extended.push({
          day_name: `${src.day_name} (${repeatNum})`,
          slots: src.slots.map((s) => ({ ...s })),
        });
      }
      return extended;
    }

    switch (pattern) {
      case 'fixed':
        // PHUL, Bro - take first N days in order
        return days.slice(0, targetDays);

      case 'cycling':
        // PPL, Arnold, Full Body - cycle through base pattern
        // For PPL: [Push, Pull, Legs, Push2, Pull2, Legs2] -> take first targetDays
        // For 3 days: Push, Pull, Legs
        // For 4 days: Push, Pull, Legs, Push2
        // For 5 days: Push, Pull, Legs, Push2, Pull2
        return days.slice(0, targetDays);

      case 'alternating':
        // Upper/Lower - Upper A, Lower A, Upper B, Lower B
        // For 2 days: Upper A, Lower A
        // For 3 days: Upper A, Lower A, Upper B
        // For 4 days: all
        return days.slice(0, targetDays);

      default:
        return days.slice(0, targetDays);
    }
  }

  async getAllSplits(): Promise<SplitType[]> {
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('day_templates')
      .select('split_type')
      .order('split_type');

    if (error) throw new Error(error.message);

    const splits = new Set((data ?? []).map((d) => d.split_type as SplitType));
    return Array.from(splits);
  }

  async getAllGoals(): Promise<GoalType[]> {
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('day_templates')
      .select('goal')
      .order('goal');

    if (error) throw new Error(error.message);

    const goals = new Set((data ?? []).map((d) => d.goal as GoalType));
    return Array.from(goals);
  }

  async getAllDifficulties(): Promise<DifficultyType[]> {
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('day_templates')
      .select('difficulty')
      .order('difficulty');

    if (error) throw new Error(error.message);

    const diffs = new Set((data ?? []).map((d) => d.difficulty as DifficultyType));
    return Array.from(diffs);
  }

  private sortTemplatesBySplit(split: SplitType, templates: DayTemplate[]): DayTemplate[] {
    if (split !== 'ppl') return templates;

    const dayOrder = [
      'Push Day 1',
      'Pull Day 1',
      'Legs Day 1',
      'Push Day 2',
      'Pull Day 2',
      'Legs Day 2',
    ];

    return [...templates].sort((a, b) => {
      const indexA = dayOrder.indexOf(a.day_name);
      const indexB = dayOrder.indexOf(b.day_name);
      if (indexA === -1 && indexB === -1) return 0;
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  }

  private groupByDay(templates: DayTemplate[]): DayTemplateGroup[] {
    const dayMap = new Map<string, TemplateSlot[]>();

    for (const t of templates) {
      const existing = dayMap.get(t.day_name) ?? [];
      existing.push({
        category: t.category,
        count: t.exercise_count,
        sets: t.sets,
        reps: t.reps,
        rest_seconds: t.rest_seconds,
      });
      dayMap.set(t.day_name, existing);
    }

    return Array.from(dayMap.entries()).map(([day_name, slots]) => ({
      day_name,
      slots,
    }));
  }

  private getFallbackTemplates(
    split: SplitType,
    goal: GoalType,
    difficulty: DifficultyType,
    targetDays: number,
    pattern: TemplatePattern,
    volumeLevel: VolumeLevel
  ): DayTemplateGroup[] {
    const baseTemplates = this.getBaseTemplates(split);
    const goalConfig = this.getGoalConfig(goal, difficulty, volumeLevel);

    const fullDays = baseTemplates.map((day) => ({
      day_name: day.name,
      slots: day.categories.map((cat) => ({
        category: cat,
        count: 1,
        sets: goalConfig.sets,
        reps: goalConfig.reps,
        rest_seconds: goalConfig.rest,
      })),
    }));

    return this.sliceDaysForVariant(fullDays, targetDays, pattern);
  }

  private getBaseTemplates(split: SplitType): { name: string; categories: MovementCategory[] }[] {
    const templates: Record<SplitType, { name: string; categories: MovementCategory[] }[]> = {
      ppl: [
        { name: 'Push Day 1', categories: ['push_chest', 'push_chest', 'push_shoulder', 'push_triceps'] },
        { name: 'Pull Day 1', categories: ['pull_back', 'pull_back', 'pull_biceps'] },
        { name: 'Legs Day 1', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
        { name: 'Push Day 2', categories: ['push_chest', 'push_chest', 'push_shoulder', 'push_triceps'] },
        { name: 'Pull Day 2', categories: ['pull_back', 'pull_back', 'pull_biceps'] },
        { name: 'Legs Day 2', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
      ],
      'upper-lower': [
        { name: 'Upper Body A', categories: ['push_chest', 'push_shoulder', 'pull_back', 'pull_biceps', 'push_triceps'] },
        { name: 'Lower Body A', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
        { name: 'Upper Body B', categories: ['push_chest', 'push_shoulder', 'pull_back', 'pull_biceps', 'push_triceps'] },
        { name: 'Lower Body B', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
      ],
      'full-body': [
        { name: 'Full Body Day 1', categories: ['push_chest', 'pull_back', 'legs_quad', 'legs_hamstring', 'push_shoulder', 'pull_biceps'] },
        { name: 'Full Body Day 2', categories: ['push_chest', 'pull_back', 'legs_quad', 'legs_glutes', 'push_triceps', 'legs_calves', 'core'] },
        { name: 'Full Body Day 3', categories: ['push_shoulder', 'pull_back', 'legs_quad', 'legs_hamstring', 'push_chest', 'core'] },
        { name: 'Full Body Day 4', categories: ['push_chest', 'pull_back', 'legs_quad', 'legs_hamstring', 'push_shoulder', 'pull_biceps'] },
      ],
      arnold: [
        { name: 'Chest & Back Day 1', categories: ['push_chest', 'pull_back', 'push_shoulder', 'pull_biceps'] },
        { name: 'Shoulders & Arms Day 2', categories: ['push_shoulder', 'push_triceps', 'pull_biceps', 'push_chest'] },
        { name: 'Legs Day 3', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
        { name: 'Chest & Back Day 4', categories: ['push_chest', 'pull_back', 'push_shoulder', 'pull_biceps'] },
        { name: 'Shoulders & Arms Day 5', categories: ['push_shoulder', 'push_triceps', 'pull_biceps', 'push_chest'] },
        { name: 'Legs Day 6', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
      ],
      phul: [
        { name: 'Upper Power', categories: ['push_chest', 'pull_back', 'push_shoulder', 'push_triceps', 'pull_biceps'] },
        { name: 'Lower Power', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'core'] },
        { name: 'Upper Hypertrophy', categories: ['push_chest', 'pull_back', 'push_shoulder', 'push_triceps', 'pull_biceps'] },
        { name: 'Lower Hypertrophy', categories: ['legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
      ],
      bro: [
        { name: 'Chest Day', categories: ['push_chest', 'push_triceps'] },
        { name: 'Back Day', categories: ['pull_back', 'pull_back', 'pull_biceps'] },
        { name: 'Shoulder Day', categories: ['push_shoulder', 'push_triceps'] },
        { name: 'Leg Day', categories: ['legs_quad', 'legs_quad', 'legs_hamstring', 'legs_glutes', 'legs_calves', 'core'] },
        { name: 'Arm Day', categories: ['push_triceps', 'pull_biceps', 'core'] },
      ],
    };

    return templates[split] ?? templates.ppl;
  }

  private getGoalConfig(
    goal: GoalType,
    difficulty: DifficultyType,
    volumeLevel: VolumeLevel
  ): { countMultiplier: number; sets: number; reps: string; rest: number } {
    const difficultyMultiplier = difficulty === 'beginner' ? 0.75 : difficulty === 'advanced' ? 1.25 : 1.0;

    const volumeMultiplier = volumeLevel === 'low' ? 0.67 : volumeLevel === 'high' ? 1.33 : 1.0;

    const configs: Record<GoalType, { sets: number; reps: string; rest: number }> = {
      strength: { sets: 5, reps: '3-5', rest: 180 },
      hypertrophy: { sets: 3, reps: '8-12', rest: 90 },
      'fat-loss': { sets: 3, reps: '12-15', rest: 60 },
      endurance: { sets: 3, reps: '15-20', rest: 45 },
      power: { sets: 5, reps: '1-3', rest: 180 },
      'general-fitness': { sets: 3, reps: '10-12', rest: 90 },
    };

    const base = configs[goal] ?? configs.hypertrophy;

    return {
      countMultiplier: difficultyMultiplier,
      sets: Math.max(2, Math.round(base.sets * volumeMultiplier)),
      reps: base.reps,
      rest: base.rest,
    };
  }
}