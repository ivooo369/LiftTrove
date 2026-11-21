import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AiService, AiImportedRoutine, AiImportedExercise, AiImportedDay } from './ai.service';
import { MetricsCalculator } from './program-generator/metrics/metrics-calculator';
import {
  GeneratedProgram,
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratorSettings,
  SplitType,
  DifficultyType,
} from './program-generator/models/generator.types';
import { DbExercise } from '../models/database.types';
import { assignWeekdaysToDays } from '../shared/schedule-planner.utils';

export interface MatchedExerciseResult {
  extracted: AiImportedExercise;
  matchedExercise: DbExercise;
  matchConfidence: number;
  isExactMatch: boolean;
}

export interface MatchedDayResult {
  day_name: string;
  day_notes?: string;
  exercises: MatchedExerciseResult[];
}

export interface ImportRoutineResult {
  rawProgram: AiImportedRoutine;
  matchedDays: MatchedDayResult[];
  generatedProgram: GeneratedProgram;
}

@Injectable({
  providedIn: 'root',
})
export class RoutineImporterService {
  private supabase = inject(SupabaseService).supabase;
  private aiService = inject(AiService);
  private metricsCalculator = inject(MetricsCalculator);

  private cachedExercises: DbExercise[] | null = null;
  private exerciseFetchPromise: Promise<DbExercise[]> | null = null;

  /**
   * Preload and cache exercise catalog for fast fuzzy matching.
   */
  async loadExerciseCatalog(): Promise<DbExercise[]> {
    if (this.cachedExercises && this.cachedExercises.length > 0) {
      return this.cachedExercises;
    }
    if (this.exerciseFetchPromise) {
      return this.exerciseFetchPromise;
    }

    this.exerciseFetchPromise = (async () => {
      try {
        const { data, error } = await this.supabase
          .from('exercises')
          .select('id, name, target_muscles, secondary_muscles, equipments, equipment_tags, level, mechanic, force, category, movement_category, popularity, gif_url, images, instructions')
          .order('popularity', { ascending: false });

        if (error) throw error;
        this.cachedExercises = (data as DbExercise[]) || [];
        return this.cachedExercises;
      } catch {
        this.cachedExercises = [];
        return [];
      } finally {
        this.exerciseFetchPromise = null;
      }
    })();

    return this.exerciseFetchPromise;
  }

  /**
   * Process raw text notes or workout image through AI and match against LiftTrove catalog.
   */
  async importRoutine(payload: {
    rawText?: string;
    imageBase64?: string;
    mimeType?: string;
  }): Promise<ImportRoutineResult | null> {
    // 1. Kick off catalog fetch and AI parse in parallel
    const [catalog, rawRoutine] = await Promise.all([
      this.loadExerciseCatalog(),
      this.aiService.importRoutine(payload),
    ]);

    if (!rawRoutine || !rawRoutine.days || rawRoutine.days.length === 0) {
      return null;
    }

    // 2. Map and match each extracted exercise to LiftTrove DB with day-level deduplication
    // Skip placeholder rest days or days without exercises so they naturally render as Rest Days
    const matchedDays: MatchedDayResult[] = [];
    for (const d of rawRoutine.days || []) {
      const dayNameLower = (d.day_name || '').trim().toLowerCase();
      const isRestNamed =
        dayNameLower === 'rest' ||
        dayNameLower === 'rest day' ||
        dayNameLower === 'off' ||
        dayNameLower === 'recovery' ||
        dayNameLower === 'active recovery';

      const rawExercises = d.exercises || [];
      if (rawExercises.length === 0 || isRestNamed) {
        continue;
      }

      const usedIdsInDay = new Set<string>();
      const matchedExercises: MatchedExerciseResult[] = rawExercises.map((ex: AiImportedExercise) => {
        let matchedExercise: DbExercise | undefined;
        let matchConfidence = 0.99;
        let isExactMatch = true;

        // 1. Primary: AI Grounded selection directly by Catalog ID
        if (ex.matched_exercise_id) {
          matchedExercise = catalog.find((e) => e.id === ex.matched_exercise_id);
        }

        // 2. Secondary: Match by official catalog name if ID was slightly off
        if (!matchedExercise && ex.matched_exercise_name) {
          const catName = ex.matched_exercise_name.trim().toLowerCase();
          matchedExercise = catalog.find((e) => e.name.trim().toLowerCase() === catName);
        }

        // 3. Fallback: Fuzzy matching engine with canonical cornerstone dictionary
        if (!matchedExercise) {
          const query = ex.raw_name || ex.name;
          const match = this.findBestMatch(query, ex.target_muscle, catalog, usedIdsInDay);
          matchedExercise = match.exercise;
          matchConfidence = match.confidence;
          isExactMatch = match.confidence >= 0.95;
        }

        usedIdsInDay.add(matchedExercise.id);
        return {
          extracted: {
            ...ex,
            name: matchedExercise.name,
            raw_name: ex.raw_name || ex.name || matchedExercise.name,
          },
          matchedExercise,
          matchConfidence,
          isExactMatch,
        };
      });

      if (matchedExercises.length > 0) {
        matchedDays.push({
          day_name: d.day_name || 'Workout Day',
          day_notes: d.day_notes,
          exercises: matchedExercises,
        });
      }
    }

    // 3. Construct GeneratedProgram structure for Volume Spectrum and 1-Click Save
    const generatedProgram = this.buildGeneratedProgram(rawRoutine, matchedDays);

    return {
      rawProgram: rawRoutine,
      matchedDays,
      generatedProgram,
    };
  }

  private static readonly ACTION_FAMILIES = [
    'press',
    'flyes',
    'curl',
    'row',
    'squat',
    'deadlift',
    'dip',
    'raise',
    'extension',
    'pulldown',
    'pull up',
    'chin up',
    'shrug',
    'plank',
  ];

  private static readonly SPECIALTY_MODIFIERS = [
    'hammer',
    'palms facing in',
    'neutral grip',
    'reverse grip',
    'close grip',
    'wide grip',
    'one arm',
    'single arm',
    'behind the neck',
    'with chains',
    'with bands',
    'against bands',
    'box squat',
    'jerk dip',
    'guillotine',
  ];

  private static readonly RAW_CANONICAL: Record<string, string> = {
    'bench press': 'Barbell_Bench_Press_-_Medium_Grip',
    'barbell bench press': 'Barbell_Bench_Press_-_Medium_Grip',
    'flat bench press': 'Barbell_Bench_Press_-_Medium_Grip',
    'barbell flat bench press': 'Barbell_Bench_Press_-_Medium_Grip',
    'dumbbell bench press': 'Dumbbell_Bench_Press',
    'dumbbell flat bench press': 'Dumbbell_Bench_Press',
    'incline bench press': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    'barbell incline bench press': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    'barbell incline bench': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    'incline dumbbell press': 'Incline_Dumbbell_Press',
    'dumbbell incline bench press': 'Incline_Dumbbell_Press',
    'incline dumbbell bench press': 'Incline_Dumbbell_Press',
    'dumbbell incline press': 'Incline_Dumbbell_Press',
    'squat': 'Barbell_Squat',
    'barbell squat': 'Barbell_Squat',
    'back squat': 'Barbell_Squat',
    'barbell back squat': 'Barbell_Squat',
    'front squat': 'Front_Squat_Clean_Grip',
    'goblet squat': 'Goblet_Squat',
    'deadlift': 'Barbell_Deadlift',
    'barbell deadlift': 'Barbell_Deadlift',
    'conventional deadlift': 'Barbell_Deadlift',
    'romanian deadlift': 'Romanian_Deadlift',
    'dumbbell romanian deadlift': 'Romanian_Deadlift',
    'overhead press': 'Standing_Military_Press',
    'military press': 'Standing_Military_Press',
    'standing military press': 'Standing_Military_Press',
    'standing overhead press': 'Standing_Military_Press',
    'barbell overhead press': 'Standing_Military_Press',
    'dumbbell shoulder press': 'Dumbbell_Shoulder_Press',
    'dumbbell seated shoulder press': 'Dumbbell_Shoulder_Press',
    'seated dumbbell shoulder press': 'Dumbbell_Shoulder_Press',
    'pull up': 'Pullups',
    'pullup': 'Pullups',
    'pullups': 'Pullups',
    'pull ups': 'Pullups',
    'chin up': 'Chin-Up',
    'chinup': 'Chin-Up',
    'lat pulldown': 'Wide-Grip_Lat_Pulldown',
    'wide grip lat pulldown': 'Wide-Grip_Lat_Pulldown',
    'barbell row': 'Bent_Over_Barbell_Row',
    'bent over row': 'Bent_Over_Barbell_Row',
    'bent over barbell row': 'Bent_Over_Barbell_Row',
    'dumbbell row': 'One-Arm_Dumbbell_Row',
    'one arm dumbbell row': 'One-Arm_Dumbbell_Row',
    'seated cable row': 'Seated_Cable_Rows',
    'seated row': 'Seated_Cable_Rows',
    'cable row': 'Seated_Cable_Rows',
    'lateral raise': 'Side_Lateral_Raise',
    'side lateral raise': 'Side_Lateral_Raise',
    'dumbbell lateral raise': 'Side_Lateral_Raise',
    'cable lateral raise': 'Cable_Seated_Lateral_Raise',
    'face pull': 'Face_Pull',
    'reverse fly': 'Reverse_Flyes',
    'dumbbell reverse fly': 'Reverse_Flyes',
    'rear delt fly': 'Reverse_Flyes',
    'barbell curl': 'Barbell_Curl',
    'bicep curl': 'Dumbbell_Bicep_Curl',
    'dumbbell curl': 'Dumbbell_Bicep_Curl',
    'dumbbell bicep curl': 'Dumbbell_Bicep_Curl',
    'hammer curl': 'Hammer_Curls',
    'dumbbell hammer curl': 'Hammer_Curls',
    'ez bar curl': 'EZ-Bar_Curl',
    'tricep pushdown': 'Triceps_Pushdown',
    'triceps pushdown': 'Triceps_Pushdown',
    'tricep rope pushdown': 'Triceps_Pushdown_-_Rope_Attachment',
    'rope pushdown': 'Triceps_Pushdown_-_Rope_Attachment',
    'skull crusher': 'Lying_Triceps_Press',
    'skull crushers': 'Lying_Triceps_Press',
    'leg press': 'Leg_Press',
    'leg extension': 'Leg_Extensions',
    'leg curl': 'Lying_Leg_Curls',
    'lying leg curl': 'Lying_Leg_Curls',
    'seated leg curl': 'Seated_Leg_Curl',
    'calf raise': 'Standing_Calf_Raises',
    'standing calf raise': 'Standing_Calf_Raises',
    'seated calf raise': 'Seated_Calf_Raise',
    'dumbbell calf raise': 'Standing_Dumbbell_Calf_Raise',
    'plank': 'Plank',
    'hanging leg raise': 'Hanging_Leg_Raise'
  };

  private static canonicalMapCache: Map<string, string> | null = null;

  private static getCanonicalMap(): Map<string, string> {
    if (!RoutineImporterService.canonicalMapCache) {
      RoutineImporterService.canonicalMapCache = new Map();
      for (const [key, id] of Object.entries(RoutineImporterService.RAW_CANONICAL)) {
        RoutineImporterService.canonicalMapCache.set(RoutineImporterService.staticNormalize(key), id);
      }
    }
    return RoutineImporterService.canonicalMapCache;
  }

  private static staticNormalize(name: string): string {
    return (name || '')
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\bbb\b/g, 'barbell')
      .replace(/\bdb\b/g, 'dumbbell')
      .replace(/\binc\b/g, 'incline')
      .replace(/\bdec\b/g, 'decline')
      .replace(/\brdl\b/g, 'romanian deadlift')
      .replace(/\bsldl\b/g, 'stiff legged deadlift')
      .replace(/\bohp\b/g, 'overhead press')
      .replace(/\blat pd\b/g, 'lat pulldown')
      .replace(/\btri\b/g, 'triceps')
      .replace(/\btricep\b/g, 'triceps')
      .replace(/\bbi\b/g, 'biceps')
      .replace(/\bbicep\b/g, 'biceps')
      .replace(/\bcalves\b/g, 'calf')
      .replace(/\bflyes\b/g, 'fly')
      .replace(/\bflye\b/g, 'fly')
      .replace(/\bflys\b/g, 'fly')
      .replace(/\bcurls\b/g, 'curl')
      .replace(/\braises\b/g, 'raise')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private normalizeMuscle(muscle?: string): string {
    const m = (muscle || '').toLowerCase().trim();
    if (m.includes('quad')) return 'quadriceps';
    if (m.includes('ab') || m.includes('core')) return 'abdominals';
    if (m.includes('lat') || m.includes('back')) return 'back';
    if (m.includes('delt') || m.includes('shoulder')) return 'shoulders';
    if (m.includes('bicep')) return 'biceps';
    if (m.includes('tricep')) return 'triceps';
    if (m.includes('calf') || m.includes('calve')) return 'calves';
    if (m.includes('hamstring')) return 'hamstrings';
    if (m.includes('glute')) return 'glutes';
    return m;
  }

  /**
   * Intelligent fuzzy matching with canonical cornerstone dictionary, angle consistency,
   * action family protection, token Jaccard, and target muscle alignment.
   */
  private findBestMatch(
    queryName: string,
    targetMuscleHint: string | undefined,
    catalog: DbExercise[],
    usedIdsInDay: Set<string> = new Set()
  ): { exercise: DbExercise; confidence: number } {
    if (!catalog || catalog.length === 0) {
      return {
        exercise: this.createSyntheticExercise(queryName, targetMuscleHint),
        confidence: 0.5,
      };
    }

    const cleanQuery = this.normalizeName(queryName);

    // 0. Instant Gold Standard Cornerstone Check (100% deterministic)
    const canonicalMap = RoutineImporterService.getCanonicalMap();
    const canonicalId = canonicalMap.get(cleanQuery);
    if (canonicalId) {
      const canonicalEx = catalog.find((e) => e.id === canonicalId);
      if (canonicalEx) {
        return { exercise: canonicalEx, confidence: 1.0 };
      }
    }

    const queryTokens = new Set(cleanQuery.split(' ').filter((t) => t.length > 1));

    let bestScore = -1;
    let bestEx: DbExercise | null = null;

    for (const ex of catalog) {
      const cleanDbName = this.normalizeName(ex.name);

      // Exact normalized match
      if (cleanDbName === cleanQuery) {
        return { exercise: ex, confidence: 1.0 };
      }

      const dbTokens = new Set(cleanDbName.split(' ').filter((t) => t.length > 1));

      // 1. Critical Angle Check: Incline / Decline / Flat
      const qIncline = queryTokens.has('incline');
      const dbIncline = dbTokens.has('incline');
      if (qIncline !== dbIncline) {
        continue; // Incline exercises can NEVER match non-incline exercises
      }

      const qDecline = queryTokens.has('decline');
      const dbDecline = dbTokens.has('decline');
      if (qDecline !== dbDecline) {
        continue; // Decline exercises can NEVER match non-decline exercises
      }

      // 2. Action Family Protection (e.g. flyes vs curl vs press vs row)
      let actionConflict = false;
      for (const act of RoutineImporterService.ACTION_FAMILIES) {
        if (cleanQuery.includes(act) && !cleanDbName.includes(act)) {
          actionConflict = true;
          break;
        }
      }
      if (actionConflict) {
        continue;
      }

      // 3. Equipment Consistency Check
      const qDumbbell = queryTokens.has('dumbbell');
      const dbDumbbell = dbTokens.has('dumbbell');
      const qBarbell = queryTokens.has('barbell');
      const dbBarbell = dbTokens.has('barbell');

      if (qDumbbell && dbBarbell && !dbDumbbell) {
        continue; // Dumbbell query must not match pure barbell
      }
      if (qBarbell && dbDumbbell && !dbBarbell) {
        continue; // Barbell query must not match pure dumbbell
      }

      // 4. Target Muscle Alignment Check
      if (targetMuscleHint) {
        const hintNorm = this.normalizeMuscle(targetMuscleHint);
        const exMuscles = [
          ...(ex.target_muscles || []),
          ...(ex.secondary_muscles || []),
        ].map((m) => this.normalizeMuscle(m));
        const hasMuscle = exMuscles.some(
          (m) => m === hintNorm || m.includes(hintNorm) || hintNorm.includes(m)
        );
        if (!hasMuscle) {
          continue; // Mismatched target muscle group
        }
      }

      // 5. Token Jaccard overlap
      let intersection = 0;
      for (const token of queryTokens) {
        if (dbTokens.has(token)) intersection++;
      }
      const union = new Set([...queryTokens, ...dbTokens]).size;
      let score = union > 0 ? intersection / union : 0;

      // Substring bonus: only apply if the database exercise is a concise core name contained in query
      if (cleanQuery.includes(cleanDbName)) {
        score = Math.max(score, 0.88);
      }

      // Penalize specialty variations (e.g. hammer grip, one arm) if not requested in query
      for (const mod of RoutineImporterService.SPECIALTY_MODIFIERS) {
        if (!cleanQuery.includes(mod) && cleanDbName.includes(mod)) {
          score -= 0.30;
        }
      }

      // Equipment alignment bonus
      if (qDumbbell && dbDumbbell) score += 0.05;
      if (qBarbell && dbBarbell) score += 0.05;

      // Slight popularity tie-breaker
      const popBonus = Math.min(0.04, (ex.popularity || 0) / 2500);
      score += popBonus;

      // Penalize if already used earlier in the same day (to avoid accidental duplicates)
      if (usedIdsInDay.has(ex.id)) {
        score -= 0.35;
      }

      if (score > bestScore) {
        bestScore = score;
        bestEx = ex;
      }
    }

    if (bestEx && bestScore >= 0.45) {
      return { exercise: bestEx, confidence: Math.min(0.99, bestScore) };
    }

    // If completely unique or uncatalogued, preserve the user's exercise cleanly
    return {
      exercise: this.createSyntheticExercise(queryName, targetMuscleHint),
      confidence: 0.5,
    };
  }

  /**
   * Normalizes exercise names by removing punctuation, parentheticals, and expanding common lifting shorthand.
   */
  private normalizeName(name: string): string {
    return RoutineImporterService.staticNormalize(name);
  }

  /**
   * Constructs a graceful synthetic DbExercise if user entered a custom/novel movement.
   */
  private createSyntheticExercise(name: string, targetMuscle?: string): DbExercise {
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 40);
    const muscle = targetMuscle || 'chest';
    return {
      id: `imported_${slug}_${Date.now()}`,
      name: name.trim(),
      target_muscles: [muscle],
      secondary_muscles: [],
      equipments: ['barbell', 'dumbbell'],
      equipment_tags: ['barbell'],
      instructions: ['Custom imported exercise.'],
      level: 'intermediate',
      mechanic: 'compound',
      force: 'push',
      category: 'strength',
      movement_category: 'chest_compound',
      popularity: 50,
      gif_url: null,
      images: [],
    };
  }

  /**
   * Assembles a GeneratedProgram complete with volume and periodization metrics.
   */
  private buildGeneratedProgram(
    raw: AiImportedRoutine,
    matchedDays: MatchedDayResult[]
  ): GeneratedProgram {
    const splitType = (raw.split_type || 'upper-lower') as SplitType;
    const difficulty = (raw.difficulty || 'intermediate') as DifficultyType;
    const daysPerWeek = Math.min(6, Math.max(2, matchedDays.length));
    const assignedDays = assignWeekdaysToDays(matchedDays.map((d) => d.day_name));

    const settings: GeneratorSettings = {
      split_type: splitType,
      split_variant: splitType,
      selected_days: assignedDays,
      difficulty,
      goal_category: ['hypertrophy'],
      session_time_minutes: 60,
      equipment: ['barbell', 'dumbbell', 'cable', 'bodyweight', 'flat-bench'],
      focus_muscles: [],
      volume_level: 'medium',
      amrap_final: false,
    };

    const days: GeneratedProgramDay[] = matchedDays.map((d) => {
      const exercises: GeneratedProgramExercise[] = d.exercises.map((e) => {
        const setsCount = Number(e.extracted.sets) || 3;
        const repsText = String(e.extracted.reps || '8-12');
        const restSec = Number(e.extracted.rest_seconds) || 90;

        return {
          exercise: e.matchedExercise,
          sets: setsCount,
          reps: repsText,
          rest_seconds: restSec,
          notes: e.extracted.notes || '',
        };
      });

      return {
        day_name: d.day_name,
        exercises,
      };
    });

    const metrics = this.metricsCalculator.compute(days, settings);

    return {
      title: raw.title || 'Imported Workout Routine',
      description: raw.description || 'Imported workout routine parsed with AI Coach.',
      days,
      metrics,
      generator_settings: settings,
    };
  }
}
