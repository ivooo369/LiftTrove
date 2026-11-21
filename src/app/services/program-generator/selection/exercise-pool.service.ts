import { Injectable } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import {
  ExercisePoolEntry,
  MovementCategory,
  GeneratorSettings,
  DifficultyType,
  ExerciseTypeFilter,
  FALLBACK_ONLY_EQUIPMENT,
} from '../models/generator.types';
import { DbExercise } from '../../../models/database.types';
import {
  evaluateExerciseForInjuries,
  normalizeInjuryExclusions,
} from './injury-rules';

@Injectable({ providedIn: 'root' })
export class ExercisePoolService {
  constructor(private supabaseService: SupabaseService) {}

  async buildPool(
    settings: GeneratorSettings,
    userId: string,
    excludeIds: string[] = []
  ): Promise<Map<MovementCategory, ExercisePoolEntry[]>> {
    const supabase = this.supabaseService.supabase;
    const recencyIds = new Set(await this.getRecencyExclusions(userId));
    const hardExcluded = new Set(excludeIds);
    const userEquipment = new Set(settings.equipment ?? ['bodyweight']);

    const levelFilter = this.getLevelFilter(settings.difficulty);
    const mechanicFilter = this.getMechanicFilter(settings.exercise_type ?? 'all');
    const primaryGoal = settings.goal_category?.[0] ?? 'hypertrophy';
    const allowNonStrength = primaryGoal === 'fat-loss' || primaryGoal === 'endurance';

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Exercises query timed out')), 15000);
    });

    let result: { data: DbExercise[] | null; error: { message: string } | null };
    try {
      result = await Promise.race([
        supabase.from('exercises').select('*').in('level', levelFilter),
        timeoutPromise,
      ]) as typeof result;
    } catch (err) {
      throw new Error(`Failed to fetch exercises: ${err instanceof Error ? err.message : 'Query timeout'}`);
    }

    const { data: exercises, error } = result;
    if (error) {
      throw new Error(`Failed to fetch exercises: ${error.message}`);
    }

    const activeInjuries = normalizeInjuryExclusions(settings.excluded_movements);
    const injuryEvalMap = new Map<string, { risk: 'safe' | 'caution'; scoreDelta: number }>();

    let filtered = (exercises as DbExercise[]) ?? [];
    filtered = filtered.filter((ex) => !hardExcluded.has(ex.id));

    // Normalize equipment data anomalies where equipment-requiring exercises had empty arrays in the DB
    filtered = filtered.map((ex) => {
      let equipments = ex.equipments ? [...ex.equipments] : [];
      let equipment_tags = ex.equipment_tags ? [...ex.equipment_tags] : [];
      const lowerName = (ex.name || '').toLowerCase();

      // Fix exercises with specialty/strongman gear that had empty equipment arrays in DB
      const specialtyKeywords = [
        'balance board',
        'ab roller',
        'car deadlift',
        'circus bell',
        'conan',
        'keg load',
        'log lift',
        'atlas stone',
        'tire flip',
        'yoke walk',
        'wrist roller',
        'sledgehammer',
        'prowler',
        'rickshaw',
      ];
      if (specialtyKeywords.some((kw) => lowerName.includes(kw))) {
        if (!equipments.includes('specialty')) equipments.push('specialty');
        if (!equipment_tags.includes('specialty')) equipment_tags.push('specialty');
      }

      if (lowerName.includes('rope jumping') || lowerName.includes('jump rope')) {
        if (!equipments.includes('rope')) equipments.push('rope');
        if (!equipment_tags.includes('rope')) equipment_tags.push('rope');
      }

      return {
        ...ex,
        equipments,
        equipment_tags,
      };
    });

    filtered = filtered.filter((ex) => {
      if (!settings.has_partner && ex.requires_partner) {
        return false;
      }
      if (mechanicFilter.length > 0 && ex.mechanic && !mechanicFilter.includes(ex.mechanic)) {
        return false;
      }
      
      // Filter by exercise category based on training goal
      const primaryGoal = settings.goal_category?.[0] ?? 'hypertrophy';
      const allowedCategories = this.getAllowedCategoriesForGoal(primaryGoal);
      if (ex.category && !allowedCategories.includes(ex.category.toLowerCase())) {
        return false;
      }

      if (activeInjuries.length > 0) {
        const evalResult = evaluateExerciseForInjuries(ex, activeInjuries);
        if (evalResult.risk === 'excluded') {
          return false;
        }
        injuryEvalMap.set(ex.id, {
          risk: evalResult.risk,
          scoreDelta: evalResult.scoreDelta,
        });
      }
      
      return true;
    });

    const pool = new Map<MovementCategory, ExercisePoolEntry[]>();
    const fallbackSet = new Set<string>(FALLBACK_ONLY_EQUIPMENT);
    const userHasPrimaryEquipment = settings.equipment.some((eq) => !fallbackSet.has(eq));

    // First pass: add all exercises to pool
    for (const ex of filtered) {
      const category = this.getMovementCategory(ex);
      if (!category) continue;

      const equipTags = ex.equipment_tags?.length ? ex.equipment_tags : ex.equipments ?? [];
      const onlyFallbackEquipment = equipTags.length > 0 &&
        equipTags.every((tag) => FALLBACK_ONLY_EQUIPMENT.includes(tag as (typeof FALLBACK_ONLY_EQUIPMENT)[number]));
      const isBodyweightOnly = equipTags.length === 1 && equipTags[0] === 'bodyweight';

      // Only allow fallback if user doesn't have the specific fallback equipment
      if (onlyFallbackEquipment && !equipTags.some((tag) => userEquipment.has(tag))) {
        continue;
      }

      const injuryMeta = injuryEvalMap.get(ex.id);
      const entry: ExercisePoolEntry = {
        exercise: ex,
        category,
        is_compound: ex.mechanic === 'compound',
        popularity: recencyIds.has(ex.id) ? Math.round((ex.popularity ?? 0) * 0.5) : (ex.popularity ?? 0),
        only_fallback_equipment: onlyFallbackEquipment,
        is_bodyweight_only: isBodyweightOnly,
        is_strength_category: ex.category === 'strength' || !ex.category,
        injury_risk: injuryMeta?.risk ?? 'safe',
        injury_score_delta: injuryMeta?.scoreDelta ?? 0,
      };

      const existing = pool.get(category) ?? [];
      existing.push(entry);
      pool.set(category, existing);
    }

    // Second pass: if user has primary equipment, remove fallback-only exercises from categories that have non-fallback options
    if (userHasPrimaryEquipment) {
      for (const [cat, entries] of pool.entries()) {
        const hasNonFallback = entries.some((e) => !e.only_fallback_equipment && !e.is_bodyweight_only);
        if (hasNonFallback) {
          const filteredEntries = entries.filter((e) => !e.only_fallback_equipment && !e.is_bodyweight_only);
          pool.set(cat, filteredEntries);
        }
      }
    }

    for (const [cat, entries] of pool.entries()) {
      entries.sort((a, b) => {
        const aCaution = a.injury_risk === 'caution' ? 1 : 0;
        const bCaution = b.injury_risk === 'caution' ? 1 : 0;
        if (aCaution !== bCaution) return aCaution - bCaution;
        if (a.is_compound !== b.is_compound) return b.is_compound ? 1 : -1;
        return b.popularity - a.popularity;
      });
      pool.set(cat, entries);
    }

    return pool;
  }

  private async getRecencyExclusions(userId: string): Promise<string[]> {
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('profiles')
      .select('generator_recency')
      .eq('id', userId)
      .single();

    if (error || !data?.generator_recency) {
      return [];
    }
    return (data.generator_recency as string[]) ?? [];
  }

  private getLevelFilter(difficulty: DifficultyType): string[] {
    const levels = ['beginner', 'intermediate', 'expert'];
    const maxIndex = levels.indexOf(difficulty);
    if (maxIndex === -1) return levels.slice(0, 2);
    return levels.slice(0, maxIndex + 1);
  }

  private getMechanicFilter(exerciseType: ExerciseTypeFilter): string[] {
    switch (exerciseType) {
      case 'compound':
        return ['compound'];
      case 'isolation':
        return ['isolation'];
      default:
        return [];
    }
  }

  private getAllowedCategoriesForGoal(goal: string): string[] {
    switch (goal) {
      case 'strength':
        return ['strength', 'powerlifting'];
      case 'hypertrophy':
        return ['strength'];
      case 'fat-loss':
        return ['strength', 'powerlifting', 'plyometrics', 'cardio'];
      case 'endurance':
        return ['strength', 'plyometrics', 'cardio'];
      case 'power':
        return ['strength', 'powerlifting', 'olympic weightlifting', 'plyometrics'];
      case 'general-fitness':
        return ['strength', 'powerlifting', 'plyometrics', 'cardio'];
      default:
        return ['strength'];
    }
  }

  private getMovementCategory(ex: DbExercise): MovementCategory | null {
    if (ex.movement_category) {
      return ex.movement_category as MovementCategory;
    }

    const targetMuscles = ex.target_muscles ?? [];
    const hasMuscle = (muscle: string) => targetMuscles.includes(muscle);

    if (hasMuscle('chest')) return 'push_chest';
    if (hasMuscle('shoulders')) return 'push_shoulder';
    if (hasMuscle('triceps')) return 'push_triceps';
    if (hasMuscle('back') || hasMuscle('lats')) return 'pull_back';
    if (hasMuscle('biceps')) return 'pull_biceps';
    if (hasMuscle('quadriceps') || hasMuscle('quads')) return 'legs_quad';
    if (hasMuscle('hamstrings')) return 'legs_hamstring';
    if (hasMuscle('glutes') || hasMuscle('gluteus') || hasMuscle('gluteus maximus')) return 'legs_glutes';
    if (hasMuscle('calves')) return 'legs_calves';
    if (hasMuscle('abdominals') || hasMuscle('abs')) return 'core';
    if (ex.mechanic === 'cardio' || ex.category === 'cardio' || !ex.force) return 'cardio';
    return 'full_body';
  }
}
