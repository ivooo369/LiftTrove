import { Injectable, signal, computed, inject, effect, untracked } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ProfileService } from './profile.service';
import { ToastService } from './toast.service';
import type { DbBodyweightLog } from '../models/interfaces';
export type { DbBodyweightLog } from '../models/interfaces';


const LOCAL_BW_PREFIX = 'lifttrove_bodyweight_logs_';
const CLOUD_UNAVAILABLE_KEY = 'lifttrove_bw_cloud_unavailable';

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
    effect(() => {
      const uid = this.authService.currentUserId();
      untracked(() => {
        this.logs.set([]);
        this.initFromLocalStorage();
        if (uid) {
          void this.loadLogs();
        }
      });
    });
  }

  private getStorageKey(): string {
    const uid = this.authService.user?.id || 'guest_user';
    return `${LOCAL_BW_PREFIX}${uid}`;
  }

  private initFromLocalStorage(): void {
    try {
      const raw = localStorage.getItem(this.getStorageKey());
      if (raw) {
        this.logs.set(JSON.parse(raw));
      }
    } catch {}
  }

  private isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    return (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      /not found|does not exist|schema cache/i.test(error.message || '')
    );
  }

  private isCloudTableMarkedUnavailable(): boolean {
    try {
      return localStorage.getItem(CLOUD_UNAVAILABLE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private setCloudTableUnavailable(unavailable: boolean): void {
    try {
      if (unavailable) {
        localStorage.setItem(CLOUD_UNAVAILABLE_KEY, '1');
      } else {
        localStorage.removeItem(CLOUD_UNAVAILABLE_KEY);
      }
    } catch {}
  }

  async loadLogs(forceCloudRetry = false): Promise<void> {
    const user = this.authService.user;
    if (!user) return;
    if (!forceCloudRetry && this.isCloudTableMarkedUnavailable()) return;

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('user_bodyweight_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('logged_at', { ascending: false })
        .limit(100);

      if (error) {
        if (this.isMissingTableError(error)) {
          this.setCloudTableUnavailable(true);
        }
        return;
      }

      this.setCloudTableUnavailable(false);
      if (data && this.authService.user?.id === user.id) {
        this.logs.set(data as DbBodyweightLog[]);
        localStorage.setItem(this.getStorageKey(), JSON.stringify(data));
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
    localStorage.setItem(this.getStorageKey(), JSON.stringify(updated));

    // Also update athlete's current profile weight
    if (user) {
      void this.profileService.updateProfile({ weight: newEntry.weight });
      // Sync log entry to Supabase table (gracefully skips if table not created yet)
      if (!this.isCloudTableMarkedUnavailable()) {
        try {
          const { error } = await this.supabase.from('user_bodyweight_logs').insert(newEntry);
          if (error) {
            if (this.isMissingTableError(error)) {
              this.setCloudTableUnavailable(true);
            } else {
              console.warn('Failed to sync bodyweight entry:', error.message);
            }
          }
        } catch {}
      }
    }

    void this.toastService.success(`Logged ${newEntry.weight} ${unit}!`);
  }

  async deleteLog(id: string): Promise<void> {
    const updated = this.logs().filter((l) => l.id !== id);
    this.logs.set(updated);
    localStorage.setItem(this.getStorageKey(), JSON.stringify(updated));

    const user = this.authService.user;
    if (user && !this.isCloudTableMarkedUnavailable()) {
      try {
        const { error } = await this.supabase.from('user_bodyweight_logs').delete().eq('id', id);
        if (error) {
          if (this.isMissingTableError(error)) {
            this.setCloudTableUnavailable(true);
          } else {
            console.warn('Failed to delete bodyweight entry in cloud:', error.message);
          }
        }
      } catch {}
    }
    void this.toastService.info('Weight entry deleted.');
  }
}
