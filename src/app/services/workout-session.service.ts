import { Injectable, signal, computed } from '@angular/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { DbExercise, DbDayWithExercises, DbWorkoutProgram } from '../models/database.types';
import { AuthService } from './auth.service';

export interface ActiveWorkoutSet {
  setNumber: number;
  targetWeight?: number;
  targetReps?: string | number;
  weight: number;
  reps: number;
  isCompleted: boolean;
  completedAt?: string;
}

export interface ActiveWorkoutExercise {
  exerciseId: string;
  exercise: DbExercise;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  notes?: string;
  sets: ActiveWorkoutSet[];
}

export interface ActiveWorkoutSummary {
  programTitle: string;
  dayName: string;
  durationSeconds: number;
  formattedDuration: string;
  totalVolume: number;
  completedSets: number;
  totalSets: number;
  exerciseCount: number;
  unit: 'kg' | 'lbs';
}

const STORAGE_KEY = 'lifttrove_active_workout_session';

@Injectable({
  providedIn: 'root',
})
export class WorkoutSessionService {
  // Session reactive signals
  readonly isActive = signal<boolean>(false);
  readonly programTitle = signal<string>('');
  readonly programId = signal<string>('');
  readonly dayName = signal<string>('');
  readonly dayId = signal<string | null>(null);
  readonly unit = signal<'kg' | 'lbs'>('kg');
  readonly exercises = signal<ActiveWorkoutExercise[]>([]);
  readonly excludedMovements = signal<string[]>([]);
  readonly startTime = signal<number>(0);
  readonly elapsedSeconds = signal<number>(0);

  // Rest Timer signals
  readonly restTimerSeconds = signal<number | null>(null);
  readonly restTimerTotal = signal<number>(0);
  readonly isRestTimerRunning = signal<boolean>(false);
  readonly isMuted = signal<boolean>(false);

  // Interval references
  private elapsedIntervalId: any = null;
  private restIntervalId: any = null;
  private audioCtx?: AudioContext;

  // Computed metrics
  readonly completedSetCount = computed(() => {
    return this.exercises().reduce((sum, ex) => {
      return sum + ex.sets.filter((s) => s.isCompleted).length;
    }, 0);
  });

  readonly totalSetCount = computed(() => {
    return this.exercises().reduce((sum, ex) => sum + ex.sets.length, 0);
  });

  /**
   * Biomechanically accurate effective weight for volume/tonnage calculations.
   * If exercise is bodyweight, uses peer-reviewed kinesiology percentage of body mass (Suprak et al., Ebben et al.)
   * - Pull-up / Chin-up: 95% BW + added weight
   * - Dip: 90% BW + added weight
   * - Push-up: 64% BW + added weight
   * - Other bodyweight: 80% BW + added weight
   */
  getEffectiveWeight(ex: ActiveWorkoutExercise, enteredWeight: number): number {
    const rawWeight = Number(enteredWeight) || 0;
    const isBodyweight =
      ex.exercise?.equipments?.includes('bodyweight') ||
      ex.exercise?.category === 'calisthenics' ||
      /pull-?up|chin-?up|dip|push-?up/i.test(ex.exercise?.name || '');

    if (!isBodyweight) {
      return rawWeight;
    }

    const bw = Number(this.authService.user?.user_metadata?.['weight']) || 0;
    if (bw <= 0) {
      return rawWeight;
    }

    const name = (ex.exercise?.name || '').toLowerCase();
    let bwFactor = 0.80;
    if (name.includes('pull-up') || name.includes('chin-up') || name.includes('pullup') || name.includes('chinup')) {
      bwFactor = 0.95;
    } else if (name.includes('dip')) {
      bwFactor = 0.90;
    } else if (name.includes('push-up') || name.includes('pushup')) {
      bwFactor = 0.64;
    }

    return Math.round((bw * bwFactor + rawWeight) * 10) / 10;
  }

  readonly totalVolume = computed(() => {
    return this.exercises().reduce((sum, ex) => {
      return (
        sum +
        ex.sets
          .filter((s) => s.isCompleted)
          .reduce((sub, s) => sub + this.getEffectiveWeight(ex, s.weight) * (Number(s.reps) || 0), 0)
      );
    }, 0);
  });

  readonly formattedElapsedTime = computed(() => {
    const total = this.elapsedSeconds();
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  });

  constructor(private authService: AuthService) {
    this.restoreSession();
  }

  // --- Session Lifecycle ---

  startWorkout(
    program: DbWorkoutProgram,
    day: DbDayWithExercises,
    userUnit: 'kg' | 'lbs' = 'kg'
  ): void {
    this.clearTimers();

    const mappedExercises: ActiveWorkoutExercise[] = (day.exercises || []).map((exLink) => {
      const targetSets = exLink.sets > 0 ? exLink.sets : 3;
      const targetReps = exLink.reps || '8-12';
      const parsedReps = this.parseNumericReps(targetReps);

      const sets: ActiveWorkoutSet[] = [];
      for (let i = 1; i <= targetSets; i++) {
        sets.push({
          setNumber: i,
          targetReps,
          weight: 0,
          reps: parsedReps,
          isCompleted: false,
        });
      }

      return {
        exerciseId: exLink.exercise?.id || exLink.exercise_id || '',
        exercise: exLink.exercise || this.createPlaceholderExercise(exLink.exercise_id || ''),
        targetSets,
        targetReps,
        restSeconds: exLink.rest_seconds > 0 ? exLink.rest_seconds : 90,
        notes: exLink.notes || undefined,
        sets,
      };
    });

    this.programId.set(program.id);
    this.programTitle.set(program.title);
    this.dayId.set(day.id);
    this.dayName.set(day.day_name || 'Workout Day');
    this.unit.set(userUnit);
    this.exercises.set(mappedExercises);
    this.excludedMovements.set(program.generator_settings?.excluded_movements ?? []);
    this.startTime.set(Date.now());
    this.elapsedSeconds.set(0);
    this.isActive.set(true);

    this.startElapsedTimer();
    this.persistSession();
    void this.triggerHaptic('medium');
  }

  toggleSet(exerciseIndex: number, setIndex: number): void {
    const currentList = [...this.exercises()];
    if (!currentList[exerciseIndex] || !currentList[exerciseIndex].sets[setIndex]) return;

    const set = currentList[exerciseIndex].sets[setIndex];
    const willComplete = !set.isCompleted;
    set.isCompleted = willComplete;
    set.completedAt = willComplete ? new Date().toISOString() : undefined;

    this.exercises.set(currentList);
    this.persistSession();

    if (willComplete) {
      void this.triggerHaptic('success');
      this.playSuccessChime();

      // Automatically launch rest timer if configured
      const restTime = currentList[exerciseIndex].restSeconds || 90;
      this.startRestTimer(restTime);
    } else {
      void this.triggerHaptic('light');
    }
  }

  updateSetWeight(exerciseIndex: number, setIndex: number, weight: number): void {
    const currentList = [...this.exercises()];
    if (currentList[exerciseIndex]?.sets[setIndex]) {
      currentList[exerciseIndex].sets[setIndex].weight = Math.max(0, weight);
      this.exercises.set(currentList);
      this.persistSession();
    }
  }

  updateSetReps(exerciseIndex: number, setIndex: number, reps: number): void {
    const currentList = [...this.exercises()];
    if (currentList[exerciseIndex]?.sets[setIndex]) {
      currentList[exerciseIndex].sets[setIndex].reps = Math.max(0, reps);
      this.exercises.set(currentList);
      this.persistSession();
    }
  }

  addSet(exerciseIndex: number): void {
    const currentList = [...this.exercises()];
    const ex = currentList[exerciseIndex];
    if (!ex) return;

    const lastSet = ex.sets[ex.sets.length - 1];
    const newSetNumber = ex.sets.length + 1;

    ex.sets.push({
      setNumber: newSetNumber,
      targetReps: ex.targetReps,
      weight: lastSet ? lastSet.weight : 0,
      reps: lastSet ? lastSet.reps : this.parseNumericReps(ex.targetReps),
      isCompleted: false,
    });

    this.exercises.set(currentList);
    this.persistSession();
    void this.triggerHaptic('light');
  }

  removeSet(exerciseIndex: number, setIndex: number): void {
    const currentList = [...this.exercises()];
    const ex = currentList[exerciseIndex];
    if (!ex || ex.sets.length <= 1) return;

    ex.sets.splice(setIndex, 1);
    // Re-index remaining sets
    ex.sets.forEach((s, idx) => {
      s.setNumber = idx + 1;
    });

    this.exercises.set(currentList);
    this.persistSession();
    void this.triggerHaptic('light');
  }

  swapExercise(exerciseIndex: number, newExercise: DbExercise): void {
    const currentList = [...this.exercises()];
    const target = currentList[exerciseIndex];
    if (!target) return;

    currentList[exerciseIndex] = {
      ...target,
      exerciseId: newExercise.id,
      exercise: newExercise,
    };

    this.exercises.set(currentList);
    this.persistSession();
    void this.triggerHaptic('medium');
    this.playBeep(600, 100);
  }

  finishWorkout(): ActiveWorkoutSummary {
    const summary: ActiveWorkoutSummary = {
      programTitle: this.programTitle(),
      dayName: this.dayName(),
      durationSeconds: this.elapsedSeconds(),
      formattedDuration: this.formattedElapsedTime(),
      totalVolume: this.totalVolume(),
      completedSets: this.completedSetCount(),
      totalSets: this.totalSetCount(),
      exerciseCount: this.exercises().length,
      unit: this.unit(),
    };

    this.discardWorkout();
    void this.triggerHaptic('success');
    this.playSuccessChime();
    return summary;
  }

  discardWorkout(): void {
    this.clearTimers();
    this.isActive.set(false);
    this.programTitle.set('');
    this.programId.set('');
    this.dayName.set('');
    this.dayId.set(null);
    this.exercises.set([]);
    this.excludedMovements.set([]);
    this.startTime.set(0);
    this.elapsedSeconds.set(0);
    this.restTimerSeconds.set(null);
    this.isRestTimerRunning.set(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  // --- Rest Timer Control ---

  startRestTimer(seconds: number): void {
    if (this.restIntervalId) {
      clearInterval(this.restIntervalId);
      this.restIntervalId = null;
    }

    const duration = Math.max(5, seconds);
    this.restTimerTotal.set(duration);
    this.restTimerSeconds.set(duration);
    this.isRestTimerRunning.set(true);

    this.restIntervalId = setInterval(() => {
      const current = this.restTimerSeconds();
      if (current === null || current <= 1) {
        this.completeRestTimer();
      } else {
        const next = current - 1;
        this.restTimerSeconds.set(next);

        // Countdown audio cue on final 3 seconds
        if (next <= 3 && next > 0) {
          this.playBeep(587.33, 70); // D5 pitch
          void this.triggerHaptic('light');
        }
      }
    }, 1000);
  }

  addRestSeconds(delta: number): void {
    const current = this.restTimerSeconds();
    if (current === null) return;
    const updated = Math.max(0, current + delta);
    this.restTimerSeconds.set(updated);
    this.restTimerTotal.set(Math.max(this.restTimerTotal(), updated));
    void this.triggerHaptic('light');
  }

  skipRestTimer(): void {
    if (this.restIntervalId) {
      clearInterval(this.restIntervalId);
      this.restIntervalId = null;
    }
    this.restTimerSeconds.set(null);
    this.isRestTimerRunning.set(false);
    void this.triggerHaptic('light');
  }

  toggleMute(): boolean {
    const next = !this.isMuted();
    this.isMuted.set(next);
    return next;
  }

  private completeRestTimer(): void {
    if (this.restIntervalId) {
      clearInterval(this.restIntervalId);
      this.restIntervalId = null;
    }
    this.restTimerSeconds.set(0);
    this.isRestTimerRunning.set(false);

    // Audio & Haptic celebration for rest finish
    this.playTimerFinishedAlert();
    void this.triggerHaptic('success');

    setTimeout(() => {
      if (!this.isRestTimerRunning()) {
        this.restTimerSeconds.set(null);
      }
    }, 1500);
  }

  // --- Audio Synthesizer (Zero asset dependencies, 100% offline) ---

  private getAudioContext(): AudioContext | null {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!this.audioCtx && AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx || null;
    } catch {
      return null;
    }
  }

  playBeep(freq = 880, durationMs = 120, type: OscillatorType = 'sine'): void {
    if (this.isMuted()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch {}
  }

  playSuccessChime(): void {
    if (this.isMuted()) return;
    this.playBeep(523.25, 90); // C5
    setTimeout(() => this.playBeep(659.25, 90), 100); // E5
    setTimeout(() => this.playBeep(783.99, 160), 200); // G5
  }

  playTimerFinishedAlert(): void {
    if (this.isMuted()) return;
    this.playBeep(880, 100); // A5
    setTimeout(() => this.playBeep(880, 100), 140);
    setTimeout(() => this.playBeep(1174.66, 260), 280); // D6
  }

  // --- Haptics via Capacitor ---

  async triggerHaptic(
    type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' = 'medium'
  ): Promise<void> {
    try {
      if (type === 'light') {
        await Haptics.impact({ style: ImpactStyle.Light });
      } else if (type === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else if (type === 'heavy') {
        await Haptics.impact({ style: ImpactStyle.Heavy });
      } else if (type === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === 'warning') {
        await Haptics.notification({ type: NotificationType.Warning });
      }
    } catch {
      // Ignored if device lacks native vibration or browser blocks it
    }
  }

  // --- Internal Helpers ---

  private startElapsedTimer(): void {
    if (this.elapsedIntervalId) {
      clearInterval(this.elapsedIntervalId);
    }
    this.elapsedIntervalId = setInterval(() => {
      const now = Date.now();
      const start = this.startTime();
      const elapsed = Math.floor((now - start) / 1000);
      this.elapsedSeconds.set(elapsed);
    }, 1000);
  }

  private clearTimers(): void {
    if (this.elapsedIntervalId) {
      clearInterval(this.elapsedIntervalId);
      this.elapsedIntervalId = null;
    }
    if (this.restIntervalId) {
      clearInterval(this.restIntervalId);
      this.restIntervalId = null;
    }
  }

  private persistSession(): void {
    try {
      const payload = {
        programId: this.programId(),
        programTitle: this.programTitle(),
        dayId: this.dayId(),
        dayName: this.dayName(),
        unit: this.unit(),
        startTime: this.startTime(),
        elapsedSeconds: this.elapsedSeconds(),
        exercises: this.exercises(),
        excludedMovements: this.excludedMovements(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  private restoreSession(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.exercises && data.exercises.length > 0) {
        this.programId.set(data.programId || '');
        this.programTitle.set(data.programTitle || 'Workout');
        this.dayId.set(data.dayId || null);
        this.dayName.set(data.dayName || 'Workout Day');
        this.unit.set(data.unit || 'kg');
        this.exercises.set(data.exercises || []);
        this.excludedMovements.set(Array.isArray(data.excludedMovements) ? data.excludedMovements : []);

        const start = data.startTime || Date.now();
        this.startTime.set(start);
        this.elapsedSeconds.set(Math.floor((Date.now() - start) / 1000));
        this.isActive.set(true);
        this.startElapsedTimer();
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  private parseNumericReps(repsString: string): number {
    const match = repsString.match(/\d+/);
    return match ? parseInt(match[0], 10) : 10;
  }

  private createPlaceholderExercise(id: string): DbExercise {
    return {
      id,
      name: 'Exercise',
      gif_url: null,
      images: [],
      target_muscles: [],
      secondary_muscles: [],
      equipments: [],
      equipment_tags: [],
      instructions: [],
      level: null,
      mechanic: null,
      force: null,
      category: null,
      movement_category: null,
      popularity: 0,
    };
  }
}
