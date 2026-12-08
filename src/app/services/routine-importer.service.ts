import { Injectable, inject } from '@angular/core';
import { ExerciseCatalogService } from './exercise-catalog.service';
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
import type { MatchedExerciseResult, MatchedDayResult, ImportRoutineResult } from '../models/interfaces';
export type { MatchedExerciseResult, MatchedDayResult, ImportRoutineResult } from '../models/interfaces';


@Injectable({
  providedIn: 'root',
})
export class RoutineImporterService {
  private catalogService = inject(ExerciseCatalogService);
  private aiService = inject(AiService);
  private metricsCalculator = inject(MetricsCalculator);

  /**
   * Preload and cache exercise catalog for fast local matching (0 Supabase egress).
   */
  async loadExerciseCatalog(): Promise<DbExercise[]> {
    try {
      return await this.catalogService.getAll();
    } catch {
      return [];
    }
  }

  /**
   * Process raw text notes or workout image:
   * - For structured text routines without images, attempts instant local parsing + catalog matching (0 AI calls, 0 Sparks).
   * - Falls back to AI Coach for screenshots or free-form/unstructured prose.
   */
  async importRoutine(payload: {
    rawText?: string;
    imageBase64?: string;
    mimeType?: string;
  }): Promise<ImportRoutineResult | null> {
    const catalog = await this.loadExerciseCatalog();

    if (payload.rawText?.trim() && !payload.imageBase64) {
      const localResult = this.tryParseTextRoutineLocally(payload.rawText, catalog);
      if (localResult) {
        return localResult;
      }
    }

    const rawRoutine = await this.aiService.importRoutine(payload);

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
          matchedExercise = catalog.find((e) => e.name_en.trim().toLowerCase() === catName);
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
            name: matchedExercise.name_en,
            raw_name: ex.raw_name || ex.name || matchedExercise.name_en,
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

  /**
   * Attempts deterministic line-by-line parsing of structured workout text against the local catalog.
   * Returns null if confidence is too low so the caller can fall back to the LLM seamlessly.
   */
  private tryParseTextRoutineLocally(
    rawText: string,
    catalog: DbExercise[]
  ): ImportRoutineResult | null {
    if (!catalog || catalog.length === 0) return null;

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^[-=_*]{3,}$/.test(l));

    if (lines.length < 2) return null;

    const matchedDays: MatchedDayResult[] = [];
    let currentDayName = 'Workout Day 1';
    let pendingWeekday: string | null = null;
    let currentDayExercises: MatchedExerciseResult[] = [];
    let usedIdsInDay = new Set<string>();
    let totalCandidateLines = 0;
    let highConfMatches = 0;

    const flushDay = () => {
      if (currentDayExercises.length > 0) {
        matchedDays.push({
          day_name: currentDayName,
          exercises: currentDayExercises,
        });
      }
      currentDayExercises = [];
      usedIdsInDay = new Set<string>();
    };

    const dayOnlyHeaderRx =
      /^(?:day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)$/i;
    const dayHeaderRx =
      /^(?:#{1,4}\s*)?(?:day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|push|pull|legs|(?:full\s+)?upper(?:\s+body)?|(?:full\s+)?lower(?:\s+body)?|full\s*body|upper\s*body|lower\s*body|arms|chest|back|shoulders|glutes|abs|core|strength|hypertrophy|power|conditioning|cardio|workout|routine|session)(?:\b[^0-9]*(?:\s+(?:day\s*)?\d{1,2}\b[^0-9]*)?)?$/i;
    const subtitleFocusRx =
      /\b(?:upper|lower|full\s*body|push|pull|legs|chest|back|shoulders|arms|biceps|triceps|quads|hamstrings|glutes|calves|abs|core|strength|hypertrophy|power|conditioning|mobility|cardio|workout|split|routine|heavy|light|focus)\b|[+&/]/i;
    const exerciseActionWordRx =
      /\b(?:press|squat|deadlift|curl|row|dip|pull\s*up|chin\s*up|pulldown|fly|flye|raise|extension|plank|crunch|lunge|pushdown|pressdown|push\s*up|shrug|thrust|rdl|calf)\b/i;
    const setsRepsRx =
      /(\d+)\s*(?:sets?)?\s*[x*]\s*(\d+(?:\s*-\s*\d+)?(?:\s*(?:seconds|secs|sec|s|minutes|mins|min)\b)?|amrap|max)/i;
    const setsOfRepsRx =
      /(\d+)\s*sets?\s*(?:of\s*)?(\d+(?:\s*-\s*\d+)?(?:\s*(?:seconds|secs|sec|s|minutes|mins|min)\b)?)/i;
    const restRx =
      /@?\s*(\d+)\s*(?:seconds|secs|sec|s)\s*rest\b|\brest\s*:?\s*(\d+)\s*(?:seconds|secs|sec|s)\b/i;

    // Expand lines that combine two prescribed movements with " + " (e.g., "Decline Push-Up - 1 x 10-20 + Normal Push-Up 1 x 10-20")
    const expandedLines: string[] = [];
    for (const rawLine of lines) {
      const normalizedDashes = rawLine
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/×/g, 'x')
        .replace(/\b(\d+)\s+to\s+(\d+)\b/gi, '$1-$2');
      const plusParts = normalizedDashes.split(/\s+\+\s+/);
      if (
        plusParts.length > 1 &&
        plusParts.every((part) => setsRepsRx.test(part) || setsOfRepsRx.test(part))
      ) {
        expandedLines.push(...plusParts);
      } else {
        expandedLines.push(normalizedDashes);
      }
    }

    for (const rawLine of expandedLines) {
      const cleanedLine = rawLine
        .replace(/^#{1,4}\s*/, '')
        .replace(/^[-*\u2022]\s*/, '')
        .replace(/^(?:[a-z]\d+|\d+[a-z]?)[.):]\s+/i, '')
        .trim();
      if (!cleanedLine) continue;

      if (/^(?:rest|rest\s*day|off|off\s*day|recovery)$/i.test(cleanedLine.replace(/:$/, ''))) {
        flushDay();
        pendingWeekday = null;
        continue;
      }

      const hasPrescription = setsRepsRx.test(cleanedLine) || setsOfRepsRx.test(cleanedLine);
      const headerCandidate = cleanedLine.replace(/:$/, '').trim();
      const isSubtitleAfterHeader =
        !hasPrescription &&
        currentDayExercises.length === 0 &&
        Boolean(pendingWeekday) &&
        !dayOnlyHeaderRx.test(headerCandidate) &&
        (dayHeaderRx.test(cleanedLine) ||
          (subtitleFocusRx.test(headerCandidate) && !exerciseActionWordRx.test(headerCandidate)));

      if (
        !hasPrescription &&
        (cleanedLine.endsWith(':') ||
          (dayHeaderRx.test(cleanedLine) && !exerciseActionWordRx.test(headerCandidate)) ||
          isSubtitleAfterHeader)
      ) {
        if (isSubtitleAfterHeader) {
          currentDayName = `${pendingWeekday}: ${headerCandidate}`;
          pendingWeekday = null;
        } else {
          flushDay();
          pendingWeekday = dayOnlyHeaderRx.test(headerCandidate) ? headerCandidate : null;
          currentDayName = headerCandidate || `Workout Day ${matchedDays.length + 1}`;
        }
        continue;
      }
      pendingWeekday = null;

      // Parse exercise line
      let namePart = cleanedLine;
      let sets = 3;
      let reps = '8-12';
      let restSeconds = 90;
      let notes = '';

      const parenNoteMatch = /\(([^)]+)\)\s*$/.exec(namePart);
      if (parenNoteMatch && !/\d+\s*(?:s|sec|min)/i.test(parenNoteMatch[1])) {
        notes = parenNoteMatch[1].trim();
        namePart = namePart.slice(0, parenNoteMatch.index).trim();
      }

      const restMatch = restRx.exec(namePart);
      if (restMatch) {
        restSeconds = Number(restMatch[1] || restMatch[2]) || 90;
        namePart = namePart.replace(restMatch[0], ' ');
      }

      const srMatch = setsRepsRx.exec(namePart) || setsOfRepsRx.exec(namePart);
      if (srMatch) {
        sets = Math.max(1, Math.min(12, Number(srMatch[1]) || 3));
        reps = srMatch[2].replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
        namePart = `${namePart.slice(0, srMatch.index)} ${namePart.slice(srMatch.index + srMatch[0].length)}`.trim();
      }

      namePart = namePart.replace(/^[-:|,\s]+|[-:|,\s]+$/g, '').trim();
      if (namePart.length < 2 || namePart.split(/\s+/).length > 8) {
        // Long sentence / prose - defer to LLM
        return null;
      }

      totalCandidateLines++;
      const match = this.findBestMatch(namePart, undefined, catalog, usedIdsInDay);
      const isCatalogMatch = !match.exercise.id.startsWith('imported_');
      if (match.confidence >= 0.72 && isCatalogMatch) {
        highConfMatches++;
      }
      if (isCatalogMatch) {
        usedIdsInDay.add(match.exercise.id);
      }
      currentDayExercises.push({
        extracted: {
          raw_name: namePart,
          matched_exercise_id: match.exercise.id,
          matched_exercise_name: match.exercise.name_en,
          name: match.exercise.name_en,
          sets,
          reps,
          rest_seconds: restSeconds,
          ...(notes ? { notes } : {}),
        },
        matchedExercise: match.exercise,
        matchConfidence: match.confidence,
        isExactMatch: match.confidence >= 0.95,
      });
    }

    flushDay();

    if (
      totalCandidateLines < 2 ||
      matchedDays.length === 0 ||
      highConfMatches / totalCandidateLines < 0.75
    ) {
      return null;
    }

    const daysCount = matchedDays.length;
    const inferredSplit: AiImportedRoutine['split_type'] =
      daysCount <= 3 ? 'full-body' : daysCount === 4 ? 'upper-lower' : 'ppl';

    const rawProgram: AiImportedRoutine = {
      title: matchedDays.length === 1 ? `${matchedDays[0].day_name} Routine` : `${daysCount}-Day Imported Routine`,
      description: `Imported ${daysCount}-day routine matched directly against the LiftTrove exercise catalog.`,
      difficulty: 'intermediate',
      split_type: inferredSplit,
      days: matchedDays.map((d) => ({
        day_name: d.day_name,
        exercises: d.exercises.map((e) => e.extracted),
      })),
    };

    const generatedProgram = this.buildGeneratedProgram(rawProgram, matchedDays);
    return { rawProgram, matchedDays, generatedProgram };
  }

  private static readonly ACTION_FAMILIES = [
    'press',
    'fly',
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
    'bench press': 'bench-press',
    'barbell bench press': 'bench-press',
    'flat bench press': 'bench-press',
    'barbell flat bench press': 'bench-press',
    'dumbbell bench press': 'db-bench-press',
    'dumbbell flat bench press': 'db-bench-press',
    'incline bench press': 'incline-bench-press',
    'barbell incline bench press': 'incline-bench-press',
    'barbell incline bench': 'incline-bench-press',
    'incline dumbbell press': 'incline-db-press',
    'dumbbell incline bench press': 'incline-db-press',
    'incline dumbbell bench press': 'incline-db-press',
    'dumbbell incline press': 'incline-db-press',
    'squat': 'squat',
    'barbell squat': 'squat',
    'back squat': 'squat',
    'barbell back squat': 'squat',
    'front squat': 'front-squat',
    'goblet squat': 'goblet-squat',
    'deadlift': 'deadlift',
    'barbell deadlift': 'deadlift',
    'conventional deadlift': 'deadlift',
    'romanian deadlift': 'romanian-deadlift',
    'dumbbell romanian deadlift': 'dumbbell-romanian-deadlift',
    'db romanian deadlift': 'dumbbell-romanian-deadlift',
    'dip': 'dips',
    'dips': 'dips',
    'chest dip': 'dips',
    'chest dips': 'dips',
    'parallel bar dip': 'dips',
    'parallel bar dips': 'dips',
    'bench dip': 'bench-dips',
    'bench dips': 'bench-dips',
    'tricep dip': 'bench-dips',
    'push up': 'push-up',
    'pushup': 'push-up',
    'normal push up': 'push-up',
    'standard push up': 'push-up',
    'regular push up': 'push-up',
    'decline push up': 'decline-push-up',
    'incline dumbbell fly': 'incline-dumbbell-fly',
    'dumbbell incline fly': 'incline-dumbbell-fly',
    'overhead press': 'ohp',
    'military press': 'ohp',
    'standing military press': 'ohp',
    'standing overhead press': 'ohp',
    'barbell overhead press': 'ohp',
    'dumbbell shoulder press': 'dumbbell-shoulder-press',
    'dumbbell seated shoulder press': 'seated-db-press',
    'seated dumbbell shoulder press': 'seated-db-press',
    'pull up': 'pull-up',
    'pullup': 'pull-up',
    'pullups': 'pull-up',
    'pull ups': 'pull-up',
    'chin up': 'chin-ups',
    'chinup': 'chin-ups',
    'lat pulldown': 'lat-pulldown',
    'wide grip lat pulldown': 'lat-pulldown',
    'barbell row': 'barbell-row',
    'bent over row': 'barbell-row',
    'bent over barbell row': 'barbell-row',
    'dumbbell row': 'bent-over-db-row',
    'chest supported dumbbell row': 'chest-supported-db-row',
    'dumbbell incline bench row': 'chest-supported-db-row',
    'incline dumbbell bench row': 'chest-supported-db-row',
    'incline dumbbell row': 'chest-supported-db-row',
    'dumbbell incline row': 'chest-supported-db-row',
    'bent over dumbbell row': 'bent-over-db-row',
    'dumbbell bent over row': 'bent-over-db-row',
    'one arm dumbbell row': 'single-arm-chest-supported-dumbbell-row',
    'single arm dumbbell row': 'single-arm-db-row',
    'seated cable row': 'seated-cable-row',
    'seated row': 'seated-cable-row',
    'cable row': 'seated-cable-row',
    'lateral raise': 'lateral-raise',
    'side lateral raise': 'lateral-raise',
    'dumbbell lateral raise': 'lateral-raise',
    'reverse fly': 'dumbbell-reverse-fly',
    'dumbbell reverse fly': 'dumbbell-reverse-fly',
    'face pull': 'face-pull',
    'barbell curl': 'barbell-curl',
    'bicep curl': 'bicep-curl',
    'dumbbell curl': 'bicep-curl',
    'dumbbell bicep curl': 'bicep-curl',
    'alternating dumbbell bicep curl': 'bicep-curl',
    'hammer curl': 'hammer-curl',
    'dumbbell hammer curl': 'hammer-curl',
    'alternating dumbbell hammer curl': 'hammer-curl',
    'tricep pushdown': 'tricep-pushdown',
    'triceps pushdown': 'tricep-pushdown',
    'dumbbell tricep press': 'dumbbell-tricep-extension',
    'dumbbell seated tricep press': 'seated-dumbbell-tricep-extension',
    'seated dumbbell tricep press': 'seated-dumbbell-tricep-extension',
    'seated tricep press': 'seated-dumbbell-tricep-extension',
    'seated dumbbell tricep extension': 'seated-dumbbell-tricep-extension',
    'dumbbell tricep extension': 'dumbbell-tricep-extension',
    'overhead tricep extension': 'overhead-tricep-extension',
    'skull crusher': 'skull-crusher',
    'skull crushers': 'skull-crusher',
    'leg press': 'leg-press',
    'leg extension': 'leg-extension',
    'seated leg curl': 'seated-leg-curl',
    'calf raise': 'standing-calf-raise',
    'dumbbell calf raise': 'dumbbell-calf-raise',
    'standing calf raise': 'standing-calf-raise',
    'bulgarian split squat': 'bulgarian-split-squat',
    'plank': 'plank',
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
      .replace(/\b(?:normal|standard|regular|alternating|alternate|alt)\b/g, ' ')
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
      .replace(/\bflies\b/g, 'fly')
      .replace(/\bflys\b/g, 'fly')
      .replace(/\bdips\b/g, 'dip')
      .replace(/\bpush\s*ups?\b/g, 'push up')
      .replace(/\bpull\s*ups?\b/g, 'pull up')
      .replace(/\bchin\s*ups?\b/g, 'chin up')
      .replace(/\brows\b/g, 'row')
      .replace(/\bsquats\b/g, 'squat')
      .replace(/\bcurls\b/g, 'curl')
      .replace(/\braises\b/g, 'raise')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private normalizeMuscle(muscle?: string): string {
    const m = (muscle || '').toLowerCase().trim();
    if (m.includes('quad')) return 'quadriceps';
    if (m.includes('abdomin') || m === 'abs' || m.includes('core') || m.includes('oblique')) return 'abdominals';
    if (m.includes('lat') || m.includes('back') || m.includes('rhomboid') || m.includes('erector') || m.includes('trap')) return 'back';
    if (m.includes('pec') || m.includes('chest')) return 'chest';
    if (m.includes('delt') || m.includes('shoulder') || m.includes('rotator') || m.includes('supraspinatus')) return 'shoulders';
    if (m.includes('bicep') || m.includes('brachialis')) return 'biceps';
    if (m.includes('tricep')) return 'triceps';
    if (m.includes('calf') || m.includes('calve') || m.includes('gastrocnemius') || m.includes('soleus')) return 'calves';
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
      const cleanDbName = this.normalizeName(ex.name_en);

      // Exact normalized match
      if (cleanDbName === cleanQuery) {
        return { exercise: ex, confidence: 1.0 };
      }

      const dbTokens = new Set(cleanDbName.split(' ').filter((t) => t.length > 1));

      // 1. Critical Angle Check: Incline / Decline (only strict for presses/flies, not chest-supported bench rows)
      const qIncline = queryTokens.has('incline') && !queryTokens.has('row');
      const dbIncline = dbTokens.has('incline') && !dbTokens.has('row');
      if (qIncline !== dbIncline) {
        continue; // Incline presses/flies must not match flat presses/flies
      }

      const qDecline = queryTokens.has('decline');
      const dbDecline = dbTokens.has('decline');
      if (qDecline !== dbDecline) {
        continue; // Decline exercises can NEVER match non-decline exercises
      }

      // 2. Action Family Protection (e.g. fly vs curl vs press vs row; allow tricep press <-> extension/pushdown)
      let actionConflict = false;
      for (const act of RoutineImporterService.ACTION_FAMILIES) {
        const hasQ = act.includes(' ') ? cleanQuery.includes(act) : queryTokens.has(act);
        const hasDb = act.includes(' ') ? cleanDbName.includes(act) : dbTokens.has(act);
        if (hasQ && !hasDb) {
          if (
            act === 'press' &&
            cleanQuery.includes('tricep') &&
            (cleanDbName.includes('extension') || cleanDbName.includes('pushdown'))
          ) {
            continue;
          }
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
          ...(ex.primary_muscles || []),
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

  private syntheticIdSeq = 0;

  /**
   * Constructs a graceful synthetic DbExercise if user entered a custom/novel movement.
   */
  private createSyntheticExercise(name: string, targetMuscle?: string): DbExercise {
    const safeName = (name || 'Custom Exercise').trim() || 'Custom Exercise';
    const slug = safeName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 40) || 'custom';
    const muscle = targetMuscle || 'chest';
    return {
      id: `imported_${slug}_${Date.now()}_${++this.syntheticIdSeq}`,
      name_en: safeName,
      primary_muscles: [muscle],
      secondary_muscles: [],
      equipment: 'barbell',
      instructions_en: ['Custom imported exercise.'],
      tips_en: [],
      difficulty: 'intermediate',
      mechanic: 'compound',
      force_type: 'push',
      category: 'strength',
      body_part: 'chest',
      goals: ['hypertrophy'],
      tags: [],
      is_unilateral: false,
      is_bodyweight: false,
      met: 5,
      popularity: 50,
      images: {},
    };
  }

  /**
   * Assembles a GeneratedProgram complete with volume and periodization metrics.
   */
  private buildGeneratedProgram(
    raw: AiImportedRoutine,
    matchedDays: MatchedDayResult[]
  ): GeneratedProgram {
    const validSplits: SplitType[] = ['ppl', 'upper-lower', 'full-body', 'arnold', 'phul', 'bro'];
    const rawSplit = String(raw.split_type || '').toLowerCase() as SplitType;
    const splitType: SplitType = validSplits.includes(rawSplit) ? rawSplit : 'upper-lower';

    const validDifficulties: DifficultyType[] = ['beginner', 'intermediate', 'advanced'];
    const rawDifficulty = String(raw.difficulty || '').toLowerCase() as DifficultyType;
    const difficulty: DifficultyType = validDifficulties.includes(rawDifficulty) ? rawDifficulty : 'intermediate';
    const assignedDays = assignWeekdaysToDays(matchedDays.map((d) => d.day_name));

    const settings: GeneratorSettings = {
      split_type: splitType,
      split_variant: splitType,
      selected_days: assignedDays,
      difficulty,
      goal_category: ['hypertrophy'],
      session_time_minutes: 60,
      equipment: ['barbell', 'dumbbell', 'cable', 'bodyweight', 'flat_bench'],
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
