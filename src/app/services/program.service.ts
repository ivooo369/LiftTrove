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
import { ReportCategory, validateCleanText } from '../shared/content-moderation';
import type {
  DiscoveryFilterOptions,
  NewProgramData,
  ProgramPage,
  ProgramQuery,
  ProgramSortBy,
} from '../models/interfaces';
export type {
  DiscoveryFilterOptions,
  NewProgramData,
  ProgramPage,
  ProgramQuery,
  ProgramSortBy,
} from '../models/interfaces';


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
  /** Cached detection of `workout_exercises.is_warmup` availability in the active Supabase schema. */
  private supportsIsWarmupColumn: boolean | null = null;

  /** Monotonic counter incremented on mutations so list views skip redundant refetches when nothing changed. */
  private _mutationVersion = 0;
  private cachedDiscoveryFilterOptions: { version: number; data: DiscoveryFilterOptions } | null = null;
  get mutationVersion(): number {
    return this._mutationVersion;
  }

  private bumpMutationVersion(): void {
    this._mutationVersion++;
  }

  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
    private catalogService: ExerciseCatalogService
  ) {}

  private static readonly PROGRAM_CARD_SELECT =
    'id, author_id, title, description, difficulty, goal_category, is_public, is_archived, clone_count, schedule_days, created_at, updated_at, generator_settings';

  private static readonly PUBLIC_PROGRAM_CARD_SELECT =
    `${ProgramService.PROGRAM_CARD_SELECT}, author_name, author_username, author_avatar, author_tier, day_count, exercise_count, bookmark_count`;

  private static readonly PUBLIC_PROGRAM_CARD_SELECT_LEGACY =
    `${ProgramService.PROGRAM_CARD_SELECT}, author_name, author_username, author_avatar, day_count, exercise_count, bookmark_count`;

  private sanitizeOrSearch(raw: string): string {
    return raw.trim().replace(/[(),*]/g, ' ').replace(/[%_]/g, '\\$&').trim();
  }

  private escapeLike(raw: string): string {
    return raw.replace(/[%_\\]/g, '\\$&');
  }

  private buildPublicProgramsQuery(selectCols: string, query: ProgramQuery, from: number, to: number) {
    const supabase = this.supabaseService.supabase;
    let builder = supabase
      .from('public_programs_with_stats')
      .select(selectCols, { count: 'exact' })
      .range(from, to);

    const cleanSearch = this.sanitizeOrSearch(query.search);
    if (cleanSearch) {
      const search = `%${cleanSearch}%`;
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
    return builder.order(sortCol, { ascending: query.sortAsc });
  }

  async getDiscoveryFilterOptions(): Promise<DiscoveryFilterOptions> {
    if (
      this.cachedDiscoveryFilterOptions &&
      this.cachedDiscoveryFilterOptions.version === this._mutationVersion
    ) {
      return this.cachedDiscoveryFilterOptions.data;
    }

    const empty: DiscoveryFilterOptions = {
      total: 0,
      goals: {},
      difficulty: {},
      durations: {},
      daysBucket: {},
      splitType: {},
      equipment: {},
      focusMuscles: {},
      volumeLevel: {},
      sessionLength: {},
      exerciseVolume: {},
      features: {},
      creatorTier: {},
    };

    try {
      const { data, error } = await this.supabaseService.supabase.rpc('get_discovery_filter_options');
      if (error || !data) return empty;
      const normalized = { ...empty, ...(data as Partial<DiscoveryFilterOptions>) };
      this.cachedDiscoveryFilterOptions = { version: this._mutationVersion, data: normalized };
      return normalized;
    } catch {
      return empty;
    }
  }

  private normalizeFilterTokens(values?: string[]): string[] | null {
    if (!values || values.length === 0) return null;
    const cleaned = values.map((v) => v.trim().toLowerCase().replace(/-/g, '_')).filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  }

  async getPublicPrograms(query: ProgramQuery): Promise<ProgramPage> {
    const supabase = this.supabaseService.supabase;
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('search_public_programs', {
        p_page: query.page,
        p_page_size: query.pageSize,
        p_search: query.search?.trim() || '',
        p_goals: query.goal?.length ? query.goal : null,
        p_difficulties: query.difficulty?.length ? query.difficulty.map((d) => d.toLowerCase()) : null,
        p_durations: query.durations?.length ? query.durations : null,
        p_days_buckets: query.daysBuckets?.length ? query.daysBuckets : null,
        p_split_types: query.splitTypes?.length ? query.splitTypes.map((s) => s.toLowerCase()) : null,
        p_equipment: this.normalizeFilterTokens(query.equipment),
        p_focus_muscles: this.normalizeFilterTokens(query.focusMuscles),
        p_volume_levels: query.volumeLevels?.length ? query.volumeLevels : null,
        p_session_lengths: query.sessionLengths?.length ? query.sessionLengths : null,
        p_exercise_volumes: query.exerciseVolumes?.length ? query.exerciseVolumes : null,
        p_features: query.features?.length ? query.features : null,
        p_creator_tiers: query.creatorTiers?.length ? query.creatorTiers : null,
        p_author_ids: query.authorIds?.length ? query.authorIds : null,
        p_sort_by: query.sortBy || 'newest',
      });

      if (!rpcError && Array.isArray(rpcData)) {
        const total = rpcData.length > 0 ? Number((rpcData[0] as any).total_count ?? rpcData.length) : 0;
        const programs: DbWorkoutProgramWithStats[] = rpcData.map((row: any) => {
          const { total_count: _ignored, ...rest } = row;
          if (rest.author_username) {
            const clean = String(rest.author_username).replace(/^@/, '');
            rest.author_username = clean;
            rest.author_name = `@${clean}`;
          }
          return rest as DbWorkoutProgramWithStats;
        });
        return { programs, total };
      }

      let { data, count, error } = await this.buildPublicProgramsQuery(
        ProgramService.PUBLIC_PROGRAM_CARD_SELECT,
        query,
        from,
        to
      );

      if (error && error.message?.toLowerCase().includes('author_tier')) {
        const legacyRes = await this.buildPublicProgramsQuery(
          ProgramService.PUBLIC_PROGRAM_CARD_SELECT_LEGACY,
          query,
          from,
          to
        );
        data = legacyRes.data;
        count = legacyRes.count;
        error = legacyRes.error;
      }

      if (error) {
        return await this.getPublicProgramsFallback(query);
      }

      const rawPrograms = (data as unknown as DbWorkoutProgramWithStats[]) ?? [];
      rawPrograms.forEach((p) => {
        if (p.author_username) {
          const clean = p.author_username.replace(/^@/, '');
          p.author_username = clean;
          p.author_name = `@${clean}`;
        }
      });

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
      .select(ProgramService.PROGRAM_CARD_SELECT, { count: 'exact' })
      .eq('is_public', true);

    const cleanSearch = this.sanitizeOrSearch(query.search);
    if (cleanSearch) {
      const search = `%${cleanSearch}%`;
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

    const enriched = await this.enrichProgramStats((programs as any[]) || []);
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

  async getProgramById(id: string): Promise<DbWorkoutProgram & { days: DbDayWithExercises[]; author_name?: string | null; author_username?: string | null; author_avatar?: string | null; author_tier?: string | null }> {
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

    // Resolve author name, avatar, and subscription tier from auth state / profiles table
    let authorName: string | null = null;
    let authorUsername: string | null = null;
    let authorAvatar: string | null = null;
    let authorTier: string | null = null;

      if (prog.author_id && this.authService.user?.id === prog.author_id) {
        const rawUsername = (this.authService.user.user_metadata?.['username'] as string | undefined) || null;
        authorUsername = rawUsername ? rawUsername.replace(/^@/, '') : null;
        authorName = authorUsername
          ? `@${authorUsername}`
          : (this.authService.user.user_metadata?.['full_name'] as string | undefined) ||
            this.authService.user.email?.split('@')[0] ||
            null;
        authorAvatar = this.authService.avatarUrl$.value || (this.authService.user.user_metadata?.['avatar_url'] as string | undefined) || null;
      }

      const needsProfileFetch = Boolean(prog.author_id);

      const fetchAuthorProfile = async () => {
        if (!prog.author_id) return { data: null };
        const res = await supabase
          .from('profiles')
          .select('full_name, username, avatar_url, subscription_tier')
          .eq('id', prog.author_id)
          .maybeSingle();
        if (res.error && res.error.message?.toLowerCase().includes('subscription_tier')) {
          return await supabase
            .from('profiles')
            .select('full_name, username, avatar_url')
            .eq('id', prog.author_id)
            .maybeSingle();
        }
        return res;
      };

      const [profileRes, daysRes] = await Promise.all([
        needsProfileFetch ? fetchAuthorProfile() : Promise.resolve({ data: null }),
        supabase
          .from('workout_days')
          .select('*, exercises:workout_exercises(*)')
          .eq('program_id', id)
          .order('day_order', { ascending: true }),
      ]);

      const profile = profileRes.data as any;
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
        authorTier = profile.subscription_tier ?? null;
      }

    if (daysRes.error) {
      throw new Error(daysRes.error.message);
    }

    const rawDays = daysRes.data ?? [];
    const exerciseIdSet = new Set<string>();
    for (const day of rawDays as any[]) {
      for (const ex of day.exercises ?? []) {
        if (ex.exercise_id) exerciseIdSet.add(ex.exercise_id);
      }
    }
    const exerciseIds = Array.from(exerciseIdSet);

    const exerciseList = exerciseIds.length > 0 ? await this.catalogService.getByIds(exerciseIds) : [];
    const exerciseMap = new Map<string, DbExercise>(exerciseList.map((ex) => [ex.id, ex]));

    const normalizedDays: DbDayWithExercises[] = rawDays.map((day: any) => ({
      id: day.id,
      program_id: day.program_id,
      day_name: day.day_name,
      day_notes: day.day_notes,
      day_order: day.day_order,
      created_at: day.created_at,
      exercises: this.sortExercises(
        (day.exercises ?? []).map((we: any) => ({
          ...we,
          exercise: exerciseMap.get(we.exercise_id) ?? null,
        }))
      ),
    }));

    return {
      ...prog,
      author_name: authorName,
      author_username: authorUsername,
      author_avatar: authorAvatar,
      author_tier: authorTier,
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

  private assertCleanProgramFields(fields: {
    title?: string | null;
    description?: string | null;
    tags?: string[] | null;
    days?: Array<{ day_name?: string | null; day_notes?: string | null }>;
  }): void {
    const titleErr = validateCleanText(fields.title, {
      fieldLabel: 'Program title',
      maxLength: 120,
      blockLinks: true,
    });
    if (titleErr) throw new Error(titleErr);

    const descErr = validateCleanText(fields.description, {
      fieldLabel: 'Program description',
      maxLength: 2000,
    });
    if (descErr) throw new Error(descErr);

    for (const tag of fields.tags || []) {
      const tagErr = validateCleanText(tag, {
        fieldLabel: 'Program tag',
        maxLength: 40,
        blockLinks: true,
      });
      if (tagErr) throw new Error(tagErr);
    }

    for (const d of fields.days || []) {
      const dayErr = validateCleanText(d.day_name, {
        fieldLabel: 'Day name',
        maxLength: 80,
        blockLinks: true,
      });
      if (dayErr) throw new Error(dayErr);

      const dayNotesErr = validateCleanText(d.day_notes, {
        fieldLabel: 'Day notes',
        maxLength: 500,
      });
      if (dayNotesErr) throw new Error(dayNotesErr);
    }
  }

  async createProgram(data: NewProgramData): Promise<DbWorkoutProgram> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to create a program.');
    }

    const tags = this.normalizeTextArray(data.generator_settings?.program_tags);
    this.assertCleanProgramFields({
      title: data.title,
      description: data.description,
      tags,
      days: data.days,
    });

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

    this.bumpMutationVersion();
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
          is_warmup?: boolean;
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

    const allExercises: {
      day_id: string;
      exercise_id: string | null;
      sets: number;
      reps: string;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
      is_warmup: boolean;
    }[] = [];

    for (let dayIdx = 0; dayIdx < generated.days.length; dayIdx++) {
      const genDay = generated.days[dayIdx];
      const dayId = existingDays[dayIdx]?.id;
      if (!dayId) continue;

      for (let j = 0; j < genDay.exercises.length; j++) {
        const genEx = genDay.exercises[j];
        const isSynthetic = !genEx.exercise?.id || genEx.exercise.id.startsWith('imported_');
        const customName = genEx.exercise?.name_en || genEx.exercise?.name;
        const customNotes = isSynthetic
          ? [customName, genEx.notes].filter(Boolean).join(' - ') || null
          : (genEx.notes ?? null);

        allExercises.push({
          day_id: dayId,
          exercise_id: isSynthetic ? null : genEx.exercise.id,
          sets: Math.max(1, Math.round(genEx.sets)),
          reps: genEx.reps || '8-12',
          rest_seconds: Math.max(15, Math.round(genEx.rest_seconds || 90)),
          notes: customNotes,
          sort_order: j,
          is_warmup: !!genEx.is_warmup,
        });
      }
    }

    await this.insertWorkoutExercisesBatch(allExercises);

    return program;
  }

  /**
   * Inserts workout_exercises in batches, gracefully stripping `is_warmup` if the database
   * has not yet run migration `0040_workout_exercises_is_warmup.sql`.
   */
  async insertWorkoutExercisesBatch(
    rows: Array<{
      day_id: string;
      exercise_id: string | null;
      sets: number;
      reps: string | null;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
      is_warmup?: boolean;
    }>
  ): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const BATCH_SIZE = 50;
    let stripWarmup = this.supportsIsWarmupColumn === false;

    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const slice = rows.slice(i, i + BATCH_SIZE);
      for (const r of slice) {
        const notesErr = validateCleanText(r.notes, { fieldLabel: 'Exercise notes', maxLength: 500 });
        if (notesErr) throw new Error(notesErr);
      }
      const payload = stripWarmup ? this.omitIsWarmupColumn(slice) : slice;
      const { error } = await supabase.from('workout_exercises').insert(payload);

      if (!error && !stripWarmup && this.supportsIsWarmupColumn === null) {
        this.supportsIsWarmupColumn = true;
      }

      if (error && !stripWarmup && /is_warmup/i.test(error.message)) {
        stripWarmup = true;
        this.supportsIsWarmupColumn = false;
        const retry = await supabase.from('workout_exercises').insert(this.omitIsWarmupColumn(slice));
        if (retry.error) {
          throw new Error(`Failed to insert exercises: ${retry.error.message}`);
        }
        continue;
      }

      if (error) {
        throw new Error(`Failed to insert exercises: ${error.message}`);
      }
    }
  }

  private omitIsWarmupColumn<T extends { is_warmup?: boolean; notes: string | null }>(rows: T[]) {
    return rows.map(({ is_warmup, ...rest }) => ({
      ...rest,
      notes: is_warmup && !(rest.notes ?? '').toLowerCase().includes('warm-up')
        ? (rest.notes ? `Warm-Up • ${rest.notes}` : 'Warm-Up')
        : rest.notes,
    }));
  }

  async updateProgram(id: string, data: Partial<NewProgramData>): Promise<DbWorkoutProgram> {
    const supabase = this.supabaseService.supabase;
    const tags =
      data.generator_settings !== undefined
        ? this.normalizeTextArray(data.generator_settings?.program_tags)
        : undefined;
    this.assertCleanProgramFields({
      title: data.title,
      description: data.description,
      tags,
    });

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

    this.bumpMutationVersion();
    return program as DbWorkoutProgram;
  }

  async deleteProgram(id: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_programs').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
  }

  async addDay(programId: string, dayName: string, dayNotes?: string | null): Promise<DbWorkoutDay> {
    const supabase = this.supabaseService.supabase;
    this.assertCleanProgramFields({ days: [{ day_name: dayName, day_notes: dayNotes }] });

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

    this.bumpMutationVersion();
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
    this.bumpMutationVersion();
  }

  async deleteDay(dayId: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_days').delete().eq('id', dayId);
    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
  }

  async updateDay(dayId: string, data: { day_name?: string; day_notes?: string | null }): Promise<void> {
    const supabase = this.supabaseService.supabase;
    this.assertCleanProgramFields({ days: [{ day_name: data.day_name, day_notes: data.day_notes }] });

    const updates: Record<string, unknown> = {};
    if (data.day_name !== undefined) updates['day_name'] = data.day_name;
    if (data.day_notes !== undefined) updates['day_notes'] = data.day_notes;

    const { error } = await supabase.from('workout_days').update(updates).eq('id', dayId);
    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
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

    this.bumpMutationVersion();
    return data as DbWorkoutExercise;
  }

  async updateExercise(
    exerciseId: string,
    data: Partial<Pick<DbWorkoutExercise, 'exercise_id' | 'sets' | 'reps' | 'rest_seconds' | 'notes' | 'sort_order' | 'is_warmup'>>
  ): Promise<void> {
    const supabase = this.supabaseService.supabase;

    const updates: Record<string, unknown> = {};
    if (data.exercise_id !== undefined) updates['exercise_id'] = data.exercise_id;
    if (data.sets !== undefined) updates['sets'] = data.sets;
    if (data.reps !== undefined) updates['reps'] = data.reps;
    if (data.rest_seconds !== undefined) updates['rest_seconds'] = data.rest_seconds;
    if (data.notes !== undefined) {
      const notesErr = validateCleanText(data.notes, { fieldLabel: 'Exercise notes', maxLength: 500 });
      if (notesErr) throw new Error(notesErr);
      updates['notes'] = data.notes;
    }
    if (data.sort_order !== undefined) updates['sort_order'] = data.sort_order;
    if (data.is_warmup !== undefined && this.supportsIsWarmupColumn !== false) {
      updates['is_warmup'] = data.is_warmup;
    }

    if (Object.keys(updates).length === 0) return;

    const { error } = await supabase
      .from('workout_exercises')
      .update(updates)
      .eq('id', exerciseId);

    if (!error && updates['is_warmup'] !== undefined && this.supportsIsWarmupColumn === null) {
      this.supportsIsWarmupColumn = true;
    }

    if (error && updates['is_warmup'] !== undefined && /is_warmup/i.test(error.message)) {
      this.supportsIsWarmupColumn = false;
      const { is_warmup: _ignored, ...fallbackUpdates } = updates;
      if (Object.keys(fallbackUpdates).length > 0) {
        const retry = await supabase.from('workout_exercises').update(fallbackUpdates).eq('id', exerciseId);
        if (retry.error) throw new Error(retry.error.message);
      }
      this.bumpMutationVersion();
      return;
    }

    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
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
    this.bumpMutationVersion();
  }

  async removeExercise(exerciseId: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase.from('workout_exercises').delete().eq('id', exerciseId);
    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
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
        tags: modifications?.generator_settings?.program_tags ?? source.tags ?? [],
        schedule_days: modifications?.generator_settings?.schedule_days ?? source.schedule_days ?? [],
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
      day_notes: day.day_notes ?? null,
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
      is_warmup: boolean;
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
          is_warmup: !!ex.is_warmup,
        });
      }
    }

    try {
      const strippedRows = allExercises.map(({ program_id: _p, day_order: _d, ...rest }) => rest);
      await this.insertWorkoutExercisesBatch(strippedRows);
    } catch (exError: any) {
      await supabase.from('workout_programs').delete().eq('id', prog.id);
      throw new Error(exError?.message || 'Failed to clone exercises.');
    }

    const { error: cloneErr } = await supabase.rpc('increment_program_clone_count', {
      p_program_id: sourceId,
    });
    if (cloneErr) {
      const { error: fallbackErr } = await supabase
        .from('workout_programs')
        .update({ clone_count: (source.clone_count ?? 0) + 1 })
        .eq('id', sourceId);
      if (fallbackErr) {
        console.warn('Failed to increment clone_count:', fallbackErr.message);
      }
    }

    this.bumpMutationVersion();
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
      .ilike('title', `${this.escapeLike(baseTitle)}%`);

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

    this.bumpMutationVersion();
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
    this.bumpMutationVersion();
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

  private async enrichProgramStats(programs: any[]): Promise<DbWorkoutProgramWithStats[]> {
    if (!programs || programs.length === 0) return [];

    const supabase = this.supabaseService.supabase;
    const programIds = programs.map((p) => p.id);
    const authorIds = [...new Set(programs.map((p) => p.author_id).filter(Boolean))];

    const fetchAuthors = async () => {
      if (authorIds.length === 0) return { data: [] as any[] };
      const res = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, subscription_tier')
        .in('id', authorIds);
      if (res.error && res.error.message?.toLowerCase().includes('subscription_tier')) {
        return await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url')
          .in('id', authorIds);
      }
      return res;
    };

    const [daysRes, bookmarksRes, authorsRes] = await Promise.all([
      supabase.from('workout_days').select('id, program_id').in('program_id', programIds),
      supabase.from('bookmarks').select('program_id').in('program_id', programIds),
      fetchAuthors(),
    ]);

    const dayCountMap = new Map<string, number>();
    const dayToProg = new Map<string, string>();
    const dayIdList: string[] = [];

    (daysRes.data ?? []).forEach((d: any) => {
      dayCountMap.set(d.program_id, (dayCountMap.get(d.program_id) ?? 0) + 1);
      dayIdList.push(d.id);
      dayToProg.set(d.id, d.program_id);
    });

    const exerciseCountMap = new Map<string, number>();
    if (dayIdList.length > 0) {
      const { data: exerciseCounts } = await supabase
        .from('workout_exercises')
        .select('day_id')
        .in('day_id', dayIdList);

      (exerciseCounts ?? []).forEach((e: any) => {
        const pid = dayToProg.get(e.day_id);
        if (pid) {
          exerciseCountMap.set(pid, (exerciseCountMap.get(pid) ?? 0) + 1);
        }
      });
    }

    const bookmarkCountMap = new Map<string, number>();
    (bookmarksRes.data ?? []).forEach((b: any) => {
      bookmarkCountMap.set(b.program_id, (bookmarkCountMap.get(b.program_id) ?? 0) + 1);
    });

    const authorMap = new Map<string, { name: string | null; username: string | null; avatar_url: string | null; tier: string | null }>();
    (authorsRes.data ?? []).forEach((a: any) => {
      const cleanUser = a.username ? String(a.username).replace(/^@/, '') : null;
      authorMap.set(a.id, {
        name: cleanUser ? `@${cleanUser}` : (a.full_name || null),
        username: cleanUser,
        avatar_url: a.avatar_url || null,
        tier: a.subscription_tier ?? null,
      });
    });

    const currentUser = this.authService.user;
    return programs.map((p: any) => {
      let author = authorMap.get(p.author_id);
      if (!author && currentUser && p.author_id === currentUser.id) {
        const rawUser = (currentUser.user_metadata?.['username'] as string | undefined) || null;
        const clean = rawUser ? rawUser.replace(/^@/, '') : null;
        author = {
          name: clean
            ? `@${clean}`
            : (currentUser.user_metadata?.['full_name'] as string | undefined) ||
              currentUser.email?.split('@')[0] ||
              'Athlete',
          username: clean,
          avatar_url:
            this.authService.avatarUrl$.value ||
            (currentUser.user_metadata?.['avatar_url'] as string | undefined) ||
            null,
          tier: null,
        };
      }
      return {
        ...p,
        author_name: author?.name ?? null,
        author_username: author?.username ?? null,
        author_avatar: author?.avatar_url ?? null,
        author_tier: author?.tier ?? null,
        day_count: dayCountMap.get(p.id) ?? 0,
        exercise_count: exerciseCountMap.get(p.id) ?? 0,
        bookmark_count: bookmarkCountMap.get(p.id) ?? 0,
      };
    });
  }

  async getSavedPrograms(): Promise<DbWorkoutProgramWithStats[]> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in.');
    }

    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('bookmarks')
      .select(`program:workout_programs!inner(${ProgramService.PROGRAM_CARD_SELECT})`)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const programs = data?.map((row: any) => row.program).filter(Boolean) ?? [];
    return this.enrichProgramStats(programs);
  }

  async getProgramSlotStatus(): Promise<{
    isPro: boolean;
    activeCount: number;
    archivedCount: number;
    maxActive: number | null;
  }> {
    const user = this.authService.user;
    if (!user) {
      return { isPro: false, activeCount: 0, archivedCount: 0, maxActive: 3 };
    }
    const { data, error } = await this.supabaseService.supabase.rpc('get_program_slot_status', {
      p_user_uuid: user.id,
    });
    if (error || !data) {
      return { isPro: false, activeCount: 0, archivedCount: 0, maxActive: 3 };
    }
    return {
      isPro: Boolean(data.is_pro),
      activeCount: Number(data.active_count ?? 0),
      archivedCount: Number(data.archived_count ?? 0),
      maxActive: typeof data.max_active === 'number' ? data.max_active : null,
    };
  }

  async setProgramArchived(id: string, isArchived: boolean): Promise<void> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to manage programs.');
    }
    const { error } = await this.supabaseService.supabase
      .from('workout_programs')
      .update({ is_archived: isArchived })
      .eq('id', id)
      .eq('author_id', user.id);

    if (error) {
      throw new Error(error.message);
    }
    this.bumpMutationVersion();
  }

  async getUserPrograms(userId?: string): Promise<DbWorkoutProgramWithStats[]> {
    const targetId = userId ?? this.authService.user?.id;
    if (!targetId) {
      throw new Error('No user specified.');
    }

    const supabase = this.supabaseService.supabase;
    const { data: programs, error } = await supabase
      .from('workout_programs')
      .select(ProgramService.PROGRAM_CARD_SELECT)
      .eq('author_id', targetId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return this.enrichProgramStats((programs as any[]) ?? []);
  }

  async getBookmarkedPrograms(): Promise<DbWorkoutProgramWithStats[]> {
    return this.getSavedPrograms();
  }

  async reportProgram(
    programId: string,
    reason: string,
    category: ReportCategory = 'other'
  ): Promise<DbReport> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('You must be signed in to report a program.');
    }

    const cleanedReason = reason.trim();
    if (category === 'other' && cleanedReason.length < 3) {
      throw new Error('Please provide a brief reason (at least 3 characters) when selecting Other.');
    }
    if (cleanedReason.length > 500) {
      throw new Error('Details cannot exceed 500 characters.');
    }

    const supabase = this.supabaseService.supabase;

    const { data: existing, error: checkError } = await supabase
      .from('reports')
      .select('id')
      .eq('user_id', user.id)
      .eq('target_type', 'program')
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
        target_type: 'program',
        program_id: programId,
        category,
        reason: cleanedReason,
      })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as DbReport;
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
