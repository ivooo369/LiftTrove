import { ChangeDetectionStrategy, ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ModalController, NavController } from '@ionic/angular';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ProgramService, NewProgramData, normalizeProgramTextArray } from '../../services/program.service';
import { ToastService } from '../../services/toast.service';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutProgram,
} from '../../models/database.types';
import { ExercisePickerModalComponent } from '../../components/exercise-picker-modal/exercise-picker-modal.component';
import { ExerciseSwapModalComponent } from '../../components/exercise-swap-modal/exercise-swap-modal.component';
import { GeneratedProgram, GeneratedProgramDay, GeneratorSettings } from '../../services/program-generator/models/generator.types';
import { WarmupGeneratorService } from '../../services/program-generator/selection/warmup-generator.service';
import { ImportRoutineResult } from '../../services/routine-importer.service';
import { formatMuscleName } from '../../shared/muscle-map';
import {
  INJURY_PROFILE_OPTIONS,
  InjuryArea,
  InjuryProfileOption,
  normalizeInjuryExclusions,
} from '../../services/program-generator/selection/injury-rules';
import type { ManualDay } from '../../models/interfaces';
export type { ManualDay } from '../../models/interfaces';


const DEFAULT_DIFFICULTY = ['beginner', 'intermediate', 'advanced'] as const;

const DEFAULT_GOALS = [
  'strength',
  'hypertrophy',
  'fat-loss',
  'endurance',
  'flexibility',
  'power',
  'general-fitness',
] as const;

@Component({
  selector: 'app-manual-builder',
  templateUrl: './manual-builder.page.html',
  styleUrls: ['./manual-builder.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ManualBuilderPage implements OnInit, OnDestroy {
  form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(100)]],
    description: [''],
    difficulty: ['intermediate' as (typeof DEFAULT_DIFFICULTY)[number]],
    goal_category: [[] as string[]],
    is_public: [true],
    session_time_minutes: [60 as number | Record<string, number>],
    default_rest_seconds: [90],
    warm_up_sets: [false],
    supersets_enabled: [false],
    rpe_targets_enabled: [false],
    tempo_enabled: [false],
    exercise_type: ['all' as 'all' | 'compound' | 'isolation'],
    push_pull_balance: ['balanced' as 'balanced' | 'push' | 'pull'],
    focus_muscles: [[] as string[]],
    volume_targets: [{}] as unknown as Record<string, number>,
    excluded_movements: [[] as string[]],
    program_tags: [[] as string[]],
    schedule_days: [[] as string[]],
  });

  days: ManualDay[] = [];

  readonly difficulties = DEFAULT_DIFFICULTY;
  readonly goals = DEFAULT_GOALS;
  readonly exerciseTypes = ['all', 'compound', 'isolation'] as const;
  readonly pushPullOptions = ['balanced', 'push', 'pull'] as const;
  readonly scheduleDayOptions = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
  readonly muscleGroups = [
    'chest', 'back', 'shoulders', 'biceps', 'triceps',
    'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs', 'forearms'
  ] as const;
  readonly injuryOptions = INJURY_PROFILE_OPTIONS;

  loading = false;
  saving = false;
  isEditMode = false;
  programId: string | null = null;
  aiPolishing = false;
  importModalOpen = false;
  generatingWarmupDays = new Set<ManualDay>();

  private destroy$ = new Subject<void>();
  private loadedGeneratorSettings: GeneratorSettings | null = null;

  constructor(
    private fb: FormBuilder,
    private programService: ProgramService,
    private router: Router,
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private modalCtrl: ModalController,
    private toastService: ToastService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private aiService: AiService,
    private authService: AuthService,
    private warmupGenerator: WarmupGeneratorService
  ) {}

  ngOnInit() {
    this.form.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.cdr.markForCheck();
      });

    const id = this.route.snapshot.paramMap.get('id');
    const urlSegment = this.route.snapshot.url.toString();

    const navState = history.state as
      | { generatedProgram?: GeneratedProgram; formValue?: Record<string, any> }
      | undefined;

    if (navState?.generatedProgram) {
      this.isEditMode = false;
      const gen = navState.generatedProgram;
      const fv = navState.formValue;
      const gs = gen.generator_settings as Record<string, any> | undefined;
      this.loadedGeneratorSettings = (gen.generator_settings as GeneratorSettings) ?? null;

      const normalizedGoals = this.normalizeGoalCategoryList(
        fv?.['goal_category'] ?? gs?.['goal_category'],
        ['hypertrophy']
      );

      this.form.patchValue({
        title: gen.title || fv?.['title'] || '',
        description: gen.description || fv?.['description'] || '',
        difficulty: fv?.['difficulty'] || gs?.['difficulty'] || 'intermediate',
        goal_category: normalizedGoals,
        session_time_minutes: fv?.['session_time_minutes'] || gs?.['session_time_minutes'] || 60,
        default_rest_seconds: fv?.['default_rest_seconds'] || gs?.['default_rest_seconds'] || 90,
        supersets_enabled: !!(fv?.['supersets_enabled'] ?? gs?.['supersets']),
        rpe_targets_enabled: !!(fv?.['rpe_targets_enabled'] ?? gs?.['rpe_targets']),
        tempo_enabled: !!(fv?.['tempo_enabled'] ?? gs?.['tempo']),
        exercise_type: fv?.['exercise_type'] || gs?.['exercise_type'] || 'all',
        push_pull_balance: fv?.['push_pull_balance'] || gs?.['push_pull_balance'] || 'balanced',
        focus_muscles: fv?.['focus_muscles'] || gs?.['focus_muscles'] || [],
        volume_targets: fv?.['volume_targets'] || gs?.['volume_targets'] || {},
        excluded_movements: normalizeInjuryExclusions(fv?.['excluded_movements'] || gs?.['excluded_movements']),
        program_tags: fv?.['program_tags'] || gs?.['program_tags'] || [],
        schedule_days: fv?.['schedule_days'] || gs?.['schedule_days'] || [],
      });

      this.days = gen.days.map((day) => this.buildDayFromGenerated(day));
      if (this.days.length === 0) {
        this.addDay('Day 1');
      }
      this.cdr.markForCheck();
      return;
    }

    if (urlSegment === 'manually') {
      this.isEditMode = false;
      this.addDay('Day 1');
      this.cdr.markForCheck();
      return;
    }

    if (id) {
      this.isEditMode = true;
      this.programId = id;
      void this.loadProgram(id);
    }
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  async loadProgram(id: string) {
    this.loading = true;
    this.cdr.markForCheck();
    try {
      const program = await this.programService.getProgramById(id);
      this.loadedGeneratorSettings = (program.generator_settings as GeneratorSettings) ?? null;

      this.form.patchValue({
        title: program.title,
        description: program.description,
        difficulty: program.difficulty,
        goal_category: program.goal_category,
        is_public: program.is_public,
        session_time_minutes: (typeof program.generator_settings?.session_time_minutes === 'number' ? program.generator_settings.session_time_minutes : 60) || 60,
        default_rest_seconds: program.generator_settings?.default_rest_seconds || 90,
        supersets_enabled: program.generator_settings?.supersets || false,
        rpe_targets_enabled: program.generator_settings?.rpe_targets || false,
        tempo_enabled: program.generator_settings?.tempo || false,
        exercise_type: program.generator_settings?.exercise_type || 'all',
        push_pull_balance: program.generator_settings?.push_pull_balance || 'balanced',
        focus_muscles: program.generator_settings?.focus_muscles || [],
        volume_targets: (program.generator_settings?.volume_targets as unknown as Record<string, number>) ?? {},
        excluded_movements: normalizeInjuryExclusions(program.generator_settings?.excluded_movements),
        program_tags: (program as any).tags || [],
        schedule_days: (program as any).schedule_days || [],
      });

      this.days = program.days.map((day) => this.buildDayFromDb(day));
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to load program.'
      );
      this.navCtrl.back();
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  private buildDayFromDb(day: DbDayWithExercises): ManualDay {
    const exercises: DbExercise[] = [];
    const sets: Record<string, number> = {};
    const reps: Record<string, string> = {};
    const rest_seconds: Record<string, number> = {};
    const rpe: Record<string, string> = {};
    const tempo: Record<string, string> = {};
    const notes: Record<string, string> = {};
    const equipment: string[] = [];
    const is_superset: Record<string, boolean> = {};
    const superset_group: Record<string, number> = {};
    const is_warmup: Record<string, boolean> = {};

    for (const ex of day.exercises || []) {
      const dbEx = ex.exercise;
      if (dbEx) {
        exercises.push(dbEx);
        sets[dbEx.id] = ex.sets || 3;
        reps[dbEx.id] = ex.reps || '8-12';
        rest_seconds[dbEx.id] = ex.rest_seconds ?? 90;
        is_warmup[dbEx.id] = !!ex.is_warmup;
        if (dbEx.equipment) equipment.push(dbEx.equipment);

        if (ex.notes) {
          const rpeMatch = ex.notes.match(/RPE\s*([0-9.]+)/i);
          if (rpeMatch) rpe[dbEx.id] = rpeMatch[1];

          const tempoMatch = ex.notes.match(/Tempo\s*([0-9-]+)/i);
          if (tempoMatch) tempo[dbEx.id] = tempoMatch[1];

          const supersetMatch = ex.notes.match(/Superset Group\s*([0-9]+)/i);
          if (supersetMatch) {
            is_superset[dbEx.id] = true;
            superset_group[dbEx.id] = parseInt(supersetMatch[1], 10) || 1;
          }

          notes[dbEx.id] = ex.notes
            .split('|')
            .map((part) => part.trim())
            .filter(
              (part) =>
                part.length > 0 &&
                !/^RPE\s*[0-9.]+$/i.test(part) &&
                !/^Tempo\s*[0-9-]+$/i.test(part) &&
                !/^Superset Group\s*[0-9]+$/i.test(part)
            )
            .join(' | ');
        } else {
          notes[dbEx.id] = '';
        }
      }
    }

    return {
      id: day.id,
      day_name: day.day_name,
      day_notes: (day as any).day_notes || '',
      exercises,
      sets,
      reps,
      rest_seconds,
      rpe,
      tempo,
      notes,
      equipment: [...new Set(equipment)],
      is_superset,
      superset_group,
      is_warmup,
    };
  }

  private buildDayFromGenerated(day: GeneratedProgramDay): ManualDay {
    const exercises: DbExercise[] = [];
    const sets: Record<string, number> = {};
    const reps: Record<string, string> = {};
    const rest_seconds: Record<string, number> = {};
    const rpe: Record<string, string> = {};
    const tempo: Record<string, string> = {};
    const notes: Record<string, string> = {};
    const equipment: string[] = [];
    const is_superset: Record<string, boolean> = {};
    const superset_group: Record<string, number> = {};
    const is_warmup: Record<string, boolean> = {};

    for (const item of day.exercises || []) {
      const dbEx = item.exercise;
      if (dbEx) {
        exercises.push(dbEx);
        sets[dbEx.id] = Math.max(1, Math.round(item.sets || 3));
        reps[dbEx.id] = item.reps || '8-12';
        rest_seconds[dbEx.id] = Math.max(15, Math.round(item.rest_seconds || 90));
        notes[dbEx.id] = item.notes || '';
        is_warmup[dbEx.id] = !!item.is_warmup;
        if (dbEx.equipment) equipment.push(dbEx.equipment);
        rpe[dbEx.id] = item.rpe ? String(item.rpe) : '';
        tempo[dbEx.id] = item.tempo || '';
        is_superset[dbEx.id] = !!item.superset_group;
        superset_group[dbEx.id] = item.superset_group || 0;
      }
    }

    return {
      day_name: day.day_name,
      day_notes: '',
      exercises,
      sets,
      reps,
      rest_seconds,
      rpe,
      tempo,
      notes,
      equipment: [...new Set(equipment)],
      is_superset,
      superset_group,
      is_warmup,
    };
  }

  addDay(name?: string) {
    const dayName = name || `Day ${this.days.length + 1}`;
    this.days = [
      ...this.days,
      {
        day_name: dayName,
        day_notes: '',
        exercises: [],
        sets: {},
        reps: {},
        rest_seconds: {},
        rpe: {},
        tempo: {},
        notes: {},
        equipment: [],
        is_superset: {},
        superset_group: {},
        is_warmup: {},
      },
    ];
    this.cdr.markForCheck();
  }

  updateDay(dayIndex: number, newName: string | null | undefined) {
    if (dayIndex < 0 || dayIndex >= this.days.length) return;
    this.days = this.days.map((day, i) =>
      i === dayIndex ? { ...day, day_name: newName ?? day.day_name } : day
    );
    this.cdr.markForCheck();
  }

  removeDay(dayIndex: number) {
    this.days = this.days.filter((_, i) => i !== dayIndex);
    this.cdr.markForCheck();
  }

  moveDayUp(dayIndex: number) {
    if (dayIndex === 0) return;
    const updated = [...this.days];
    [updated[dayIndex - 1], updated[dayIndex]] = [updated[dayIndex], updated[dayIndex - 1]];
    this.days = updated;
    this.cdr.markForCheck();
  }

  moveDayDown(dayIndex: number) {
    if (dayIndex === this.days.length - 1) return;
    const updated = [...this.days];
    [updated[dayIndex], updated[dayIndex + 1]] = [updated[dayIndex + 1], updated[dayIndex]];
    this.days = updated;
    this.cdr.markForCheck();
  }

  openImportModal() {
    this.importModalOpen = true;
    this.cdr.markForCheck();
  }

  closeImportModal() {
    this.importModalOpen = false;
    this.cdr.markForCheck();
  }

  private normalizeGoalCategoryList(value: unknown, fallback: string[]): string[] {
    return normalizeProgramTextArray(value, fallback);
  }

  applyImportedRoutine(result: ImportRoutineResult) {
    const gen = result.generatedProgram;
    const gs = gen.generator_settings as Record<string, any> | undefined;

    const normalizedGoals = this.normalizeGoalCategoryList(
      gs?.['goal_category'],
      this.form.value.goal_category || ['hypertrophy']
    );

    this.form.patchValue({
      title: gen.title || this.form.value.title || '',
      description: gen.description || this.form.value.description || '',
      difficulty: gs?.['difficulty'] || this.form.value.difficulty || 'intermediate',
      goal_category: normalizedGoals,
      session_time_minutes: gs?.['session_time_minutes'] || 60,
      default_rest_seconds: gs?.['default_rest_seconds'] || 90,
    });

    this.days = gen.days.map((day) => this.buildDayFromGenerated(day));
    if (this.days.length === 0) {
      this.addDay('Day 1');
    }
    this.importModalOpen = false;
    this.cdr.markForCheck();
  }

  async openExercisePicker(dayIndex: number) {
    const usedIds = new Set<string>();
    for (const day of this.days) {
      for (const ex of day.exercises) {
        usedIds.add(ex.id);
      }
    }

    const modal = await this.modalCtrl.create({
      component: ExercisePickerModalComponent,
      componentProps: {
        excludeIds: Array.from(usedIds),
        excludedMovements: normalizeInjuryExclusions(this.form.value.excluded_movements as string[] | null),
      },
      cssClass: 'exercise-picker-modal',
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data?.selected) {
      const selected: DbExercise = data.selected;
      this.addExerciseToDay(dayIndex, selected);
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    }
  }

  private addExerciseToDay(dayIndex: number, exercise: DbExercise) {
    if (this.days[dayIndex].exercises.some((ex) => ex.id === exercise.id)) {
      return;
    }
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      return {
        ...day,
        exercises: [...day.exercises, exercise],
        sets: { ...day.sets, [exercise.id]: 3 },
        reps: { ...day.reps, [exercise.id]: '8-12' },
        rest_seconds: { ...day.rest_seconds, [exercise.id]: 90 },
        rpe: { ...day.rpe, [exercise.id]: '' },
        tempo: { ...day.tempo, [exercise.id]: '' },
        notes: { ...day.notes, [exercise.id]: '' },
        is_superset: { ...day.is_superset, [exercise.id]: false },
        superset_group: { ...day.superset_group, [exercise.id]: 0 },
        equipment: [...new Set([...day.equipment, ...(exercise.equipment ? [exercise.equipment] : [])])],
      };
    });
    this.cdr.markForCheck();
  }

  async openExerciseSwap(dayIndex: number, exIndex: number, currentEx: DbExercise) {
    const modal = await this.modalCtrl.create({
      component: ExerciseSwapModalComponent,
      componentProps: {
        currentExercise: currentEx,
        excludedMovements: normalizeInjuryExclusions(this.form.value.excluded_movements as string[] | null),
      },
      cssClass: 'exercise-swap-modal-sheet',
    });
    await modal.present();

    const { data } = await modal.onWillDismiss();
    if (data?.swappedExercise) {
      this.ngZone.run(() => {
        this.swapExerciseInDay(dayIndex, exIndex, currentEx, data.swappedExercise);
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      });
    }
  }

  private swapExerciseInDay(dayIndex: number, exIndex: number, oldEx: DbExercise, newEx: DbExercise) {
    if (oldEx.id === newEx.id) return;
    const targetDay = this.days[dayIndex];
    if (targetDay?.exercises.some((e, idx) => idx !== exIndex && e.id === newEx.id)) {
      void this.toastService.info(`${newEx.name_en} is already in this day.`);
      return;
    }

    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;

      const updatedExercises = [...day.exercises];
      updatedExercises[exIndex] = newEx;

      const sets = { ...day.sets, [newEx.id]: day.sets[oldEx.id] ?? 3 };
      const reps = { ...day.reps, [newEx.id]: day.reps[oldEx.id] ?? '8-12' };
      const rest_seconds = { ...day.rest_seconds, [newEx.id]: day.rest_seconds[oldEx.id] ?? 90 };
      const rpe = { ...day.rpe, [newEx.id]: day.rpe[oldEx.id] ?? '' };
      const tempo = { ...day.tempo, [newEx.id]: day.tempo[oldEx.id] ?? '' };
      const notes = { ...day.notes, [newEx.id]: day.notes[oldEx.id] ?? '' };
      const is_superset = { ...day.is_superset, [newEx.id]: day.is_superset[oldEx.id] ?? false };
      const superset_group = { ...day.superset_group, [newEx.id]: day.superset_group[oldEx.id] ?? 0 };
      const is_warmup = { ...day.is_warmup, [newEx.id]: day.is_warmup?.[oldEx.id] ?? false };

      const oldStillUsed = updatedExercises.some((e, idx) => idx !== exIndex && e.id === oldEx.id);
      if (!oldStillUsed) {
        delete sets[oldEx.id];
        delete reps[oldEx.id];
        delete rest_seconds[oldEx.id];
        delete rpe[oldEx.id];
        delete tempo[oldEx.id];
        delete notes[oldEx.id];
        delete is_superset[oldEx.id];
        delete superset_group[oldEx.id];
        delete is_warmup[oldEx.id];
      }

      const updatedEquipment = [
        ...new Set([...day.equipment, ...(newEx.equipment ? [newEx.equipment] : [])]),
      ];

      return {
        ...day,
        exercises: updatedExercises,
        sets,
        reps,
        rest_seconds,
        rpe,
        tempo,
        notes,
        is_superset,
        superset_group,
        is_warmup,
        equipment: updatedEquipment,
      };
    });

    this.cdr.markForCheck();
    this.cdr.detectChanges();
    void this.toastService.success(`Swapped to ${newEx.name_en}`);
  }

  capitalizeMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }

  removeExercise(dayIndex: number, exerciseId: string) {
    const day = this.days[dayIndex];
    const newSets = { ...day.sets };
    const newReps = { ...day.reps };
    const newRest = { ...day.rest_seconds };
    const newRpe = { ...day.rpe };
    const newTempo = { ...day.tempo };
    const newNotes = { ...day.notes };
    const newIsSuperset = { ...day.is_superset };
    const newSupersetGroup = { ...day.superset_group };
    delete newSets[exerciseId];
    delete newReps[exerciseId];
    delete newRest[exerciseId];
    delete newRpe[exerciseId];
    delete newTempo[exerciseId];
    delete newNotes[exerciseId];
    delete newIsSuperset[exerciseId];
    delete newSupersetGroup[exerciseId];

    this.days = this.days.map((d, i) => {
      if (i !== dayIndex) return d;
      return {
        ...d,
        exercises: d.exercises.filter((ex) => ex.id !== exerciseId),
        sets: newSets,
        reps: newReps,
        rest_seconds: newRest,
        rpe: newRpe,
        tempo: newTempo,
        notes: newNotes,
        is_superset: newIsSuperset,
        superset_group: newSupersetGroup,
      };
    });
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  moveExerciseUp(dayIndex: number, exIndex: number) {
    if (exIndex === 0) return;
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      const updated = [...day.exercises];
      [updated[exIndex - 1], updated[exIndex]] = [updated[exIndex], updated[exIndex - 1]];
      return { ...day, exercises: updated };
    });
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  moveExerciseDown(dayIndex: number, exIndex: number) {
    if (exIndex === this.days[dayIndex].exercises.length - 1) return;
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      const updated = [...day.exercises];
      [updated[exIndex], updated[exIndex + 1]] = [updated[exIndex + 1], updated[exIndex]];
      return { ...day, exercises: updated };
    });
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  calculateDayDuration(dayIndex: number): number {
    const day = this.days[dayIndex];
    if (!day || !day.exercises.length) return 0;

    let totalSeconds = 0;
    for (const ex of day.exercises) {
      const sets = day.sets[ex.id] || 3;
      const rest = day.rest_seconds[ex.id] ?? 90;
      const workSets = sets > 0 ? sets - 1 : 0;
      totalSeconds += sets * rest + workSets * 45;
    }

    return Math.ceil(totalSeconds / 60);
  }

  updateExerciseField(
    dayIndex: number,
    exerciseId: string,
    field: 'sets' | 'reps' | 'rest_seconds' | 'notes' | 'rpe' | 'tempo' | 'is_superset' | 'superset_group',
    value: number | string | boolean
  ) {
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      const updated = { ...day };
      switch (field) {
        case 'sets': {
          const n = typeof value === 'number' ? value : Number(value);
          updated.sets = {
            ...updated.sets,
            [exerciseId]: Number.isFinite(n) ? Math.max(1, Math.min(20, Math.round(n))) : 3,
          };
          break;
        }
        case 'reps':
          updated.reps = { ...updated.reps, [exerciseId]: value as string };
          break;
        case 'rest_seconds': {
          const n = typeof value === 'number' ? value : Number(value);
          updated.rest_seconds = {
            ...updated.rest_seconds,
            [exerciseId]: Number.isFinite(n) ? Math.max(0, Math.min(600, Math.round(n))) : 90,
          };
          break;
        }
        case 'notes':
          updated.notes = { ...updated.notes, [exerciseId]: value as string };
          break;
        case 'rpe':
          updated.rpe = { ...updated.rpe, [exerciseId]: value as string };
          break;
        case 'tempo':
          updated.tempo = { ...updated.tempo, [exerciseId]: value as string };
          break;
        case 'is_superset':
          updated.is_superset = { ...updated.is_superset, [exerciseId]: value as boolean };
          break;
        case 'superset_group': {
          const n = typeof value === 'number' ? value : Number(value);
          updated.superset_group = {
            ...updated.superset_group,
            [exerciseId]: Number.isFinite(n) ? Math.max(1, Math.min(10, Math.round(n))) : 1,
          };
          break;
        }
      }
      return updated;
    });
    this.cdr.markForCheck();
  }

  onNotesChange(event: Event, dayIndex: number, exerciseId: string) {
    const value = (event.target as HTMLTextAreaElement).value;
    this.updateExerciseField(dayIndex, exerciseId, 'notes', value);
  }

  onRpeChange(event: Event, dayIndex: number, exerciseId: string) {
    const value = (event.target as HTMLInputElement).value;
    this.updateExerciseField(dayIndex, exerciseId, 'rpe', value);
  }

  onTempoChange(event: Event, dayIndex: number, exerciseId: string) {
    const value = (event.target as HTMLInputElement).value;
    this.updateExerciseField(dayIndex, exerciseId, 'tempo', value);
  }

  onSupersetToggle(event: Event, dayIndex: number, exerciseId: string) {
    const value = (event.target as HTMLInputElement).checked;
    this.updateExerciseField(dayIndex, exerciseId, 'is_superset', value);
  }

  onSupersetGroupChange(event: Event, dayIndex: number, exerciseId: string) {
    const raw = (event.target as HTMLInputElement).valueAsNumber;
    const value = Number.isFinite(raw) ? Math.max(1, Math.min(10, Math.round(raw))) : 1;
    this.updateExerciseField(dayIndex, exerciseId, 'superset_group', value);
  }

  getExerciseField(
    dayIndex: number,
    exerciseId: string,
    field: 'sets' | 'reps' | 'rest_seconds' | 'notes' | 'rpe' | 'tempo' | 'is_superset' | 'superset_group'
  ): number | string | boolean {
    const day = this.days[dayIndex];
    if (!day) return '';
    const value = day[field][exerciseId];
    if (value !== undefined) return value;
    if (field === 'sets') return 3;
    if (field === 'reps') return '8-12';
    if (field === 'rest_seconds') return 90;
    if (field === 'rpe') return '';
    if (field === 'tempo') return '';
    if (field === 'is_superset') return false;
    if (field === 'superset_group') return 0;
    return '';
  }

  canSave(): boolean {
    const title = this.form.controls.title.value;
    return this.form.valid && !!title && title.trim().length > 0 && this.days.length > 0;
  }

  async polishWithAi() {
    if (this.aiPolishing) return;
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to polish your routine with AI.');
      return;
    }

    if (this.totalExercises === 0) {
      await this.toastService.info('Please add at least one exercise before requesting AI Polish.');
      return;
    }

    this.aiPolishing = true;
    this.cdr.markForCheck();

    try {
      // Collect unique equipment across all picked exercises
      const equipmentSet = new Set<string>();
      for (const d of this.days) {
        for (const e of d.exercises) {
          if (e.equipment) {
            equipmentSet.add(e.equipment);
          }
        }
      }

      const formVal = this.form.value;
      const payload = {
        days: this.days.map((d) => ({
          name: d.day_name,
          exercises: d.exercises.map((e) => ({
            name: e.name_en,
            sets: d.sets[e.id] || 3,
            targetMuscles: e.primary_muscles || [],
          })),
        })),
        equipment: Array.from(equipmentSet),
        sessionTimeMinutes: typeof formVal.session_time_minutes === 'number' ? formVal.session_time_minutes : 60,
        defaultRestSeconds: formVal.default_rest_seconds || 90,
        focusMuscles: formVal.focus_muscles || [],
        exerciseType: formVal.exercise_type || 'all',
        pushPullBalance: formVal.push_pull_balance || 'balanced',
        supersets: !!formVal.supersets_enabled,
        rpeTargets: !!formVal.rpe_targets_enabled,
        tempo: !!formVal.tempo_enabled,
        splitType: `${this.days.length}-Day Custom Split`,
      };

      const result = await this.aiService.polishMetadata(payload);
      if (result) {
        // Map returned goal tags to valid internal goal keys
        const validGoals: string[] = [];
        for (const tag of result.goalTags || []) {
          const lower = tag.toLowerCase().replace(/\s+/g, '-');
          const matched = this.goals.find((g) => g === lower || g.includes(lower) || lower.includes(g));
          if (matched && !validGoals.includes(matched) && validGoals.length < 3) {
            validGoals.push(matched);
          }
        }

        const validDiff = (['beginner', 'intermediate', 'advanced'] as const).includes(result.difficulty)
          ? result.difficulty
          : 'intermediate';

        this.form.patchValue({
          title: result.title || this.form.controls.title.value,
          description: result.description || this.form.controls.description.value,
          difficulty: validDiff,
          goal_category: validGoals.length > 0 ? validGoals : this.form.controls.goal_category.value,
        });

        await this.toastService.success('Program polished by AI Coach!');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to polish program.';
      await this.toastService.error(msg);
    } finally {
      this.aiPolishing = false;
      this.cdr.markForCheck();
    }
  }

  trackByDay(index: number, day: ManualDay): string {
    return day.id || `${day.day_name}_${index}`;
  }

  trackByExercise(_index: number, exercise: DbExercise): string {
    return exercise.id;
  }

  goalLabel(goal: string): string {
    const labels: Record<string, string> = {
      strength: 'Strength',
      hypertrophy: 'Hypertrophy',
      'fat-loss': 'Fat Loss',
      endurance: 'Endurance',
      flexibility: 'Flexibility',
      power: 'Power',
      'general-fitness': 'General Fitness',
    };
    return labels[goal] ?? goal;
  }

  goalDesc(goal: string): string {
    const descs: Record<string, string> = {
      strength: 'Heavy compound loads & maximal force',
      hypertrophy: 'Muscle growth & optimal training volume',
      'fat-loss': 'Metabolic conditioning & energy expenditure',
      endurance: 'Cardiovascular stamina & higher rep capacity',
      flexibility: 'Joint mobility, range of motion & recovery',
      power: 'Explosive rate of force & athletic speed',
      'general-fitness': 'Balanced functional health & overall wellness',
    };
    return descs[goal] ?? '';
  }

  goalIcon(goal: string): string {
    const icons: Record<string, string> = {
      strength: 'barbell-outline',
      hypertrophy: 'fitness-outline',
      'fat-loss': 'flame-outline',
      endurance: 'timer-outline',
      flexibility: 'body-outline',
      power: 'flash-outline',
      'general-fitness': 'pulse-outline',
    };
    return icons[goal] ?? 'fitness-outline';
  }

  isInjurySelected(id: InjuryArea): boolean {
    return normalizeInjuryExclusions(this.form.value.excluded_movements as string[] | null).includes(id);
  }

  get selectedInjuryOptions(): readonly InjuryProfileOption[] {
    const active = new Set(normalizeInjuryExclusions(this.form.value.excluded_movements as string[] | null));
    return this.injuryOptions.filter((opt) => active.has(opt.id));
  }

  calculateDayTotalSets(dayIndex: number): number {
    const day = this.days[dayIndex];
    if (!day || !day.exercises.length) return 0;
    return day.exercises.reduce((sum, ex) => sum + (day.sets[ex.id] || 3), 0);
  }

  get totalSets(): number {
    return this.days.reduce((sum, _, i) => sum + this.calculateDayTotalSets(i), 0);
  }

  difficultyLabel(diff: string | null | undefined): string {
    if (!diff) return '';
    return diff.charAt(0).toUpperCase() + diff.slice(1);
  }

  onGoalToggle(goal: string) {
    const current = this.form.get('goal_category')?.value as string[] | null;
    const arr = current ?? [];
    if (arr.includes(goal)) {
      this.form.patchValue({ goal_category: arr.filter((g) => g !== goal) });
    } else if (arr.length < 3) {
      this.form.patchValue({ goal_category: [...arr, goal] });
    }
    this.cdr.markForCheck();
  }

  isSelectedGoal(goal: string): boolean {
    return (this.form.get('goal_category')?.value as string[] | null ?? []).includes(goal);
  }

  get goalTags(): string[] {
    return this.form.get('goal_category')?.value as string[] | null ?? [];
  }

  get totalEstimatedMinutes(): number {
    return this.days.reduce((sum, _, i) => sum + this.calculateDayDuration(i), 0);
  }

  get totalExercises(): number {
    return this.days.reduce((sum, day) => sum + day.exercises.length, 0);
  }

  get focusMuscles(): string[] {
    return (this.form.value.focus_muscles as string[]) || [];
  }

  hasVolumeTargets(): boolean {
    const targets = (this.form.value.volume_targets as unknown as Record<string, number>) || {};
    return Object.values(targets).some(v => v > 0);
  }

  getVolumeTarget(muscle: string): number {
    const targets = (this.form.value.volume_targets as unknown as Record<string, number>) || {};
    return targets[muscle] || 0;
  }

  onProgramTagsChange(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    const tags = value.split(',').map(t => t.trim()).filter(t => t);
    this.form.patchValue({ program_tags: tags });
    this.cdr.markForCheck();
  }

  onScheduleDayToggle(day: string) {
    const current = this.form.value.schedule_days as string[] || [];
    const updated = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
    this.form.patchValue({ schedule_days: updated });
    this.cdr.markForCheck();
  }

  onFocusMuscleToggle(muscle: string) {
    const current = this.form.value.focus_muscles as string[] || [];
    const updated = current.includes(muscle) ? current.filter(m => m !== muscle) : [...current, muscle];
    this.form.patchValue({ focus_muscles: updated });
    this.cdr.markForCheck();
  }

  onVolumeTargetChange(muscle: string, value: number) {
    const safe = Number.isFinite(value) ? Math.max(0, Math.min(30, Math.round(value))) : 0;
    const current = (this.form.value.volume_targets as unknown as Record<string, number>) || {};
    this.form.patchValue({ volume_targets: { ...current, [muscle]: safe } });
    this.cdr.markForCheck();
  }

  onExcludedMovementToggle(id: InjuryArea) {
    const current = normalizeInjuryExclusions(this.form.value.excluded_movements as string[] | null);
    const updated = current.includes(id) ? current.filter((p) => p !== id) : [...current, id];
    this.form.patchValue({ excluded_movements: updated });
    this.cdr.markForCheck();
  }

  onDayNotesChange(event: Event, dayIndex: number) {
    const value = (event.target as HTMLTextAreaElement).value;
    this.days = this.days.map((d, i) => i === dayIndex ? { ...d, day_notes: value } : d);
    this.cdr.markForCheck();
  }

  async saveProgram() {
    if (this.saving) return;
    const title = this.form.controls.title.value;
    if (!title || !title.trim()) {
      void this.toastService.error('Please enter a program title.');
      return;
    }

    if (this.days.length === 0) {
      void this.toastService.error('Add at least one workout day.');
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const formValue = this.form.value;

      const programData: NewProgramData = {
        title: formValue.title?.trim() ?? '',
        description: formValue.description?.trim() ?? null,
        cover_color: '#6c5ce7',
        difficulty: formValue.difficulty ?? 'intermediate',
        goal_category: (formValue.goal_category as string[]) ?? [],
        is_public: !!formValue.is_public,
        generator_settings: {
          ...(this.loadedGeneratorSettings ?? {}),
          session_time_minutes: formValue.session_time_minutes ?? 60,
          default_rest_seconds: formValue.default_rest_seconds ?? 90,
          supersets: formValue.supersets_enabled ?? false,
          rpe_targets: formValue.rpe_targets_enabled ?? false,
          tempo: formValue.tempo_enabled ?? false,
          exercise_type: formValue.exercise_type ?? 'all',
          push_pull_balance: formValue.push_pull_balance ?? 'balanced',
          focus_muscles: formValue.focus_muscles ?? [],
          volume_targets: (formValue.volume_targets as unknown as Record<string, number>) ?? {},
          excluded_movements: normalizeInjuryExclusions(formValue.excluded_movements),
          program_tags: formValue.program_tags ?? [],
          schedule_days: formValue.schedule_days ?? [],
        },
        days: this.days.map((d) => ({ day_name: d.day_name, day_notes: d.day_notes })),
      };

      let program: DbWorkoutProgram;

      if (this.isEditMode && this.programId) {
        program = await this.programService.updateProgram(this.programId, programData);
        await this.syncAllWithDb(this.programId);
      } else {
        program = await this.programService.createProgram({ ...programData, days: [] });
        await this.syncAllWithDb(program.id);
      }

      await this.toastService.success(
        this.isEditMode ? 'Program updated!' : 'Program created!'
      );
      this.router.navigate(['/programs', program.id]);
    } catch (err) {
      console.error('[ManualBuilder] Save error:', err);
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to save program.');
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  private async syncAllWithDb(programId: string) {
    const existingDays = await this.fetchExistingDays(programId);

    for (let i = 0; i < this.days.length; i++) {
      const builderDay = this.days[i];
      let dayId = builderDay.id;

      if (!dayId) {
        const newDay = await this.programService.addDay(programId, builderDay.day_name, builderDay.day_notes);
        dayId = newDay.id;
        this.days = this.days.map((d, idx) => (idx === i ? { ...d, id: dayId } : d));
      } else {
        const existing = existingDays.find((d) => d.id === dayId);
        if (existing && (existing.day_name !== builderDay.day_name || (existing as any).day_notes !== builderDay.day_notes)) {
          await this.programService.updateDay(dayId, { day_name: builderDay.day_name, day_notes: builderDay.day_notes });
        }
      }

      if (dayId) {
        await this.syncExercisesForDay(dayId, builderDay);
      }
    }

    const currentDayIds = new Set(this.days.map((d) => d.id).filter(Boolean));
    for (const existing of existingDays) {
      if (!currentDayIds.has(existing.id)) {
        await this.programService.deleteDay(existing.id);
      }
    }

    const orderedDayIds = this.days.map((d) => d.id).filter(Boolean) as string[];
    if (orderedDayIds.length > 0) {
      await this.programService.reorderDays(programId, orderedDayIds);
    }
  }

  private async fetchExistingDays(
    programId: string
  ): Promise<{ id: string; day_name: string; day_order: number }[]> {
    const supabase = this.programService['supabaseService'].supabase;
    const { data, error } = await supabase
      .from('workout_days')
      .select('id, day_name, day_order')
      .eq('program_id', programId)
      .order('day_order', { ascending: true });

    if (error) throw error;
    return (data as { id: string; day_name: string; day_order: number }[]) ?? [];
  }

  private async syncExercisesForDay(dayId: string, builderDay: ManualDay) {
    const exerciseIds = builderDay.exercises.map((ex) => ex.id);

    const supabase = this.programService['supabaseService'].supabase;
    const { data: existing, error: fetchError } = await supabase
      .from('workout_exercises')
      .select('id, exercise_id, sort_order')
      .eq('day_id', dayId)
      .order('sort_order', { ascending: true });

    if (fetchError) throw fetchError;
    const existingArr =
      (existing as { id: string; exercise_id: string; sort_order: number }[]) ?? [];

    const newIdSet = new Set(exerciseIds.filter((id) => id && !id.startsWith('imported_')));
    for (const ex of existingArr) {
      if (!ex.exercise_id || !newIdSet.has(ex.exercise_id)) {
        await this.programService.removeExercise(ex.id);
      }
    }

    // Insert new exercises in a single batch
    const exercisesToInsert: {
      day_id: string;
      exercise_id: string | null;
      sets: number;
      reps: string;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
      is_warmup: boolean;
    }[] = [];

    for (let i = 0; i < exerciseIds.length; i++) {
      const exId = exerciseIds[i];
      const builderEx = builderDay.exercises[i];
      const isSynthetic = !exId || exId.startsWith('imported_');
      const exists = !isSynthetic ? existingArr.find((e) => e.exercise_id === exId) : undefined;
      if (!exists) {
        const notesParts = [];
        if (isSynthetic && builderEx?.name_en) notesParts.push(builderEx.name_en);
        if (builderDay.notes[exId]) notesParts.push(builderDay.notes[exId]);
        if (builderDay.rpe[exId]) notesParts.push(`RPE ${builderDay.rpe[exId]}`);
        if (builderDay.tempo[exId]) notesParts.push(`Tempo ${builderDay.tempo[exId]}`);
        if (builderDay.is_superset[exId]) notesParts.push(`Superset Group ${builderDay.superset_group[exId] || 1}`);

        exercisesToInsert.push({
          day_id: dayId,
          exercise_id: isSynthetic ? null : exId,
          sets: builderDay.sets[exId] || 3,
          reps: builderDay.reps[exId] || '8-12',
          rest_seconds: builderDay.rest_seconds[exId] ?? 90,
          notes: notesParts.join(' | ') || null,
          sort_order: i,
          is_warmup: !!builderDay.is_warmup?.[exId],
        });
      }
    }

    if (exercisesToInsert.length > 0) {
      await this.programService.insertWorkoutExercisesBatch(exercisesToInsert);
    }

    // Update existing exercises
    for (let i = 0; i < exerciseIds.length; i++) {
      const exId = exerciseIds[i];
      const existingEx = existingArr.find((e) => e.exercise_id === exId);
      if (existingEx) {
        const notesParts = [];
        if (builderDay.notes[exId]) notesParts.push(builderDay.notes[exId]);
        if (builderDay.rpe[exId]) notesParts.push(`RPE ${builderDay.rpe[exId]}`);
        if (builderDay.tempo[exId]) notesParts.push(`Tempo ${builderDay.tempo[exId]}`);
        if (builderDay.is_superset[exId]) notesParts.push(`Superset Group ${builderDay.superset_group[exId] || 1}`);

        await this.programService.updateExercise(existingEx.id, {
          sort_order: i,
          sets: builderDay.sets[exId] || 3,
          reps: builderDay.reps[exId] || '8-12',
          rest_seconds: builderDay.rest_seconds[exId] ?? 90,
          notes: notesParts.join(' | ') || null,
          is_warmup: !!builderDay.is_warmup?.[exId],
        });
      }
    }
  }

  hasWarmupForDay(day: ManualDay): boolean {
    return day.exercises.some((ex) => !!day.is_warmup?.[ex.id]);
  }

  isGeneratingWarmup(day: ManualDay): boolean {
    return this.generatingWarmupDays.has(day);
  }

  async generateWarmupForDay(dayIndex: number): Promise<void> {
    const day = this.days[dayIndex];
    if (!day || this.generatingWarmupDays.has(day)) return;

    const workingExercises = day.exercises.filter((ex) => !day.is_warmup?.[ex.id]);
    if (workingExercises.length === 0) {
      await this.toastService.info('Add at least one working exercise first to generate a targeted warm-up.');
      return;
    }

    this.generatingWarmupDays.add(day);
    this.cdr.markForCheck();

    try {
      const equipSet = new Set<string>(['bodyweight']);
      for (const ex of workingExercises) {
        if (ex.equipment) equipSet.add(ex.equipment);
      }

      const warmups = await this.warmupGenerator.generateWarmupForDay(workingExercises, {
        equipment: Array.from(equipSet),
        excludedMovements: normalizeInjuryExclusions(this.form.controls.excluded_movements.value),
      });

      if (warmups.length === 0) {
        await this.toastService.info('No suitable warm-up exercises matched your current equipment & injury filters.');
        return;
      }

      // Resolve current day snapshot in case days were edited/reordered while awaiting
      const liveDay = this.days.find((d) => d === day);
      if (!liveDay) return;
      const liveWorking = liveDay.exercises.filter((ex) => !liveDay.is_warmup?.[ex.id]);

      const nextSets = { ...liveDay.sets };
      const nextReps = { ...liveDay.reps };
      const nextRest = { ...liveDay.rest_seconds };
      const nextNotes = { ...liveDay.notes };
      const nextWarmup = { ...(liveDay.is_warmup ?? {}) };

      // Remove previous warm-up items cleanly before prepending the updated warm-up
      for (const ex of liveDay.exercises) {
        if (nextWarmup[ex.id]) {
          delete nextWarmup[ex.id];
        }
      }

      const warmupExercises: DbExercise[] = [];
      for (const w of warmups) {
        const id = w.exercise.id;
        warmupExercises.push(w.exercise);
        nextSets[id] = w.sets;
        nextReps[id] = w.reps;
        nextRest[id] = w.rest_seconds;
        nextNotes[id] = w.notes;
        nextWarmup[id] = true;
      }

      const updatedDay: ManualDay = {
        ...liveDay,
        exercises: [...warmupExercises, ...liveWorking],
        sets: nextSets,
        reps: nextReps,
        rest_seconds: nextRest,
        notes: nextNotes,
        is_warmup: nextWarmup,
      };
      this.days = this.days.map((d) => (d === day ? updatedDay : d));

      await this.toastService.success(`Added ${warmups.length} targeted warm-up exercises for ${liveDay.day_name}.`);
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to generate warm-up.');
    } finally {
      this.generatingWarmupDays.delete(day);
      this.cdr.markForCheck();
    }
  }

  removeWarmupForDay(dayIndex: number): void {
    const day = this.days[dayIndex];
    if (!day) return;

    const nextWarmup = { ...(day.is_warmup ?? {}) };
    const workingExercises = day.exercises.filter((ex) => {
      if (nextWarmup[ex.id]) {
        delete nextWarmup[ex.id];
        return false;
      }
      return true;
    });

    this.days = this.days.map((d, idx) =>
      idx === dayIndex ? { ...d, exercises: workingExercises, is_warmup: nextWarmup } : d
    );
    this.cdr.markForCheck();
  }

  navigateBack() {
    this.navCtrl.back();
  }
}
