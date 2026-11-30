import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { DbExercise, ExerciseFilterOptions } from '../models/database.types';

const SLIM_EXERCISE_COLUMNS =
  'id, name_en, description_en, category, force_type, mechanic, difficulty, equipment, body_part, primary_muscles, secondary_muscles, goals, tags, is_unilateral, is_bodyweight, met, instructions_en, tips_en, variation_group, images, popularity';

const STATIC_CATALOG_URL = 'assets/data/exercises-en.json';
const CATALOG_LS_KEY = 'lifttrove_exercise_catalog_v2';

/**
 * Shared client-side catalog service backed by the static English RepDB JSON asset.
 * Eliminates repeated Supabase full-table reads across Exercise Library, Smart Generator,
 * Routine Importer, and Program Detail lookups.
 */
@Injectable({
  providedIn: 'root',
})
export class ExerciseCatalogService {
  private catalog: DbExercise[] | null = null;
  private byIdMap = new Map<string, DbExercise>();
  private loadPromise: Promise<DbExercise[]> | null = null;
  private filterOptionsCache: ExerciseFilterOptions | null = null;

  constructor(private supabaseService: SupabaseService) {}

  async getAll(): Promise<DbExercise[]> {
    if (this.catalog && this.catalog.length > 0) {
      return this.catalog;
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = this.loadCatalog().finally(() => {
      this.loadPromise = null;
    });
    return this.loadPromise;
  }

  async getById(id: string): Promise<DbExercise | null> {
    await this.getAll();
    return this.byIdMap.get(id) ?? null;
  }

  async getByIds(ids: string[]): Promise<DbExercise[]> {
    if (ids.length === 0) return [];
    await this.getAll();
    const resolved: DbExercise[] = [];
    const missing: string[] = [];

    for (const id of ids) {
      const hit = this.byIdMap.get(id);
      if (hit) {
        resolved.push(hit);
      } else {
        missing.push(id);
      }
    }

    if (missing.length > 0) {
      const { data } = await this.supabaseService.supabase
        .from('exercises')
        .select(SLIM_EXERCISE_COLUMNS)
        .in('id', missing);
      if (data) {
        resolved.push(...(data as DbExercise[]));
      }
    }

    return resolved;
  }

  async getByDifficulties(difficulties: string[]): Promise<DbExercise[]> {
    const all = await this.getAll();
    if (!difficulties || difficulties.length === 0) return all;
    const allowed = new Set(difficulties);
    return all.filter((ex) => allowed.has(ex.difficulty));
  }

  async getFilterOptions(): Promise<ExerciseFilterOptions> {
    if (this.filterOptionsCache) {
      return this.filterOptionsCache;
    }

    const rows = await this.getAll();

    const equipmentCounts: Record<string, number> = {};
    const muscleCounts: Record<string, number> = {};
    const secondaryMuscleCounts: Record<string, number> = {};
    const categoryCounts: Record<string, number> = {};
    const difficultyCounts: Record<string, number> = {};
    const forceTypeCounts: Record<string, number> = {};
    const mechanicCounts: Record<string, number> = {};
    const goalCounts: Record<string, number> = {};
    const metTierCounts = { light: 0, moderate: 0, vigorous: 0 };
    const unilateralCounts = { unilateral: 0, bilateral: 0 };
    const bodyPartCounts: Record<string, number> = {};

    for (const r of rows) {
      const eq = r.equipment || 'bodyweight';
      equipmentCounts[eq] = (equipmentCounts[eq] || 0) + 1;

      for (const m of r.primary_muscles || []) {
        muscleCounts[m] = (muscleCounts[m] || 0) + 1;
      }
      for (const sm of r.secondary_muscles || []) {
        secondaryMuscleCounts[sm] = (secondaryMuscleCounts[sm] || 0) + 1;
      }
      if (r.category) categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
      if (r.difficulty) difficultyCounts[r.difficulty] = (difficultyCounts[r.difficulty] || 0) + 1;
      if (r.force_type) forceTypeCounts[r.force_type] = (forceTypeCounts[r.force_type] || 0) + 1;
      if (r.mechanic) mechanicCounts[r.mechanic] = (mechanicCounts[r.mechanic] || 0) + 1;
      if (r.body_part) bodyPartCounts[r.body_part] = (bodyPartCounts[r.body_part] || 0) + 1;
      for (const g of r.goals || []) {
        goalCounts[g] = (goalCounts[g] || 0) + 1;
      }
      const mVal = Number(r.met) || 5;
      if (mVal < 3.0) metTierCounts.light++;
      else if (mVal <= 6.0) metTierCounts.moderate++;
      else metTierCounts.vigorous++;

      if (r.is_unilateral) unilateralCounts.unilateral++;
      else unilateralCounts.bilateral++;
    }

    const sortByCount = (items: string[], counts: Record<string, number>) =>
      [...items].sort((a, b) => {
        const diff = (counts[b] || 0) - (counts[a] || 0);
        return diff !== 0 ? diff : a.localeCompare(b);
      });

    const canonicalGoals = [
      'hypertrophy',
      'strength',
      'endurance',
      'mobility',
      'power',
      'rehabilitation',
      'core',
    ];

    this.filterOptionsCache = {
      muscles: sortByCount(Object.keys(muscleCounts), muscleCounts),
      secondaryMuscles: sortByCount(Object.keys(secondaryMuscleCounts), secondaryMuscleCounts),
      equipment: sortByCount(Object.keys(equipmentCounts), equipmentCounts),
      force_type: sortByCount(Object.keys(forceTypeCounts), forceTypeCounts),
      difficulty: sortByCount(
        Array.from(new Set(['intermediate', 'beginner', 'advanced', ...Object.keys(difficultyCounts)])),
        difficultyCounts
      ),
      mechanic: sortByCount(Object.keys(mechanicCounts), mechanicCounts),
      category: sortByCount(Object.keys(categoryCounts), categoryCounts),
      goals: sortByCount(canonicalGoals, goalCounts),
      bodyPart: sortByCount(Object.keys(bodyPartCounts), bodyPartCounts),
      equipmentCounts,
      counts: {
        equipment: equipmentCounts,
        muscles: muscleCounts,
        secondaryMuscles: secondaryMuscleCounts,
        category: categoryCounts,
        difficulty: difficultyCounts,
        force_type: forceTypeCounts,
        mechanic: mechanicCounts,
        goals: goalCounts,
        metTier: metTierCounts,
        unilateral: unilateralCounts,
        bodyPart: bodyPartCounts,
      },
    };

    return this.filterOptionsCache;
  }

  private async loadCatalog(): Promise<DbExercise[]> {
    // 1. Try localStorage persistent cache first (instant synchronous hydrate on repeat visits)
    const fromLs = this.readLocalStorage();
    if (fromLs && fromLs.length > 0) {
      this.setCatalog(fromLs);
      return fromLs;
    }

    // 2. Fetch slim bundled static asset (0 Supabase egress, works offline in Capacitor)
    try {
      const res = await fetch(STATIC_CATALOG_URL);
      if (res.ok) {
        const parsed = (await res.json()) as DbExercise[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.setCatalog(parsed);
          this.writeLocalStorage(parsed);
          return parsed;
        }
      }
    } catch {
      // Fall through to Supabase fallback if asset fetch fails
    }

    // 3. Fallback: slim Supabase query (no *_de / *_es columns)
    const { data, error } = await this.supabaseService.supabase
      .from('exercises')
      .select(SLIM_EXERCISE_COLUMNS)
      .order('popularity', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data as DbExercise[]) ?? [];
    this.setCatalog(rows);
    this.writeLocalStorage(rows);
    return rows;
  }

  private setCatalog(items: DbExercise[]): void {
    this.catalog = items;
    this.byIdMap.clear();
    for (const item of items) {
      this.byIdMap.set(item.id, item);
    }
  }

  private readLocalStorage(): DbExercise[] | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(CATALOG_LS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DbExercise[]) : null;
    } catch {
      return null;
    }
  }

  private writeLocalStorage(items: DbExercise[]): void {
    try {
      if (typeof localStorage === 'undefined' || items.length === 0) return;
      localStorage.setItem(CATALOG_LS_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota exceeded errors; static asset + in-memory cache still serve 0-egress
    }
  }
}
