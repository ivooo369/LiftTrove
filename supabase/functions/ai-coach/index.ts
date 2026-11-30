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
    days: Array<{
      name: string;
      exercises: Array<{
        name: string;
        sets: number;
        reps: string;
        targetMuscles?: string[];
      }>;
    }>;
  };
}

interface PolishRequest {
  action: "polish_metadata";
  programData: {
    days: Array<{
      name: string;
      exercises: Array<{
        name: string;
        sets: number;
        targetMuscles?: string[];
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
  const normalized = {
    difficulty: String(pd?.difficulty || "").toLowerCase(),
    goals: Array.isArray(pd?.goalCategory) ? [...pd.goalCategory].map((g: any) => String(g).toLowerCase()).sort() : [],
    days: Array.isArray(pd?.days)
      ? pd.days.map((d: any) => ({
          exs: Array.isArray(d?.exercises)
            ? d.exercises.map((e: any) => [
                String(e?.name || "").trim().toLowerCase(),
                Number(e?.sets || 0),
                String(e?.reps || "").trim().toLowerCase(),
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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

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

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid user session." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: AiRequestBody = await req.json();

    // 1. If checking critique for an existing program, check if cached in DB first (cost 0 credits & 0 tokens)
    if (body.action === "critique_program" && body.programId && !body.forceRefresh) {
      const { data: existingProg } = await supabase
        .from("workout_programs")
        .select("ai_critique, ai_summary")
        .eq("id", body.programId)
        .single();

      if (existingProg?.ai_critique) {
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

    // 2. Check if user has available AI credits and fetch athlete physiology
    const { data: profile } = await supabase
      .from("profiles")
      .select("ai_credits_remaining, ai_credits_reset_at, birth_date, height, weight, gender, units")
      .eq("id", user.id)
      .single();

    const now = new Date();
    let credits = profile?.ai_credits_remaining ?? 5;
    const resetAt = profile?.ai_credits_reset_at ? new Date(profile.ai_credits_reset_at) : null;

    if (credits < 5 && resetAt && now >= resetAt) {
      const elapsedDays = Math.floor((now.getTime() - resetAt.getTime()) / (24 * 60 * 60 * 1000)) + 1;
      credits = Math.min(5, credits + elapsedDays);
    }

    if (credits <= 0) {
      return new Response(
        JSON.stringify({
          error: "OUT_OF_CREDITS",
          message: "You have reached your daily AI allowance (5/day). It resets in 24 hours.",
          resetAt: profile?.ai_credits_reset_at,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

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
            creditsRemaining: credits,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      systemInstruction =
        "You are an elite, evidence-based CSCS-certified strength & conditioning coach. " +
        `Analyze the workout program using the provided verified volume metrics. ` +
        `The scientifically computed Coach Score for this routine is ${metrics.computedScore}/100. ` +
        `In your JSON response, set "score" to ${metrics.computedScore}, explain the volume balance, ` +
        `highlight 2-3 genuine strengths (or note missing elements if incomplete), ` +
        `provide 1-2 actionable constructive improvements, and write a recovery note.`;

      const daysSummary = (pd.days || [])
        .map((d: any) => {
          const exs = (d.exercises || [])
            .map((e: any) => `  - ${e.name}: ${e.sets} sets x ${e.reps} reps (target muscles: ${(e.targetMuscles || []).join(', ')})`)
            .join('\n');
          return `Day: ${d.name}\n${exs}`;
        })
        .join('\n\n');

      userPrompt = `Title: ${pd.title || 'Untitled'}\nDifficulty: ${pd.difficulty || 'intermediate'}\nGoals: ${(pd.goalCategory || []).join(', ')}\n\n` +
        `Verified Volume Metrics:\n` +
        `- Push Volume: ${metrics.pushSets} sets\n` +
        `- Pull Volume: ${metrics.pullSets} sets\n` +
        `- Lower Body Volume: ${metrics.legSets} sets\n` +
        `- Core Volume: ${metrics.coreSets} sets\n` +
        `- Total Weekly Volume: ${metrics.totalSets} sets across ${metrics.daysCount} sessions (${metrics.avgSetsPerDay} sets/day)\n` +
        `- Calculated Coach Score: ${metrics.computedScore}/100\n\n` +
        `Weekly Schedule:\n${daysSummary}` +
        athleteBioContext;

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

      userPrompt =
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
        "- 'difficulty': MUST be strictly 'beginner' if the user mentions 'beginner', 'begginer', 'easy to do', 'starter', 'simple', or 'new'. Otherwise 'intermediate' or 'advanced'.\n" +
        "- 'goal_category': Array of goals strictly from: ['hypertrophy', 'strength', 'fat-loss', 'endurance', 'power']. (Default to ['hypertrophy']).\n" +
        "- 'session_time_minutes': Integer session length in minutes (e.g., 45, 60, 75). (Default to 45 for beginners, 60 otherwise).\n" +
        "- 'equipment': Array of required equipment available to the lifter. CRITICAL RULE: If the user states 'no equipment', 'zero equipment', 'dont have equipment', 'bodyweight only', 'calisthenics', 'at home without weights', you MUST return strictly ['bodyweight']. Absolutely NEVER return barbell, dumbbell, or machines if user has no equipment. If user says 'dumbbell only', return strictly ['dumbbell', 'bodyweight']. If and only if equipment is not mentioned at all, default to ['bodyweight', 'barbell', 'dumbbell', 'flat-bench', 'pull-up-bar'].\n" +
        "- 'focus_muscles': Array of target muscle priority strings from: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']. If user says 'priority is upper body', include ['chest', 'back', 'shoulders', 'biceps', 'triceps'].\n" +
        "- 'volume_level': MUST be one of: 'low', 'medium', 'high'. (Default to 'low' or 'medium' for beginners).\n" +
        "- 'summaryMessage': A friendly, encouraging 1-sentence coach response summarizing what was configured (e.g., 'I built you a beginner-friendly bodyweight routine focusing on upper body muscle growth without any equipment.').";

      userPrompt = `User Prompt: "${userNaturalPrompt}"\n\nParse this prompt into the structured generator parameters schema.` + athleteBioContext;

      responseSchema = {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          split_type: { type: "STRING", enum: ["ppl", "upper-lower", "full-body", "arnold", "phul", "bro"] },
          days_per_week: { type: "INTEGER" },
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
        "2. Sets: Extract the exact number of sets as an integer (default 3 if not specified).\n" +
        "3. Reps: Clean string (e.g. '8-12', '5', '10-15', 'AMRAP'). Default to '8-12' if not specified.\n" +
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

    // 4. Multi-Model Cascade strictly ordered with your 11 dashboard models:
    const CASCADE_MODELS = [
      "gemini-3.5-flash-lite",         // #1: Sub-second instant response, native JSON schema (500 RPD)
      "gemini-3.1-flash-lite",         // #2: Twin driver sub-second engine (500 RPD)
      "gemini-3.8-flash",              // #3: Deep reasoning Flash (20 RPD)
      "gemini-3.6-flash",              // #4: Balanced, stable Flash generation (20 RPD)
      "gemini-3-flash",                // #5: Core Gemini 3 Flash (20 RPD)
      "gemini-2.5-flash",              // #6: High-accuracy multimodal vision & native JSON (20 RPD)
      "gemini-2.5-flash-lite",         // #7: Fast sub-second lightweight buffer (20 RPD)
      "gemini-4-hydrogen",             // #8: Experimental next-gen text preview (20 RPD)
      "gemini-robotics-er-2-preview",  // #9: Multimodal reasoning & structured planning (20 RPD)
      "gemma-4-26b-a4b-it",            // #10: Heavy tank 26B instruction model (14,400 RPD)
      "gemma-4-31b-it",                // #11: Ultimate safety net 31B parameter model (14,400 RPD)
    ];

    let candidateText = "";
    let lastError: any = null;
    let successfulModel = "";

    for (const modelName of CASCADE_MODELS) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s window per model

        const isGemma = modelName.startsWith("gemma");
        const imagePart =
          hasImagePayload && body.imageBase64
            ? {
                inlineData: {
                  mimeType: body.mimeType || "image/jpeg",
                  data: (body.imageBase64.includes(",")
                    ? body.imageBase64.split(",")[1]
                    : body.imageBase64
                  ).trim(),
                },
              }
            : null;

        const gemmaParts: any[] = imagePart
          ? [imagePart, { text: `${systemInstruction}\n\n${userPrompt}\n\nIMPORTANT: Output strictly valid JSON.` }]
          : [{ text: `${systemInstruction}\n\n${userPrompt}\n\nIMPORTANT: Output strictly valid JSON.` }];

        const bodyPayload: Record<string, unknown> = {
          contents: [{ role: "user", parts: gemmaParts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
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
          let rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          if (rawText) {
            // Clean markdown code blocks if present
            rawText = rawText.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
            // Validate JSON
            JSON.parse(rawText);
            candidateText = rawText;
            successfulModel = modelName;
            console.log(`Cascade successfully generated using model: ${modelName}`);
            break;
          }
        } else {
          const errText = await res.text();
          console.warn(`Model ${modelName} returned HTTP ${res.status}, cascading to next model... Details:`, errText.slice(0, 150));
          lastError = errText;
        }
      } catch (modelErr) {
        console.warn(`Model ${modelName} timed out or errored, cascading to next model...`, modelErr);
        lastError = String(modelErr);
      }
    }

    if (!candidateText) {
      return new Response(
        JSON.stringify({ error: "All AI models are currently at capacity. Please try again shortly.", details: lastError }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const parsedOutput = JSON.parse(candidateText);

    // Anchor Coach Score and Volume Balance to verified deterministic metrics
    if (body.action === "critique_program") {
      const metrics = computeProgramMetrics(body.programData);
      parsedOutput.score = metrics.computedScore;
      if (!parsedOutput.volumeBalance) {
        parsedOutput.volumeBalance = metrics.volumeBalanceText;
      }
    }

    // Decrement credit only after successful generation
    const { data: creditResult } = await supabase.rpc("consume_ai_credit", {
      user_uuid: user.id,
    });

    // 5. Cache program critique both on workout_programs and in shared ai_critique_cache
    if (body.action === "critique_program") {
      if (body.programId) {
        await supabase
          .from("workout_programs")
          .update({
            ai_critique: parsedOutput,
            ai_summary: parsedOutput.summary,
          })
          .eq("id", body.programId);
      }

      if (body.programData?.days?.length) {
        try {
          const hash = critiqueStructureHash || await computeStructureHash(body.programData);
          await supabase
            .from("ai_critique_cache")
            .upsert(
              {
                structure_hash: hash,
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
        creditsRemaining: creditResult?.remaining ?? (credits - 1),
        resetAt: creditResult?.reset_at ?? null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("AI Coach Edge Function internal error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

/**
 * Deterministic Evidence-Based Exercise Science Engine
 * Computes exact push/pull counts, leg sets, density, completeness, and calibrated benchmark score
 */
function computeProgramMetrics(pd: any) {
  let pushSets = 0;
  let pullSets = 0;
  let legSets = 0;
  let coreSets = 0;
  let totalSets = 0;
  let totalExercises = 0;

  for (const d of pd?.days || []) {
    for (const e of d.exercises || []) {
      totalExercises++;
      const sets = Number(e.sets) || 3;
      totalSets += sets;
      const muscles = (e.targetMuscles || []).map((m: string) => String(m).toLowerCase());

      const isPush = muscles.some((m: string) => m.includes("chest") || m.includes("tricep") || m.includes("shoulder") || m.includes("delt") || m.includes("pec"));
      const isPull = muscles.some((m: string) => m.includes("back") || m.includes("lat") || m.includes("bicep") || m.includes("trap") || m.includes("rhomboid"));
      const isLeg = muscles.some((m: string) => m.includes("quad") || m.includes("hamstring") || m.includes("calf") || m.includes("glute") || m.includes("thigh"));
      const isCore = muscles.some((m: string) => m.includes("ab") || m.includes("core") || m.includes("oblique"));

      if (isPush) pushSets += sets;
      if (isPull) pullSets += sets;
      if (isLeg) legSets += sets;
      if (isCore) coreSets += sets;
    }
  }

  const daysCount = (pd?.days || []).length || 1;
  const avgSetsPerDay = daysCount > 0 ? Math.round(totalSets / daysCount) : 0;

  // 0. Completeness Check: Handle incomplete, micro, or empty routines proportionally
  if (totalExercises === 0) {
    return {
      pushSets: 0,
      pullSets: 0,
      legSets: 0,
      coreSets: 0,
      totalSets: 0,
      totalExercises: 0,
      daysCount,
      avgSetsPerDay: 0,
      computedScore: 0,
      volumeBalanceText: "No exercises logged.",
      isIncomplete: true,
    };
  }

  if (totalExercises === 1) {
    return {
      pushSets,
      pullSets,
      legSets,
      coreSets,
      totalSets,
      totalExercises: 1,
      daysCount,
      avgSetsPerDay,
      computedScore: 15,
      volumeBalanceText: `Only 1 exercise logged (${totalSets} sets). Routine is incomplete.`,
      isIncomplete: true,
    };
  }

  if (totalExercises === 2) {
    return {
      pushSets,
      pullSets,
      legSets,
      coreSets,
      totalSets,
      totalExercises: 2,
      daysCount,
      avgSetsPerDay,
      computedScore: 28,
      volumeBalanceText: `Only 2 exercises logged (${totalSets} sets). Routine is in early draft.`,
      isIncomplete: true,
    };
  }

  if (totalExercises === 3) {
    return {
      pushSets,
      pullSets,
      legSets,
      coreSets,
      totalSets,
      totalExercises: 3,
      daysCount,
      avgSetsPerDay,
      computedScore: 42,
      volumeBalanceText: `3 exercises logged (${totalSets} sets). Partial routine stimulus.`,
      isIncomplete: true,
    };
  }

  // Full Program Evaluation (4+ exercises):
  // Baseline for a structurally complete full program: 70 points
  let score = 70;

  // 1. Push/Pull Balance (+12 or -10)
  const pushPullDiff = Math.abs(pushSets - pullSets);
  if (pushSets > 0 && pullSets > 0) {
    if (pushPullDiff <= 3) score += 12;
    else if (pushPullDiff <= 6) score += 6;
    else score -= 8;
  } else if (pushSets === 0 && pullSets === 0) {
    // Pure lower body day/routine
    score += 4;
  } else {
    // Heavy imbalance: only push or only pull
    score -= 10;
  }

  // 2. Weekly Volume Sufficiency & Session Density (+10 or -10)
  if (avgSetsPerDay >= 12 && avgSetsPerDay <= 22) {
    score += 10; // Optimal hypertrophy sweet-spot (12-22 sets/session)
  } else if (avgSetsPerDay >= 8 && avgSetsPerDay < 12) {
    score += 4; // Moderate stimulus
  } else if (avgSetsPerDay < 8) {
    score -= 10; // Undertrained stimulus
  } else if (avgSetsPerDay > 28) {
    score -= 10; // High systemic fatigue / excessive junk volume
  }

  // 3. Lower Body Balance (+8 or -12)
  if (legSets >= 8 && legSets <= 25) {
    score += 8;
  } else if (legSets === 0 && daysCount >= 3) {
    score -= 12; // Multi-day split that completely skipped lower body
  }

  // Clamped between 45 and 98 for full programs
  score = Math.min(98, Math.max(45, Math.round(score)));

  return {
    pushSets,
    pullSets,
    legSets,
    coreSets,
    totalSets,
    totalExercises,
    daysCount,
    avgSetsPerDay,
    computedScore: score,
    volumeBalanceText: `Push: ${pushSets} sets | Pull: ${pullSets} sets | Legs: ${legSets} sets across ${daysCount} weekly sessions.`,
    isIncomplete: false,
  };
}
