import { Injectable } from '@angular/core';
import {
  ExercisePoolEntry,
  TemplateSlot,
  GeneratedProgramExercise,
  GeneratedProgramDay,
  MovementCategory,
  GeneratorSettings,
  GoalType,
  FALLBACK_ONLY_EQUIPMENT,
  exerciseFitsEquipment,
  normalizeToMuscleGroup,
  prescriptionFor,
  resolveProgrammingGoal,
} from '../models/generator.types';
import { DbExercise } from '../../../models/database.types';
import { FallbackChainService } from './fallback-chain.service';
import { PhasePlannerService } from '../phase/phase-planner.service';
import {
  getSafeAdjacentCategories,
  normalizeInjuryExclusions,
} from './injury-rules';

@Injectable({ providedIn: 'root' })
export class ExerciseSelector {
  constructor(
    private fallbackChainService: FallbackChainService,
    private phasePlanner: PhasePlannerService
  ) {}

  async fillSlots(
    template: GeneratedProgramDay[],
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    settings: GeneratorSettings,
    weekIndex: number
  ): Promise<GeneratedProgramDay[]> {
    const result: GeneratedProgramDay[] = [];
    const daysPerWeek = template.length;
    const weekUsedIds = new Set<string>();

    for (let dayIndex = 0; dayIndex < template.length; dayIndex++) {
      const day = template[dayIndex];
      const dayEquipment = settings.equipment;
      const dayExercises: GeneratedProgramExercise[] = [];
      const dayUsedIds = new Set<string>();

      const slots = day.slots ?? [];
      for (const slot of slots) {
        const picked = await this.fillSlot(
          slot,
          pool,
          settings,
          dayUsedIds,
          weekUsedIds,
          dayIndex,
          daysPerWeek,
          weekIndex,
          day.day_name
        );

        for (const exercise of picked) {
          dayUsedIds.add(exercise.exercise.id);
          weekUsedIds.add(exercise.exercise.id);
          dayExercises.push(exercise);
        }
      }

      const ordered = this.orderByRole(dayExercises);

      if (settings.supersets) {
        this.pairSupersets(ordered);
      }

      if (settings.swap_exercises) {
        this.assignRotationGroups(ordered);
      }

      if (settings.amrap_final) {
        this.markLastCompoundAmrap(ordered);
      }

      result.push({
        day_name: day.day_name,
        exercises: ordered,
      });
    }

    return result;
  }

  private orderByRole(exercises: GeneratedProgramExercise[]): GeneratedProgramExercise[] {
    return [...exercises].sort((a, b) => {
      const scoreA = this.getExerciseOrderScore(a.exercise);
      const scoreB = this.getExerciseOrderScore(b.exercise);
      return scoreB - scoreA;
    });
  }

  private getExerciseOrderScore(ex: DbExercise): number {
    const name = (ex.name_en || '').toLowerCase();
    const targets = (ex.primary_muscles || []).map((m) => m.toLowerCase());
    const isExplicitIso = ex.mechanic === 'isolation';
    const isArmOrAccessory = ['biceps', 'triceps', 'calves', 'gastrocnemius', 'soleus', 'abs', 'obliques', 'rectus_abdominis'].some((m) => targets.some((t) => t.includes(m)));

    // Core / Abs are always scheduled as session finishers
    if (targets.some((m) => ['abs', 'obliques', 'rectus_abdominis', 'transverse_abdominis'].some((k) => m.includes(k))) || ex.body_part === 'core') {
      return 10;
    }

    // Calves come right before core
    if (targets.some((m) => ['calves', 'calf', 'gastrocnemius', 'soleus', 'tibialis'].some((k) => m.includes(k))) || ex.body_part === 'lower_legs') {
      return 25;
    }

    // Single-joint isolation accessories
    if (isExplicitIso || (ex.mechanic == null && isArmOrAccessory)) {
      return 50;
    }

    // Primary heavy multi-joint / axial compound lifts (highest CNS demand)
    const primaryPillars = [
      'barbell squat', 'back squat', 'front squat',
      'deadlift', 'barbell deadlift', 'sumo deadlift',
      'barbell bench press', 'bench press',
      'overhead press', 'military press', 'standing barbell press',
      'barbell row', 'bent over row', 'bent-over row', 'pendlay row'
    ];
    if (primaryPillars.some((p) => name.includes(p))) {
      return 100;
    }

    // Secondary multi-joint compound (dumbbell presses, pullups, dips, leg press, lunges, etc.)
    return 80;
  }

  private markLastCompoundAmrap(exercises: GeneratedProgramExercise[]): void {
    for (let i = exercises.length - 1; i >= 0; i--) {
      if (exercises[i].exercise.mechanic === 'compound' && exercises[i].sets > 1) {
        exercises[i].is_amrap = true;
        break;
      }
    }
  }

  private pairSupersets(exercises: GeneratedProgramExercise[]): void {
    let groupNumber = 1;
    for (let i = 0; i < exercises.length - 1; i++) {
      const current = exercises[i];
      const next = exercises[i + 1];
      if (current.superset_group || next.superset_group) continue;
      if (!this.areMusclesCompatible(current.exercise, next.exercise)) continue;

      current.superset_group = groupNumber;
      next.superset_group = groupNumber;
      groupNumber++;
      i++;
    }
  }

  private areMusclesCompatible(ex1: DbExercise, ex2: DbExercise): boolean {
    const muscles1 = new Set([
      ...(ex1.primary_muscles ?? []),
      ...(ex1.secondary_muscles ?? []),
    ].map((m) => m.toLowerCase()));
    const muscles2 = new Set([
      ...(ex2.primary_muscles ?? []),
      ...(ex2.secondary_muscles ?? []),
    ].map((m) => m.toLowerCase()));

    for (const muscle of muscles1) {
      if (muscles2.has(muscle)) {
        return false;
      }
    }

    // Heavy axial compound lifts (e.g. Squat + Deadlift) should never be supersetted due to spinal/CNS safety
    const name1 = (ex1.name_en ?? '').toLowerCase();
    const name2 = (ex2.name_en ?? '').toLowerCase();
    const isHeavyAxial1 = name1.includes('squat') || name1.includes('deadlift');
    const isHeavyAxial2 = name2.includes('squat') || name2.includes('deadlift');
    if (isHeavyAxial1 && isHeavyAxial2) return false;

    // Both isolations (e.g. Biceps + Triceps, Quads + Hamstrings), mixed (Compound + non-overlapping isolation),
    // and compatible compounds are all valid
    return true;
  }

  private assignRotationGroups(exercises: GeneratedProgramExercise[]): void {
    let groupNumber = 1;
    for (const ex of exercises) {
      if (ex.exercise.mechanic === 'isolation') {
        ex.rotation_group = groupNumber;
        groupNumber++;
      }
    }
  }

  private async fillSlot(
    slot: TemplateSlot,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    settings: GeneratorSettings,
    usedIds: Set<string>,
    weekUsedIds: Set<string>,
    dayIndex: number,
    daysPerWeek: number,
    weekIndex: number,
    dayName: string
  ): Promise<GeneratedProgramExercise[]> {
    const categoryPool = pool.get(slot.category) ?? [];
    const expectedForce = this.getExpectedForceForCategory(slot.category);

    let filteredPool = categoryPool;
    if (expectedForce) {
      const matchingForce = categoryPool.filter(
        (entry) => entry.exercise.force_type && entry.exercise.force_type === expectedForce
      );
      if (matchingForce.length > 0) {
        filteredPool = matchingForce;
      }
    }

    const available = filteredPool.filter(
      (entry) =>
        !usedIds.has(entry.exercise.id) &&
        exerciseFitsEquipment(entry.exercise.equipment, entry.exercise.is_bodyweight, settings.equipment)
    );

    let picked = this.pickBest(available, slot.count, settings, undefined, weekUsedIds);

    if (picked.length < slot.count) {
      const remainingPool = filteredPool.filter(
        (entry) =>
          !usedIds.has(entry.exercise.id) &&
          !picked.some((p) => p.exercise.id === entry.exercise.id) &&
          this.softEquipmentMatch(entry.exercise, settings.equipment)
      );
      const extra = this.pickBest(
        remainingPool,
        slot.count - picked.length,
        settings,
        undefined,
        weekUsedIds
      );
      picked = [...picked, ...extra];
    }

    if (picked.length < slot.count) {
      const fallbackPicked = await this.applyFallbackChain(
        slot.category,
        settings.equipment,
        pool,
        new Set([...usedIds, ...picked.map((p) => p.exercise.id)]),
        slot.count - picked.length,
        expectedForce,
        settings,
        weekUsedIds
      );
      picked = [...picked, ...fallbackPicked];
    }

    if (picked.length < slot.count) {
      const adjacentPicked = this.pickFromSafeAdjacentCategories(
        slot.category,
        pool,
        settings,
        new Set([...usedIds, ...picked.map((p) => p.exercise.id)]),
        slot.count - picked.length,
        weekUsedIds
      );
      picked = [...picked, ...adjacentPicked];
    }

    if (picked.length < slot.count) {
      const siblingPicked = this.pickFromMatchingForceCategories(
        slot.category,
        pool,
        settings,
        new Set([...usedIds, ...picked.map((p) => p.exercise.id)]),
        slot.count - picked.length,
        weekUsedIds
      );
      picked = [...picked, ...siblingPicked];
    }

    return picked.map((entry) =>
      this.createProgramExercise(entry, slot, settings, dayIndex, daysPerWeek, weekIndex, dayName)
    );
  }

  private pickFromMatchingForceCategories(
    category: MovementCategory,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    settings: GeneratorSettings,
    usedIds: Set<string>,
    needed: number,
    weekUsedIds: Set<string>
  ): ExercisePoolEntry[] {
    if (needed <= 0) return [];

    const siblingMap: Record<string, MovementCategory[]> = {
      push_chest: ['push_shoulder', 'push_triceps', 'full_body'],
      push_shoulder: ['push_chest', 'push_triceps', 'full_body'],
      push_triceps: ['push_chest', 'push_shoulder', 'full_body'],
      pull_back: ['pull_biceps', 'full_body'],
      pull_biceps: ['pull_back', 'full_body'],
      legs_quad: ['legs_hamstring', 'legs_glutes', 'legs_calves', 'core'],
      legs_hamstring: ['legs_glutes', 'legs_quad', 'legs_calves', 'core'],
      legs_glutes: ['legs_hamstring', 'legs_quad', 'legs_calves', 'core'],
      legs_calves: ['legs_quad', 'legs_glutes', 'core'],
      core: ['full_body', 'legs_quad'],
      full_body: ['core', 'push_chest', 'pull_back'],
      cardio: ['core', 'full_body'],
    };

    const siblings = siblingMap[category] ?? [];
    const result: ExercisePoolEntry[] = [];
    const takenIds = new Set(usedIds);

    for (const sib of siblings) {
      if (result.length >= needed) break;
      const entries = pool.get(sib) ?? [];
      const candidates = entries.filter(
        (entry) =>
          !takenIds.has(entry.exercise.id) &&
          entry.injury_risk !== 'caution' &&
          exerciseFitsEquipment(entry.exercise.equipment, entry.exercise.is_bodyweight, settings.equipment)
      );
      if (!candidates.length) continue;

      const chosen = this.pickBest(candidates, needed - result.length, settings, undefined, weekUsedIds);
      for (const entry of chosen) {
        takenIds.add(entry.exercise.id);
        result.push(entry);
      }
    }

    return result;
  }

  private softEquipmentMatch(exercise: DbExercise, userEquipment: string[]): boolean {
    return exerciseFitsEquipment(exercise.equipment, exercise.is_bodyweight, userEquipment);
  }

  private getExpectedForceForCategory(category: MovementCategory): string | null {
    const forceMap: Record<MovementCategory, string | null> = {
      push_chest: 'push',
      push_shoulder: 'push',
      push_triceps: 'push',
      pull_back: 'pull',
      pull_biceps: 'pull',
      legs_quad: null,
      legs_hamstring: null,
      legs_glutes: null,
      legs_calves: null,
      core: null,
      cardio: null,
      full_body: null,
    };
    return forceMap[category] ?? null;
  }

  private pickBest(
    candidates: ExercisePoolEntry[],
    count: number,
    settings?: GeneratorSettings,
    primaryEquipment?: string[],
    weekUsedIds?: Set<string>
  ): ExercisePoolEntry[] {
    if (count <= 0 || candidates.length === 0) {
      return [];
    }
    if (count >= candidates.length) {
      return candidates;
    }

    const primaryGoal = settings?.goal_category?.[0] ?? 'hypertrophy';
    const isFatLossGoal = primaryGoal === 'fat-loss';
    const pushPull = settings?.push_pull_balance ?? 'balanced';
    const primaryEquipSet = new Set(primaryEquipment ?? settings?.equipment ?? ['bodyweight']);

    const scored = [...candidates].map((entry) => ({
      entry,
      score: this.scoreCandidate(entry, {
        isFatLossGoal,
        pushPull,
        primaryEquipSet,
        weekUsedIds,
        focusMuscles: settings?.focus_muscles ?? [],
      }),
    }));

    scored.sort((a, b) => b.score - a.score);

    return scored.slice(0, count).map((s) => s.entry);
  }

  private scoreCandidate(
    entry: ExercisePoolEntry,
    ctx: {
      isFatLossGoal: boolean;
      pushPull: string;
      primaryEquipSet: Set<string>;
      weekUsedIds?: Set<string>;
      focusMuscles: string[];
    }
  ): number {
    let score = (entry.popularity ?? 0) + (entry.injury_score_delta ?? 0);

    if (entry.is_compound) score += 15;
    if (entry.is_strength_category) {
      score += ctx.isFatLossGoal ? -10 : 10;
    } else if (ctx.isFatLossGoal) {
      score += 10;
    }

    const equip = (entry.exercise.equipment ?? 'bodyweight').toLowerCase().replace(/[-_\s]+/g, '_');
    const usesPrimary = ctx.primaryEquipSet.has(equip);
    if (usesPrimary) score += 20;

    const usesFallback = FALLBACK_ONLY_EQUIPMENT.some((fb) => fb.replace(/[-_\s]+/g, '_') === equip);
    if (usesFallback) score -= 10;

    if (ctx.weekUsedIds?.has(entry.exercise.id)) score -= 50;

    const force = entry.exercise.force_type;
    if (ctx.pushPull === 'push' && force === 'push') score += 10;
    if (ctx.pushPull === 'push' && force === 'pull') score -= 5;
    if (ctx.pushPull === 'pull' && force === 'pull') score += 10;
    if (ctx.pushPull === 'pull' && force === 'push') score -= 5;

    const rawTargets = [...(entry.exercise.primary_muscles ?? []), ...(entry.exercise.secondary_muscles ?? [])];
    const targetGroups = new Set(rawTargets.map((m) => normalizeToMuscleGroup(m)));
    if (ctx.focusMuscles.some((m) => {
      const lower = m.toLowerCase();
      return rawTargets.some((t) => t.toLowerCase() === lower) || targetGroups.has(normalizeToMuscleGroup(lower));
    })) {
      score += 20;
    }

    return score;
  }

  private async applyFallbackChain(
    category: MovementCategory,
    equipment: string[],
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    usedIds: Set<string>,
    needed: number,
    expectedForce: string | null | undefined,
    settings: GeneratorSettings,
    weekUsedIds: Set<string>
  ): Promise<ExercisePoolEntry[]> {
    if (needed <= 0) return [];

    const chains = await this.fallbackChainService.getFallbackChains();
    const triedEquipment = new Set(equipment);
    const result: ExercisePoolEntry[] = [];

    for (const preferred of equipment) {
      const chain = chains.get(preferred);
      if (!chain) continue;

      for (const link of chain) {
        if (triedEquipment.has(link.to_tag)) continue;
        triedEquipment.add(link.to_tag);

        const categoryPool = pool.get(category) ?? [];
        const candidates = categoryPool.filter(
          (entry) => {
            if (usedIds.has(entry.exercise.id) || result.some((r) => r.exercise.id === entry.exercise.id)) return false;
            const eq = (entry.exercise.equipment ?? 'bodyweight').toLowerCase().replace(/[-_\s]+/g, '_');
            const linkEq = link.to_tag.toLowerCase().replace(/[-_\s]+/g, '_');
            const eqMatch = eq === linkEq || (linkEq === 'bodyweight' && entry.exercise.is_bodyweight);
            if (!eqMatch) return false;
            if (expectedForce && entry.exercise.force_type && entry.exercise.force_type !== expectedForce) return false;
            return true;
          }
        );

        const picked = this.pickBest(candidates, needed - result.length, settings, undefined, weekUsedIds);
        result.push(...picked);
        if (result.length >= needed) break;
      }
      if (result.length >= needed) break;
    }

    return result;
  }

  /**
   * Falls back to biomechanically safer adjacent categories when injury exclusions
   * leave a slot unfilled after normal equipment fallbacks.
   */
  private pickFromSafeAdjacentCategories(
    category: MovementCategory,
    pool: Map<MovementCategory, ExercisePoolEntry[]>,
    settings: GeneratorSettings,
    usedIds: Set<string>,
    needed: number,
    weekUsedIds: Set<string>
  ): ExercisePoolEntry[] {
    const activeInjuries = normalizeInjuryExclusions(settings.excluded_movements);
    if (!activeInjuries.length || needed <= 0) return [];

    const adjacentCategories = getSafeAdjacentCategories(category, activeInjuries);
    if (!adjacentCategories.length) return [];

    const picked: ExercisePoolEntry[] = [];
    const takenIds = new Set(usedIds);

    for (const allowCaution of [false, true]) {
      for (const adjCategory of adjacentCategories) {
        if (picked.length >= needed) break;
        const entries = pool.get(adjCategory) ?? [];
        const candidates = entries.filter(
          (entry) =>
            !takenIds.has(entry.exercise.id) &&
            (allowCaution || entry.injury_risk !== 'caution') &&
            exerciseFitsEquipment(entry.exercise.equipment, entry.exercise.is_bodyweight, settings.equipment)
        );
        if (!candidates.length) continue;

        const chosen = this.pickBest(candidates, needed - picked.length, settings, undefined, weekUsedIds);
        for (const entry of chosen) {
          takenIds.add(entry.exercise.id);
          picked.push(entry);
        }
      }
      if (picked.length >= needed) break;
    }

    return picked;
  }

  private createProgramExercise(
    entry: ExercisePoolEntry,
    slot: TemplateSlot,
    settings: GeneratorSettings,
    _dayIndex: number,
    _daysPerWeek: number,
    weekIndex: number,
    dayName: string
  ): GeneratedProgramExercise {
    const goal = resolveProgrammingGoal(
      (settings.goal_category[0] as GoalType) ?? 'hypertrophy',
      dayName
    );
    const modifiers = this.phasePlanner.getPhaseModifiers(settings, weekIndex);
    const rx = prescriptionFor(
      goal,
      entry.exercise.mechanic,
      slot.category,
      settings.volume_level ?? 'medium',
      settings.difficulty
    );

    const sets = Math.max(2, Math.round(rx.sets * modifiers.volume));

    const exercise: GeneratedProgramExercise = {
      exercise: entry.exercise,
      sets,
      reps: rx.reps,
      rest_seconds: Math.max(30, Math.round(rx.rest * (modifiers.intensity >= 1 ? 1 : 0.9))),
      notes: '',
    };

    

    if (settings.rpe_targets) {
      exercise.rpe = rx.rpe;
    }

    if (settings.tempo) {
      exercise.tempo = this.getTempoForGoal(goal, entry.exercise.mechanic === 'isolation');
    }

    return exercise;
  }

  private getTempoForGoal(goal: GoalType, isolation: boolean): string {
    if (goal === 'power') return '1-0-X-0';
    if (goal === 'strength' && !isolation) return '2-1-1-0';
    if (goal === 'fat-loss' || goal === 'endurance') return '2-0-1-0';
    return isolation ? '3-0-1-1' : '3-0-1-0';
  }
}
