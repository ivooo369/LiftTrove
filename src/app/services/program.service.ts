import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ExerciseCatalogService } from './exercise-catalog.service';
import {
  DbBookmark,
  DbDayWithExercises,
  DbReport,
  DbWorkoutDay,
  DbWorkoutExercise,
  DbWorkoutProgram,
  DbWorkoutProgramWithStats,
  GeneratorSettings,
} from '../models/database.types';
import { DbExercise } from '../models/database.types';
import type { ProgramQuery, ProgramPage, NewProgramData } from '../models/interfaces';
export type { ProgramQuery, ProgramPage, NewProgramData } from '../models/interfaces';


export function normalizeProgramTextArray(value: unknown, fallback: string[] = []): string[] {
  const out: string[] = [];
  const collect = (input: unknown): void => {
    if (Array.isArray(input)) {
      for (const item of input) collect(item);
    } else if (typeof input === 'string') {
      const trimmed = input.trim();
      if (trimmed) out.push(trimmed);
    } else if (input !== null && input !== undefined) {
      const text = String(input).trim();
      if (text) out.push(text);
    }
  };
  collect(value);
  return out.length > 0 ? out : [...fallback];
}

@Injectable({
  providedIn: 'root',
})
export class ProgramService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
    private catalogService: ExerciseCatalogService
  ) {}

  async getPublicPrograms(query: ProgramQuery): Promise<ProgramPage> {
    const supabase = this.supabaseService.supabase;
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    try {
      let builder = supabase
        .from('public_programs_with_stats')
        .select('*', { count: 'exact' })
        .range(from, to);

      if (query.search.trim()) {
        const search = `%${query.search.trim()}%`;
        builder = builder.or(`title.ilike.${search},description.ilike.${search}`);
      }

      if (query.difficulty && query.difficulty.length > 0) {
        builder = builder.in('difficulty', query.difficulty);
      }

      if (query.goal && query.goal.length > 0) {
        builder = builder.overlaps('goal_category', query.goal);
      }

      if (query.authorIds && query.authorIds.length > 0) {
        builder = builder.in('author_id', query.authorIds);
      }

      const sortMap: Record<string, string> = {
        newest: 'created_at',
        oldest: 'created_at',
        most_cloned: 'clone_count',
        most_bookmarked: 'bookmark_count',
      };

      const sortCol = sortMap[query.sortBy] ?? 'created_at';
      builder = builder.order(sortCol, { ascending: query.sortAsc });

      const { data, count, error } = await builder;

      if (error) {
        return await this.getPublicProgramsFallback(query);
      }

      const rawPrograms = ((data as DbWorkoutProgramWithStats[]) ?? []);
      const authorIds = [...new Set(rawPrograms.map((p) => p.author_id).filter(Boolean))];
      if (authorIds.length > 0) {
        try {
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, username, full_name, avatar_url')
            .in('id', authorIds);

          const profileMap = new Map<string, { username: string | null; full_name: string | null; avatar_url: string | null }>();
          profiles?.forEach((pr: any) => {
            profileMap.set(pr.id, {
              username: pr.username || null,
              full_name: pr.full_name || null,
              avatar_url: pr.avatar_url || null,
            });
          });

          rawPrograms.forEach((p) => {
            const prof = profileMap.get(p.author_id);
            if (prof) {
              if (prof.username) {
                p.author_username = prof.username;
                p.author_name = `@${prof.username.replace(/^@/, '')}`;
              } else if (prof.full_name) {
                p.author_name = prof.full_name;
              }
              if (prof.avatar_url) {
                p.author_avatar = prof.avatar_url;
              }
            }
          });
        } catch {
          // Non-fatal, use view result
        }
      }

      return {
        programs: rawPrograms,
        total: count ?? 0,
      };
    } catch {
      return await this.getPublicProgramsFallback(query);
    }
  }

  private async getPublicProgramsFallback(query: ProgramQuery): Promise<ProgramPage> {
    const supabase = this.supabaseService.supabase;
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    let builder = supabase
      .from('workout_programs')
      .select('*', { count: 'exact' })
      .eq('is_public', true);

    if (query.search.trim()) {
      const search = `%${query.search.trim()}%`;
      builder = builder.or(`title.ilike.${search},description.ilike.${search}`);
    }

    if (query.difficulty && query.difficulty.length > 0) {
      builder = builder.in('difficulty', query.difficulty);
    }

    if (query.goal && query.goal.length > 0) {
      builder = builder.overlaps('goal_category', query.goal);
    }

    if (query.authorIds && query.authorIds.length > 0) {
      builder = builder.in('author_id', query.authorIds);
    }

    const sortMap: Record<string, string> = {
      newest: 'created_at',
      oldest: 'created_at',
      most_cloned: 'clone_count',
      most_bookmarked: 'clone_count',
    };

    const sortCol = sortMap[query.sortBy] ?? 'created_at';
    builder = builder.order(sortCol, { ascending: query.sortAsc }).range(from, to);

    const { data: programs, count, error } = await builder;
    if (error) {
      throw new Error(error.message);
    }

    const progList = (programs as any[]) || [];
    if (progList.length === 0) {
      return { programs: [], total: count ?? 0 };
    }

    const programIds = progList.map((p) => p.id);
    const authorIds = [...new Set(progList.map((p) => p.author_id).filter(Boolean))];

    const [daysRes, profilesRes, bookmarksRes] = await Promise.all([
      programIds.length > 0
        ? supabase.from('workout_days').select('id, program_id').in('program_id', programIds)
        : Promise.resolve({ data: [] }),
      authorIds.length > 0
        ? supabase.from('profiles').select('id, full_name, username, avatar_url').in('id', authorIds)
        : Promise.resolve({ data: [] }),
      programIds.length > 0
        ? supabase.from('bookmarks').select('id, program_id').in('program_id', programIds)
        : Promise.resolve({ data: [] }),
    ]);

    const dayCounts = new Map<string, number>();
    const dayIds: string[] = [];
    const dayToProg = new Map<string, string>();
    (daysRes.data || []).forEach((d: any) => {
      dayCounts.set(d.program_id, (dayCounts.get(d.program_id) || 0) + 1);
      dayIds.push(d.id);
      dayToProg.set(d.id, d.program_id);
    });

    const exCounts = new Map<string, number>();
    if (dayIds.length > 0) {
      const { data: exercises } = await supabase
        .from('workout_exercises')
        .select('id, day_id')
        .in('day_id', dayIds);
      (exercises || []).forEach((e: any) => {
        const pid = dayToProg.get(e.day_id);
        if (pid) exCounts.set(pid, (exCounts.get(pid) || 0) + 1);
      });
    }

    const bmCounts = new Map<string, number>();
    (bookmarksRes.data || []).forEach((b: any) => {
      bmCounts.set(b.program_id, (bmCounts.get(b.program_id) || 0) + 1);
    });

    const authorMap = new Map<string, { name: string | null; username: string | null; avatar: string | null }>();
    (profilesRes.data || []).forEach((p: any) => {
      const cleanUser = p.username ? p.username.replace(/^@/, '') : null;
      authorMap.set(p.id, {
        name: cleanUser ? `@${cleanUser}` : (p.full_name || null),
        username: cleanUser,
        avatar: p.avatar_url || null,
      });
    });

    const enriched: DbWorkoutProgramWithStats[] = progList.map((p) => {
      const author = authorMap.get(p.author_id);
      return {
        ...p,
        author_name: author?.name || null,
        author_username: author?.username || null,
        author_avatar: author?.avatar || null,
        day_count: dayCounts.get(p.id) || 0,
        exercise_count: exCounts.get(p.id) || 0,
        bookmark_count: bmCounts.get(p.id) || 0,
      };
    });

    return {
      programs: enriched,
      total: count ?? 0,
    };
  }

  async getUserBookmarkIds(): Promise<Set<string>> {
    const user = this.authService.user;
    if (!user) return new Set();
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('bookmarks')
      .select('program_id')
      .eq('user_id', user.id);
    if (error) return new Set();
    return new Set((data || []).map((b: any) => b.program_id));
  }

  async getProgramById(id: string): Promise<DbWorkoutProgram & { days: DbDayWithExercises[]; author_name?: string | null; author_username?: string | null; author_avatar?: string | null }> {
    const supabase = this.supabaseService.supabase;

    const { data: program, error: programError } = await supabase
      .from('workout_programs')
      .select('*')
      .eq('id', id)
      .single();

    if (programError) {
      throw new Error(programError.message);
    }

    const prog = program as DbWorkoutProgram;
    const isOwner = this.authService.user?.id === prog.author_id;
    const isPublic = prog.is_public;

    if (!isPublic && !isOwner) {
      throw new Error('This program is private.');
    }

    // Resolve author name & avatar from auth state or profiles table
    let authorName: string | null = null;
    let authorUsername: string | null = null;
    let authorAvatar: string | null = null;

    if (prog.author_id) {
      if (this.authService.user?.id === prog.author_id) {
        const rawUsername = (this.authService.user.user_metadata?.['username'] as string | undefined) || null;
        authorUsername = rawUsername ? rawUsername.replace(/^@/, '') : null;
        authorName = authorUsername
          ? `@${authorUsername}`
          : (this.authService.user.user_metadata?.['full_name'] as string | undefined) ||
            this.authService.user.email?.split('@')[0] ||
            null;
        authorAvatar = this.authService.avatarUrl$.value || (this.authService.user.user_metadata?.['avatar_url'] as string | undefined) || null;
      }

      if (!authorName || !authorAvatar) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, username, avatar_url')
          .eq('id', prog.author_id)
          .maybeSingle();

        if (profile) {
          if (!authorUsername && profile.username) {
            authorUsername = profile.username.replace(/^@/, '');
          }
          if (!authorName) {
            authorName = profile.username ? `@${profile.username.replace(/^@/, '')}` : (profile.full_name || null);
          }
          if (!authorAvatar && profile.avatar_url) {
            authorAvatar = profile.avatar_url;
          }
        }
      }
    }

    const { data: days, error: daysError } = await supabase
      .from('workout_days')
      .select('*, exercises:workout_exercises(*, exercise:exercises(*))')
      .eq('program_id', id)
      .order('day_order', { ascending: true });

    if (daysError) {
      throw new Error(daysError.message);
    }

    const normalizedDays: DbDayWithExercises[] = (days ?? []).map((day) => ({
      id: day.id,
      program_id: day.program_id,
      day_name: day.day_name,
      day_notes: day.day_notes,
      day_order: day.day_order,
      created_at: day.created_at,
      exercises: this.sortExercises(day.exercises ?? []),
    }));

    return {
      ...prog,
      author_name: authorName,
      author_username: authorUsername,
      author_avatar: authorAvatar,
      days: normalizedDays,
    };
  }

  private sortExercises(exercises: (DbWorkoutExercise & { exercise: DbExercise | null })[]): (DbWorkoutExercise & { exercise: DbExercise | null })[] {
    return [...exercises].sort((a, b) => a.sort_order - b.sort_order);
  }

  private normalizeDifficulty(value: unknown): 'beginner' | 'intermediate' | 'advanced' {
    const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (raw === 'beginner' || raw === 'intermediate' || raw === 'advanced') {
      return raw;
    }
    return 'intermediate';
  }

  private normalizeTextArray(value: unknown, fallback: string[] = []): string[] {
    return normalizeProgramTextArray(value, fallback);
  }

  async createProgram(data: NewProgramData): Promise<DbWorkoutProgram> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to create a program.');
    }

    const supabase = this.supabaseService.supabase;

    const { data: program, error: programError } = await supabase
      .from('workout_programs')
      .insert({
        title: (data.title || 'Untitled Program').trim() || 'Untitled Program',
        description: data.description,
        cover_color: data.cover_color || '#6c5ce7',
        difficulty: this.normalizeDifficulty(data.difficulty),
        goal_category: this.normalizeTextArray(data.goal_category, ['hypertrophy']),
        author_id: user.id,
        is_public: data.is_public,
        generator_settings: data.generator_settings ?? null,
        tags: this.normalizeTextArray(data.generator_settings?.program_tags),
        schedule_days: this.normalizeTextArray(data.generator_settings?.schedule_days),
      })
      .select()
      .single();

    if (programError) {
      throw new Error(programError.message);
    }

    const prog = program as DbWorkoutProgram;

    if (data.days.length > 0) {
      const daysToInsert = data.days.map((day, index) => ({
        program_id: prog.id,
        day_name: day.day_name,
        day_notes: day.day_notes ?? null,
        day_order: index,
      }));

      const { error: daysError } = await supabase
        .from('workout_days')
        .insert(daysToInsert)
        .select();

      if (daysError) {
        await supabase.from('workout_programs').delete().eq('id', prog.id);
        throw new Error(daysError.message);
      }
    }

    return prog;
  }

  async saveGeneratedProgram(
    generated: {
      title: string;
      description?: string | null;
      days: Array<{
        day_name: string;
        exercises: Array<{
          exercise: { id: string; name_en?: string; name?: string };
          sets: number;
          reps: string;
          rest_seconds: number;
          notes?: string | null;
        }>;
      }>;
      generator_settings?: GeneratorSettings | null;
    },
    isPublic = true
  ): Promise<DbWorkoutProgram> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to save a program.');
    }

    const gs = generated.generator_settings as any;
    const programData: NewProgramData = {
      title: generated.title || 'Custom Routine',
      description: generated.description || null,
      cover_color: '#6c5ce7',
      difficulty: this.normalizeDifficulty(gs?.difficulty),
      goal_category: this.normalizeTextArray(gs?.goal_category, ['hypertrophy']),
      is_public: isPublic,
      generator_settings: generated.generator_settings,
      days: generated.days.map((d) => ({ day_name: d.day_name })),
    };

    const program = await this.createProgram(programData);

    const supabase = this.supabaseService.supabase;
    const { data: existingDays } = await supabase
      .from('workout_days')
      .select('id, day_name')
      .eq('program_id', program.id)
      .order('day_order', { ascending: true });

    if (!existingDays || existingDays.length === 0) {
      return program;
    }

    const dayMap = new Map(existingDays.map((d) => [d.day_name, d.id]));
    const allExercises: {
      day_id: string;
      exercise_id: string | null;
      sets: number;
      reps: string;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
    }[] = [];

    for (const genDay of generated.days) {
      const dayId = dayMap.get(genDay.day_name);
      if (!dayId) continue;

      for (let j = 0; j < genDay.exercises.length; j++) {
        const genEx = genDay.exercises[j];
        const isSynthetic = !genEx.exercise?.id || genEx.exercise.id.startsWith('imported_');
        const customName = genEx.exercise?.name_en || genEx.exercise?.name;
        const customNotes = isSynthetic
          ? [customName, genEx.notes].filter(Boolean).join(' — ') || null
          : (genEx.notes ?? null);

        allExercises.push({
          day_id: dayId,
          exercise_id: isSynthetic ? null : genEx.exercise.id,
          sets: Math.max(1, Math.round(genEx.sets)),
          reps: genEx.reps || '8-12',
          rest_seconds: Math.max(15, Math.round(genEx.rest_seconds || 90)),
          notes: customNotes,
          sort_order: j,
        });
      }
    }

    const BATCH_SIZE = 50;
    for (let i = 0; i < allExercises.length; i += BATCH_SIZE) {
      const batch = allExercises.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from('workout_exercises').insert(batch);
      if (error) {
        throw new Error(`Failed to insert exercises: ${error.message}`);
      }
    }

    return program;
  }

  async updateProgram(id: string, data: Partial<NewProgramData>): Promise<DbWorkoutProgram> {
    const supabase = this.supabaseService.supabase;

    const updates: Record<string, unknown> = {};
    if (data.title !== undefined) updates['title'] = data.title;
    if (data.description !== undefined) updates['description'] = data.description;
    if (data.cover_color !== undefined) updates['cover_color'] = data.cover_color;
    if (data.difficulty !== undefined) updates['difficulty'] = this.normalizeDifficulty(data.difficulty);
    if (data.goal_category !== undefined) updates['goal_category'] = this.normalizeTextArray(data.goal_category, ['hypertrophy']);
    if (data.is_public !== undefined) updates['is_public'] = data.is_public;
    if (data.generator_settings !== undefined) {
      updates['generator_settings'] = data.generator_settings;
      updates['tags'] = this.normalizeTextArray(data.generator_settings?.program_tags);
      updates['schedule_days'] = this.normalizeTextArray(data.generator_settings?.schedule_days);
    }

    const { data: program, error } = await supabase
      .from('workout_programs')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return program as DbWorkoutProgram;
  }

  async deleteProgram(id: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_programs').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  }

  async addDay(programId: string, dayName: string, dayNotes?: string | null): Promise<DbWorkoutDay> {
    const supabase = this.supabaseService.supabase;

    const { data: maxOrderDay } = await supabase
      .from('workout_days')
      .select('day_order')
      .eq('program_id', programId)
      .order('day_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = maxOrderDay ? (maxOrderDay.day_order as number) + 1 : 0;

    const { data, error } = await supabase
      .from('workout_days')
      .insert({
        program_id: programId,
        day_name: dayName,
        day_notes: dayNotes ?? null,
        day_order: nextOrder,
      })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as DbWorkoutDay;
  }

  async reorderDays(programId: string, orderedDayIds: string[]): Promise<void> {
    const supabase = this.supabaseService.supabase;

    const results = await Promise.all(
      orderedDayIds.map((id, index) =>
        supabase
          .from('workout_days')
          .update({ day_order: index })
          .eq('id', id)
          .eq('program_id', programId)
      )
    );

    for (const res of results) {
      if (res.error) {
        throw new Error(res.error.message);
      }
    }
  }

  async deleteDay(dayId: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_days').delete().eq('id', dayId);
    if (error) {
      throw new Error(error.message);
    }
  }

  async updateDay(dayId: string, data: { day_name?: string; day_notes?: string | null }): Promise<void> {
    const supabase = this.supabaseService.supabase;

    const updates: Record<string, unknown> = {};
    if (data.day_name !== undefined) updates['day_name'] = data.day_name;
    if (data.day_notes !== undefined) updates['day_notes'] = data.day_notes;

    const { error } = await supabase.from('workout_days').update(updates).eq('id', dayId);
    if (error) {
      throw new Error(error.message);
    }
  }

  async addExercise(
    dayId: string,
    exerciseId: string
  ): Promise<DbWorkoutExercise> {
    const supabase = this.supabaseService.supabase;

    const { data: maxOrder } = await supabase
      .from('workout_exercises')
      .select('sort_order')
      .eq('day_id', dayId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = maxOrder ? (maxOrder as any).sort_order + 1 : 0;

    const { data, error } = await supabase
      .from('workout_exercises')
      .insert({
        day_id: dayId,
        exercise_id: exerciseId,
        sets: 3,
        reps: '8-12',
        rest_seconds: 90,
        notes: null,
        sort_order: nextOrder,
      })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as DbWorkoutExercise;
  }

  async updateExercise(
    exerciseId: string,
    data: Partial<Pick<DbWorkoutExercise, 'exercise_id' | 'sets' | 'reps' | 'rest_seconds' | 'notes' | 'sort_order'>>
  ): Promise<void> {
    const supabase = this.supabaseService.supabase;

    const updates: Record<string, unknown> = {};
    if (data.exercise_id !== undefined) updates['exercise_id'] = data.exercise_id;
    if (data.sets !== undefined) updates['sets'] = data.sets;
    if (data.reps !== undefined) updates['reps'] = data.reps;
    if (data.rest_seconds !== undefined) updates['rest_seconds'] = data.rest_seconds;
    if (data.notes !== undefined) updates['notes'] = data.notes;
    if (data.sort_order !== undefined) updates['sort_order'] = data.sort_order;

    const { error } = await supabase
      .from('workout_exercises')
      .update(updates)
      .eq('id', exerciseId);

    if (error) {
      throw new Error(error.message);
    }
  }

  async reorderExercises(dayId: string, orderedIds: string[]): Promise<void> {
    const supabase = this.supabaseService.supabase;

    const results = await Promise.all(
      orderedIds.map((id, index) =>
        supabase
          .from('workout_exercises')
          .update({ sort_order: index })
          .eq('id', id)
          .eq('day_id', dayId)
      )
    );

    for (const res of results) {
      if (res.error) {
        throw new Error(res.error.message);
      }
    }
  }

  async removeExercise(exerciseId: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_exercises').delete().eq('id', exerciseId);
    if (error) {
      throw new Error(error.message);
    }
  }

  async getExercisesByIds(ids: string[]): Promise<DbExercise[]> {
    return this.catalogService.getByIds(ids);
  }

  async cloneProgram(sourceId: string, modifications?: Partial<NewProgramData>): Promise<DbWorkoutProgram> {
    const source = await this.getProgramById(sourceId);
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to clone a program.');
    }

    const newTitle = modifications?.title ?? await this.getNextVersionTitle(source.title, user.id);
    const coverColor = modifications?.cover_color ?? source.cover_color;
    const isPublic = modifications?.is_public ?? false;

    const supabase = this.supabaseService.supabase;

    const { data: program, error: programError } = await supabase
      .from('workout_programs')
      .insert({
        title: newTitle,
        description: source.description,
        cover_color: coverColor,
        difficulty: source.difficulty,
        goal_category: source.goal_category,
        author_id: user.id,
        is_public: isPublic,
        generator_settings: source.generator_settings ?? null,
      })
      .select()
      .single();

    if (programError) {
      throw new Error(programError.message);
    }

    const prog = program as DbWorkoutProgram;

    const daysToInsert = source.days.map((day) => ({
      program_id: prog.id,
      day_name: day.day_name,
      day_order: day.day_order,
    }));

    const { data: newDays, error: daysError } = await supabase
      .from('workout_days')
      .insert(daysToInsert)
      .select();

    if (daysError) {
      await supabase.from('workout_programs').delete().eq('id', prog.id);
      throw new Error(daysError.message);
    }

    const dayIdMap = new Map<string, string>();
    const createdDays = (newDays as DbWorkoutDay[]) || [];
    source.days.forEach((original, index) => {
      const matched = createdDays.find((d) => d.day_order === original.day_order) || createdDays[index];
      if (matched) {
        dayIdMap.set(original.id, matched.id);
      }
    });

    const allExercises: {
      program_id: string;
      day_id: string;
      day_order: number;
      exercise_id: string | null;
      sets: number;
      reps: string | null;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
    }[] = [];

    for (const originalDay of source.days) {
      const newDayId = dayIdMap.get(originalDay.id);
      for (const ex of originalDay.exercises) {
        allExercises.push({
          program_id: prog.id,
          day_id: newDayId!,
          day_order: originalDay.day_order,
          exercise_id: ex.exercise_id,
          sets: ex.sets,
          reps: ex.reps,
          rest_seconds: ex.rest_seconds,
          notes: ex.notes,
          sort_order: ex.sort_order,
        });
      }
    }

    // Insert in batches to stay within payload limits
    const BATCH_SIZE = 50;
    for (let i = 0; i < allExercises.length; i += BATCH_SIZE) {
      const batch = allExercises.slice(i, i + BATCH_SIZE).map(({ program_id: _p, day_order: _d, ...rest }) => rest);
      const { error: exError } = await supabase.from('workout_exercises').insert(batch);
      if (exError) {
        await supabase.from('workout_programs').delete().eq('id', prog.id);
        throw new Error(exError.message);
      }
    }

    await supabase
      .from('workout_programs')
      .update({ clone_count: (source.clone_count ?? 0) + 1 })
      .eq('id', sourceId);

    return prog;
  }

  private async getNextVersionTitle(sourceTitle: string, userId: string): Promise<string> {
    const supabase = this.supabaseService.supabase;

    // Strip trailing version number from source title to get base title
    // e.g., "program 2" → "program", "program" → "program"
    const baseTitleMatch = sourceTitle.match(/^(.+?)\s*\d+$/);
    const baseTitle = baseTitleMatch ? baseTitleMatch[1] : sourceTitle;

    // Get all programs for this user that start with the base title
    const { data: programs } = await supabase
      .from('workout_programs')
      .select('title')
      .eq('author_id', userId)
      .ilike('title', `${baseTitle}%`);

    if (!programs || programs.length === 0) {
      return `${baseTitle} 2`;
    }

    // Extract version numbers from titles like "program 2", "program 3", etc.
    const versionNumbers = programs
      .map(p => p.title)
      .filter(title => title.startsWith(baseTitle))
      .map(title => {
        const match = title.match(new RegExp(`^${this.escapeRegex(baseTitle)}\\s*(\\d+)$`));
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(num => num > 0);

    const maxVersion = Math.max(...versionNumbers, 1);
    return `${baseTitle} ${maxVersion + 1}`;
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  async bookmarkProgram(programId: string): Promise<DbBookmark> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to bookmark a program.');
    }

    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('bookmarks')
      .insert({ user_id: user.id, program_id: programId })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as DbBookmark;
  }

  async unbookmarkProgram(programId: string): Promise<void> {
    const user = this.authService.user;
    if (!user) return;

    const supabase = this.supabaseService.supabase;
    const { error } = await supabase
      .from('bookmarks')
      .delete()
      .eq('user_id', user.id)
      .eq('program_id', programId);

    if (error) {
      throw new Error(error.message);
    }
  }

  async isBookmarked(programId: string): Promise<boolean> {
    const user = this.authService.user;
    if (!user) return false;

    const supabase = this.supabaseService.supabase;
    const { count, error } = await supabase
      .from('bookmarks')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    if (error) return false;
    return count != null && count > 0;
  }

  async getSavedPrograms(): Promise<DbWorkoutProgramWithStats[]> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in.');
    }

    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('bookmarks')
      .select('program:workout_programs!inner(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    // Fetch author details for each program
    const programs = data?.map((row: any) => row.program).filter(Boolean) ?? [];
    if (programs.length === 0) return [];

    const programIds = programs.map((p: any) => p.id);
    const authorIds = [...new Set(programs.map((p: any) => p.author_id).filter(Boolean))];

    let authorMap = new Map<string, { name: string | null; username: string | null; avatar_url: string | null }>();
    if (authorIds.length > 0) {
      const { data: authors } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .in('id', authorIds);
      authorMap = new Map(
        (authors ?? []).map((a: any) => {
          const cleanUser = a.username ? a.username.replace(/^@/, '') : null;
          return [
            a.id,
            {
              name: cleanUser ? `@${cleanUser}` : (a.full_name || null),
              username: cleanUser,
              avatar_url: a.avatar_url || null,
            },
          ];
        })
      );
    }

    // Fetch day counts
    const { data: dayCounts } = await supabase
      .from('workout_days')
      .select('program_id, id')
      .in('program_id', programIds);

    const dayCountMap = new Map<string, number>();
    const dayIdList: string[] = [];
    const dayToProg = new Map<string, string>();
    dayCounts?.forEach((d: any) => {
      dayCountMap.set(d.program_id, (dayCountMap.get(d.program_id) ?? 0) + 1);
      dayIdList.push(d.id);
      dayToProg.set(d.id, d.program_id);
    });

    // Fetch exercise counts
    const exerciseCountMap = new Map<string, number>();
    if (dayIdList.length > 0) {
      const { data: exerciseCounts } = await supabase
        .from('workout_exercises')
        .select('day_id')
        .in('day_id', dayIdList);

      exerciseCounts?.forEach((e: any) => {
        const pid = dayToProg.get(e.day_id);
        if (pid) {
          exerciseCountMap.set(pid, (exerciseCountMap.get(pid) ?? 0) + 1);
        }
      });
    }

    // Fetch bookmark counts
    const { data: bookmarks } = await supabase
      .from('bookmarks')
      .select('program_id')
      .in('program_id', programIds);

    const bookmarkCountMap = new Map<string, number>();
    bookmarks?.forEach((b: any) => {
      bookmarkCountMap.set(b.program_id, (bookmarkCountMap.get(b.program_id) ?? 0) + 1);
    });

    return programs.map((p: any) => {
      const author = authorMap.get(p.author_id);
      return {
        ...p,
        author_name: author?.name ?? null,
        author_username: author?.username ?? null,
        author_avatar: author?.avatar_url ?? null,
        day_count: dayCountMap.get(p.id) ?? 0,
        exercise_count: exerciseCountMap.get(p.id) ?? 0,
        bookmark_count: bookmarkCountMap.get(p.id) ?? 0,
      };
    });
  }

  async getUserPrograms(userId?: string): Promise<DbWorkoutProgramWithStats[]> {
    const targetId = userId ?? this.authService.user?.id;
    if (!targetId) {
      throw new Error('No user specified.');
    }

    const supabase = this.supabaseService.supabase;

    // 1. Fetch programs without author join first
    const { data: programs, error } = await supabase
      .from('workout_programs')
      .select('*')
      .eq('author_id', targetId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const programList = (programs as any[] ?? []);
    if (programList.length === 0) return [];

    // 2. Fetch day counts for all programs
    const programIds = programList.map(p => p.id);
    const { data: dayCounts } = await supabase
      .from('workout_days')
      .select('program_id, id')
      .in('program_id', programIds);

    const dayCountMap = new Map<string, number>();
    dayCounts?.forEach((d: any) => {
      dayCountMap.set(d.program_id, (dayCountMap.get(d.program_id) ?? 0) + 1);
    });

    // 3. Fetch exercise counts for all programs
    const { data: dayIds } = await supabase
      .from('workout_days')
      .select('id, program_id')
      .in('program_id', programIds);

    const dayIdList = dayIds?.map((d: any) => d.id) ?? [];
    let exerciseCountMap = new Map<string, number>();

    if (dayIdList.length > 0) {
      const { data: exerciseCounts } = await supabase
        .from('workout_exercises')
        .select('day_id')
        .in('day_id', dayIdList);

      exerciseCounts?.forEach((e: any) => {
        const day = dayIds?.find((d: any) => d.id === e.day_id);
        if (day) {
          exerciseCountMap.set(day.program_id, (exerciseCountMap.get(day.program_id) ?? 0) + 1);
        }
      });
    }

    // 4. Fetch bookmark counts for all programs
    const { data: bookmarks } = await supabase
      .from('bookmarks')
      .select('program_id')
      .in('program_id', programIds);

    const bookmarkCountMap = new Map<string, number>();
    bookmarks?.forEach((b: any) => {
      bookmarkCountMap.set(b.program_id, (bookmarkCountMap.get(b.program_id) ?? 0) + 1);
    });

    // 5. Fetch author profile details
    let authorUsername: string | null = null;
    let authorName: string | null = null;
    let authorAvatar: string | null = null;

    if (this.authService.user?.id === targetId) {
      const user = this.authService.user;
      const rawUser = (user.user_metadata?.['username'] as string | undefined) || null;
      authorUsername = rawUser ? rawUser.replace(/^@/, '') : null;
      authorName = authorUsername
        ? `@${authorUsername}`
        : (user.user_metadata?.['full_name'] as string | undefined) || user.email?.split('@')[0] || 'Athlete';
      authorAvatar = this.authService.avatarUrl$.value || (user.user_metadata?.['avatar_url'] as string | undefined) || null;
    }

    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('username, full_name, avatar_url')
        .eq('id', targetId)
        .maybeSingle();

      if (prof) {
        if (prof.username) {
          authorUsername = prof.username.replace(/^@/, '');
          authorName = `@${authorUsername}`;
        } else if (!authorName && prof.full_name) {
          authorName = prof.full_name;
        }
        if (prof.avatar_url) {
          authorAvatar = prof.avatar_url;
        }
      }
    } catch {}

    return programList.map(p => ({
      ...p,
      author_name: authorName,
      author_username: authorUsername,
      author_avatar: authorAvatar,
      day_count: dayCountMap.get(p.id) ?? 0,
      exercise_count: exerciseCountMap.get(p.id) ?? 0,
      bookmark_count: bookmarkCountMap.get(p.id) ?? 0,
    }));
  }

  async getBookmarkedPrograms(): Promise<DbWorkoutProgramWithStats[]> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in.');
    }

    const supabase = this.supabaseService.supabase;

    // 1. Fetch bookmarks with program
    const { data: bookmarks, error } = await supabase
      .from('bookmarks')
      .select(`
        program:workout_programs!inner(*)
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const programs = bookmarks?.map((b: any) => b.program).filter(Boolean) ?? [];
    if (programs.length === 0) return [];

    const programIds = programs.map(p => p.id);
    const authorIds = [...new Set(programs.map((p: any) => p.author_id).filter(Boolean))];

    // Fetch author details
    let authorMap = new Map<string, { name: string | null; username: string | null; avatar_url: string | null }>();
    if (authorIds.length > 0) {
      const { data: authors } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .in('id', authorIds);
      authorMap = new Map(
        (authors ?? []).map((a: any) => {
          const cleanUser = a.username ? a.username.replace(/^@/, '') : null;
          return [
            a.id,
            {
              name: cleanUser ? `@${cleanUser}` : (a.full_name || null),
              username: cleanUser,
              avatar_url: a.avatar_url || null,
            },
          ];
        })
      );
    }

    // 2. Fetch day counts
    const { data: dayCounts } = await supabase
      .from('workout_days')
      .select('program_id, id')
      .in('program_id', programIds);

    const dayCountMap = new Map<string, number>();
    dayCounts?.forEach((d: any) => {
      dayCountMap.set(d.program_id, (dayCountMap.get(d.program_id) ?? 0) + 1);
    });

    // 3. Fetch exercise counts
    const { data: dayIds } = await supabase
      .from('workout_days')
      .select('id, program_id')
      .in('program_id', programIds);

    const dayIdList = dayIds?.map((d: any) => d.id) ?? [];
    let exerciseCountMap = new Map<string, number>();

    if (dayIdList.length > 0) {
      const { data: exerciseCounts } = await supabase
        .from('workout_exercises')
        .select('day_id')
        .in('day_id', dayIdList);

      exerciseCounts?.forEach((e: any) => {
        const day = dayIds?.find((d: any) => d.id === e.day_id);
        if (day) {
          exerciseCountMap.set(day.program_id, (exerciseCountMap.get(day.program_id) ?? 0) + 1);
        }
      });
    }

    return programs.map(p => {
      const author = authorMap.get(p.author_id);
      return {
        ...p,
        author_name: author?.name ?? null,
        author_username: author?.username ?? null,
        author_avatar: author?.avatar_url ?? null,
        day_count: dayCountMap.get(p.id) ?? 0,
        exercise_count: exerciseCountMap.get(p.id) ?? 0,
      };
    });
  }

  async reportProgram(programId: string, reason: string): Promise<DbReport> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to report a program.');
    }

    const supabase = this.supabaseService.supabase;

    const { data: existing, error: checkError } = await supabase
      .from('reports')
      .select('id')
      .eq('user_id', user.id)
      .eq('program_id', programId)
      .maybeSingle();

    if (checkError) {
      throw new Error(checkError.message);
    }

    if (existing) {
      throw new Error('You have already reported this program.');
    }

    const { data, error } = await supabase
      .from('reports')
      .insert({
        user_id: user.id,
        program_id: programId,
        reason,
      })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as DbReport;
  }

  private mapProgramCards(data: unknown[]): DbWorkoutProgramWithStats[] {
    if (!Array.isArray(data)) return [];

    return data
      .map((row: any) => row.program)
      .filter(Boolean)
      .map((row: any) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        cover_color: row.cover_color,
        difficulty: row.difficulty,
        goal_category: row.goal_category,
        author_id: row.author?.id ?? row.author_id,
        author_name: row.author?.name ?? null,
        author_avatar: row.author?.avatar_url ?? null,
        is_public: row.is_public,
        clone_count: row.clone_count,
        bookmark_count: row.bookmark_count,
        day_count: row.day_count,
        exercise_count: row.exercise_count,
        generator_settings: row.generator_settings ?? null,
        tags: row.tags ?? [],
        schedule_days: row.schedule_days ?? [],
        created_at: row.created_at,
        updated_at: row.updated_at,
      }));
  }

  calculateDayDuration(exercises: DbWorkoutExercise[]): number {
    return exercises.reduce((total, ex) => {
      const workSets = ex.sets > 0 ? ex.sets - 1 : 0;
      return total + ex.sets * ex.rest_seconds + workSets * 45;
    }, 0);
  }

  estimateProgramDuration(exercises: DbWorkoutExercise[]): number {
    return Math.ceil(this.calculateDayDuration(exercises) / 60);
  }
}

export { ProgramGeneratorService } from './program-generator.service';
export type { DbWorkoutProgramWithStats } from '../models/database.types';
