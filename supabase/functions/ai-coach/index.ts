// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { COMPACT_CATALOG } from "./catalog.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface CritiqueRequest {
  action: "critique_program";
  programId?: string;
  forceRefresh?: boolean;
  programData: {
    title: string;
    difficulty: string;
    goalCategory: string[];
    multiWeek?: {
      durationWeeks: number;
      periodizationModel?: string;
      progressionModel?: string;
      deloadCadence?: string;
      volumeRamp?: string;
      rotateAccessoriesPerBlock?: boolean;
      mesocycleBlocksCount?: number;
      progressionSummary?:
        | Array<{
            week: number;
            block?: number;
            phase: string;
            volumePct: number;
            targetRpe?: number;
            loadChangePct?: number;
          }>
        | string;
      blockSummary?: Array<{
        block: number;
        label: string;
        phase: string;
        weekStart: number;
        weekEnd: number;
        swappedExercises?: Array<{ day: string; from: string; to: string }>;
      }>;
    };
    days: Array<{
      name: string;
      dayOfWeek?: string;
      exercises: Array<{
        id?: string;
        name: string;
        sets: number;
        reps: string;
        restSeconds?: number;
        targetMuscles?: string[];
        secondaryMuscles?: string[];
        mechanic?: string | null;
        forceType?: string | null;
        equipment?: string | null;
        isWarmup?: boolean;
      }>;
    }>;
  };
}

interface PolishRequest {
  action: "polish_metadata";
  programData: {
    durationWeeks?: number;
    periodizationModel?: string;
    progressionModel?: string;
    deloadCadence?: string;
    days: Array<{
      name: string;
      exercises: Array<{
        name: string;
        sets: number;
        targetMuscles?: string[];
        isWarmup?: boolean;
      }>;
    }>;
  };
}

interface SwapRequest {
  action: "recommend_exercise_swap";
  currentExercise: any;
  candidateExercises: any[];
  injuryAreas?: string[];
  equipmentFilter?: string;
}

interface ParsePromptRequest {
  action: "parse_prompt_to_program";
  prompt: string;
}

interface ImportRoutineRequest {
  action: "import_routine";
  rawText?: string;
  imageBase64?: string;
  mimeType?: string;
}

type AiRequestBody = CritiqueRequest | PolishRequest | SwapRequest | ParsePromptRequest | ImportRoutineRequest;

let dynamicCatalogCache: string | null = null;
let lastDynamicCatalogFetch = 0;

// Warm-isolate model health tracking to skip dead (404) or overloaded (429/503) models fast
const modelCooldowns = new Map<string, { skipUntil: number; reason: string }>();
const visionUnsupportedModels = new Set<string>();
let lastHealthyTextModel: string | null = null;
let lastHealthyVisionModel: string | null = null;

function extractJsonPayload(rawText: string): string {
  const cleaned = (rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!cleaned) return "";
  try {
    JSON.parse(cleaned);
    return cleaned;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const sliced = cleaned.slice(start, end + 1);
      JSON.parse(sliced);
      return sliced;
    }
    throw new Error("Response did not contain valid JSON");
  }
}

function validateActionOutput(action: string, out: any): string | null {
  if (!out || typeof out !== "object" || Array.isArray(out)) {
    return "Output was not a JSON object";
  }
  if (action === "import_routine") {
    const validDays = Array.isArray(out.days)
      ? out.days.filter((d: any) => Array.isArray(d?.exercises) && d.exercises.length > 0)
      : [];
    if (validDays.length === 0) {
      return "No workout days or exercises could be extracted";
    }
  } else if (action === "critique_program") {
    if (!out.summary || !Array.isArray(out.strengths)) {
      return "Incomplete critique response";
    }
  } else if (action === "polish_metadata") {
    if (!out.title || !out.description) {
      return "Incomplete metadata polish response";
    }
  } else if (action === "recommend_exercise_swap") {
    if (!out.recommendedExerciseId || !out.recommendedExerciseName) {
      return "Incomplete swap recommendation response";
    }
  } else if (action === "parse_prompt_to_program") {
    if (!out.split_type || !Array.isArray(out.goal_category) || out.goal_category.length === 0) {
      return "Incomplete prompt parser response";
    }
  }
  return null;
}

/**
 * Dynamically queries all exercises from Supabase with an in-memory 30-min cache.
 * Falls back to bundled COMPACT_CATALOG if the database is unreachable.
 * This guarantees any future exercise added to Supabase is instantly known by the AI!
 */
async function getLiveExerciseCatalog(supabaseClient: any): Promise<string> {
  const now = Date.now();
  if (dynamicCatalogCache && now - lastDynamicCatalogFetch < 1800000) {
    return dynamicCatalogCache;
  }

  try {
    const { data, error } = await supabaseClient
      .from("exercises")
      .select("id, name_en, primary_muscles, equipment")
      .order("name_en", { ascending: true });

    if (!error && data && data.length > 0) {
      dynamicCatalogCache = data
        .map((e: any) => {
          const m = (e.primary_muscles || [])[0] || "full body";
          const eq = e.equipment || "bodyweight";
          return `${e.id} | ${e.name_en} (${m} | ${eq})`;
        })
        .join("\n");
      lastDynamicCatalogFetch = now;
      return dynamicCatalogCache;
    }
  } catch {
    // Graceful fallback to static bundled catalog
  }

  return dynamicCatalogCache || COMPACT_CATALOG;
}

const FREE_DAILY_CREDITS = 5;

async function computeStructureHash(pd: any): Promise<string> {
  const mw = pd?.multiWeek;
  const durationWeeks = Number(mw?.durationWeeks || 1);
  const normalized = {
    analyzerVersion: 4,
    difficulty: String(pd?.difficulty || "").toLowerCase(),
    goals: Array.isArray(pd?.goalCategory) ? [...pd.goalCategory].map((g: any) => String(g).toLowerCase()).sort() : [],
    multiWeek: durationWeeks > 1
      ? {
          durationWeeks,
          periodizationModel: String(mw?.periodizationModel || "").toLowerCase(),
          progressionModel: String(mw?.progressionModel || "").toLowerCase(),
          deloadCadence: String(mw?.deloadCadence || "").toLowerCase(),
          volumeRamp: String(mw?.volumeRamp || "").toLowerCase(),
          rotateAccessoriesPerBlock: Boolean(mw?.rotateAccessoriesPerBlock),
          mesocycleBlocksCount: Number(mw?.mesocycleBlocksCount || 0),
          progressionSummary: Array.isArray(mw?.progressionSummary)
            ? mw.progressionSummary.map((w: any) => [
                Number(w?.week || 0),
                String(w?.phase || "").toLowerCase(),
                Number(w?.volumePct || 100),
                Number(w?.targetRpe || 0),
                Number(w?.loadChangePct || 0),
              ])
            : String(mw?.progressionSummary || ""),
          blockSwaps: Array.isArray(mw?.blockSummary)
            ? mw.blockSummary.map((b: any) => ({
                block: Number(b?.block || 0),
                swaps: Array.isArray(b?.swappedExercises)
                  ? b.swappedExercises.map((s: any) => `${s?.day}:${s?.from}->${s?.to}`)
                  : [],
              }))
            : [],
        }
      : null,
    days: Array.isArray(pd?.days)
      ? pd.days.map((d: any) => ({
          dayOfWeek: String(d?.dayOfWeek || "").trim().toLowerCase(),
          exs: Array.isArray(d?.exercises)
            ? d.exercises.map((e: any) => [
                String(e?.name || "").trim().toLowerCase(),
                Number(e?.sets || 0),
                String(e?.reps || "").trim().toLowerCase(),
                Number(e?.restSeconds || 0),
                String(e?.mechanic || "").toLowerCase(),
                Boolean(e?.isWarmup),
              ])
            : [],
        }))
      : [],
  };
  const bytes = new TextEncoder().encode(JSON.stringify(normalized));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function formatRetryCountdown(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  const hrs = Math.floor(s / 3600);
  const mins = Math.ceil((s % 3600) / 60);
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function validateRequestPayload(body: any): { error: string; status: number } | null {
  const allowedActions = new Set([
    "critique_program",
    "polish_metadata",
    "recommend_exercise_swap",
    "parse_prompt_to_program",
    "import_routine",
  ]);
  if (!body || !allowedActions.has(body.action)) {
    return { error: "Unsupported AI action", status: 400 };
  }
  if (typeof body.prompt === "string" && body.prompt.length > 4000) {
    return { error: "Prompt exceeds maximum length (4,000 characters).", status: 400 };
  }
  if (typeof body.rawText === "string" && body.rawText.length > 25000) {
    return { error: "Workout notes exceed maximum length (25,000 characters).", status: 400 };
  }
  if (typeof body.imageBase64 === "string" && body.imageBase64.length > 11_000_000) {
    return { error: "Uploaded image exceeds maximum size (~8 MB).", status: 413 };
  }
  const days = body.programData?.days;
  if (Array.isArray(days)) {
    if (days.length > 14) {
      return { error: "Program cannot exceed 14 training days for AI analysis.", status: 400 };
    }
    const totalEx = days.reduce((sum: number, d: any) => sum + (Array.isArray(d?.exercises) ? d.exercises.length : 0), 0);
    if (totalEx > 200) {
      return { error: "Program exceeds 200 exercises limit for AI analysis.", status: 400 };
    }
  }
  if (Array.isArray(body.candidateExercises) && body.candidateExercises.length > 120) {
    return { error: "Too many candidate exercises supplied (max 120).", status: 400 };
  }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  let cleanupQuota: (() => Promise<void>) | null = null;
  try {
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ error: "GEMINI_API_KEY is not configured in Supabase secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing Authorization header." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Initialize Supabase Client with caller token
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const supabaseAdmin = supabaseServiceRoleKey
      ? createClient(supabaseUrl, supabaseServiceRoleKey)
      : supabase;

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid user session." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: AiRequestBody = await req.json();

    const payloadValidation = validateRequestPayload(body);
    if (payloadValidation) {
      return new Response(
        JSON.stringify({ error: payloadValidation.error }),
        { status: payloadValidation.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const critiqueStructureHash =
      body.action === "critique_program" && body.programData?.days?.length
        ? await computeStructureHash(body.programData)
        : null;

    // 1. If checking critique for an existing program or matching structure, check DB / shared cache first (0 credits & 0 tokens)
    if (body.action === "critique_program" && !body.forceRefresh) {
      if (body.programId) {
        const { data: existingProg } = await supabase
          .from("workout_programs")
          .select("ai_critique, ai_summary")
          .eq("id", body.programId)
          .single();

        if (
          existingProg?.ai_critique &&
          (!critiqueStructureHash || (existingProg.ai_critique as any)?.structureHash === critiqueStructureHash)
        ) {
          return new Response(
            JSON.stringify({
              cached: true,
              critique: existingProg.ai_critique,
              summary: existingProg.ai_summary,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      if (critiqueStructureHash) {
        const { data: sharedCache } = await supabase
          .from("ai_critique_cache")
          .select("ai_critique, ai_summary")
          .eq("structure_hash", critiqueStructureHash)
          .maybeSingle();

        if (sharedCache?.ai_critique) {
          if (body.programId) {
            await supabase
              .from("workout_programs")
              .update({
                ai_critique: sharedCache.ai_critique,
                ai_summary: sharedCache.ai_summary,
              })
              .eq("id", body.programId);
          }

          return new Response(
            JSON.stringify({
              cached: true,
              critique: sharedCache.ai_critique,
              summary: sharedCache.ai_summary,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    }

    // 2. Fetch athlete physiology (credits & rate limits are enforced atomically in step 3.5 right before calling Gemini)
    const { data: profile } = await supabase
      .from("profiles")
      .select("birth_date, height, weight, gender, units")
      .eq("id", user.id)
      .single();

    const now = new Date();

    // 2.1 Build evidence-based Athlete Physiological Context
    let athleteBioContext = "";
    if (profile) {
      const bioLines: string[] = [];
      const userUnits = profile.units === "lbs" ? "lbs" : "kg";
      const heightUnit = userUnits === "lbs" ? "in" : "cm";

      if (profile.gender) {
        bioLines.push(`- Biological/Identified Gender: ${profile.gender}`);
      }
      if (profile.birth_date) {
        const birth = new Date(profile.birth_date);
        if (!isNaN(birth.getTime())) {
          let age = now.getFullYear() - birth.getFullYear();
          const m = now.getMonth() - birth.getMonth();
          if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
          if (age >= 10 && age <= 120) {
            bioLines.push(`- Age: ${age} years old`);
          }
        }
      }
      if (profile.height && Number(profile.height) > 0) {
        bioLines.push(`- Height: ${profile.height} ${heightUnit}`);
      }
      if (profile.weight && Number(profile.weight) > 0) {
        bioLines.push(`- Bodyweight: ${profile.weight} ${userUnits}`);
      }

      if (bioLines.length > 0) {
        athleteBioContext =
          `\n\nATHLETE PHYSIOLOGICAL PROFILE (Evidence-Based Exercise Science):\n` +
          bioLines.join("\n") +
          `\nEVIDENCE-BASED S&C GUIDELINES:\n` +
          `- Hypertrophy Volume Landmarks: 10-20 weekly hard sets per muscle group close to failure (Schoenfeld et al. meta-analyses). Scale towards 10-14 sets for older (40+) or less recovered lifters to avoid exceeding Maximum Recoverable Volume (MRV).\n` +
          `- Rest & Pacing: 2-3+ minutes on compound barbell/dumbbell movements to maximize mechanical tension; 60-90s on single-joint/accessory movements.\n` +
          `- Relative Load: Calibrate fatigue and spine compression according to the athlete's bodyweight and stature.\n`;
      }
    }

    // 3. Prepare Prompt & Schema for Gemini
    let systemInstruction = "";
    let userPrompt = "";
    let responseSchema: Record<string, unknown> = {};

    if (body.action === "critique_program") {
      const pd = body.programData || {};
      const metrics = computeProgramMetrics(pd);

      // Guard: If program is completely empty, return instant 0-score critique without wasting credits
      if (metrics.totalExercises === 0) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              summary: "This program has no exercises yet. Add exercises to your training days to receive a detailed AI Coach evaluation.",
              score: 0,
              volumeBalance: "0 exercises | 0 sets logged.",
              strengths: ["Clean routine template ready to be customized."],
              improvements: ["Add foundational compound lifts (squats, presses, rows) to create an effective weekly stimulus."],
              fatigueRecoveryNote: "No training volume or fatigue generated yet."
            },
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const mw = pd.multiWeek;
      const isMultiWeek = Boolean(mw && Number(mw.durationWeeks || 1) > 1);

      systemInstruction =
        "You are an elite, evidence-based CSCS-certified strength & conditioning coach. " +
        `Analyze the workout program strictly using the provided verified deterministic exercise-science audit${isMultiWeek ? ' and multi-week periodization plan' : ''}. ` +
        `Warm-up/activation exercises are excluded from working-set totals. ` +
        `The scientifically computed Coach Score is ${metrics.computedScore}/100 across 6 pillars (Volume, Balance, Frequency, Recovery, Exercise Selection & Order, Goal & Periodization). ` +
        `NEVER contradict the verified numbers or invent set counts/muscles not present in the audit. ` +
        `In your JSON response, set "score" to ${metrics.computedScore}, summarize the volume & structural balance accurately` +
        `${isMultiWeek ? ' plus multi-week periodization / progression / deload suitability' : ''}, ` +
        `highlight 2-3 genuine strengths grounded in the audit, ` +
        `provide 1-3 concrete science-backed improvements targeting the lowest-scoring pillars or gaps, and write an accurate recovery note.`;

      const daysSummary = (pd.days || [])
        .map((d: any) => {
          const workingExs = (d.exercises || []).filter((e: any) => !e.isWarmup);
          const warmupCount = (d.exercises || []).length - workingExs.length;
          const exs = workingExs
            .map((e: any) => {
              const mech = e.mechanic ? `, ${e.mechanic}` : '';
              const rest = e.restSeconds ? `, ${e.restSeconds}s rest` : '';
              const sec = Array.isArray(e.secondaryMuscles) && e.secondaryMuscles.length
                ? ` | synergists: ${e.secondaryMuscles.join(', ')}`
                : '';
              return `  - ${e.name}: ${e.sets} sets x ${e.reps}${rest} (${(e.targetMuscles || []).join(', ') || 'general'}${mech}${sec})`;
            })
            .join('\n');
          const warmupNote = warmupCount > 0 ? `\n  (+ ${warmupCount} warm-up/activation movement${warmupCount === 1 ? '' : 's'} excluded from working volume)` : '';
          return `Day${d.dayOfWeek ? ` (${d.dayOfWeek})` : ''}: ${d.name}\n${exs || '  (No working sets)'}${warmupNote}`;
        })
        .join('\n\n');

      const formattedProgression = Array.isArray(mw?.progressionSummary)
        ? mw.progressionSummary
            .map((w: any) => {
              const blockTag = w.block ? `B${w.block}, ` : '';
              const rpeTag = w.targetRpe !== undefined ? ` | RPE ${w.targetRpe}` : '';
              const loadPct = Number(w.loadChangePct || 0);
              const loadTag = loadPct !== 0 ? ` | ${loadPct > 0 ? '+' : ''}${loadPct}% load` : ' | baseline load';
              return `  * W${w.week} (${blockTag}${w.phase}): ${w.volumePct}% vol${rpeTag}${loadTag}`;
            })
            .join('\n')
        : (mw?.progressionSummary ? String(mw.progressionSummary) : '');

      const formattedBlocks = Array.isArray(mw?.blockSummary)
        ? mw.blockSummary
            .map((b: any) => {
              const swaps = Array.isArray(b.swappedExercises) && b.swappedExercises.length > 0
                ? ` - Rotated accessories: ${b.swappedExercises.slice(0, 6).map((s: any) => `${s.day}: ${s.from} -> ${s.to}`).join('; ')}${b.swappedExercises.length > 6 ? ` (+${b.swappedExercises.length - 6} more)` : ''}`
                : '';
              return `  * Block ${b.block} (${b.label || b.phase}, W${b.weekStart}-W${b.weekEnd})${swaps}`;
            })
            .join('\n')
        : '';

      const multiWeekSection = isMultiWeek
        ? `\nMulti-Week Periodization Plan (${mw.durationWeeks} Weeks):\n` +
          `- Periodization Model: ${mw.periodizationModel || 'linear'}\n` +
          `- Progression Model: ${mw.progressionModel || 'double_progression'}\n` +
          `- Deload Cadence: ${mw.deloadCadence || 'off'}\n` +
          `- Volume Ramp: ${mw.volumeRamp || 'standard'}\n` +
          `- Accessory Block Rotation: ${mw.rotateAccessoriesPerBlock ? 'Yes (rotates per mesocycle block)' : 'No (fixed exercise selection)'}\n` +
          `- Mesocycle Blocks: ${mw.mesocycleBlocksCount || 1}\n` +
          `- Peak Week Projected Volume: ${metrics.peakTotalSets} sets (${metrics.peakAvgSetsPerDay} sets/day at ${metrics.maxVolumePct}% vol)\n` +
          `- Multi-Week Avg Weekly Volume: ${metrics.effectiveAvgTotalSets} sets (${metrics.effectiveAvgSetsPerDay} sets/day across ${mw.durationWeeks}w)\n` +
          (formattedBlocks ? `- Mesocycle Blocks & Rotations:\n${formattedBlocks}\n` : '') +
          (formattedProgression ? `- Week-by-Week Progression:\n${formattedProgression}\n` : '')
        : '';

      const breakdownText = metrics.scoreBreakdown
        .map((b: any) => `${b.label}: ${b.score}/${b.max}`)
        .join(' | ');

      userPrompt = `Title: ${pd.title || 'Untitled'}\nScope: ${isMultiWeek ? `${mw.durationWeeks}-Week Periodized Program` : 'Single-Week Recurring Split'}\nDifficulty: ${pd.difficulty || 'intermediate'}\nGoals: ${(pd.goalCategory || []).join(', ') || 'hypertrophy (default)'}\n\n` +
        `Verified Exercise-Science Audit (${isMultiWeek ? 'Base Week Template, ' : ''}Warm-ups Excluded, Fractional Synergists Included):\n` +
        `- Overall Coach Score: ${metrics.computedScore}/100 (${breakdownText})\n` +
        `- Weekly Fractional Muscle Volume (1.0x primary + 0.5x/0.25x synergist): ${metrics.perMuscleSummary}\n` +
        `- Volume Landmarks Check: ${metrics.volumeLandmarksNote}\n` +
        `- Structural Balance: Upper Push ${metrics.pushSets} sets vs Upper Pull ${metrics.pullSets} sets | Legs ${metrics.legSets} sets (${metrics.balanceNote})\n` +
        `- Weekly Frequency & Spread: ${metrics.frequencySummary}\n` +
        `- Inter-Day Recovery (<48h spacing): ${metrics.recoverySummary}\n` +
        `- Movement Patterns & Exercise Order: ${metrics.selectionSummary}\n` +
        `- Goal / Rep-Range / Rest Alignment: ${metrics.goalFitSummary}\n` +
        `- Total Weekly Volume: ${metrics.totalSets} sets across ${metrics.daysCount} sessions (${metrics.avgSetsPerDay} sets/day)\n` +
        multiWeekSection + '\n' +
        `Weekly Schedule:\n${daysSummary}`;

      responseSchema = {
        type: "OBJECT",
        properties: {
          summary: {
            type: "STRING",
            description: "A punchy 1-2 sentence high-level overview of the program's stimulus and primary focus.",
          },
          score: {
            type: "INTEGER",
            description: `Coach rating locked to the calculated score (${metrics.computedScore}).`,
          },
          volumeBalance: {
            type: "STRING",
            description: `Breakdown of push/pull balance (e.g. '${metrics.volumeBalanceText}').`,
          },
          strengths: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "2 to 3 distinct strengths of this routine.",
          },
          improvements: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "1 to 3 actionable suggestions to improve or balance the routine.",
          },
          fatigueRecoveryNote: {
            type: "STRING",
            description: "Quick note on weekly recovery and systemic fatigue.",
          },
        },
        required: ["summary", "score", "volumeBalance", "strengths", "improvements", "fatigueRecoveryNote"],
      };
    } else if (body.action === "polish_metadata") {
      const pd = body.programData || {};
      const daysCount = (pd.days || []).length;
      const daysBreakdown = (pd.days || [])
        .map((d: any, idx: number) => {
          const dayName = d.name || `Day ${idx + 1}`;
          const exNames = (d.exercises || []).map((e: any) => e.name).filter(Boolean);
          const muscleHints = Array.from(new Set((d.exercises || []).flatMap((e: any) => e.targetMuscles || []))).slice(0, 4);
          const muscleText = muscleHints.length ? ` (Focus: ${muscleHints.join(', ')})` : '';
          return `- ${dayName}${muscleText}: ${exNames.slice(0, 5).join(', ')}${exNames.length > 5 ? '...' : ''}`;
        })
        .join('\n');

      const allMuscles = Array.from(
        new Set((pd.days || []).flatMap((d: any) => (d.exercises || []).flatMap((e: any) => e.targetMuscles || [])))
      );

      const equipmentContext = Array.isArray(pd.equipment) && pd.equipment.length > 0
        ? pd.equipment.join(', ')
        : 'Full Gym (Barbell, Dumbbell, Cables, Bodyweight)';
      const sessionDuration = pd.sessionTimeMinutes ? `${pd.sessionTimeMinutes} minutes/session` : '60 minutes/session';
      const restDuration = pd.defaultRestSeconds ? `${pd.defaultRestSeconds}s rest periods` : '90s rest periods';
      const focusAreas = Array.isArray(pd.focusMuscles) && pd.focusMuscles.length > 0
        ? pd.focusMuscles.join(', ')
        : 'Balanced overall physique';
      const splitTypeInfo = pd.splitType ? `${pd.splitType} split` : `${daysCount}-day split`;

      const advancedVariables: string[] = [];
      const durationWeeks = Number(pd.durationWeeks || 1);
      if (durationWeeks > 1) {
        advancedVariables.push(`${durationWeeks}-week ${pd.periodizationModel || 'linear'} periodization (${pd.progressionModel || 'double'} progression${pd.deloadCadence && pd.deloadCadence !== 'off' ? `, ${pd.deloadCadence} deload` : ''})`);
      }
      if (pd.rpeTargets) advancedVariables.push("RPE autoregulation targets");
      if (pd.supersets) advancedVariables.push("Time-efficient supersets");
      if (pd.tempo) advancedVariables.push("Prescribed repetition tempo");
      if (pd.pushPullBalance && pd.pushPullBalance !== 'balanced') advancedVariables.push(`${pd.pushPullBalance} bias`);
      if (pd.exerciseType && pd.exerciseType !== 'all') advancedVariables.push(`${pd.exerciseType}-focused`);
      const advancedText = advancedVariables.length > 0 ? advancedVariables.join(', ') : 'Standard progressive overload';

      systemInstruction =
        "You are an elite strength & conditioning coach and fitness editor. " +
        "Analyze the provided workout program, including its weekly split, exercises, target equipment, session duration, and builder parameters. " +
        "Output an inspiring, distinctive program title, an executive workout resume (description), accurate difficulty ('beginner', 'intermediate', or 'advanced'), " +
        "and 1-3 goal tags strictly chosen from ['Strength', 'Hypertrophy', 'Fat Loss', 'Endurance', 'Flexibility'].\n\n" +
        "CRITICAL INSTRUCTIONS FOR THE DESCRIPTION (EXECUTIVE RESUME):\n" +
        "- Format as an insightful, professional workout resume (about 45 to 70 words, exactly 3 well-crafted sentences).\n" +
        "- Sentence 1 (Architecture & Equipment): State the exact weekly frequency, split type, primary equipment used, and target session duration (e.g., 'A structured 4-day Upper/Lower split built for 60-minute commercial gym sessions utilizing barbells, dumbbells, and cable systems.').\n" +
        "- Sentence 2 (Adaptation, Priority & Key Lifts): Clearly specify the primary adaptation goal (e.g. myofibrillar hypertrophy, functional power), prioritized muscle areas (if specified), and anchor compound lifts (e.g., barbell squats, Romanian deadlifts, bench presses).\n" +
        "- Sentence 3 (Methodology & Lifter Profile): Weave in the programmed training style (e.g., RPE autoregulation, supersets, tempo control) and who this program is ideally tailored for (e.g., 'Engineered for intermediate lifters seeking progressive volume density with structured weekly recovery.').\n" +
        "- Avoid fluff, vague motivational filler, and marketing clichés.";

      const spanLine = durationWeeks > 1
        ? `Program Span: ${durationWeeks} weeks (${pd.periodizationModel || 'linear'} periodization, ${pd.progressionModel || 'double'} progression, deload: ${pd.deloadCadence || 'off'})\n`
        : '';

      userPrompt =
        spanLine +
        `Weekly Sessions: ${daysCount} days/week (${splitTypeInfo})\n` +
        `Session Pacing: ${sessionDuration} with ${restDuration}\n` +
        `Equipment Context: ${equipmentContext}\n` +
        `Prioritized Muscles: ${focusAreas}\n` +
        `Muscles Targeted Overall: ${allMuscles.join(', ') || 'Full body'}\n` +
        `Training Style & Variables: ${advancedText}\n\n` +
        `Training Days Breakdown:\n${daysBreakdown}\n\n` +
        `Write an executive workout resume integrating these specific builder criteria, and create a distinctive title.` +
        athleteBioContext;

      responseSchema = {
        type: "OBJECT",
        properties: {
          title: {
            type: "STRING",
            description: "A distinctive, punchy program title that reflects the specific split, equipment, and training focus (e.g., '4-Day Hypertrophy Upper/Lower Focus' or 'Full-Body Barbell Strength & Density Block')."
          },
          description: {
            type: "STRING",
            description: "A structured 3-sentence workout resume (45-70 words): Sentence 1 on split, equipment, and session length; Sentence 2 on target adaptation, muscle focus, and cornerstone lifts; Sentence 3 on training methodology and ideal lifter profile."
          },
          difficulty: { type: "STRING", enum: ["beginner", "intermediate", "advanced"] },
          goalTags: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["title", "description", "difficulty", "goalTags"],
      };
    } else if (body.action === "recommend_exercise_swap") {
      const current = body.currentExercise || {};
      const candidates = (body.candidateExercises || []).slice(0, 15);
      const injuries = (body.injuryAreas || []).join(', ') || 'None';
      const equipment = (body.equipmentFilter || 'all');

      systemInstruction =
        "You are an elite CSCS strength & conditioning coach and biomechanist. " +
        "The user wants to replace an exercise with the most biomechanically sound, hypertrophy/strength equivalent substitute. " +
        "You will be given the current exercise and a list of available candidate exercises from the database. " +
        "Select the SINGLE BEST exercise from the candidate list that provides equivalent motor pattern stimulation, " +
        "respects injury limitations, and fits the user's equipment. " +
        "Provide a concise, expert 1-2 sentence coaching rationale ('coachingTip') explaining why this substitute is superior.\n\n" +
        "CRITICAL RULES:\n" +
        "- The 'recommendedExerciseId' MUST be the exact 'id' of one of the candidate exercises provided in the list.\n" +
        "- When active injuries are present, prioritize candidates tagged as joint-safe or rehab (e.g., lower_back_safe, shoulder_safe, knee_safe, no_axial_load, shoulder_stability, rehab) that still match the target muscle stimulus.\n" +
        "- The 'coachingTip' must be specific, mentioning target muscle recruitment, joint angle safety, or path of motion benefits.";

      const candidateListText = candidates
        .map((c: any) => `- ID: ${c.id} | Name: ${c.name_en} | Muscles: ${(c.primary_muscles || []).join(', ')} | Equip: ${c.equipment || 'bodyweight'} | Mechanic: ${c.mechanic || 'N/A'} | Tags: ${(c.tags || []).join(', ') || 'none'}`)
        .join('\n');

      userPrompt =
        `Current Exercise to Replace: ${current.name_en}\n` +
        `Target Muscles: ${(current.primary_muscles || []).join(', ')}\n` +
        `Current Equipment: ${current.equipment || 'bodyweight'}\n` +
        `Mechanic: ${current.mechanic || 'compound'}\n` +
        `Safety Tags: ${(current.tags || []).join(', ') || 'none'}\n` +
        `Active Injury / Joint Cautions: ${injuries}\n` +
        `Preferred Equipment Filter: ${equipment}\n\n` +
        `Candidate Substitutes Available:\n${candidateListText}\n\n` +
        `Select the single best candidate and write a punchy coaching tip.` +
        athleteBioContext;

      responseSchema = {
        type: "OBJECT",
        properties: {
          recommendedExerciseId: {
            type: "STRING",
            description: "The exact ID of the best replacement exercise from the candidate list."
          },
          recommendedExerciseName: {
            type: "STRING",
            description: "The name of the chosen exercise."
          },
          coachingTip: {
            type: "STRING",
            description: "A concise 1-2 sentence biomechanical rationale explaining why this is the optimal substitute."
          },
          matchReason: {
            type: "STRING",
            description: "A 3-5 word badge text (e.g., 'Biomechanical Twin', 'Joint-Friendly Alternative', 'Optimal Peak Contraction')."
          }
        },
        required: ["recommendedExerciseId", "recommendedExerciseName", "coachingTip", "matchReason"],
      };
    } else if (body.action === "parse_prompt_to_program") {
      const userNaturalPrompt = String(body.prompt || "").trim();

      systemInstruction =
        "You are an elite strength & conditioning coach and fitness program architect. " +
        "Your task is to parse a natural language prompt from a user into structured workout generator parameters.\n\n" +
        "RULES & VALID OPTIONS:\n" +
        "- 'title': Inspiring, professional program title based on prompt (e.g., '4-Day Bodyweight Upper-Body Routine').\n" +
        "- 'split_type': MUST be one of: 'ppl', 'upper-lower', 'full-body', 'arnold', 'phul', 'bro'. If priority is upper body, prefer 'upper-lower' (or 'arnold' / 'bro'). If frequency is 3 days full body, choose 'full-body'. Default to 'upper-lower' for 4 days.\n" +
        "- 'days_per_week': Integer between 2 and 6. (Default to 4 if unspecified, or 3 for full body).\n" +
        "- 'duration_weeks': Integer MUST be 1, 4, 8, or 12. Default strictly to 1 unless the user explicitly mentions a multi-week duration (e.g. '4 weeks', '8-week', '12 week program', '3 month'). Snap 4-5 weeks -> 4, 6-10 weeks -> 8, 10+ weeks -> 12.\n" +
        "- 'periodization_model': Optional string from ['linear', 'block', 'undulating'] when duration_weeks > 1 (prefer 'block' for strength/power or hypertrophy-to-strength mixes, 'undulating' for DUP/variety, otherwise 'linear').\n" +
        "- 'difficulty': MUST be 'beginner' if the user mentions 'beginner', 'begginer', 'easy to do', 'starter', 'simple', or 'new'. MUST be 'advanced' ONLY if the user explicitly asks for 'advanced', 'expert', 'elite', 'competitive', or 'hardcore'. Otherwise default strictly to 'intermediate'.\n" +
        "- 'goal_category': Array of goals strictly from: ['hypertrophy', 'strength', 'fat-loss', 'endurance', 'power']. (Default to ['hypertrophy']).\n" +
        "- 'session_time_minutes': Integer session length in minutes (e.g., 45, 60, 75). (Default to 45 for beginners, 60 otherwise).\n" +
        "- 'equipment': Array of required equipment available to the lifter. CRITICAL RULE: If the user states 'no equipment', 'zero equipment', 'dont have equipment', 'bodyweight only', 'calisthenics', 'at home without weights', you MUST return strictly ['bodyweight']. Absolutely NEVER return barbell, dumbbell, or machines if user has no equipment. If user says 'dumbbell only', return strictly ['dumbbell', 'bodyweight']. If and only if equipment is not mentioned at all, default to ['bodyweight', 'barbell', 'dumbbell', 'flat_bench', 'pull_up_bar'].\n" +
        "- 'focus_muscles': Array of specific prioritized muscle strings from: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']. ONLY include muscles the user explicitly asks to emphasize (leave [] for balanced/general bodybuilding or full-body routines). If user says 'priority is upper body', include ['chest', 'back', 'shoulders', 'biceps', 'triceps'].\n" +
        "- 'volume_level': MUST be one of: 'low', 'medium', 'high'. (Default to 'low' or 'medium' for beginners).\n" +
        "- 'summaryMessage': A friendly, encouraging 1-sentence coach response summarizing what was configured (e.g., 'I built you a beginner-friendly bodyweight routine focusing on upper body muscle growth without any equipment.').";

      userPrompt = `User Prompt: "${userNaturalPrompt}"\n\nParse this prompt into the structured generator parameters schema.` + athleteBioContext;

      responseSchema = {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          split_type: { type: "STRING", enum: ["ppl", "upper-lower", "full-body", "arnold", "phul", "bro"] },
          days_per_week: { type: "INTEGER" },
          duration_weeks: {
            type: "INTEGER",
            description: "Program duration in weeks: 1, 4, 8, or 12 (default 1 unless multi-week is requested).",
          },
          periodization_model: { type: "STRING", enum: ["linear", "block", "undulating"] },
          difficulty: { type: "STRING", enum: ["beginner", "intermediate", "advanced"] },
          goal_category: { type: "ARRAY", items: { type: "STRING" } },
          session_time_minutes: { type: "INTEGER" },
          equipment: { type: "ARRAY", items: { type: "STRING" } },
          focus_muscles: { type: "ARRAY", items: { type: "STRING" } },
          volume_level: { type: "STRING", enum: ["low", "medium", "high"] },
          summaryMessage: { type: "STRING" },
        },
        required: [
          "title",
          "split_type",
          "days_per_week",
          "difficulty",
          "goal_category",
          "session_time_minutes",
          "equipment",
          "focus_muscles",
          "volume_level",
          "summaryMessage"
        ],
      };
    } else if (body.action === "import_routine") {
      const rawText = String(body.rawText || "").trim();
      const hasImage = Boolean(body.imageBase64 && body.imageBase64.length > 50);

      if (!rawText && !hasImage) {
        return new Response(
          JSON.stringify({ error: "Please provide either routine text or a workout screenshot." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const liveCatalog = await getLiveExerciseCatalog(supabase);

      systemInstruction =
        "You are an elite CSCS strength & conditioning coach and expert biomechanical workout program parser. " +
        "Your mission is to accurately parse, extract, and ground a complete workout routine from unstructured text " +
        "(e.g., Reddit posts, notes app, Instagram captions, PDF workout summaries, email notes) or workout screenshots/images " +
        "(e.g., fitness tracking app screenshots like Hevy, Strong, Apple Notes, gym logs, spreadsheets, whiteboards).\n\n" +
        "GROUNDED EXERCISE SELECTION & MATCHING:\n" +
        "You are provided with LiftTrove's official database catalog of exercises in the format:\n" +
        "ID | Name (primary muscle | equipment)\n\n" +
        "For EVERY exercise found in the routine:\n" +
        "1. Extract 'raw_name': the exact name as written by the user in notes or visible in the image.\n" +
        "2. Grounded Biomechanical Matching: Determine the exercise's movement pattern, joint mechanics, angle (flat, incline, decline), equipment (dumbbell, barbell, cable, machine, bodyweight), and target muscle.\n" +
        "3. Find the closest matching exercise from the catalog:\n" +
        "   - Set 'matched_exercise_id' to the EXACT exercise 'ID' from the catalog.\n" +
        "   - Set 'matched_exercise_name' to the exact exercise 'Name' from the catalog.\n" +
        "   - Set 'name' to the exact exercise 'Name' from the catalog.\n" +
        "4. CANONICAL PREFERENCE RULES (Crucial - Never violate):\n" +
        "   - Standard compound exercises MUST match their clean canonical entry rather than specialty grips or niche variations:\n" +
        "     * 'Dumbbell Flat Bench Press' or 'DB Bench Press' -> matched_exercise_id: 'db-bench-press' (Name: 'Dumbbell Bench Press')\n" +
        "     * 'Dumbbell Incline Bench Press' or 'Incline DB Press' -> matched_exercise_id: 'incline-db-press' (Name: 'Incline Dumbbell Press'). NEVER choose specialty grips unless the user specifically wrote them.\n" +
        "     * 'Barbell Flat Bench Press' or 'Flat Bench Press' -> matched_exercise_id: 'bench-press' (Name: 'Barbell Bench Press')\n" +
        "     * 'Barbell Incline Bench Press' -> matched_exercise_id: 'incline-bench-press' (Name: 'Incline Barbell Bench Press')\n" +
        "     * 'Goblet Squat' -> matched_exercise_id: 'db-goblet-squat' (Name: 'Dumbbell Goblet Squat', or 'goblet-squat' for kettlebell)\n" +
        "     * 'Barbell Squat' or 'Squat' -> matched_exercise_id: 'squat' (Name: 'Barbell Back Squat')\n" +
        "     * 'Romanian Deadlift' -> matched_exercise_id: 'romanian-deadlift' (Name: 'Romanian Deadlift'); 'Dumbbell Romanian Deadlift' -> 'dumbbell-romanian-deadlift'\n" +
        "     * 'Barbell Deadlift' or 'Deadlift' -> matched_exercise_id: 'deadlift' (Name: 'Barbell Deadlift')\n" +
        "     * 'Dumbbell Seated Shoulder Press' or 'Seated DB Press' -> matched_exercise_id: 'seated-db-press' (Name: 'Seated Dumbbell Shoulder Press'); standing -> 'dumbbell-shoulder-press'\n" +
        "     * 'Dumbbell Lateral Raise' or 'Lateral Raise' -> matched_exercise_id: 'lateral-raise' (Name: 'Dumbbell Lateral Raise')\n" +
        "     * 'Dumbbell Calf Raise' -> matched_exercise_id: 'dumbbell-calf-raise'; 'Standing Calf Raise' -> 'standing-calf-raise'\n" +
        "     * 'Pull-Up (Band Assisted)' or 'Band Assisted Pull-Up' -> matched_exercise_id: 'band-assisted-pull-ups' (Name: 'Band Assisted Pull Ups')\n" +
        "     * 'Pull-Up' or 'Pullups' -> matched_exercise_id: 'pull-up' (Name: 'Pull-Up')\n" +
        "     * 'Chin-Up' or 'Chinups' -> matched_exercise_id: 'chin-ups' (Name: 'Chin-Ups')\n" +
        "     * 'Dumbbell Incline Bench Row' or 'Chest-Supported Dumbbell Row' -> matched_exercise_id: 'chest-supported-db-row' (Name: 'Chest-Supported Dumbbell Row')\n" +
        "     * 'Dumbbell Reverse Fly' -> matched_exercise_id: 'dumbbell-reverse-fly' (Name: 'Dumbbell Reverse Fly')\n" +
        "     * 'EZ Bar Curl' -> matched_exercise_id: 'ez-bar-curl' (Name: 'EZ-Bar Curl')\n" +
        "     * 'Dumbbell Hammer Curl' or 'Hammer Curl' -> matched_exercise_id: 'hammer-curl' (Name: 'Dumbbell Hammer Curl')\n" +
        "     * 'Dips' or 'Dip' -> matched_exercise_id: 'dips' (Name: 'Chest Dips', or 'bench-dips' for bench dips)\n" +
        "     * 'Dumbbell Seated Tricep Press' or 'Seated Dumbbell Tricep Extension' -> matched_exercise_id: 'seated-dumbbell-tricep-extension' (Name: 'Seated Dumbbell Tricep Extension')\n" +
        "     * 'Plank' -> matched_exercise_id: 'plank' (Name: 'Plank')\n" +
        "   - Deduplication: Never assign the same exercise ID to two different exercises in the same day unless explicitly repeated.\n\n" +
        "ROUTINE STRUCTURE RULES:\n" +
        "1. Structure into distinct training days. Only extract active workout days containing exercises.\n" +
        "   - NEVER output a day with 0 exercises or an empty exercises array.\n" +
        "   - If the notes or screenshot mention 'Rest', 'Rest Day', or 'Off Day', DO NOT create an empty day object for it. Rest days are automatically placed and scheduled by LiftTrove.\n" +
        "   - If a single line joins two exercises with '+' or '/' (e.g., 'Decline Push-Up 1x10-20 + Normal Push-Up 1x10-20'), ALWAYS output BOTH as separate exercise entries with their own sets and reps.\n" +
        "   - NEVER drop an exercise from the source text; if no exact catalog match exists, pick the closest biomechanical catalog exercise.\n" +
        "2. Sets: Extract the exact number of sets as an integer (default 3 if not specified).\n" +
        "3. Reps: Preserve exact rep ranges (e.g. '8-12', '10-20' - NEVER truncate '8-12' to '8') AND preserve timed holds like '60 sec', '45 sec', or '1 min' directly in 'reps' (NEVER treat hold duration as rest_seconds or replace with '8-12'). Default to '8-12' only if omitted.\n" +
        "4. Rest: Extract rest time in seconds if mentioned (default 90 if unspecified).\n" +
        "5. Notes: Include any specific execution cues, RPE, superset pairings, or tempo notes.\n" +
        "6. Target Muscle: Identify the primary target muscle group strictly from: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'].\n" +
        "7. Program Split: Determine the split_type strictly from: ['ppl', 'upper-lower', 'full-body', 'arnold', 'phul', 'bro'].\n" +
        "8. Difficulty: Determine difficulty strictly from: ['beginner', 'intermediate', 'advanced'].\n\n" +
        "OFFICIAL LIFTTROVE EXERCISE CATALOG:\n" +
        liveCatalog;

      const textPart = rawText ? `Unstructured Routine Text:\n"""\n${rawText}\n"""\n` : "";
      const imgPrompt = hasImage ? "Examine the attached workout image/screenshot and transcribe all workout days, exercise names, sets, reps, and notes accurately.\n" : "";
      userPrompt = `${imgPrompt}${textPart}Extract each day and find the closest matching exercise from the catalog for every exercise.`;

      responseSchema = {
        type: "OBJECT",
        properties: {
          title: {
            type: "STRING",
            description: "A distinctive program title detected in or derived from the routine (e.g., 'Reddit PPL Routine' or 'Upper / Lower Hypertrophy')."
          },
          description: {
            type: "STRING",
            description: "A concise 2-sentence summary of the routine and its target lifter profile."
          },
          difficulty: {
            type: "STRING",
            enum: ["beginner", "intermediate", "advanced"]
          },
          split_type: {
            type: "STRING",
            enum: ["ppl", "upper-lower", "full-body", "arnold", "phul", "bro"]
          },
          days: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                day_name: {
                  type: "STRING",
                  description: "Name of the workout day (e.g., 'Push Day', 'Pull Day', 'Upper Body A', 'Legs & Abs')."
                },
                day_notes: {
                  type: "STRING",
                  description: "Optional notes or overarching focus for this training day."
                },
                exercises: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      raw_name: {
                        type: "STRING",
                        description: "Original exercise name as written in user notes or screenshot."
                      },
                      matched_exercise_id: {
                        type: "STRING",
                        description: "The exact matching exercise ID from the LiftTrove catalog (e.g., 'incline-db-press')."
                      },
                      matched_exercise_name: {
                        type: "STRING",
                        description: "The official matching exercise name from the LiftTrove catalog."
                      },
                      name: {
                        type: "STRING",
                        description: "Standardized exercise name matching the catalog name."
                      },
                      sets: {
                        type: "INTEGER",
                        description: "Prescribed number of sets (default 3 if not specified)."
                      },
                      reps: {
                        type: "STRING",
                        description: "Prescribed rep target or range (e.g., '8-12', '5', '10-15', 'AMRAP')."
                      },
                      rest_seconds: {
                        type: "INTEGER",
                        description: "Rest period in seconds (e.g., 90)."
                      },
                      notes: {
                        type: "STRING",
                        description: "Execution cues, RPE, supersets, or progression notes."
                      },
                      target_muscle: {
                        type: "STRING",
                        enum: ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "abs"],
                        description: "Primary targeted muscle group."
                      }
                    },
                    required: ["raw_name", "matched_exercise_id", "name", "sets", "reps"]
                  }
                }
              },
              required: ["day_name", "exercises"]
            }
          }
        },
        required: ["title", "description", "difficulty", "split_type", "days"]
      };
    } else {
      return new Response(
        JSON.stringify({ error: "Unsupported AI action" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const hasImagePayload = Boolean(body.action === "import_routine" && body.imageBase64 && body.imageBase64.length > 50);

    // 3.5 Pre-flight rate-limit & quota check WITHOUT deducting Free credits before AI succeeds.
    // Falls back gracefully to reserve_ai_quota if migration 0047 has not yet been applied.
    let usedLegacyReserve = false;
    let quotaResult: any = null;
    let quotaError: any = null;

    const checkRes = await supabaseAdmin.rpc("check_ai_quota", {
      p_user_uuid: user.id,
      p_action: body.action,
    });

    if (checkRes.error && /check_ai_quota|could not find|does not exist/i.test(checkRes.error.message || "")) {
      usedLegacyReserve = true;
      const legacyRes = await supabaseAdmin.rpc("reserve_ai_quota", {
        p_user_uuid: user.id,
        p_action: body.action,
      });
      quotaResult = legacyRes.data;
      quotaError = legacyRes.error;
    } else {
      quotaResult = checkRes.data;
      quotaError = checkRes.error;
    }

    const releaseQuotaEvent = async () => {
      if (!quotaResult?.allowed) return;
      try {
        const { error: refundErr } = await supabaseAdmin.rpc("refund_ai_quota", {
          p_user_uuid: user.id,
          p_event_id: quotaResult?.event_id ?? null,
          p_refund_credit: usedLegacyReserve && !quotaResult?.is_pro,
        });
        if (refundErr) {
          console.error("Failed to release/refund AI quota event:", refundErr.message);
        }
      } catch (refundEx) {
        console.error("Exception releasing/refunding AI quota event:", refundEx);
      }
    };
    cleanupQuota = releaseQuotaEvent;

    if (quotaError) {
      console.error("Quota RPC error:", quotaError.message);
      return new Response(
        JSON.stringify({ error: "Failed to verify AI quota. Please try again shortly." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!quotaResult?.allowed) {
      if (quotaResult?.error === "OUT_OF_CREDITS") {
        return new Response(
          JSON.stringify({
            error: "OUT_OF_CREDITS",
            message: "You have reached your daily AI allowance (5/day). Next +1 Spark refills in 24h.",
            resetAt: quotaResult.reset_at ?? null,
            isPro: false,
          }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const retrySeconds = Number(quotaResult?.retry_after_seconds ?? 60);
      const waitText = formatRetryCountdown(retrySeconds);
      const win = quotaResult?.window === "day"
        ? "daily"
        : quotaResult?.window === "hour"
        ? "hourly"
        : "per-minute";
      const rateMsg = quotaResult?.is_pro
        ? `Fair-use ${win} rate limit reached (${quotaResult?.limit ?? ""} requests). Try again in ${waitText}.`
        : `Too many requests in a short time (${win} limit). Try again in ${waitText}.`;

      return new Response(
        JSON.stringify({
          error: "RATE_LIMITED",
          message: rateMsg,
          window: quotaResult?.window ?? "minute",
          limit: quotaResult?.limit ?? null,
          retryAfterSeconds: retrySeconds,
          resetAt: quotaResult?.reset_at ?? null,
          isPro: Boolean(quotaResult?.is_pro),
        }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Retry-After": String(retrySeconds),
          },
        }
      );
    }

    // 4. Multi-Model Cascade (prefers last known healthy model for fast response + proven fallbacks):
    const BASE_CASCADE_MODELS = [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-3-flash",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
      "gemini-4-hydrogen",
      "gemini-robotics-er-2-preview",
      "gemma-4-26b-a4b-it",
      "gemma-4-31b-it",
      "gemma-3-27b-it",
    ];

    const VISION_PRIORITY_MODELS = [
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-3.1-flash-lite",
      "gemini-3-flash",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-2.0-flash-lite",
      "gemini-robotics-er-2-preview",
      "gemma-4-26b-a4b-it",
      "gemma-4-31b-it",
      "gemma-3-27b-it",
    ];
    const seedList = hasImagePayload ? VISION_PRIORITY_MODELS : BASE_CASCADE_MODELS;
    const preferredModel = hasImagePayload ? lastHealthyVisionModel : lastHealthyTextModel;
    const orderedModels = preferredModel
      ? [preferredModel, ...seedList.filter((m) => m !== preferredModel)]
      : seedList;

    // For image imports, ensure proven multimodal Gemini Vision models aren't stuck behind all speculative ones
    const nowMs = Date.now();
    const eligibleModels = orderedModels.filter((m) => {
      if (hasImagePayload && visionUnsupportedModels.has(m)) return false;
      const cd = modelCooldowns.get(m);
      if (cd && nowMs < cd.skipUntil) return false;
      return true;
    });
    const finalModelsToTry =
      eligibleModels.length > 0
        ? eligibleModels
        : ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];

    let parsedOutput: any = null;
    let lastError: any = null;
    let lastSemanticError: string | null = null;
    let lastStatus = 0;
    let triedCount = 0;
    let successfulModel = "";
    const cascadeDeadline = Date.now() + 48000; // Stay strictly within Supabase gateway timeout

    for (const modelName of finalModelsToTry) {
      const remainingBudget = cascadeDeadline - Date.now();
      if (remainingBudget < 3500) {
        console.warn("AI cascade time budget exhausted before model:", modelName);
        break;
      }

      const perModelMs = Math.min(hasImagePayload ? 18000 : 12000, remainingBudget);
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`;
      triedCount++;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), perModelMs);

        const isGemma = modelName.startsWith("gemma");
        const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
        const normalizedMime = allowedMimes.has(String(body.mimeType || "").toLowerCase())
          ? String(body.mimeType).toLowerCase()
          : "image/jpeg";

        const imagePart =
          hasImagePayload && body.imageBase64
            ? {
                inlineData: {
                  mimeType: normalizedMime,
                  data: (body.imageBase64.includes(",")
                    ? body.imageBase64.split(",")[1]
                    : body.imageBase64
                  ).trim(),
                },
              }
            : null;

        const schemaKeys = Object.keys((responseSchema as any)?.properties || {});
        const gemmaJsonHint = schemaKeys.length
          ? `\n\nIMPORTANT: Output strictly valid JSON object with ONLY these top-level keys: ${schemaKeys.join(", ")}. Required keys: ${((responseSchema as any)?.required || schemaKeys).join(", ")}. No markdown or extra text.`
          : `\n\nIMPORTANT: Output strictly valid JSON matching the requested fields, with no extra markdown or commentary.`;

        const gemmaParts: any[] = imagePart
          ? [imagePart, { text: `${systemInstruction}\n\n${userPrompt}${gemmaJsonHint}` }]
          : [{ text: `${systemInstruction}\n\n${userPrompt}${gemmaJsonHint}` }];

        const bodyPayload: Record<string, unknown> = {
          contents: [{ role: "user", parts: gemmaParts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: body.action === "import_routine" ? 8192 : 4096,
          },
        };

        // For Gemini models, enable native responseSchema & multimodal inline data
        if (!isGemma) {
          bodyPayload.systemInstruction = { parts: [{ text: systemInstruction }] };
          const userParts: any[] = imagePart
            ? [imagePart, { text: userPrompt }]
            : [{ text: userPrompt }];

          bodyPayload.contents = [{ role: "user", parts: userParts }];
          (bodyPayload.generationConfig as any).responseMimeType = "application/json";
          (bodyPayload.generationConfig as any).responseSchema = responseSchema;
        }

        const res = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(bodyPayload),
        }).finally(() => clearTimeout(timeoutId));

        if (res.ok) {
          const json = await res.json();
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          if (rawText) {
            const extracted = extractJsonPayload(rawText);
            const candidate = JSON.parse(extracted);
            const semanticErr = validateActionOutput(body.action, candidate);
            if (semanticErr) {
              lastSemanticError = semanticErr;
              lastError = semanticErr;
              console.warn(`Model ${modelName} returned incomplete/empty ${body.action}: ${semanticErr}`);
              continue;
            }
            parsedOutput = candidate;
            successfulModel = modelName;
            if (hasImagePayload) lastHealthyVisionModel = modelName;
            else lastHealthyTextModel = modelName;
            console.log(`Cascade succeeded using model: ${modelName}`);
            break;
          }
          lastError = `Empty response from ${modelName}`;
        } else {
          const errText = await res.text();
          lastStatus = res.status;
          lastError = errText;
          console.warn(`Model ${modelName} returned HTTP ${res.status}: ${errText.slice(0, 180)}`);

          if (res.status === 401 || res.status === 403) {
            // Invalid API key / permissions error applies across every model; abort immediately
            break;
          }
          if (res.status === 404) {
            modelCooldowns.set(modelName, { skipUntil: Date.now() + 6 * 60 * 60 * 1000, reason: "404" });
          } else if (res.status === 400 && hasImagePayload && /image|multimodal|inline/i.test(errText)) {
            visionUnsupportedModels.add(modelName);
          } else if (res.status === 429) {
            modelCooldowns.set(modelName, { skipUntil: Date.now() + 120 * 1000, reason: "429" });
          } else if (res.status >= 500) {
            modelCooldowns.set(modelName, { skipUntil: Date.now() + 25 * 1000, reason: String(res.status) });
          }
        }
      } catch (modelErr) {
        console.warn(`Model ${modelName} timed out or failed:`, modelErr);
        modelCooldowns.set(modelName, { skipUntil: Date.now() + 20 * 1000, reason: "timeout_or_parse" });
        lastError = String(modelErr);
      }
    }

    if (!parsedOutput) {
      await releaseQuotaEvent();

      const isAuthErr = lastStatus === 401 || lastStatus === 403;
      const isEmptyExtraction = Boolean(lastSemanticError) && lastStatus === 0;
      const responseStatus = isAuthErr ? 502 : isEmptyExtraction ? 422 : 503;

      if (!isEmptyExtraction && supabaseAdmin) {
        await Promise.resolve(
          supabaseAdmin.rpc("record_ai_outage_alert", {
            p_action: String(body?.action || "unknown"),
            p_user_id: user.id,
            p_status_code: lastStatus || responseStatus,
            p_details: String(lastError || ""),
            p_tried_count: triedCount,
          })
        ).catch((err) => console.warn("record_ai_outage_alert failed:", err));
      }

      return new Response(
        JSON.stringify({
          error: isAuthErr
            ? "AI provider authentication failed. Please check GEMINI_API_KEY configuration."
            : isEmptyExtraction
              ? `${lastSemanticError}. Zero Sparks were charged.`
              : "All AI models are temporarily busy or timed out. Zero Sparks were charged - please try again shortly.",
          details: lastError,
          triedCount,
        }),
        {
          status: responseStatus,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Commit 1 Spark ONLY AFTER valid parsed AI output is guaranteed
    let finalIsPro = Boolean(quotaResult?.is_pro);
    let finalSubscriptionTier = quotaResult?.subscription_tier ?? (finalIsPro ? "pro" : "free");
    let finalCreditsRemaining = finalIsPro ? null : (quotaResult?.credits_remaining ?? null);
    let finalResetAt = finalIsPro ? null : (quotaResult?.reset_at ?? null);

    if (!usedLegacyReserve) {
      const { data: commitData, error: commitErr } = await supabaseAdmin.rpc("commit_ai_credit", {
        p_user_uuid: user.id,
      });
      if (commitErr) {
        console.error("Failed to commit AI credit:", commitErr.message);
      } else if (commitData) {
        finalIsPro = Boolean(commitData.is_pro);
        finalSubscriptionTier = commitData.subscription_tier ?? finalSubscriptionTier;
        finalCreditsRemaining = finalIsPro ? null : (commitData.credits_remaining ?? finalCreditsRemaining);
        finalResetAt = finalIsPro ? null : (commitData.reset_at ?? finalResetAt);
      }
    }

    // Anchor Coach Score, Pillar Breakdown, and Volume Balance to verified deterministic metrics
    if (body.action === "critique_program") {
      const metrics = computeProgramMetrics(body.programData);
      parsedOutput.score = metrics.computedScore;
      parsedOutput.scoreBreakdown = metrics.scoreBreakdown;
      if (!parsedOutput.volumeBalance) {
        parsedOutput.volumeBalance = metrics.volumeBalanceText;
      }
    }

    // Quota & credits already reserved/decremented atomically before Gemini execution.

    // 5. Cache program critique both on workout_programs and in shared ai_critique_cache
    if (body.action === "critique_program") {
      if (critiqueStructureHash) {
        parsedOutput.structureHash = critiqueStructureHash;
      }

      if (body.programId) {
        await supabase
          .from("workout_programs")
          .update({
            ai_critique: parsedOutput,
            ai_summary: parsedOutput.summary,
          })
          .eq("id", body.programId);
      }

      if (critiqueStructureHash) {
        try {
          await supabase
            .from("ai_critique_cache")
            .upsert(
              {
                structure_hash: critiqueStructureHash,
                ai_critique: parsedOutput,
                ai_summary: parsedOutput.summary,
              },
              { onConflict: "structure_hash" }
            );
        } catch {
          // Shared cache upsert best-effort
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: parsedOutput,
        modelUsed: successfulModel,
        isPro: finalIsPro,
        subscriptionTier: finalSubscriptionTier,
        creditsRemaining: finalCreditsRemaining,
        resetAt: finalResetAt,
        rateLimits: quotaResult?.limits ?? null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    if (cleanupQuota) {
      await cleanupQuota();
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error("AI Coach Edge Function internal error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

type MuscleKey =
  | "chest"
  | "back"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "abs";

type MovementPattern =
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "squat"
  | "hinge";

const MAJOR_MUSCLES: MuscleKey[] = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "quads",
  "hamstrings",
  "glutes",
];

const CORE_FREQUENCY_MUSCLES: MuscleKey[] = [
  "chest",
  "back",
  "shoulders",
  "quads",
  "hamstrings",
];

const MUSCLE_DISPLAY: Record<MuscleKey, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  abs: "Abs",
};

function normalizeMuscleGroup(rawMuscle: string): MuscleKey | null {
  const m = String(rawMuscle || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (!m) return null;
  if (m.includes("chest") || m.includes("pectoralis") || m.includes("pec") || m.includes("serratus")) return "chest";
  if (m.includes("tricep")) return "triceps";
  if (m.includes("bicep") || m.includes("brachialis") || m.includes("brachioradialis")) return "biceps";
  if (m.includes("delt") || m.includes("shoulder") || m.includes("supraspinatus")) return "shoulders";
  if (
    m.includes("lat") ||
    m.includes("rhomboid") ||
    m.includes("trap") ||
    m.includes("back") ||
    m.includes("erector_spinae") ||
    m.includes("teres") ||
    m.includes("infraspinatus")
  ) {
    return "back";
  }
  if (m.includes("quad") || m.includes("adductor") || m === "thigh" || m === "legs") return "quads";
  if (m.includes("hamstring")) return "hamstrings";
  if (m.includes("glute") || m.includes("abductor")) return "glutes";
  if (m.includes("calf") || m.includes("calves") || m.includes("gastrocnemius") || m.includes("soleus") || m.includes("tibialis")) {
    return "calves";
  }
  if (
    /(^|_)(ab|abs|core|rectus_abdominis|transverse_abdominis|abdominis|obliques?|hip_flexors?|quadratus_lumborum)($|_)/.test(m)
  ) {
    return "abs";
  }
  return null;
}

function inferMechanic(e: any): "compound" | "isolation" {
  const raw = String(e?.mechanic || "").toLowerCase().trim();
  if (raw === "compound" || raw === "isolation") return raw;
  const n = String(e?.name || "").toLowerCase();
  if (
    /\b(curl|extension|fly|flye|raise|kickback|pushdown|calf raise|shrug|pec deck|crossover|pullover)\b/.test(n) &&
    !/\b(back extension)\b/.test(n)
  ) {
    return "isolation";
  }
  return "compound";
}

function computeExerciseContributions(e: any): {
  muscles: Record<MuscleKey, { direct: number; indirect: number }>;
  upperPushWeight: number;
  upperPullWeight: number;
  legWeight: number;
  hasRearDelt: boolean;
  hasLateralDelt: boolean;
  frontSideDeltDirect: boolean;
  isAxialLegCompound: boolean;
} {
  const result = {} as Record<MuscleKey, { direct: number; indirect: number }>;
  const primary: string[] = Array.isArray(e?.targetMuscles) ? e.targetMuscles : [];
  const secondary: string[] = Array.isArray(e?.secondaryMuscles) ? e.secondaryMuscles : [];
  const nameLower = String(e?.name || "").toLowerCase();
  const mech = inferMechanic(e);

  const normPrimary = primary.map((m) => String(m).toLowerCase().trim().replace(/[\s-]+/g, "_"));
  const normSecondary = secondary.map((m) => String(m).toLowerCase().trim().replace(/[\s-]+/g, "_"));
  const primarySet = new Set(normPrimary);

  const hasQuadPrimary = primarySet.has("quadriceps") || primarySet.has("quads");
  const hasChestPrimary = primarySet.has("pectoralis_major") || primarySet.has("chest");
  const hasBackPrimary =
    primarySet.has("latissimus_dorsi") || primarySet.has("rhomboids") || primarySet.has("back");
  const hasTricepPrimary = primarySet.has("triceps_brachii") || primarySet.has("triceps");
  const isGluteFocusLift = nameLower.includes("hip thrust") || nameLower.includes("glute bridge");
  const isInclineOrOverhead =
    nameLower.includes("incline") || nameLower.includes("overhead") || nameLower.includes("shoulder");

  let hasRearDelt = false;
  let hasLateralDelt = false;
  let frontSideDeltDirect = false;

  const addContrib = (group: MuscleKey | null, weight: number, isDirect: boolean) => {
    if (!group) return;
    const entry = result[group] ?? { direct: 0, indirect: 0 };
    if (isDirect) {
      entry.direct = Math.max(entry.direct, weight);
      entry.indirect = 0;
    } else if (entry.direct === 0) {
      entry.indirect = Math.max(entry.indirect, weight);
    }
    result[group] = entry;
  };

  for (const slug of normPrimary) {
    if (slug === "posterior_deltoid" || slug.includes("rear_delt")) hasRearDelt = true;
    if (slug === "lateral_deltoid" || slug.includes("side_delt")) {
      hasLateralDelt = true;
      frontSideDeltDirect = true;
    }
    if (slug === "anterior_deltoid" || slug === "supraspinatus" || slug === "shoulders" || slug === "delts") {
      frontSideDeltDirect = true;
    }

    const group = normalizeMuscleGroup(slug);
    if (slug === "erector_spinae" || slug === "quadratus_lumborum") {
      addContrib("back", 0.35, false);
      continue;
    }
    if (group === "glutes" && hasQuadPrimary && !isGluteFocusLift) {
      addContrib("glutes", 0.5, false);
      continue;
    }
    addContrib(group, 1.0, true);
  }

  for (const slug of normSecondary) {
    if (slug === "posterior_deltoid" || slug.includes("rear_delt")) hasRearDelt = true;
    if (slug === "lateral_deltoid" || slug.includes("side_delt")) hasLateralDelt = true;

    const group = normalizeMuscleGroup(slug);
    if (slug === "erector_spinae" || slug === "quadratus_lumborum") {
      addContrib("back", 0.25, false);
      continue;
    }
    if (
      group === "shoulders" &&
      ((hasChestPrimary && !isInclineOrOverhead) ||
        hasTricepPrimary ||
        (hasBackPrimary && (slug === "posterior_deltoid" || slug.includes("rear_delt"))))
    ) {
      addContrib("shoulders", 0.25, false);
      continue;
    }
    addContrib(group, 0.5, false);
  }

  // Fallback inference when no muscle arrays were supplied
  if (Object.keys(result).length === 0) {
    if (/\b(bench|push-up|pushup|dip|fly|chest)\b/.test(nameLower)) addContrib("chest", 1.0, true);
    else if (/\b(pull-up|pullup|chin-up|chinup|pulldown|row|lat|back)\b/.test(nameLower)) addContrib("back", 1.0, true);
    else if (/\b(shoulder|overhead|lateral raise|reverse fly)\b/.test(nameLower)) {
      addContrib("shoulders", 1.0, true);
      if (nameLower.includes("reverse fly")) hasRearDelt = true;
      else frontSideDeltDirect = true;
    }
    else if (/\b(curl)\b/.test(nameLower)) addContrib("biceps", 1.0, true);
    else if (/\b(tricep|skull|pushdown|kickback)\b/.test(nameLower)) addContrib("triceps", 1.0, true);
    else if (/\b(squat|lunge|leg press|leg extension)\b/.test(nameLower)) addContrib("quads", 1.0, true);
    else if (/\b(deadlift|rdl|leg curl|good morning)\b/.test(nameLower)) addContrib("hamstrings", 1.0, true);
    else if (/\b(calf)\b/.test(nameLower)) addContrib("calves", 1.0, true);
    else if (/\b(plank|crunch|ab|core|sit-up)\b/.test(nameLower)) addContrib("abs", 1.0, true);
  }

  // Classify structural push/pull/leg without lower-back double-counting
  const primaryNonSpinal = normPrimary.filter((s) => s !== "erector_spinae" && s !== "quadratus_lumborum");
  let isUpperPushPrimary = false;
  let isUpperPullPrimary = false;
  let isLegPrimary = false;

  for (const slug of primaryNonSpinal) {
    const g = normalizeMuscleGroup(slug);
    const isRear = slug === "posterior_deltoid" || slug.includes("rear_delt");
    if (g === "chest" || g === "triceps" || (g === "shoulders" && !isRear)) {
      isUpperPushPrimary = true;
    }
    if (isRear || g === "back" || g === "biceps" || slug.includes("forearm")) {
      isUpperPullPrimary = true;
    }
    if (g === "quads" || g === "hamstrings" || g === "glutes" || g === "calves") {
      isLegPrimary = true;
    }
  }

  // Rear delts count in pull volume when paired with pull/back work or reverse fly
  if (!isUpperPushPrimary && !isUpperPullPrimary && hasRearDelt) {
    isUpperPullPrimary = true;
  }

  // An exercise shouldn't count as both upperPush and upperPull (e.g. chest fly with secondary biceps)
  const upperPushWeight = isUpperPushPrimary ? 1 : 0;
  const upperPullWeight = !isUpperPushPrimary && isUpperPullPrimary ? 1 : 0;
  const legWeight = isLegPrimary ? 1 : 0;

  const isAxialLegCompound =
    mech === "compound" &&
    isLegPrimary &&
    /\b(squat|deadlift|rdl|romanian|good morning|lunge|split squat|leg press|hack squat)\b/.test(nameLower);

  return {
    muscles: result,
    upperPushWeight,
    upperPullWeight,
    legWeight,
    hasRearDelt,
    hasLateralDelt,
    frontSideDeltDirect,
    isAxialLegCompound,
  };
}

function detectMovementPatterns(e: any, contrib: ReturnType<typeof computeExerciseContributions>): Set<MovementPattern> {
  const patterns = new Set<MovementPattern>();
  const n = String(e?.name || "").toLowerCase();
  const hasChest = (contrib.muscles.chest?.direct || 0) > 0;
  const hasShoulder = (contrib.muscles.shoulders?.direct || 0) > 0;
  const hasBack = (contrib.muscles.back?.direct || 0) > 0;
  const hasQuad = (contrib.muscles.quads?.direct || 0) > 0;
  const hasHamGlute =
    (contrib.muscles.hamstrings?.direct || 0) > 0 || (contrib.muscles.glutes?.direct || 0) > 0;

  if (/\b(bench press|chest press|push-up|pushup|floor press|chest dip|pec deck|chest fly|dumbbell fly)\b/.test(n) || (hasChest && /\b(press|fly|push|dip)\b/.test(n))) {
    patterns.add("horizontal_push");
  }
  if (
    /\b(shoulder press|overhead press|military press|arnold press|pike push|handstand|lateral raise|upright row|landmine press)\b/.test(n) ||
    (hasShoulder && !contrib.hasRearDelt && /\b(press|raise)\b/.test(n))
  ) {
    patterns.add("vertical_push");
  }
  if (/\b(row|face pull|reverse fly|rear delt)\b/.test(n) || (hasBack && /\b(row)\b/.test(n))) {
    patterns.add("horizontal_pull");
  }
  if (/\b(pull-up|pullup|chin-up|chinup|pulldown|lat pull)\b/.test(n)) {
    patterns.add("vertical_pull");
  }
  if (
    /\b(squat|lunge|split squat|leg press|step-up|step up|hack squat|leg extension|wall sit)\b/.test(n) ||
    (hasQuad && !/\b(deadlift|rdl)\b/.test(n))
  ) {
    patterns.add("squat");
  }
  if (
    /\b(deadlift|rdl|romanian|good morning|hip thrust|glute bridge|leg curl|hamstring curl|back extension|hyperextension|swing)\b/.test(n) ||
    (hasHamGlute && !hasQuad)
  ) {
    patterns.add("hinge");
  }
  return patterns;
}

function parseRepsInfo(repsStr: string): { avgReps: number; isHold: boolean } {
  const s = String(repsStr || "8-12").toLowerCase().trim();
  if (/\b(sec|secs|second|seconds|min|mins|minute|minutes|hold)\b/.test(s) || /^\d+\s*s$/.test(s)) {
    return { avgReps: 0, isHold: true };
  }
  if (s.includes("amrap") || s.includes("max")) {
    return { avgReps: 12, isHold: false };
  }
  const nums = s.match(/\d+/g)?.map(Number).filter((n) => Number.isFinite(n) && n > 0) || [];
  if (nums.length === 0) return { avgReps: 10, isHold: false };
  if (nums.length === 1) return { avgReps: nums[0], isHold: false };
  return { avgReps: (nums[0] + nums[1]) / 2, isHold: false };
}

const WEEKDAY_INDEX: Record<string, number> = {
  mon: 0, monday: 0,
  tue: 1, tuesday: 1,
  wed: 2, wednesday: 2,
  thu: 3, thursday: 3,
  fri: 4, friday: 4,
  sat: 5, saturday: 5,
  sun: 6, sunday: 6,
};

function resolveWeekdayIndex(day: any): number | null {
  const explicit = String(day?.dayOfWeek || "").trim().toLowerCase();
  if (explicit && explicit in WEEKDAY_INDEX) return WEEKDAY_INDEX[explicit];
  const match = String(day?.name || "").trim().match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/i
  );
  return match ? (WEEKDAY_INDEX[match[1].toLowerCase()] ?? null) : null;
}

/**
 * Evidence-Based 6-Pillar CSCS Evaluation Engine (100 Points Total)
 * 1. Weekly Muscle Volume & Landmarks (25 pts)
 * 2. Structural & Antagonist Balance (15 pts)
 * 3. Training Frequency & Distribution (15 pts)
 * 4. Inter-Day Muscle Recovery Spacing (20 pts)
 * 5. Movement Patterns, Exercise Selection & Order (15 pts)
 * 6. Goal / Rep-Range Fit & Multi-Week Periodization (10 pts)
 */
function computeProgramMetrics(pd: any) {
  const weeklyEffective: Record<MuscleKey, number> = {
    chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0,
    quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0,
  };
  const weeklyDirect: Record<MuscleKey, number> = {
    chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0,
    quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0,
  };
  const exposureDays: Record<MuscleKey, number> = {
    chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0,
    quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0,
  };

  let upperPushSets = 0;
  let upperPullSets = 0;
  let legSets = 0;
  let coreSets = 0;
  let rearDeltOrRowSets = 0;
  let lateralOrOverheadSets = 0;
  let compoundSets = 0;
  let totalSets = 0;
  let totalExercises = 0;

  const patternsCovered = new Set<MovementPattern>();
  const intraSessionSpikes: string[] = [];
  const orderingIssues: string[] = [];
  const redundancyIssues: string[] = [];

  interface DayAuditProfile {
    label: string;
    weekdayIndex: number | null;
    totalSets: number;
    muscles: Record<MuscleKey, number>;
    directMuscles: Record<MuscleKey, number>;
    frontSideDeltDirectSets: number;
    axialLegSets: number;
    compoundRatio: number;
  }
  const activeDays: DayAuditProfile[] = [];

  const goals = Array.isArray(pd?.goalCategory)
    ? pd.goalCategory.map((g: any) => String(g).toLowerCase().trim())
    : [];
  const difficulty = String(pd?.difficulty || "intermediate").toLowerCase();
  const diffScale = difficulty === "beginner" ? 0.7 : difficulty === "advanced" ? 1.15 : 1.0;
  const isStrengthFocused = goals.includes("strength") || goals.includes("power");
  const isHypertrophyGoal = goals.includes("hypertrophy") || goals.length === 0;
  const goalVolScale = isStrengthFocused && !isHypertrophyGoal ? 0.85 : 1.0;
  const volumeScale = diffScale * goalVolScale;

  let goalMatchedWeightedSets = 0;
  let goalEvaluatedWeightedSets = 0;
  let restFlagCount = 0;

  for (const d of pd?.days || []) {
    const dayEffective: Record<MuscleKey, number> = {
      chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0,
      quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0,
    };
    const dayDirect: Record<MuscleKey, number> = {
      chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0,
      quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0,
    };

    let dayWorkingExercises = 0;
    let dayTotalSets = 0;
    let dayCompoundSets = 0;
    let dayAxialLegSets = 0;
    let dayFrontSideDeltDirectSets = 0;
    const dayLabel = d.dayOfWeek ? `${d.dayOfWeek} (${d.name})` : String(d.name || "Session");

    const seenExerciseIdsOrNames = new Set<string>();
    let dayOrderInverted = false;
    const workingList = (d.exercises || []).filter((e: any) => !e?.isWarmup);

    // Pre-scan compounds in this day to detect same-muscle isolation-before-compound inversions
    const dayExerciseInfos = workingList.map((e: any) => {
      const contrib = computeExerciseContributions(e);
      const mech = inferMechanic(e);
      const primaryMuscles = (Object.keys(contrib.muscles) as MuscleKey[]).filter(
        (m) => contrib.muscles[m].direct > 0
      );
      return { e, contrib, mech, primaryMuscles };
    });

    for (let idx = 0; idx < dayExerciseInfos.length; idx++) {
      const { e, contrib, mech, primaryMuscles } = dayExerciseInfos[idx];
      const sets = Math.max(1, Number(e.sets) || 3);
      totalExercises++;
      dayWorkingExercises++;
      totalSets += sets;
      dayTotalSets += sets;

      if (mech === "compound") {
        compoundSets += sets;
        dayCompoundSets += sets;
      }

      upperPushSets += sets * contrib.upperPushWeight;
      upperPullSets += sets * contrib.upperPullWeight;
      legSets += sets * contrib.legWeight;
      if (contrib.hasRearDelt || /\b(row|face pull|reverse fly)\b/i.test(String(e?.name || ""))) {
        rearDeltOrRowSets += sets;
      }
      if (contrib.hasLateralDelt || /\b(shoulder press|overhead press|lateral raise|arnold)\b/i.test(String(e?.name || ""))) {
        lateralOrOverheadSets += sets;
      }
      if ((contrib.muscles.abs?.direct || 0) > 0) {
        coreSets += sets;
      }
      if (contrib.isAxialLegCompound) {
        dayAxialLegSets += sets;
      }
      if (contrib.frontSideDeltDirect) {
        dayFrontSideDeltDirectSets += sets;
      }

      for (const m of Object.keys(contrib.muscles) as MuscleKey[]) {
        const w = contrib.muscles[m];
        const eff = sets * (w.direct + w.indirect);
        const dir = sets * w.direct;
        weeklyEffective[m] += eff;
        weeklyDirect[m] += dir;
        dayEffective[m] += eff;
        dayDirect[m] += dir;
      }

      for (const pat of detectMovementPatterns(e, contrib)) {
        patternsCovered.add(pat);
      }

      // Duplicate exercise check within the same day
      const dedupeKey = String(e.id || e.name || "").trim().toLowerCase();
      if (dedupeKey && seenExerciseIdsOrNames.has(dedupeKey)) {
        redundancyIssues.push(`${dayLabel}: repeated "${e.name}"`);
      }
      if (dedupeKey) seenExerciseIdsOrNames.add(dedupeKey);

      // Check if an isolation precedes a heavier compound targeting the same primary muscle (excluding push-up finishers)
      if (mech === "isolation" && !dayOrderInverted && primaryMuscles.length > 0) {
        for (let later = idx + 1; later < dayExerciseInfos.length; later++) {
          const next = dayExerciseInfos[later];
          if (next.mech !== "compound") continue;
          const isBodyweightFinisher =
            String(next.e?.equipment || "").toLowerCase() === "bodyweight" &&
            /\b(push-up|pushup|plank|dip)\b/i.test(String(next.e?.name || ""));
          if (isBodyweightFinisher) continue;

          const overlapsSameMuscle = primaryMuscles.some(
            (m) =>
              (next.contrib.muscles[m]?.direct || 0) > 0 ||
              (m === "triceps" && (next.contrib.muscles.chest?.direct || 0) > 0) ||
              (m === "biceps" && (next.contrib.muscles.back?.direct || 0) > 0)
          );
          if (overlapsSameMuscle) {
            dayOrderInverted = true;
            orderingIssues.push(`${dayLabel}: isolation "${e.name}" placed before compound "${next.e.name}"`);
            break;
          }
        }
      }

      // Goal & Rep-Range Match
      const { avgReps, isHold } = parseRepsInfo(e.reps);
      if (!isHold) {
        goalEvaluatedWeightedSets += sets;
        let fits = true;
        if (goals.includes("power")) {
          fits = mech === "compound" ? avgReps <= 6 : avgReps <= 12;
        } else if (goals.includes("strength") && !goals.includes("hypertrophy")) {
          fits = mech === "compound" ? avgReps <= 8 : avgReps >= 6 && avgReps <= 15;
          if (mech === "compound" && avgReps <= 6 && e.restSeconds && Number(e.restSeconds) < 90) {
            restFlagCount++;
          }
        } else if (goals.includes("endurance") || goals.includes("fat-loss")) {
          fits = avgReps >= 10 && avgReps <= 30;
          if (e.restSeconds && Number(e.restSeconds) > 180) restFlagCount++;
        } else {
          // Hypertrophy / General Fitness: 5-15 compounds, 8-22 isolations (broad Schoenfeld spectrum 6-25)
          fits = mech === "compound" ? (avgReps >= 5 && avgReps <= 16) : (avgReps >= 6 && avgReps <= 24);
        }
        if (fits) goalMatchedWeightedSets += sets;
      }
    }

    if (dayWorkingExercises > 0) {
      const sessionMuscleCap = Math.round(10 * diffScale);
      for (const m of MAJOR_MUSCLES) {
        if (dayEffective[m] >= 1.5) exposureDays[m] += 1;
        if (dayEffective[m] > sessionMuscleCap) {
          intraSessionSpikes.push(`${dayLabel}: ${MUSCLE_DISPLAY[m]} (${Math.round(dayEffective[m] * 10) / 10} eff. sets > ${sessionMuscleCap} cap)`);
        }
      }
      if (dayEffective.calves >= 1.5) exposureDays.calves += 1;
      if (dayEffective.abs >= 1.5) exposureDays.abs += 1;

      activeDays.push({
        label: dayLabel,
        weekdayIndex: resolveWeekdayIndex(d),
        totalSets: dayTotalSets,
        muscles: dayEffective,
        directMuscles: dayDirect,
        frontSideDeltDirectSets: dayFrontSideDeltDirectSets,
        axialLegSets: dayAxialLegSets,
        compoundRatio: dayTotalSets > 0 ? dayCompoundSets / dayTotalSets : 0,
      });
    }
  }

  const daysCount = activeDays.length || (pd?.days || []).length || 1;
  const avgSetsPerDay = daysCount > 0 ? Math.round(totalSets / daysCount) : 0;

  // Multi-week scaling awareness
  const mw = pd?.multiWeek;
  const durationWeeks = Number(mw?.durationWeeks || 1);
  const progSummary = Array.isArray(mw?.progressionSummary) ? mw.progressionSummary : [];
  const volumePcts = progSummary
    .map((w: any) => Number(w?.volumePct || 100))
    .filter((v: number) => Number.isFinite(v) && v > 0);
  const maxVolumePct = volumePcts.length > 0 ? Math.max(...volumePcts) : 100;
  const avgVolumePct =
    volumePcts.length > 0
      ? Math.round(volumePcts.reduce((a: number, b: number) => a + b, 0) / volumePcts.length)
      : 100;
  const peakTotalSets = Math.round(totalSets * (maxVolumePct / 100));
  const peakAvgSetsPerDay = daysCount > 0 ? Math.round(peakTotalSets / daysCount) : 0;
  const effectiveAvgTotalSets = Math.round(totalSets * (avgVolumePct / 100));
  const effectiveAvgSetsPerDay = daysCount > 0 ? Math.round(effectiveAvgTotalSets / daysCount) : 0;

  const emptyResult = (score: number, label: string) => ({
    pushSets: Math.round(upperPushSets),
    pullSets: Math.round(upperPullSets),
    legSets: Math.round(legSets),
    coreSets: Math.round(coreSets),
    totalSets,
    totalExercises,
    daysCount,
    avgSetsPerDay,
    maxVolumePct,
    peakTotalSets,
    peakAvgSetsPerDay,
    effectiveAvgTotalSets,
    effectiveAvgSetsPerDay,
    computedScore: score,
    scoreBreakdown: [],
    volumeBalanceText: label,
    perMuscleSummary: "Incomplete routine.",
    volumeLandmarksNote: label,
    balanceNote: label,
    frequencySummary: "Incomplete routine.",
    recoverySummary: totalExercises === 0 ? "No exercises logged." : "Incomplete routine.",
    selectionSummary: "Incomplete routine.",
    goalFitSummary: "Incomplete routine.",
    isIncomplete: true,
  });

  if (totalExercises === 0) return emptyResult(0, "No exercises logged.");
  if (totalExercises === 1) return emptyResult(15, `Only 1 exercise logged (${totalSets} sets). Routine is incomplete.`);
  if (totalExercises === 2) return emptyResult(28, `Only 2 exercises logged (${totalSets} sets). Routine is in early draft.`);
  if (totalExercises === 3) return emptyResult(42, `3 exercises logged (${totalSets} sets). Partial routine stimulus.`);

  // -------------------------------------------------------------------------
  // PILLAR 1: Weekly Muscle Volume & Landmarks (25 pts)
  // -------------------------------------------------------------------------
  const underVolumeMuscles: string[] = [];
  const overVolumeMuscles: string[] = [];
  let landmarkScoreAcc = 0;
  let landmarkWeightTotal = 0;

  if (daysCount >= 2) {
    for (const m of MAJOR_MUSCLES) {
      const isLarge = m === "chest" || m === "back" || m === "shoulders" || m === "quads" || m === "hamstrings";
      const weight = isLarge ? 1.25 : 0.75;
      landmarkWeightTotal += weight;

      const sets = weeklyEffective[m];
      const optLow = (isLarge ? 10 : 7) * volumeScale;
      const optHigh = (isLarge ? 20 : 18) * volumeScale;
      const minEff = (isLarge ? 6 : 4) * volumeScale;
      const mrv = (isLarge ? 24 : 21) * volumeScale;

      let mScore = 0;
      if (sets >= optLow && sets <= optHigh) {
        mScore = 1.0;
      } else if (sets >= minEff && sets < optLow) {
        mScore = 0.55 + 0.35 * ((sets - minEff) / Math.max(1, optLow - minEff));
        if (isLarge) underVolumeMuscles.push(`${MUSCLE_DISPLAY[m]} (${Math.round(sets * 10) / 10} sets, target ${Math.round(optLow)}-${Math.round(optHigh)})`);
      } else if (sets > optHigh && sets <= mrv) {
        mScore = 0.85;
      } else if (sets > mrv) {
        mScore = 0.5;
        overVolumeMuscles.push(`${MUSCLE_DISPLAY[m]} (${Math.round(sets * 10) / 10} sets > ~${Math.round(mrv)} MRV)`);
      } else if (sets > 0) {
        mScore = 0.25 + 0.3 * (sets / Math.max(1, minEff));
        underVolumeMuscles.push(`${MUSCLE_DISPLAY[m]} (${Math.round(sets * 10) / 10} sets)`);
      } else {
        mScore = 0;
        underVolumeMuscles.push(`${MUSCLE_DISPLAY[m]} (0 sets)`);
      }
      landmarkScoreAcc += mScore * weight;
    }
  } else {
    // 1-day workout: evaluate trained muscles in session (3-9 eff. sets is healthy per-session dose)
    const trained = MAJOR_MUSCLES.filter((m) => weeklyEffective[m] >= 2);
    landmarkWeightTotal = Math.max(1, trained.length);
    for (const m of trained) {
      const sets = weeklyEffective[m];
      landmarkScoreAcc += sets >= 3 && sets <= 10 ? 1.0 : 0.7;
    }
  }

  const muscleLandmarkPts = 13 * (landmarkScoreAcc / Math.max(1, landmarkWeightTotal));
  const hygienePts =
    (weeklyEffective.calves >= 2 ? 1 : 0) + (weeklyEffective.abs >= 2 ? 1 : 0);

  const idealMinDay = Math.round(10 * diffScale);
  const idealMaxDay = Math.round(22 * diffScale);
  let sessionDensityPts = 0;
  if (avgSetsPerDay >= idealMinDay && avgSetsPerDay <= idealMaxDay) sessionDensityPts = 7;
  else if (avgSetsPerDay >= Math.round(8 * diffScale) && avgSetsPerDay <= Math.round(26 * diffScale)) sessionDensityPts = 5;
  else if (avgSetsPerDay >= Math.round(6 * diffScale) && avgSetsPerDay <= Math.round(28 * diffScale)) sessionDensityPts = 3;
  else sessionDensityPts = 1;

  const intraCapPts = Math.max(0, 3 - intraSessionSpikes.length * 1.5);
  const volumeScore = Math.min(25, Math.max(0, Math.round(muscleLandmarkPts + hygienePts + sessionDensityPts + intraCapPts)));

  // -------------------------------------------------------------------------
  // PILLAR 2: Structural & Antagonist Balance (15 pts)
  // -------------------------------------------------------------------------
  let pushPullPts = 0;
  let balanceDetail = "";
  if (upperPushSets > 0 && upperPullSets > 0) {
    const ratio = upperPullSets / upperPushSets;
    const diff = Math.abs(upperPullSets - upperPushSets);
    if ((ratio >= 0.75 && ratio <= 1.4) || diff <= 4) {
      pushPullPts = 8;
      balanceDetail = "Push/pull balanced";
    } else if ((ratio >= 0.55 && ratio <= 1.75) || diff <= 7) {
      pushPullPts = 5;
      balanceDetail = upperPushSets > upperPullSets ? "Slightly push-dominant" : "Slightly pull-dominant";
    } else {
      pushPullPts = 2;
      balanceDetail = upperPushSets > upperPullSets ? "Push-heavy imbalance" : "Pull-heavy imbalance";
    }
  } else if (upperPushSets === 0 && upperPullSets === 0 && legSets > 0) {
    pushPullPts = daysCount >= 3 ? 3 : 6;
    balanceDetail = "Lower-body only focus";
  } else {
    pushPullPts = 0;
    balanceDetail = upperPushSets > 0 ? "Missing upper pulling work" : "Missing upper pressing work";
  }

  let legAntagonistPts = 0;
  const quadSets = weeklyEffective.quads;
  const postChainSets = weeklyEffective.hamstrings + weeklyEffective.glutes * 0.5;
  if (quadSets >= 3 && postChainSets >= 3) {
    const legRatio = postChainSets / quadSets;
    legAntagonistPts = legRatio >= 0.5 && legRatio <= 2.2 ? 4 : 2.5;
  } else if (quadSets >= 3 || postChainSets >= 3) {
    legAntagonistPts = 1.5;
  } else {
    legAntagonistPts = daysCount <= 2 ? 2 : 0;
  }

  let shoulderHealthPts = 3;
  if (upperPushSets >= 8) {
    if (rearDeltOrRowSets < 3 && lateralOrOverheadSets < 2) shoulderHealthPts = 0.5;
    else if (rearDeltOrRowSets < 3 || lateralOrOverheadSets < 2) shoulderHealthPts = 1.5;
  }
  const balanceScore = Math.min(15, Math.max(0, Math.round(pushPullPts + legAntagonistPts + shoulderHealthPts)));

  // -------------------------------------------------------------------------
  // PILLAR 3: Training Frequency & Weekly Distribution (15 pts)
  // -------------------------------------------------------------------------
  let frequencyScore = 0;
  const lowFreqMuscles: string[] = [];
  const zeroFreqMuscles: string[] = [];
  if (daysCount >= 3) {
    let freqPointsSum = 0;
    for (const m of CORE_FREQUENCY_MUSCLES) {
      if (weeklyEffective[m] < 2.5) {
        // Untrained major muscle receives 0 frequency credit on multi-day splits
        zeroFreqMuscles.push(`${MUSCLE_DISPLAY[m]} (0x/wk)`);
        continue;
      }
      if (exposureDays[m] >= 2) {
        freqPointsSum += 1.0;
      } else {
        // 1x/week is acceptable at low weekly sets (<=8), less optimal at high single-day volume
        freqPointsSum += weeklyEffective[m] <= 8 ? 0.55 : 0.35;
        lowFreqMuscles.push(`${MUSCLE_DISPLAY[m]} (1x/wk)`);
      }
    }
    const freqCoveragePts = 12 * (freqPointsSum / CORE_FREQUENCY_MUSCLES.length);
    const maxDayShare = totalSets > 0 ? Math.max(...activeDays.map((d) => d.totalSets)) / totalSets : 1;
    const spreadPts = maxDayShare <= 0.42 ? 3 : maxDayShare <= 0.55 ? 1.5 : 0;
    frequencyScore = Math.min(15, Math.max(0, Math.round(freqCoveragePts + spreadPts)));
  } else if (daysCount === 2) {
    const multiHit = CORE_FREQUENCY_MUSCLES.filter((m) => exposureDays[m] >= 2).length;
    frequencyScore = Math.min(14, 7 + Math.round((multiHit / CORE_FREQUENCY_MUSCLES.length) * 6));
  } else {
    frequencyScore = 7; // Single session/week caps weekly muscle frequency at 1x/wk
  }

  // -------------------------------------------------------------------------
  // PILLAR 4: Inter-Day Muscle Recovery Spacing (<48h, 20 pts)
  // -------------------------------------------------------------------------
  const recoveryOverlaps: string[] = [];
  let recoveryDeductions = 0;
  const allHaveWeekdays = activeDays.length >= 2 && activeDays.every((dp) => dp.weekdayIndex !== null);

  const slowMuscles: MuscleKey[] = ["chest", "back", "triceps", "biceps", "quads", "hamstrings", "glutes"];
  const fastSmallMuscles: MuscleKey[] = ["calves", "abs"];

  const checkPair = (a: DayAuditProfile, b: DayAuditProfile) => {
    const pairClashes: string[] = [];
    let pairPenalty = 0;

    for (const m of slowMuscles) {
      if (a.muscles[m] >= 3 && b.muscles[m] >= 3 && (a.directMuscles[m] >= 2 || b.directMuscles[m] >= 2)) {
        pairClashes.push(MUSCLE_DISPLAY[m]);
        pairPenalty += 4;
      }
    }
    if (a.frontSideDeltDirectSets >= 4 && b.frontSideDeltDirectSets >= 4) {
      pairClashes.push("Front/Side Delts");
      pairPenalty += 3;
    }
    for (const m of fastSmallMuscles) {
      if (a.muscles[m] >= 5 && b.muscles[m] >= 5 && a.directMuscles[m] >= 3 && b.directMuscles[m] >= 3) {
        pairClashes.push(MUSCLE_DISPLAY[m]);
        pairPenalty += 1.5;
      }
    }

    // Pressing synergy clash (heavy chest into front/side delts or triceps within <48h)
    const pressingSynergy =
      (a.directMuscles.chest >= 6 && (b.frontSideDeltDirectSets >= 3 || b.directMuscles.triceps >= 3)) ||
      (b.directMuscles.chest >= 6 && (a.frontSideDeltDirectSets >= 3 || a.directMuscles.triceps >= 3));
    if (pressingSynergy && !pairClashes.includes("Chest")) {
      pairClashes.push("pressing/anterior-shoulder synergy");
      pairPenalty += 3;
    }

    // Heavy axial lower-body CNS overlap
    if (a.axialLegSets >= 6 && b.axialLegSets >= 6) {
      pairClashes.push("heavy axial lower/spine load");
      pairPenalty += 3;
    }

    if (pairClashes.length > 0) {
      recoveryDeductions += Math.min(8, pairPenalty);
      recoveryOverlaps.push(`${a.label} -> ${b.label}: repeated ${pairClashes.join(", ")} (<48h rest)`);
    }
  };

  if (allHaveWeekdays) {
    const sorted = [...activeDays].sort((a, b) => a.weekdayIndex! - b.weekdayIndex!);
    for (let i = 0; i < sorted.length; i++) {
      const curr = sorted[i];
      const next = sorted[(i + 1) % sorted.length];
      if ((next.weekdayIndex! - curr.weekdayIndex! + 7) % 7 === 1) {
        checkPair(curr, next);
      }
    }
  } else if (activeDays.length >= 2) {
    for (let i = 0; i < activeDays.length - 1; i++) {
      checkPair(activeDays[i], activeDays[i + 1]);
    }
  }

  const recoveryScore =
    daysCount < 2
      ? 15
      : Math.min(20, Math.max(0, Math.round(20 - recoveryDeductions)));

  // -------------------------------------------------------------------------
  // PILLAR 5: Exercise Selection, Movement Patterns & Order (15 pts)
  // -------------------------------------------------------------------------
  const patternPts = daysCount >= 2 ? 8 * (patternsCovered.size / 6) : Math.min(8, 2 * patternsCovered.size);
  const orderPts = Math.max(0, 4 - orderingIssues.length * 1.5);
  const compoundFraction = totalSets > 0 ? compoundSets / totalSets : 0;
  const foundationPts = compoundFraction >= 0.45 ? 2 : compoundFraction >= 0.25 ? 1 : 0;
  const nonRedundancyPts = redundancyIssues.length === 0 ? 1 : 0;
  const selectionScore = Math.min(
    15,
    Math.max(0, Math.round(patternPts + orderPts + foundationPts + nonRedundancyPts))
  );

  // -------------------------------------------------------------------------
  // PILLAR 6: Goal / Rep Alignment & Multi-Week Periodization (10 pts)
  // -------------------------------------------------------------------------
  const repFitRate = goalEvaluatedWeightedSets > 0 ? goalMatchedWeightedSets / goalEvaluatedWeightedSets : 1;
  let goalRepPts = repFitRate >= 0.85 ? 7 : Math.max(0, Math.round(repFitRate * 7));
  if (restFlagCount > 0) goalRepPts = Math.max(0, goalRepPts - Math.min(2, restFlagCount));

  const deloadCadence = String(mw?.deloadCadence || "off").toLowerCase();
  const hasBlockSwaps =
    Array.isArray(mw?.blockSummary) &&
    mw.blockSummary.some((b: any) => Array.isArray(b?.swappedExercises) && b.swappedExercises.length > 0);

  let periodizationPts = durationWeeks > 1 ? 2 : 2;
  if (durationWeeks > 1) {
    if (deloadCadence !== "off") periodizationPts += 1;
    else if (durationWeeks >= 8) periodizationPts -= 2;
    if (durationWeeks >= 8 && mw?.rotateAccessoriesPerBlock && hasBlockSwaps) periodizationPts += 0.5;
    if (peakAvgSetsPerDay > Math.round(30 * diffScale)) periodizationPts -= 1.5;
  }
  const goalPeriodizationScore = Math.min(10, Math.max(0, Math.round(goalRepPts + Math.max(0, periodizationPts))));

  const scoreBreakdown = [
    { label: "Volume", score: volumeScore, max: 25 },
    { label: "Balance", score: balanceScore, max: 15 },
    { label: "Frequency", score: frequencyScore, max: 15 },
    { label: "Recovery", score: recoveryScore, max: 20 },
    { label: "Selection & Order", score: selectionScore, max: 15 },
    { label: "Goal & Plan", score: goalPeriodizationScore, max: 10 },
  ];

  const computedScore = Math.min(
    99,
    Math.max(0, scoreBreakdown.reduce((sum, item) => sum + item.score, 0))
  );

  // Build transparent audit summaries for Gemini
  const perMuscleSummary = (Object.keys(MUSCLE_DISPLAY) as MuscleKey[])
    .map((m) => `${MUSCLE_DISPLAY[m]}: ${Math.round(weeklyEffective[m] * 10) / 10}`)
    .join(", ");

  const landmarkNotes: string[] = [];
  if (underVolumeMuscles.length > 0) landmarkNotes.push(`Low/below MEV: ${underVolumeMuscles.join(", ")}`);
  if (overVolumeMuscles.length > 0) landmarkNotes.push(`Above MRV: ${overVolumeMuscles.join(", ")}`);
  if (intraSessionSpikes.length > 0) landmarkNotes.push(`Single-session spike: ${intraSessionSpikes.join("; ")}`);
  const volumeLandmarksNote =
    landmarkNotes.length > 0
      ? landmarkNotes.join(" | ")
      : `All major muscles fall within healthy ${difficulty} volume landmarks.`;

  const allPatterns: MovementPattern[] = [
    "horizontal_push",
    "vertical_push",
    "horizontal_pull",
    "vertical_pull",
    "squat",
    "hinge",
  ];
  const missingPatterns = allPatterns.filter((p) => !patternsCovered.has(p)).map((p) => p.replace("_", " "));
  const selectionNotes: string[] = [];
  selectionNotes.push(`${Math.round(compoundFraction * 100)}% compound volume`);
  if (missingPatterns.length > 0 && daysCount >= 2) {
    selectionNotes.push(`Missing patterns: ${missingPatterns.join(", ")}`);
  } else {
    selectionNotes.push("All 6 fundamental patterns covered");
  }
  if (orderingIssues.length > 0) selectionNotes.push(`Order flags: ${orderingIssues.join("; ")}`);
  if (redundancyIssues.length > 0) selectionNotes.push(`Duplicates: ${redundancyIssues.join("; ")}`);

  const freqParts: string[] = [];
  if (lowFreqMuscles.length > 0) freqParts.push(`Trained 1x/week only: ${lowFreqMuscles.join(", ")}`);
  if (zeroFreqMuscles.length > 0) freqParts.push(`Untrained/minimal: ${zeroFreqMuscles.join(", ")}`);

  const frequencySummary =
    daysCount < 2
      ? "Single-session template (1x/week exposure per muscle)."
      : freqParts.length === 0
      ? "Optimal 2+x/week stimulus across major muscle groups."
      : `${freqParts.join(" | ")}.`;

  const recoverySummary =
    daysCount < 2
      ? "Single-session template."
      : recoveryOverlaps.length === 0
      ? "Optimal (>=48h recovery spacing between overlapping muscle groups)."
      : `${recoveryOverlaps.length} consecutive-day overlap(s): ${recoveryOverlaps.join("; ")}`;

  const goalLabel = goals.length > 0 ? goals.join(", ") : "hypertrophy (default)";
  const goalFitSummary = `${Math.round(repFitRate * 100)}% of dynamic working sets match ${goalLabel} rep-range targets` +
    (restFlagCount > 0 ? ` (${restFlagCount} rest-period mismatch flag(s))` : "") +
    (durationWeeks > 1 ? ` | ${durationWeeks}-week deload: ${deloadCadence}` : "");

  const scopePrefix = durationWeeks > 1 ? `${durationWeeks}-wk plan (Base): ` : "";

  return {
    pushSets: Math.round(upperPushSets),
    pullSets: Math.round(upperPullSets),
    legSets: Math.round(legSets),
    coreSets: Math.round(coreSets),
    totalSets,
    totalExercises,
    daysCount,
    avgSetsPerDay,
    maxVolumePct,
    peakTotalSets,
    peakAvgSetsPerDay,
    effectiveAvgTotalSets,
    effectiveAvgSetsPerDay,
    computedScore,
    scoreBreakdown,
    volumeBalanceText: `${scopePrefix}Upper Push: ${Math.round(upperPushSets)} sets | Upper Pull: ${Math.round(upperPullSets)} sets | Legs: ${Math.round(legSets)} sets across ${daysCount} sessions.`,
    perMuscleSummary,
    volumeLandmarksNote,
    balanceNote: balanceDetail,
    frequencySummary,
    recoverySummary,
    selectionSummary: selectionNotes.join(" | "),
    goalFitSummary,
    isIncomplete: false,
  };
}
