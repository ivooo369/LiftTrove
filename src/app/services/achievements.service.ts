import { Injectable, computed, effect, signal, untracked } from '@angular/core';
import {
  ACHIEVEMENT_BADGES,
  BADGE_TIER_ORDER,
  BadgeDefinition,
  BadgeTier,
  DbUserAchievement,
  EvaluatedBadge,
  StreakSummary,
} from '../models/achievement.models';
import { DbProfileWithStats, DbWorkoutLog, DbWorkoutProgramWithStats } from '../models/interfaces';
import { AuthService } from './auth.service';
import { BodyweightService } from './bodyweight.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';
import { WorkoutHistoryService } from './workout-history.service';

const PINNED_LS_PREFIX = 'lifttrove_pinned_badges_';
const SEEN_TIERS_LS_PREFIX = 'lifttrove_seen_badge_tiers_';
const AI_USED_LS_PREFIX = 'lifttrove_ai_used_';
const MAX_PINNED_BADGES = 3;

interface CreatorContext {
  publicProgramCount: number;
  totalClones: number;
  bookmarksCount: number;
  followersCount: number;
  equipmentCount: number;
  hasAiProgramOrCritique: boolean;
  subscriptionTier: string | null;
  accountCreatedAt: string | null;
}

const EMPTY_CONTEXT: CreatorContext = {
  publicProgramCount: 0,
  totalClones: 0,
  bookmarksCount: 0,
  followersCount: 0,
  equipmentCount: 0,
  hasAiProgramOrCritique: false,
  subscriptionTier: null,
  accountCreatedAt: null,
};

@Injectable({
  providedIn: 'root',
})
export class AchievementsService {
  readonly loading = signal<boolean>(false);
  private readonly creatorContext = signal<CreatorContext>(EMPTY_CONTEXT);
  private readonly pinnedIds = signal<string[]>([]);
  private readonly hasCustomPins = signal<boolean>(false);
  private readonly unlockedAtMap = signal<Record<string, string>>({});
  private readonly aiUsedTick = signal<number>(0);

  private loadedUserId: string | null = null;
  private armedToastForUser: string | null = null;
  private dbTableAvailable: boolean | null = null;
  private inFlightPromise: Promise<void> | null = null;

  readonly streakSummary = computed<StreakSummary>(() =>
    computeWeeklyStreaks(this.historyService.workoutLogs())
  );

  readonly badges = computed<EvaluatedBadge[]>(() => {
    this.aiUsedTick();
    const user = this.authService.user;
    const logs = this.historyService.workoutLogs();
    const prs = this.historyService.prs();
    const bwLogs = this.bodyweightService.logs();
    const streak = this.streakSummary();
    const ctx = this.creatorContext();
    const pinnedSet = new Set(this.pinnedIds());
    const unlockedDates = this.unlockedAtMap();

    const userId = user?.id || 'guest_user';
    const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
    const preferredUnit = meta['units'] === 'lbs' ? 'lbs' : 'kg';

    // Total training volume normalized to metric tons (1,000 kg)
    let totalVolumeKg = 0;
    let totalDurationSec = 0;
    const muscleGroupsHit = new Set<string>();

    for (const log of logs) {
      const vol = Number(log.total_volume || 0);
      totalVolumeKg += log.unit === 'lbs' ? vol * 0.45359237 : vol;
      totalDurationSec += Number(log.duration_seconds || 0);

      for (const loggedEx of log.sets || []) {
        for (const muscle of loggedEx.primary_muscles || []) {
          const bucket = mapMuscleToGroupBucket(muscle);
          if (bucket) muscleGroupsHit.add(bucket);
        }
      }
    }

    // Best bodyweight ratio (scaled x100 for clean integer comparison)
    const latestBw = this.bodyweightService.latestWeight();
    const metaWeight = meta['weight'] ? Number(meta['weight']) : null;
    const bwInPreferredUnit =
      latestBw && latestBw > 0
        ? latestBw
        : metaWeight && metaWeight > 0 && !Number.isNaN(metaWeight)
          ? metaWeight
          : null;

    let maxBwRatioPct = 0;
    if (bwInPreferredUnit && bwInPreferredUnit > 0) {
      for (const pr of prs) {
        let e1rm = Number(pr.best_e1rm || 0);
        if (e1rm <= 0) continue;
        if (pr.unit !== preferredUnit) {
          e1rm =
            pr.unit === 'lbs' && preferredUnit === 'kg'
              ? e1rm * 0.45359237
              : e1rm * 2.20462;
        }
        const pct = Math.round((e1rm / bwInPreferredUnit) * 100);
        if (pct > maxBwRatioPct) maxBwRatioPct = pct;
      }
    }

    const metaEquipment = Array.isArray(meta['equipment'])
      ? (meta['equipment'] as string[]).filter((e) => e && e !== 'bodyweight').length
      : 0;
    const effectiveEquipmentCount = Math.max(ctx.equipmentCount, metaEquipment);

    const hasLocalAiFlag = this.readAiUsedLocal(userId);
    const hasUsedAi = ctx.hasAiProgramOrCritique || hasLocalAiFlag;

    const createdAtIso = ctx.accountCreatedAt || user?.created_at || null;
    const createdYear = createdAtIso ? new Date(createdAtIso).getFullYear() : 2026;
    const isFounderOrPro =
      ctx.subscriptionTier === 'pro' ||
      ctx.subscriptionTier === 'lifetime' ||
      (Boolean(user) && createdYear <= 2026);

    const metrics: Record<string, number> = {
      'first-rep': logs.length > 0 ? 1 : 0,
      'session-grinder': logs.length,
      'iron-streak': Math.max(streak.currentWeeklyStreak, streak.longestWeeklyStreak),
      'time-under-iron': Math.floor(totalDurationSec / 3600),
      'record-breaker': prs.length,
      'pound-for-pound': maxBwRatioPct,
      tonnage: Math.floor(totalVolumeKg / 1000),
      'well-rounded': muscleGroupsHit.size,
      architect: ctx.publicProgramCount,
      'crowd-favorite': ctx.totalClones,
      curator: ctx.bookmarksCount,
      'tribe-leader': ctx.followersCount,
      'gear-master': effectiveEquipmentCount > 0 ? 1 : 0,
      'scale-tracker': bwLogs.length,
      'spark-explorer': hasUsedAi ? 1 : 0,
      'pro-supporter': isFounderOrPro ? 1 : 0,
    };

    return ACHIEVEMENT_BADGES.map((def) =>
      evaluateBadgeDefinition(def, metrics[def.id] ?? 0, pinnedSet.has(def.id), unlockedDates[def.id])
    );
  });

  readonly unlockedCount = computed(
    () => this.badges().filter((b) => b.unlocked).length
  );

  readonly pinnedBadges = computed<EvaluatedBadge[]>(() => {
    const all = this.badges();
    if (this.hasCustomPins()) {
      return all.filter((b) => b.unlocked && b.isPinned).slice(0, MAX_PINNED_BADGES);
    }
    // Fallback before user customizes pins: top 3 highest-tier unlocked badges
    return [...all]
      .filter((b) => b.unlocked)
      .sort((a, b) => BADGE_TIER_ORDER[b.tier] - BADGE_TIER_ORDER[a.tier])
      .slice(0, MAX_PINNED_BADGES);
  });

  constructor(
    private historyService: WorkoutHistoryService,
    private bodyweightService: BodyweightService,
    private authService: AuthService,
    private supabaseService: SupabaseService,
    private toastService: ToastService
  ) {
    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        if (uid !== this.loadedUserId) {
          this.loadedUserId = null;
          this.armedToastForUser = null;
        }
        this.loadLocalState();
        void this.refreshContextStats(uid !== this.loadedUserId);
      });
    });

    // React whenever workout logs, PRs, or bodyweight logs update after all loaders finish
    effect(() => {
      const evaluated = this.badges();
      const userId = this.authService.user?.id;
      const historyLoading = this.historyService.loading();
      const bwLoading = this.bodyweightService.loading();
      if (!userId || this.loadedUserId !== userId || historyLoading || bwLoading) return;
      if (this.armedToastForUser !== userId) {
        this.persistSeenTiers(userId, evaluated);
        this.armedToastForUser = userId;
        void this.syncAllUnlockedToCloud(userId, evaluated);
        return;
      }
      void this.detectNewUnlocksAndSync(userId, evaluated);
    });
  }

  markAiFeatureUsed(): void {
    const userId = this.authService.user?.id;
    if (!userId) return;
    try {
      localStorage.setItem(`${AI_USED_LS_PREFIX}${userId}`, '1');
    } catch {}
    this.aiUsedTick.update((n) => n + 1);
  }

  async refreshContextStats(force = false): Promise<void> {
    const user = this.authService.user;
    if (!user) {
      this.loadedUserId = null;
      this.armedToastForUser = null;
      this.creatorContext.set(EMPTY_CONTEXT);
      this.pinnedIds.set([]);
      this.hasCustomPins.set(false);
      this.unlockedAtMap.set({});
      return;
    }

    if (!force && this.loadedUserId === user.id) {
      return;
    }

    if (this.inFlightPromise) {
      return this.inFlightPromise;
    }

    this.inFlightPromise = this.fetchContextStats(user.id).finally(() => {
      this.inFlightPromise = null;
    });
    return this.inFlightPromise;
  }

  private async fetchContextStats(userId: string): Promise<void> {
    this.loading.set(true);
    this.loadLocalState();

    try {
      const sb = this.supabaseService.supabase;
      const [profileRes, programsRes, bookmarksRes, followersRes, dbAchRes] = await Promise.all([
        sb
          .from('profiles')
          .select('equipment, subscription_tier, created_at')
          .eq('id', userId)
          .maybeSingle(),
        sb
          .from('workout_programs')
          .select('id, is_public, clone_count, generator_settings, ai_critique')
          .eq('author_id', userId),
        sb
          .from('bookmarks')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId),
        sb
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', userId),
        this.dbTableAvailable !== false
          ? sb.from('user_achievements').select('*').eq('user_id', userId)
          : Promise.resolve({ data: null, error: null }),
      ]);

      const prof = profileRes.data as any;
      const progs = (programsRes.data as any[]) || [];
      const publicProgramCount = progs.filter((p) => p.is_public).length;
      const totalClones = progs.reduce((sum, p) => sum + (Number(p.clone_count) || 0), 0);
      const hasAiProgramOrCritique = progs.some((p) => Boolean(p.ai_critique) || Boolean(p.generator_settings));
      const eqList = Array.isArray(prof?.equipment)
        ? (prof.equipment as string[]).filter((e) => e && e !== 'bodyweight')
        : [];

      this.creatorContext.set({
        publicProgramCount,
        totalClones,
        bookmarksCount: bookmarksRes.count || 0,
        followersCount: followersRes.count || 0,
        equipmentCount: eqList.length,
        hasAiProgramOrCritique,
        subscriptionTier: prof?.subscription_tier || null,
        accountCreatedAt: prof?.created_at || null,
      });

      if (dbAchRes && !dbAchRes.error && Array.isArray(dbAchRes.data)) {
        this.dbTableAvailable = true;
        const rows = dbAchRes.data as DbUserAchievement[];
        const dbPinned = rows.filter((r) => r.is_pinned).map((r) => r.badge_id);
        if (dbPinned.length > 0) {
          this.pinnedIds.set(dbPinned.slice(0, MAX_PINNED_BADGES));
          this.hasCustomPins.set(true);
          this.savePinnedLocal(userId, this.pinnedIds());
        }
        const dates: Record<string, string> = {};
        for (const r of rows) {
          dates[r.badge_id] = r.unlocked_at;
        }
        this.unlockedAtMap.set(dates);
      } else if (dbAchRes?.error) {
        if (/relation .*user_achievements.* does not exist/i.test(dbAchRes.error.message || '') || dbAchRes.error.code === '42P01') {
          this.dbTableAvailable = false;
        }
      }

      this.loadedUserId = userId;
    } catch {
      this.loadedUserId = userId;
    } finally {
      this.loading.set(false);
    }
  }

  async togglePin(badgeId: string): Promise<void> {
    const target = this.badges().find((b) => b.definition.id === badgeId);
    if (!target || !target.unlocked) {
      await this.toastService.info('Unlock this badge first before pinning it to your profile.');
      return;
    }

    const userId = this.authService.user?.id || 'guest_user';
    const current = [...this.pinnedIds()];
    const idx = current.indexOf(badgeId);

    if (idx >= 0) {
      current.splice(idx, 1);
      await this.toastService.info(`Unpinned "${target.definition.name}" from your profile.`);
    } else {
      if (current.length >= MAX_PINNED_BADGES) {
        current.shift();
      }
      current.push(badgeId);
      await this.toastService.success(`Pinned "${target.definition.name}" to your profile!`);
    }

    this.hasCustomPins.set(true);
    this.pinnedIds.set(current);
    this.savePinnedLocal(userId, current);

    if (this.authService.user && this.dbTableAvailable !== false) {
      void this.syncPinnedFlagsToCloud(this.authService.user.id, this.badges(), new Set(current));
    }
  }

  /**
   * Load showcase badges for any athlete viewed on PublicProfilePage.
   * Uses `user_achievements` when available and augments with public Creator/Social/Founder badges.
   */
  async getPublicShowcaseBadges(
    userId: string,
    profileStats: DbProfileWithStats | null,
    publicPrograms: DbWorkoutProgramWithStats[]
  ): Promise<{ showcase: EvaluatedBadge[]; totalUnlocked: number }> {
    const currentUser = this.authService.user;
    if (currentUser && currentUser.id === userId) {
      await this.refreshContextStats();
      return {
        showcase: this.pinnedBadges(),
        totalUnlocked: this.unlockedCount(),
      };
    }

    let dbRows: DbUserAchievement[] = [];
    if (this.dbTableAvailable !== false) {
      try {
        const { data, error } = await this.supabaseService.supabase
          .from('user_achievements')
          .select('*')
          .eq('user_id', userId);
        if (!error && Array.isArray(data)) {
          this.dbTableAvailable = true;
          dbRows = data as DbUserAchievement[];
        } else if (error && (/relation .*user_achievements.* does not exist/i.test(error.message || '') || error.code === '42P01')) {
          this.dbTableAvailable = false;
        }
      } catch {}
    }

    const dbById = new Map(dbRows.map((r) => [r.badge_id, r]));
    const publicClones = publicPrograms.reduce((s, p) => s + (Number(p.clone_count) || 0), 0);
    const createdYear = profileStats?.created_at ? new Date(profileStats.created_at).getFullYear() : 2026;

    const publicDerived: Record<string, number> = {
      architect: Math.max(publicPrograms.length, profileStats?.programs_count || 0),
      'crowd-favorite': Math.max(publicClones, profileStats?.total_clone_count || 0),
      'tribe-leader': profileStats?.followers_count || 0,
      'pro-supporter': createdYear <= 2026 ? 1 : 0,
    };

    const merged: EvaluatedBadge[] = [];
    for (const def of ACHIEVEMENT_BADGES) {
      const dbRow = dbById.get(def.id);
      const derivedVal = publicDerived[def.id] ?? 0;
      const derivedEval = evaluateBadgeDefinition(def, derivedVal, false);

      if (dbRow) {
        const useDbTier =
          BADGE_TIER_ORDER[dbRow.tier] >= BADGE_TIER_ORDER[derivedEval.tier];
        if (useDbTier) {
          merged.push({
            definition: def,
            tier: dbRow.tier,
            unlocked: true,
            currentValue: Number(dbRow.progress_value || derivedVal),
            nextTarget: derivedEval.nextTarget,
            progressPct: 100,
            progressLabel: derivedEval.progressLabel,
            isPinned: dbRow.is_pinned,
            unlockedAt: dbRow.unlocked_at,
          });
        } else {
          merged.push({ ...derivedEval, isPinned: dbRow.is_pinned, unlockedAt: dbRow.unlocked_at });
        }
      } else if (derivedEval.unlocked) {
        merged.push(derivedEval);
      }
    }

    const pinned = merged.filter((b) => b.isPinned);
    const showcase = (
      pinned.length > 0
        ? pinned
        : [...merged].sort((a, b) => BADGE_TIER_ORDER[b.tier] - BADGE_TIER_ORDER[a.tier])
    ).slice(0, MAX_PINNED_BADGES);

    return { showcase, totalUnlocked: merged.length };
  }

  private async detectNewUnlocksAndSync(userId: string, evaluated: EvaluatedBadge[]): Promise<void> {
    const prevSeen = this.readSeenTiers(userId);
    const newlyUnlocked: Array<{ name: string; tier: BadgeTier }> = [];

    for (const badge of evaluated) {
      const prevTier = (prevSeen[badge.definition.id] as BadgeTier) || 'locked';
      if (BADGE_TIER_ORDER[badge.tier] > BADGE_TIER_ORDER[prevTier]) {
        newlyUnlocked.push({ name: badge.definition.name, tier: badge.tier });
      }
    }

    if (newlyUnlocked.length === 0) return;

    this.persistSeenTiers(userId, evaluated);

    const first = newlyUnlocked[0];
    const tierWord = first.tier.charAt(0).toUpperCase() + first.tier.slice(1);
    const extra = newlyUnlocked.length > 1 ? ` (+${newlyUnlocked.length - 1} more!)` : '';
    void this.toastService.success(`Badge Unlocked: ${first.name} (${tierWord})${extra}`);

    await this.syncAllUnlockedToCloud(userId, evaluated);
  }

  private async syncAllUnlockedToCloud(userId: string, evaluated: EvaluatedBadge[]): Promise<void> {
    if (this.dbTableAvailable === false) return;
    const pinnedSet = new Set(this.pinnedIds());
    const nowIso = new Date().toISOString();
    const rows = evaluated
      .filter((b) => b.unlocked && b.tier !== 'locked')
      .map((b) => ({
        user_id: userId,
        badge_id: b.definition.id,
        tier: b.tier,
        progress_value: b.currentValue,
        is_pinned: pinnedSet.has(b.definition.id),
        unlocked_at: b.unlockedAt || nowIso,
        updated_at: nowIso,
      }));

    if (rows.length === 0) return;

    try {
      const { error } = await this.supabaseService.supabase
        .from('user_achievements')
        .upsert(rows, { onConflict: 'user_id,badge_id' });
      if (error && (/relation .*user_achievements.* does not exist/i.test(error.message || '') || error.code === '42P01')) {
        this.dbTableAvailable = false;
      }
    } catch {}
  }

  private async syncPinnedFlagsToCloud(
    userId: string,
    evaluated: EvaluatedBadge[],
    pinnedSet: Set<string>
  ): Promise<void> {
    await this.syncAllUnlockedToCloud(
      userId,
      evaluated.map((b) => ({ ...b, isPinned: pinnedSet.has(b.definition.id) }))
    );
  }

  private loadLocalState(): void {
    const uid = this.authService.user?.id || 'guest_user';
    this.pinnedIds.set([]);
    this.hasCustomPins.set(false);
    try {
      const rawPinned = localStorage.getItem(`${PINNED_LS_PREFIX}${uid}`);
      if (rawPinned !== null) {
        const parsed = JSON.parse(rawPinned);
        if (Array.isArray(parsed)) {
          this.pinnedIds.set(parsed.slice(0, MAX_PINNED_BADGES));
          this.hasCustomPins.set(true);
        }
      }
    } catch {}
  }

  private savePinnedLocal(userId: string, ids: string[]): void {
    try {
      localStorage.setItem(`${PINNED_LS_PREFIX}${userId}`, JSON.stringify(ids));
    } catch {}
  }

  private readSeenTiers(userId: string): Record<string, string> {
    try {
      const raw = localStorage.getItem(`${SEEN_TIERS_LS_PREFIX}${userId}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private persistSeenTiers(userId: string, evaluated: EvaluatedBadge[]): void {
    try {
      const map: Record<string, string> = {};
      for (const b of evaluated) {
        map[b.definition.id] = b.tier;
      }
      localStorage.setItem(`${SEEN_TIERS_LS_PREFIX}${userId}`, JSON.stringify(map));
    } catch {}
  }

  private readAiUsedLocal(userId: string): boolean {
    try {
      return localStorage.getItem(`${AI_USED_LS_PREFIX}${userId}`) === '1';
    } catch {
      return false;
    }
  }
}

export function evaluateBadgeDefinition(
  def: BadgeDefinition,
  rawValue: number,
  isPinned: boolean,
  unlockedAt?: string
): EvaluatedBadge {
  const { bronze, silver, gold, mythic } = def.thresholds;
  let tier: BadgeTier = 'locked';
  let nextTarget = bronze;

  if (mythic !== undefined && rawValue >= mythic) {
    tier = 'mythic';
    nextTarget = mythic;
  } else if (gold !== undefined && rawValue >= gold) {
    tier = 'gold';
    nextTarget = mythic ?? gold;
  } else if (silver !== undefined && rawValue >= silver) {
    tier = 'silver';
    nextTarget = gold ?? silver;
  } else if (rawValue >= bronze) {
    tier = def.isMilestone ? 'gold' : 'bronze';
    nextTarget = def.isMilestone ? bronze : silver ?? bronze;
  } else {
    tier = 'locked';
    nextTarget = bronze;
  }

  const progressPct =
    nextTarget > 0 ? Math.min(100, Math.round((rawValue / nextTarget) * 100)) : 0;

  const mult = def.displayMultiplier ?? 1;
  const fmt = (val: number) =>
    mult === 1 ? `${val}` : `${Math.round(val * mult * 100) / 100}`;

  const suffix = def.unitSuffix ? ` ${def.unitSuffix}` : '';
  const progressLabel = def.isMilestone
    ? rawValue >= bronze
      ? 'Unlocked'
      : `${fmt(rawValue)} / ${fmt(bronze)}${suffix}`
    : `${fmt(rawValue)} / ${fmt(nextTarget)}${suffix}`;

  return {
    definition: def,
    tier,
    unlocked: tier !== 'locked',
    currentValue: rawValue,
    nextTarget,
    progressPct,
    progressLabel,
    isPinned,
    unlockedAt,
  };
}

export function computeWeeklyStreaks(logs: DbWorkoutLog[]): StreakSummary {
  const weeklyTarget = 2;
  if (!logs || logs.length === 0) {
    return {
      currentWeeklyStreak: 0,
      longestWeeklyStreak: 0,
      workoutsThisWeek: 0,
      weeklyTarget,
    };
  }

  // Group workouts by Monday-aligned local calendar key (YYYY-MM-DD) so DST shifts never break streaks
  const weekCounts = new Map<string, number>();
  for (const log of logs) {
    const dt = new Date(log.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const mondayKey = getMondayDateKey(dt);
    weekCounts.set(mondayKey, (weekCounts.get(mondayKey) ?? 0) + 1);
  }

  const currentMonday = getMondayLocalDate(new Date());
  const currentMondayKey = formatDateKey(currentMonday);
  const workoutsThisWeek = weekCounts.get(currentMondayKey) ?? 0;

  // Longest weekly streak across all recorded weeks
  const qualifyingWeekKeys = Array.from(weekCounts.entries())
    .filter(([, count]) => count >= weeklyTarget)
    .map(([key]) => key)
    .sort();

  let longest = 0;
  let run = 0;
  let prevKey: string | null = null;

  for (const weekKey of qualifyingWeekKeys) {
    if (prevKey !== null && isNextMondayKey(prevKey, weekKey)) {
      run++;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prevKey = weekKey;
  }

  // Current active streak (checks current week if target already met, else walks back from previous week)
  const cursorDate = new Date(currentMonday.getTime());
  if (workoutsThisWeek < weeklyTarget) {
    cursorDate.setDate(cursorDate.getDate() - 7);
  }
  let currentStreak = 0;

  while ((weekCounts.get(formatDateKey(cursorDate)) ?? 0) >= weeklyTarget) {
    currentStreak++;
    cursorDate.setDate(cursorDate.getDate() - 7);
  }

  return {
    currentWeeklyStreak: currentStreak,
    longestWeeklyStreak: Math.max(longest, currentStreak),
    workoutsThisWeek,
    weeklyTarget,
  };
}

function getMondayLocalDate(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayDateKey(date: Date): string {
  return formatDateKey(getMondayLocalDate(date));
}

function isNextMondayKey(prevKey: string, nextKey: string): boolean {
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const d = new Date(py, pm - 1, pd);
  d.setDate(d.getDate() + 7);
  return formatDateKey(d) === nextKey;
}

function mapMuscleToGroupBucket(muscle: string): string | null {
  const m = muscle.toLowerCase();
  if (m.includes('pectoral') || m.includes('chest')) return 'chest';
  if (
    m.includes('latissimus') ||
    m.includes('rhomboid') ||
    m.includes('trapez') ||
    m.includes('erector') ||
    m.includes('back') ||
    m.includes('teres')
  ) {
    return 'back';
  }
  if (m.includes('deltoid') || m.includes('shoulder')) return 'shoulders';
  if (
    m.includes('quad') ||
    m.includes('hamstring') ||
    m.includes('glute') ||
    m.includes('calf') ||
    m.includes('calves') ||
    m.includes('gastrocnemius') ||
    m.includes('soleus') ||
    m.includes('adductor') ||
    m.includes('abductor') ||
    m.includes('leg')
  ) {
    return 'legs';
  }
  if (m.includes('bicep') || m.includes('tricep') || m.includes('forearm') || m.includes('brachial')) {
    return 'arms';
  }
  if (m.includes('abdom') || m.includes('oblique') || m.includes('core') || m === 'abs') {
    return 'core';
  }
  return null;
}
