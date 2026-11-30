import { Injectable } from '@angular/core';
import { DbExercise, ExerciseFilterOptions } from '../models/database.types';
import { ExerciseCatalogService } from './exercise-catalog.service';
import type { ExerciseQuery, ExercisePage } from '../models/interfaces';
export type { ExerciseQuery, ExercisePage } from '../models/interfaces';


@Injectable({
  providedIn: 'root',
})
export class ExerciseService {
  constructor(private catalogService: ExerciseCatalogService) {}

  async getExercises(query: ExerciseQuery): Promise<ExercisePage> {
    const all = await this.catalogService.getAll();
    const search = query.search.trim().toLowerCase();
    const muscleSet = query.muscle.length > 0 ? new Set(query.muscle) : null;
    const secondarySet = query.secondaryMuscle.length > 0 ? new Set(query.secondaryMuscle) : null;
    const equipmentSet = query.equipment.length > 0 ? new Set(query.equipment) : null;
    const forceSet = query.force_type.length > 0 ? new Set(query.force_type) : null;
    const difficultySet = query.difficulty.length > 0 ? new Set(query.difficulty) : null;
    const mechanicSet = query.mechanic.length > 0 ? new Set(query.mechanic) : null;
    const categorySet = query.category.length > 0 ? new Set(query.category) : null;
    const bodyPartSet = query.bodyPart && query.bodyPart.length > 0 ? new Set(query.bodyPart) : null;
    const goalsSet = query.goals && query.goals.length > 0 ? new Set(query.goals) : null;
    const metTiers = query.metTier && query.metTier.length > 0 && query.metTier.length < 3
      ? new Set(query.metTier)
      : null;

    const filtered = all.filter((ex) => {
      if (search) {
        const inName = ex.name_en.toLowerCase().includes(search);
        const inVar = (ex.variation_group || '').toLowerCase().includes(search);
        if (!inName && !inVar) return false;
      }
      if (muscleSet && !(ex.primary_muscles || []).some((m) => muscleSet.has(m))) return false;
      if (secondarySet && !(ex.secondary_muscles || []).some((m) => secondarySet.has(m))) return false;
      if (equipmentSet && !equipmentSet.has(ex.equipment ?? '')) return false;
      if (forceSet && !forceSet.has(ex.force_type ?? '')) return false;
      if (difficultySet && !difficultySet.has(ex.difficulty)) return false;
      if (mechanicSet && !mechanicSet.has(ex.mechanic ?? '')) return false;
      if (categorySet && !categorySet.has(ex.category)) return false;
      if (bodyPartSet && !bodyPartSet.has(ex.body_part)) return false;
      if (goalsSet && !(ex.goals || []).some((g) => goalsSet.has(g))) return false;
      if (metTiers) {
        const mVal = Number(ex.met) || 5;
        const tier = mVal < 3.0 ? 'light' : mVal <= 6.0 ? 'moderate' : 'vigorous';
        if (!metTiers.has(tier)) return false;
      }
      if (query.unilateral === 'unilateral' && !ex.is_unilateral) return false;
      if (query.unilateral === 'bilateral' && ex.is_unilateral) return false;
      return true;
    });

    const dir = query.sortAsc ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (query.sortBy === 'popularity') {
        cmp = ((a.popularity ?? 0) - (b.popularity ?? 0)) * dir;
      } else if (query.sortBy === 'met') {
        cmp = ((Number(a.met) || 0) - (Number(b.met) || 0)) * dir;
      } else if (query.sortBy === 'difficulty') {
        cmp = a.difficulty.localeCompare(b.difficulty) * dir;
      } else {
        cmp = a.name_en.localeCompare(b.name_en) * dir;
      }
      return cmp !== 0 ? cmp : a.name_en.localeCompare(b.name_en);
    });

    const from = (query.page - 1) * query.pageSize;
    return {
      exercises: sorted.slice(from, from + query.pageSize),
      total: sorted.length,
    };
  }

  async getExerciseById(id: string): Promise<DbExercise> {
    const ex = await this.catalogService.getById(id);
    if (!ex) {
      throw new Error(`Exercise not found: ${id}`);
    }
    return ex;
  }

  async getSimilarExercises(
    muscle: string,
    excludeId: string,
    limit = 6,
    variationGroup?: string | null
  ): Promise<DbExercise[]> {
    const all = await this.catalogService.getAll();
    const picked: DbExercise[] = [];
    const pickedIds = new Set<string>([excludeId]);

    // 1. Direct family variations from variation_group
    if (variationGroup) {
      const variations = all.filter(
        (ex) => ex.id !== excludeId && ex.variation_group === variationGroup
      );
      for (const ex of shuffle(variations)) {
        if (picked.length >= limit) break;
        if (!pickedIds.has(ex.id)) {
          picked.push(ex);
          pickedIds.add(ex.id);
        }
      }
    }

    // 2. Primary muscle overlaps
    if (picked.length < limit && muscle) {
      const primary = all
        .filter((ex) => ex.id !== excludeId && (ex.primary_muscles || []).includes(muscle))
        .slice(0, 60);
      for (const ex of shuffle(primary)) {
        if (picked.length >= limit) break;
        if (!pickedIds.has(ex.id)) {
          picked.push(ex);
          pickedIds.add(ex.id);
        }
      }
    }

    // 3. Secondary muscle overlaps
    if (picked.length < limit && muscle) {
      const secondary = all
        .filter((ex) => ex.id !== excludeId && (ex.secondary_muscles || []).includes(muscle))
        .slice(0, 60);
      for (const ex of shuffle(secondary)) {
        if (picked.length >= limit) break;
        if (!pickedIds.has(ex.id)) {
          picked.push(ex);
          pickedIds.add(ex.id);
        }
      }
    }

    return picked;
  }

  async getFilterOptions(): Promise<ExerciseFilterOptions> {
    return this.catalogService.getFilterOptions();
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
