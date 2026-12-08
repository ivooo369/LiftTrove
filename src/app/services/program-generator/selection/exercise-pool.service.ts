import { Injectable } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import { ExerciseCatalogService } from '../../exercise-catalog.service';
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
  constructor(
    private supabaseService: SupabaseService,
    private catalogService: ExerciseCatalogService
  ) {}

  async buildPool(
    settings: GeneratorSettings,
    userId: string,
    excludeIds: string[] = []
  ): Promise<Map<MovementCategory, ExercisePoolEntry[]>> {
    const recencyIds = new Set(await this.getRecencyExclusions(userId));
    const hardExcluded = new Set(excludeIds);
    const userEquipment = new Set((settings.equipment ?? ['bodyweight']).map((e) => e.toLowerCase().replace(/[-_\s]+/g, '_')));
    userEquipment.add('bodyweight');

    const difficultyFilter = this.getDifficultyFilter(settings.difficulty);
    const mechanicFilter = this.getMechanicFilter(settings.exercise_type ?? 'all');
    const primaryGoal = settings.goal_category?.[0] ?? 'hypertrophy';

    const exercises = await this.catalogService.getByDifficulties(difficultyFilter);

    const activeInjuries = normalizeInjuryExclusions(settings.excluded_movements);
    const injuryEvalMap = new Map<string, { risk: 'safe' | 'caution'; scoreDelta: number }>();
    const beginnerRegressionIds = new Set([
      'negative-pull-ups',
      'knee-push-ups',
      'band-assisted-pull-ups',
      'assisted-pull-ups',
      'assisted-dips',
      'scapular-pull-ups',
    ]);

    let filtered = (exercises as DbExercise[]) ?? [];
    filtered = filtered.filter((ex) => !hardExcluded.has(ex.id));

    filtered = filtered.filter((ex) => {
      if (settings.difficulty !== 'beginner' && beginnerRegressionIds.has(ex.id)) {
        return false;
      }
      if (mechanicFilter.length > 0 && ex.mechanic && !mechanicFilter.includes(ex.mechanic)) {
        return false;
      }
      
      // Filter by exercise category based on training goal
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
    const fallbackNormSet = new Set<string>(FALLBACK_ONLY_EQUIPMENT.map((fb) => fb.replace(/[-_\s]+/g, '_')));
    const userHasPrimaryEquipment = (settings.equipment ?? []).some((eq) => !fallbackNormSet.has(eq.replace(/[-_\s]+/g, '_')));

    // First pass: add all exercises to pool
    for (const ex of filtered) {
      const category = this.getMovementCategory(ex);
      if (!category) continue;

      const equipNorm = (ex.equipment ?? 'bodyweight').toLowerCase().replace(/[-_\s]+/g, '_');
      const onlyFallbackEquipment = fallbackNormSet.has(equipNorm);
      const isBodyweightOnly = ex.is_bodyweight || equipNorm === 'bodyweight';

      // Only allow fallback if user has the specific fallback equipment
      if (onlyFallbackEquipment && !userEquipment.has(equipNorm)) {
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

    // Second pass: if user has primary equipment, prefer non-fallback options when at least 2 exist
    // so multi-exercise slots (or barbell-only setups) still have bodyweight basics when needed
    if (userHasPrimaryEquipment) {
      for (const [cat, entries] of pool.entries()) {
        const ownedNonFallback = entries.filter((e) => {
          if (e.only_fallback_equipment || e.is_bodyweight_only) return false;
          const eqNorm = (e.exercise.equipment ?? 'bodyweight').toLowerCase().replace(/[-_\s]+/g, '_');
          return userEquipment.has(eqNorm);
        });
        if (ownedNonFallback.length >= 2) {
          pool.set(cat, entries.filter((e) => !e.only_fallback_equipment && !e.is_bodyweight_only));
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

  private getDifficultyFilter(difficulty: DifficultyType): string[] {
    const levels = ['beginner', 'intermediate', 'advanced'];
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
        return ['strength'];
      case 'hypertrophy':
        return ['strength'];
      case 'fat-loss':
        return ['strength', 'plyometrics', 'cardio'];
      case 'endurance':
        return ['strength', 'plyometrics', 'cardio'];
      case 'power':
        return ['strength', 'olympic', 'plyometrics'];
      case 'general-fitness':
        return ['strength', 'plyometrics', 'cardio'];
      default:
        return ['strength'];
    }
  }

  private getMovementCategory(ex: DbExercise): MovementCategory | null {
    if (ex.category === 'cardio') return 'cardio';

    const primaryMuscles = ex.primary_muscles ?? [];
    const hasMuscle = (m: string) => primaryMuscles.some((pm) => pm.toLowerCase().includes(m.toLowerCase()));

    // Pullovers and upper-back compound pulls (latissimus/rhomboids/teres) belong on pull days even if chest appears as a secondary/dual tag
    if ((hasMuscle('latissimus') || hasMuscle('rhomboid') || hasMuscle('teres')) && ex.force_type === 'pull') {
      return 'pull_back';
    }
    if (hasMuscle('pectoralis') || hasMuscle('chest') || ex.body_part === 'chest') return 'push_chest';
    if (hasMuscle('deltoid') || hasMuscle('shoulder') || ex.body_part === 'shoulders') {
      if (hasMuscle('posterior_deltoid') && !hasMuscle('anterior_deltoid')) return 'pull_back';
      return 'push_shoulder';
    }
    if (hasMuscle('triceps')) return 'push_triceps';
    if (hasMuscle('quadriceps') || hasMuscle('quad')) return 'legs_quad';
    if (hasMuscle('hamstring')) return 'legs_hamstring';
    if (hasMuscle('glute')) return 'legs_glutes';
    if (hasMuscle('gastrocnemius') || hasMuscle('soleus') || hasMuscle('calves')) return 'legs_calves';
    if (hasMuscle('tibialis')) return null;
    if (hasMuscle('latissimus') || hasMuscle('trapezius') || hasMuscle('rhomboid') || hasMuscle('teres')) return 'pull_back';
    if (hasMuscle('biceps') || hasMuscle('brachialis')) return 'pull_biceps';
    if (hasMuscle('erector_spinae')) return 'legs_hamstring';
    if (hasMuscle('abdominis') || hasMuscle('oblique') || ex.body_part === 'core') return 'core';
    return 'full_body';
  }
}
