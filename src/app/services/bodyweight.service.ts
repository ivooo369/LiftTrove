import { Injectable, signal, computed, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ProfileService } from './profile.service';
import { ToastService } from './toast.service';
import type { DbBodyweightLog } from '../models/interfaces';
export type { DbBodyweightLog } from '../models/interfaces';


const LOCAL_BW_KEY = 'lifttrove_bodyweight_logs';

@Injectable({
  providedIn: 'root',
})
export class BodyweightService {
  private supabase = inject(SupabaseService).supabase;
  private authService = inject(AuthService);
  private profileService = inject(ProfileService);
  private toastService = inject(ToastService);

  readonly logs = signal<DbBodyweightLog[]>([]);
  readonly loading = signal<boolean>(false);

  /** Active unit preferred by the athlete */
  readonly athleteUnit = computed<'kg' | 'lbs'>(() => {
    return (this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg') as 'kg' | 'lbs';
  });

  private normalizeWeight(weight: number, fromUnit: 'kg' | 'lbs', toUnit: 'kg' | 'lbs'): number {
    if (fromUnit === toUnit) return weight;
    if (fromUnit === 'lbs' && toUnit === 'kg') {
      return Math.round(weight * 0.45359237 * 10) / 10;
    }
    if (fromUnit === 'kg' && toUnit === 'lbs') {
      return Math.round((weight / 0.45359237) * 10) / 10;
    }
    return weight;
  }

  /** Most recent logged bodyweight normalized to active unit */
  readonly latestWeight = computed(() => {
    const list = this.logs();
    if (list.length === 0) return null;
    return this.normalizeWeight(list[0].weight, list[0].unit, this.athleteUnit());
  });

  /** First/oldest logged bodyweight normalized to active unit */
  readonly startingWeight = computed(() => {
    const list = this.logs();
    if (list.length === 0) return null;
    const oldest = list[list.length - 1];
    return this.normalizeWeight(oldest.weight, oldest.unit, this.athleteUnit());
  });

  /** Net weight change since starting (positive = gained, negative = lost) */
  readonly netChange = computed(() => {
    const latest = this.latestWeight();
    const start = this.startingWeight();
    if (latest === null || start === null) return 0;
    return Math.round((latest - start) * 10) / 10;
  });

  /** Net weight change over the last 30 days */
  readonly thirtyDayChange = computed(() => {
    const list = this.logs();
    if (list.length < 2) return 0;
    const targetUnit = this.athleteUnit();
    const latestNorm = this.normalizeWeight(list[0].weight, list[0].unit, targetUnit);
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const pastEntry = list.find((e) => new Date(e.logged_at).getTime() <= thirtyDaysAgo) || list[list.length - 1];
    const pastNorm = this.normalizeWeight(pastEntry.weight, pastEntry.unit, targetUnit);
    return Math.round((latestNorm - pastNorm) * 10) / 10;
  });

  constructor() {
    this.initFromLocalStorage();
    void this.loadLogs();
  }

  private initFromLocalStorage(): void {
    try {
      const raw = localStorage.getItem(LOCAL_BW_KEY);
      if (raw) {
        this.logs.set(JSON.parse(raw));
      }
    } catch {}
  }

  async loadLogs(): Promise<void> {
    const user = this.authService.user;
    if (!user) return;

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('user_bodyweight_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('logged_at', { ascending: false })
        .limit(100);

      if (!error && data) {
        this.logs.set(data as DbBodyweightLog[]);
        localStorage.setItem(LOCAL_BW_KEY, JSON.stringify(data));
      }
    } catch {
      // Offline fallback: continue with local storage
    } finally {
      this.loading.set(false);
    }
  }

  async logWeight(weight: number, dateIso?: string, notes?: string): Promise<void> {
    if (weight <= 0 || isNaN(weight)) {
      void this.toastService.error('Please enter a valid weight.');
      return;
    }

    const user = this.authService.user;
    const unit = (user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg') as 'kg' | 'lbs';
    const nowIso = dateIso || new Date().toISOString();

    const newEntry: DbBodyweightLog = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `bw_${Date.now()}`,
      user_id: user?.id || 'guest',
      weight: Math.round(weight * 10) / 10,
      unit,
      logged_at: nowIso,
      notes: notes?.trim() || undefined,
    };

    const updated = [newEntry, ...this.logs()].sort(
      (a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime()
    );

    this.logs.set(updated);
    localStorage.setItem(LOCAL_BW_KEY, JSON.stringify(updated));

    // Also update athlete's current profile weight
    if (user) {
      void this.profileService.updateProfile({ weight: newEntry.weight });
      // Sync log entry to Supabase table (gracefully fails if table not created yet)
      try {
        await this.supabase.from('user_bodyweight_logs').insert(newEntry);
      } catch {}
    }

    void this.toastService.success(`Logged ${newEntry.weight} ${unit}!`);
  }

  async deleteLog(id: string): Promise<void> {
    const updated = this.logs().filter((l) => l.id !== id);
    this.logs.set(updated);
    localStorage.setItem(LOCAL_BW_KEY, JSON.stringify(updated));

    const user = this.authService.user;
    if (user) {
      try {
        await this.supabase.from('user_bodyweight_logs').delete().eq('id', id);
      } catch {}
    }
    void this.toastService.info('Weight entry deleted.');
  }
}
