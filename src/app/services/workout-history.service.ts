import { Injectable, signal, computed, effect, untracked } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { PdfExportService } from './pdf-export.service';
import {
  DbWorkoutLog,
  DbWorkoutLoggedExercise,
  DbWorkoutLoggedSet,
  DbUserExercisePr,
  DbExerciseProgressionPoint,
  DbWorkoutHistoryExport,
} from '../models/database.types';
import {
  ActiveWorkoutSummary,
  ActiveWorkoutExercise,
  ActiveWorkoutSet,
} from './workout-session.service';

const LOCAL_LOGS_PREFIX = 'lifttrove_workout_logs_';
const LOCAL_PRS_PREFIX = 'lifttrove_user_prs_';

@Injectable({
  providedIn: 'root',
})
export class WorkoutHistoryService {
  readonly workoutLogs = signal<DbWorkoutLog[]>([]);
  readonly prs = signal<DbUserExercisePr[]>([]);
  readonly loading = signal<boolean>(false);

  /** All exercises that have ever been logged, sorted alphabetically */
  readonly loggedExercisesList = computed(() => {
    const logs = this.workoutLogs();
    const map = new Map<string, string>(); // id -> name
    for (const log of logs) {
      if (Array.isArray(log.sets)) {
        for (const ex of log.sets) {
          if (ex.exercise_id && ex.exercise_name) {
            map.set(ex.exercise_id, ex.exercise_name);
          }
        }
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  /** Total lifetime stats computed across all workouts normalized to the athlete's preferred unit */
  readonly lifetimeStats = computed(() => {
    const logs = this.workoutLogs();
    const preferredUnit: 'kg' | 'lbs' =
      this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg';
    let totalVolume = 0;
    let totalSets = 0;
    let totalDuration = 0;

    for (const log of logs) {
      const logUnit: 'kg' | 'lbs' = log.unit === 'lbs' ? 'lbs' : 'kg';
      totalVolume += this.convertWeight(Number(log.total_volume || 0), logUnit, preferredUnit);
      totalSets += Number(log.completed_sets || 0);
      totalDuration += Number(log.duration_seconds || 0);
    }

    return {
      totalWorkouts: logs.length,
      totalVolume: Math.round(totalVolume),
      totalSets,
      totalDurationMinutes: Math.round(totalDuration / 60),
      totalPrs: this.prs().length,
    };
  });

  private convertWeight(val: number, fromUnit: 'kg' | 'lbs', toUnit: 'kg' | 'lbs'): number {
    if (!Number.isFinite(val) || fromUnit === toUnit) return val;
    return fromUnit === 'lbs' ? val * 0.45359237 : val / 0.45359237;
  }

  private round1(val: number): number {
    return Math.round(val * 10) / 10;
  }

  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
    private toastService: ToastService,
    private pdfExportService: PdfExportService
  ) {
    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        this.workoutLogs.set([]);
        this.prs.set([]);
        this.initFromLocalStorage();
        if (uid) {
          void this.loadHistory();
        }
      });
    });
  }

  /** Calculate Estimated 1-Rep Max using the Epley formula */
  calculateE1rm(weight: number, reps: number): number {
    if (weight <= 0 || reps <= 0) return 0;
    if (reps === 1) return weight;
    return Math.round(weight * (1 + reps / 30) * 10) / 10;
  }

  private getCacheKeys(): { logsKey: string; prsKey: string } {
    const uid = this.authService.user?.id || 'guest_user';
    return {
      logsKey: `${LOCAL_LOGS_PREFIX}${uid}`,
      prsKey: `${LOCAL_PRS_PREFIX}${uid}`,
    };
  }

  private persistCache(logs: DbWorkoutLog[], prs?: DbUserExercisePr[]): void {
    try {
      const { logsKey, prsKey } = this.getCacheKeys();
      localStorage.setItem(logsKey, JSON.stringify(logs));
      if (prs !== undefined) {
        localStorage.setItem(prsKey, JSON.stringify(prs));
      }
    } catch {
      // Non-fatal: localStorage quota exceeded
    }
  }

  /** Instant local storage retrieval */
  private initFromLocalStorage(): void {
    try {
      const { logsKey, prsKey } = this.getCacheKeys();
      const rawLogs = localStorage.getItem(logsKey);
      if (rawLogs) {
        this.workoutLogs.set(JSON.parse(rawLogs));
      }
      const rawPrs = localStorage.getItem(prsKey);
      if (rawPrs) {
        this.prs.set(JSON.parse(rawPrs));
      }
    } catch {
      // Local storage unreadable, continue
    }
  }

  /** Refresh workout logs & PRs from Supabase using incremental delta sync when cached */
  async loadHistory(forceFull = false): Promise<void> {
    const user = this.authService.user;
    if (!user) return;

    this.initFromLocalStorage();
    const existingLogs = this.workoutLogs();
    const existingPrs = this.prs();

    this.loading.set(true);
    try {
      if (!forceFull && existingLogs.length > 0) {
        const latestCompletedAt = existingLogs[0]?.completed_at;
        const { data: deltaLogs } = await this.supabaseService.supabase
          .from('workout_logs')
          .select('*')
          .eq('user_id', user.id)
          .gt('completed_at', latestCompletedAt)
          .order('completed_at', { ascending: false })
          .limit(200);

        const newRows = (deltaLogs as DbWorkoutLog[]) ?? [];
        if (newRows.length > 0) {
          const mergedMap = new Map<string, DbWorkoutLog>();
          for (const w of existingLogs) mergedMap.set(w.id, w);
          for (const w of newRows) mergedMap.set(w.id, w);
          const mergedLogs = Array.from(mergedMap.values())
            .sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime())
            .slice(0, 200);
          this.workoutLogs.set(mergedLogs);
          this.persistCache(mergedLogs);
        }

        if (newRows.length > 0 || existingPrs.length === 0) {
          const { data: prsData } = await this.supabaseService.supabase
            .from('user_exercise_prs')
            .select('*')
            .eq('user_id', user.id)
            .order('exercise_name', { ascending: true });
          if (prsData) {
            this.prs.set(prsData as DbUserExercisePr[]);
            this.persistCache(this.workoutLogs(), prsData as DbUserExercisePr[]);
          }
        }
        return;
      }

      const [logsRes, prsRes] = await Promise.all([
        this.supabaseService.supabase
          .from('workout_logs')
          .select('*')
          .eq('user_id', user.id)
          .order('completed_at', { ascending: false })
          .limit(200),
        this.supabaseService.supabase
          .from('user_exercise_prs')
          .select('*')
          .eq('user_id', user.id)
          .order('exercise_name', { ascending: true }),
      ]);

      if (logsRes.data) {
        this.workoutLogs.set(logsRes.data as DbWorkoutLog[]);
      }

      if (prsRes.data) {
        this.prs.set(prsRes.data as DbUserExercisePr[]);
      }

      this.persistCache(this.workoutLogs(), this.prs());
    } catch (err) {
      console.warn('Failed to load history from cloud:', err);
    } finally {
      this.loading.set(false);
    }
  }

  /** Save a completed workout session, detect new PRs, and sync to Supabase */
  async saveCompletedWorkout(
    summary: ActiveWorkoutSummary,
    activeExercises: ActiveWorkoutExercise[],
    notes?: string,
    rating?: number
  ): Promise<{ log: DbWorkoutLog; newPrs: DbUserExercisePr[] }> {
    const userId = this.authService.user?.id || 'guest_user';
    const nowIso = new Date().toISOString();

    // 1. Convert exercises & calculate e1rm per set
    const loggedExercises: DbWorkoutLoggedExercise[] = activeExercises.map((ae) => {
      const sets: DbWorkoutLoggedSet[] = (ae.sets || []).map((s: ActiveWorkoutSet) => ({
        set_number: s.setNumber,
        set_type: 'normal',
        weight: Number(s.weight || 0),
        reps: Number(s.reps || 0),
        rpe: undefined,
        e1rm: this.calculateE1rm(Number(s.weight || 0), Number(s.reps || 0)),
        completed: !!s.isCompleted,
      }));

      return {
        exercise_id: ae.exerciseId || ae.exercise?.id || 'ex',
        exercise_name: ae.exercise?.name_en || 'Exercise',
        primary_muscles: ae.exercise?.primary_muscles || [],
        sets,
      };
    });

    const newLog: DbWorkoutLog = {
      id: crypto.randomUUID ? crypto.randomUUID() : `log_${Date.now()}`,
      user_id: userId,
      program_id: null,
      program_title: summary.programTitle || 'Workout',
      day_name: summary.dayName || 'Routine',
      duration_seconds: summary.durationSeconds,
      total_volume: summary.totalVolume,
      completed_sets: summary.completedSets,
      total_sets: summary.totalSets,
      unit: summary.unit,
      notes: notes || null,
      rating: rating || null,
      sets: loggedExercises,
      started_at: new Date(Date.now() - summary.durationSeconds * 1000).toISOString(),
      completed_at: nowIso,
      created_at: nowIso,
    };

    // 2. Detect New Personal Records (PRs)
    const currentPrMap = new Map<string, DbUserExercisePr>();
    for (const pr of this.prs()) {
      currentPrMap.set(pr.exercise_id, { ...pr });
    }

    const newPrsDetected: DbUserExercisePr[] = [];

    for (const ex of loggedExercises) {
      for (const set of ex.sets) {
        if (!set.completed || set.weight <= 0 || set.reps <= 0) continue;

        let existingPr = currentPrMap.get(ex.exercise_id);
        let brokePr = false;

        if (!existingPr) {
          existingPr = {
            user_id: userId,
            exercise_id: ex.exercise_id,
            exercise_name: ex.exercise_name,
            best_weight: set.weight,
            best_weight_reps: set.reps,
            best_weight_date: nowIso,
            best_e1rm: set.e1rm,
            best_e1rm_weight: set.weight,
            best_e1rm_reps: set.reps,
            best_e1rm_date: nowIso,
            best_volume_set: set.weight * set.reps,
            unit: summary.unit,
            updated_at: nowIso,
          };
          currentPrMap.set(ex.exercise_id, existingPr);
          newPrsDetected.push(existingPr);
        } else {
          const prUnit: 'kg' | 'lbs' = existingPr.unit === 'lbs' ? 'lbs' : 'kg';
          const setWeightCmp = this.convertWeight(set.weight, summary.unit, prUnit);
          const setE1rmCmp = this.convertWeight(set.e1rm, summary.unit, prUnit);
          const setVolCmp = this.convertWeight(set.weight * set.reps, summary.unit, prUnit);

          const isWeightPr = setWeightCmp > existingPr.best_weight;
          const isE1rmPr = setE1rmCmp > existingPr.best_e1rm;
          const isVolPr = setVolCmp > existingPr.best_volume_set;

          if (isWeightPr || isE1rmPr || isVolPr) {
            // Keep all three metrics on a single consistent unit per PR row
            if (prUnit !== summary.unit) {
              existingPr.best_weight = this.round1(this.convertWeight(existingPr.best_weight, prUnit, summary.unit));
              existingPr.best_e1rm = this.round1(this.convertWeight(existingPr.best_e1rm, prUnit, summary.unit));
              existingPr.best_e1rm_weight = this.round1(
                this.convertWeight(existingPr.best_e1rm_weight, prUnit, summary.unit)
              );
              existingPr.best_volume_set = this.round1(
                this.convertWeight(existingPr.best_volume_set, prUnit, summary.unit)
              );
              existingPr.unit = summary.unit;
            }
            if (isWeightPr) {
              existingPr.best_weight = set.weight;
              existingPr.best_weight_reps = set.reps;
              existingPr.best_weight_date = nowIso;
            }
            if (isE1rmPr) {
              existingPr.best_e1rm = set.e1rm;
              existingPr.best_e1rm_weight = set.weight;
              existingPr.best_e1rm_reps = set.reps;
              existingPr.best_e1rm_date = nowIso;
            }
            if (isVolPr) {
              existingPr.best_volume_set = set.weight * set.reps;
            }
            existingPr.updated_at = nowIso;
            newPrsDetected.push({ ...existingPr });
          }
        }
      }
    }

    // 3. Update local state & storage immediately
    const updatedLogs = [newLog, ...this.workoutLogs()];
    const updatedPrs = Array.from(currentPrMap.values());

    this.workoutLogs.set(updatedLogs);
    this.prs.set(updatedPrs);

    this.persistCache(updatedLogs, updatedPrs);

    // 4. Background Sync to Supabase if logged in
    if (this.authService.user) {
      void this.syncWorkoutToCloud(newLog, newPrsDetected);
    }

    return { log: newLog, newPrs: newPrsDetected };
  }

  private async syncWorkoutToCloud(log: DbWorkoutLog, newPrs: DbUserExercisePr[]): Promise<void> {
    try {
      const { error: logErr } = await this.supabaseService.supabase.from('workout_logs').upsert(
        {
          id: log.id,
          user_id: log.user_id,
          program_id: log.program_id,
          program_title: log.program_title,
          day_name: log.day_name,
          duration_seconds: log.duration_seconds,
          total_volume: log.total_volume,
          completed_sets: log.completed_sets,
          total_sets: log.total_sets,
          unit: log.unit,
          notes: log.notes,
          rating: log.rating,
          sets: log.sets,
          started_at: log.started_at,
          completed_at: log.completed_at,
        },
        { onConflict: 'id' }
      );
      if (logErr) {
        console.warn('Workout log cloud sync error:', logErr.message);
      }

      if (newPrs.length > 0) {
        for (const pr of newPrs) {
          const { error: prErr } = await this.supabaseService.supabase
            .from('user_exercise_prs')
            .upsert(
              {
                user_id: pr.user_id,
                exercise_id: pr.exercise_id,
                exercise_name: pr.exercise_name,
                best_weight: pr.best_weight,
                best_weight_reps: pr.best_weight_reps,
                best_weight_date: pr.best_weight_date,
                best_e1rm: pr.best_e1rm,
                best_e1rm_weight: pr.best_e1rm_weight,
                best_e1rm_reps: pr.best_e1rm_reps,
                best_e1rm_date: pr.best_e1rm_date,
                best_volume_set: pr.best_volume_set,
                unit: pr.unit,
                updated_at: pr.updated_at,
              },
              { onConflict: 'user_id,exercise_id' }
            );
          if (prErr) {
            console.warn('PR cloud sync error:', prErr.message);
          }
        }
      }
    } catch (err) {
      console.warn('Background sync to Supabase failed (kept in local storage):', err);
    }
  }

  /** Delete a workout log locally and from Supabase */
  async deleteWorkout(logId: string): Promise<void> {
    const updated = this.workoutLogs().filter((l) => l.id !== logId);
    this.workoutLogs.set(updated);
    this.persistCache(updated);

    if (this.authService.user) {
      try {
        const { error } = await this.supabaseService.supabase
          .from('workout_logs')
          .delete()
          .eq('id', logId);
        if (error) {
          console.warn('Failed to delete log in cloud:', error.message);
        }
      } catch (err) {
        console.warn('Failed to delete log in cloud:', err);
      }
    }
  }

  /** Extract progression curve points for any exercise across all past workouts */
  getExerciseProgression(exerciseId: string): DbExerciseProgressionPoint[] {
    const logs = this.workoutLogs();
    const points: DbExerciseProgressionPoint[] = [];

    // Logs are in descending order, process chronologically (oldest to newest)
    const sorted = [...logs].reverse();

    for (const log of sorted) {
      if (!Array.isArray(log.sets)) continue;

      const ex = log.sets.find((e) => e.exercise_id === exerciseId);
      if (!ex || !ex.sets || ex.sets.length === 0) continue;

      const preferredUnit: 'kg' | 'lbs' =
        this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg';
      const logUnit: 'kg' | 'lbs' = log.unit === 'lbs' ? 'lbs' : 'kg';

      let maxWeight = 0;
      let repsAtMax = 0;
      let bestE1rm = 0;
      let totalVolume = 0;
      let completedSets = 0;

      for (const set of ex.sets) {
        if (!set.completed) continue;
        completedSets++;
        const w = this.convertWeight(set.weight, logUnit, preferredUnit);
        const vol = w * set.reps;
        totalVolume += vol;

        if (w > maxWeight) {
          maxWeight = w;
          repsAtMax = set.reps;
        }

        const rawE1rm = set.e1rm || this.calculateE1rm(set.weight, set.reps);
        const e1rm = this.convertWeight(rawE1rm, logUnit, preferredUnit);
        if (e1rm > bestE1rm) {
          bestE1rm = e1rm;
        }
      }

      if (completedSets > 0) {
        const d = new Date(log.completed_at);
        const formattedDate = d.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        });

        points.push({
          date: log.completed_at,
          formattedDate,
          workoutLogId: log.id,
          programTitle: log.program_title,
          maxWeight: this.round1(maxWeight),
          repsAtMax,
          bestE1rm: this.round1(bestE1rm),
          totalVolume: Math.round(totalVolume),
          completedSets,
        });
      }
    }

    return points;
  }

  /** Export all workout history and PRs as a JSON file */
  exportDataAsJson(): void {
    const stats = this.lifetimeStats();
    const exportData: DbWorkoutHistoryExport = {
      version: 1,
      exported_at: new Date().toISOString(),
      user_id: this.authService.user?.id || 'guest',
      summary: {
        total_workouts: stats.totalWorkouts,
        total_volume: stats.totalVolume,
        total_sets: stats.totalSets,
        total_prs: stats.totalPrs,
      },
      prs: this.prs(),
      workouts: this.workoutLogs(),
    };

    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `lifttrove_workout_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    void this.toastService.success('Workout backup exported successfully!');
  }

  /** Export workout logs as a clean spreadsheet CSV */
  exportDataAsCsv(): void {
    const logs = this.workoutLogs();
    if (logs.length === 0) {
      void this.toastService.info('No workout logs to export.');
      return;
    }

    const headers = [
      'Workout ID',
      'Date',
      'Program',
      'Routine Day',
      'Duration (min)',
      'Total Volume',
      'Unit',
      'Exercise Name',
      'Set Number',
      'Set Type',
      'Weight',
      'Reps',
      'Estimated 1RM',
      'RPE',
      'Completed',
    ];

    const rows: string[] = [headers.join(',')];

    for (const log of logs) {
      const dateStr = new Date(log.completed_at).toISOString().slice(0, 10);
      const durationMin = Math.round(log.duration_seconds / 60);

      if (Array.isArray(log.sets)) {
        for (const ex of log.sets) {
          for (const s of ex.sets) {
            rows.push(
              [
                `"${log.id}"`,
                `"${dateStr}"`,
                `"${(log.program_title || '').replace(/"/g, '""')}"`,
                `"${(log.day_name || '').replace(/"/g, '""')}"`,
                durationMin,
                log.total_volume,
                `"${log.unit}"`,
                `"${(ex.exercise_name || '').replace(/"/g, '""')}"`,
                s.set_number,
                `"${s.set_type}"`,
                s.weight,
                s.reps,
                s.e1rm,
                s.rpe || '',
                s.completed ? 'YES' : 'NO',
              ].join(',')
            );
          }
        }
      }
    }

    const csvString = rows.join('\r\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `lifttrove_workouts_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    void this.toastService.success('CSV spreadsheet exported successfully!');
  }

  /** Export workout history and PRs as a clean printable PDF report */
  async exportDataAsPdf(athleteName = 'Athlete'): Promise<void> {
    if (this.workoutLogs().length === 0 && this.prs().length === 0) {
      void this.toastService.info('No workout data to export yet.');
      return;
    }
    const unit = this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg';
    await this.pdfExportService.exportWorkoutHistoryReport(
      athleteName,
      this.lifetimeStats(),
      this.prs(),
      this.workoutLogs(),
      unit
    );
    void this.toastService.success('PDF Progress Report downloaded!');
  }

  /** Import and restore data from a JSON backup file */
  async importDataFromJson(file: File): Promise<boolean> {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DbWorkoutHistoryExport;

      if (!parsed || !Array.isArray(parsed.workouts)) {
        throw new Error('Invalid LiftTrove backup format.');
      }

      // Merge workouts by ID
      const existingMap = new Map<string, DbWorkoutLog>();
      for (const w of this.workoutLogs()) {
        existingMap.set(w.id, w);
      }
      for (const w of parsed.workouts) {
        existingMap.set(w.id, w);
      }

      const mergedLogs = Array.from(existingMap.values()).sort(
        (a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
      );

      // Merge PRs (converting across kg/lbs so heavier PRs win regardless of unit)
      const activeUser = this.authService.user;
      const prMap = new Map<string, DbUserExercisePr>();
      for (const p of this.prs()) {
        prMap.set(p.exercise_id, p);
      }
      const importedPrsToSync: DbUserExercisePr[] = [];
      if (Array.isArray(parsed.prs)) {
        for (const p of parsed.prs) {
          const current = prMap.get(p.exercise_id);
          const pUnit: 'kg' | 'lbs' = p.unit === 'lbs' ? 'lbs' : 'kg';
          const cUnit: 'kg' | 'lbs' = current?.unit === 'lbs' ? 'lbs' : 'kg';
          const normalizedImportedWeight = current
            ? this.convertWeight(p.best_weight, pUnit, cUnit)
            : p.best_weight;
          if (!current || normalizedImportedWeight > current.best_weight) {
            const normalizedPr: DbUserExercisePr = {
              ...p,
              user_id: activeUser?.id || p.user_id,
            };
            prMap.set(p.exercise_id, normalizedPr);
            importedPrsToSync.push(normalizedPr);
          }
        }
      }
      const mergedPrs = Array.from(prMap.values());

      this.workoutLogs.set(mergedLogs);
      this.prs.set(mergedPrs);

      this.persistCache(mergedLogs, mergedPrs);

      // Sync imported logs & winning PRs to Supabase if logged in
      if (activeUser) {
        const syncList = parsed.workouts;
        if (syncList.length > 0) {
          for (let i = 0; i < syncList.length; i++) {
            await this.syncWorkoutToCloud(
              { ...syncList[i], user_id: activeUser.id },
              i === syncList.length - 1 ? importedPrsToSync : []
            );
          }
        } else if (importedPrsToSync.length > 0) {
          for (const pr of importedPrsToSync) {
            await this.supabaseService.supabase
              .from('user_exercise_prs')
              .upsert(
                {
                  user_id: activeUser.id,
                  exercise_id: pr.exercise_id,
                  exercise_name: pr.exercise_name,
                  best_weight: pr.best_weight,
                  best_weight_reps: pr.best_weight_reps,
                  best_weight_date: pr.best_weight_date,
                  best_e1rm: pr.best_e1rm,
                  best_e1rm_weight: pr.best_e1rm_weight,
                  best_e1rm_reps: pr.best_e1rm_reps,
                  best_e1rm_date: pr.best_e1rm_date,
                  best_volume_set: pr.best_volume_set,
                  unit: pr.unit,
                  updated_at: pr.updated_at,
                },
                { onConflict: 'user_id,exercise_id' }
              );
          }
        }
      }

      void this.toastService.success(`Restored ${parsed.workouts.length} workouts from backup!`);
      return true;
    } catch (err) {
      void this.toastService.error(
        err instanceof Error ? err.message : 'Failed to import backup file.'
      );
      return false;
    }
  }
}
