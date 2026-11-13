import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { DbExercise, ExerciseFilterOptions } from '../models/database.types';

export interface ExerciseQuery {
  page: number;
  pageSize: number;
  search: string;
  muscle: string[];
  secondaryMuscle: string[];
  equipment: string[];
  force: string[];
  level: string[];
  mechanic: string[];
  category: string[];
  partnerMode?: 'all' | 'solo' | 'partner';
  sortBy: string;
  sortAsc: boolean;
}

const SORT_COLUMNS: Record<string, string> = {
  name: 'name',
  level: 'level_order',
  popularity: 'popularity',
};

export interface ExercisePage {
  exercises: DbExercise[];
  total: number;
}

@Injectable({
  providedIn: 'root',
})
export class ExerciseService {
  constructor(private supabaseService: SupabaseService) {}

  async getExercises(query: ExerciseQuery): Promise<ExercisePage> {
    const supabase = this.supabaseService.supabase;
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    let builder = supabase
      .from('exercises')
      .select('*', { count: 'exact' })
      .order(SORT_COLUMNS[query.sortBy] ?? 'name', {
        ascending: query.sortAsc,
      })
      .order('name', { ascending: true })
      .range(from, to);

    const search = query.search.trim();
    if (search) {
      builder = builder.ilike('name', `%${search}%`);
    }
    if (query.muscle.length > 0) {
      builder = builder.overlaps('target_muscles', query.muscle);
    }
    if (query.secondaryMuscle.length > 0) {
      builder = builder.overlaps('secondary_muscles', query.secondaryMuscle);
    }
    if (query.equipment.length > 0) {
      builder = builder.overlaps('equipments', query.equipment);
    }
    if (query.force.length > 0) {
      builder = builder.in('force', query.force);
    }
    if (query.level.length > 0) {
      builder = builder.in('level', query.level);
    }
    if (query.mechanic.length > 0) {
      builder = builder.in('mechanic', query.mechanic);
    }
    if (query.category.length > 0) {
      builder = builder.in('category', query.category);
    }
    if (query.partnerMode === 'solo') {
      builder = builder.or('requires_partner.is.null,requires_partner.eq.false');
    } else if (query.partnerMode === 'partner') {
      builder = builder.eq('requires_partner', true);
    }

    const { data, count, error } = await builder;

    if (error) {
      throw new Error(error.message);
    }

    return {
      exercises: ((data as DbExercise[]) ?? []).map(normalizeExercise),
      total: count ?? 0,
    };
  }

  async getExerciseById(id: string): Promise<DbExercise> {
    const { data, error } = await this.supabaseService.supabase
      .from('exercises')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return normalizeExercise(data as DbExercise);
  }

  async getSimilarExercises(
    muscle: string,
    excludeId: string,
    limit = 4
  ): Promise<DbExercise[]> {
    const supabase = this.supabaseService.supabase;

    const picked: DbExercise[] = [];
    const pickedIds = new Set<string>();

    const { data: primary, error: primaryError } = await supabase
      .from('exercises')
      .select('*')
      .overlaps('target_muscles', [muscle])
      .neq('id', excludeId)
      .limit(60);

    if (primaryError) {
      throw new Error(primaryError.message);
    }

    for (const ex of shuffle(primary ?? [])) {
      if (picked.length >= limit) {
        break;
      }
      picked.push(ex);
      pickedIds.add(ex.id);
    }

    if (picked.length < limit) {
      const { data: secondary, error: secondaryError } = await supabase
        .from('exercises')
        .select('*')
        .overlaps('secondary_muscles', [muscle])
        .neq('id', excludeId)
        .limit(60);

      if (secondaryError) {
        throw new Error(secondaryError.message);
      }

      for (const ex of shuffle(secondary ?? [])) {
        if (picked.length >= limit) {
          break;
        }
        if (!pickedIds.has(ex.id)) {
          picked.push(ex);
          pickedIds.add(ex.id);
        }
      }
    }

    return picked.map(normalizeExercise);
  }

  private static readonly FILTER_CACHE_TTL_MS = 10 * 60 * 1000;
  private filterOptionsCache?: { data: ExerciseFilterOptions; fetchedAt: number };

  async getFilterOptions(): Promise<ExerciseFilterOptions> {
    if (
      this.filterOptionsCache &&
      Date.now() - this.filterOptionsCache.fetchedAt <
        ExerciseService.FILTER_CACHE_TTL_MS
    ) {
      return this.filterOptionsCache.data;
    }

    const { data, error } = await this.supabaseService.supabase.rpc(
      'get_exercise_filters'
    );

    if (error) {
      throw new Error(error.message);
    }

    this.filterOptionsCache = {
      data: {
        muscles: data?.muscles ?? [],
        secondaryMuscles: data?.secondaryMuscles ?? [],
        equipment: Array.from(new Set((data?.equipment ?? []).map((e: string) => e.toLowerCase() === 'body only' ? 'bodyweight' : e))),
        force: data?.force ?? [],
        level: data?.level ?? [],
        mechanic: data?.mechanic ?? [],
        category: data?.category ?? [],
      },
      fetchedAt: Date.now(),
    };
    return this.filterOptionsCache.data;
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
function normalizeExercise(ex: DbExercise): DbExercise {
  if (!ex) return ex;
  if (Array.isArray(ex.equipments)) {
    ex.equipments = ex.equipments.map((e: string) =>
      e && e.toLowerCase().trim() === 'body only' ? 'bodyweight' : e
    );
  }
  if (Array.isArray(ex.equipment_tags)) {
    ex.equipment_tags = ex.equipment_tags.map((e: string) =>
      e && e.toLowerCase().trim() === 'body only' ? 'bodyweight' : e
    );
  }
  if (ex.id === 'Dragon_Flag' && (ex.popularity === 90 || !ex.popularity)) {
    ex.popularity = 28.5;
  }
  return ex;
}
