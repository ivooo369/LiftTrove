import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ModalController, NavController } from '@ionic/angular';
import { ProgramService, NewProgramData } from '../../services/program.service';
import { ToastService } from '../../services/toast.service';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutProgram,
} from '../../models/database.types';
import { ExercisePickerModalComponent } from '../../components/exercise-picker-modal/exercise-picker-modal.component';

export interface ManualDay {
  id?: string;
  day_name: string;
  day_notes?: string;
  exercises: DbExercise[];
  sets: Record<string, number>;
  reps: Record<string, string>;
  rest_seconds: Record<string, number>;
  rpe: Record<string, string>;
  tempo: Record<string, string>;
  notes: Record<string, string>;
  equipment: string[];
  is_superset: Record<string, boolean>;
  superset_group: Record<string, number>;
}

const COVER_COLORS = [
  '#6c5ce7',
  '#00cec9',
  '#fdcb6e',
  '#e17055',
  '#a29bfe',
  '#00b893',
  '#fd79a8',
  '#0984e3',
];

const DEFAULT_DIFFICULTY = ['beginner', 'intermediate', 'expert'] as const;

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
export class ManualBuilderPage implements OnInit {
  form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(100)]],
    description: [''],
    cover_color: ['#6c5ce7'],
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

  readonly coverColors = COVER_COLORS;
  readonly difficulties = DEFAULT_DIFFICULTY;
  readonly goals = DEFAULT_GOALS;
  readonly exerciseTypes = ['all', 'compound', 'isolation'] as const;
  readonly pushPullOptions = ['balanced', 'push', 'pull'] as const;
  readonly scheduleDayOptions = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
  readonly muscleGroups = [
    'chest', 'back', 'shoulders', 'biceps', 'triceps',
    'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs', 'forearms'
  ] as const;
  readonly movementPatterns = [
    'horizontal-push', 'vertical-push', 'horizontal-pull', 'vertical-pull',
    'knee-dominant', 'hip-dominant', 'carry', 'core', 'rotation', 'anti-rotation'
  ] as const;

  loading = false;
  saving = false;
  isEditMode = false;
  programId: string | null = null;

  constructor(
    private fb: FormBuilder,
    private programService: ProgramService,
    private router: Router,
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private modalCtrl: ModalController,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    const urlSegment = this.route.snapshot.url.toString();

    if (urlSegment === 'manually') {
      this.isEditMode = false;
      void this.addDay('Day 1');
      return;
    }

    if (id) {
      this.isEditMode = true;
      this.programId = id;
      void this.loadProgram(id);
    }
  }

  async loadProgram(id: string) {
    this.loading = true;
    try {
      const program = await this.programService.getProgramById(id);

      this.form.patchValue({
        title: program.title,
        description: program.description,
        cover_color: program.cover_color,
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
        excluded_movements: program.generator_settings?.excluded_movements || [],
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

    for (const ex of day.exercises || []) {
      const dbEx = ex.exercise;
      if (dbEx) {
        exercises.push(dbEx);
        sets[dbEx.id] = ex.sets || 3;
        reps[dbEx.id] = ex.reps || '8-12';
        rest_seconds[dbEx.id] = ex.rest_seconds || 90;
        rpe[dbEx.id] = ex.notes?.includes('RPE') ? ex.notes.split('RPE')[1]?.trim() || '' : '';
        tempo[dbEx.id] = '';
        notes[dbEx.id] = ex.notes || '';
        equipment.push(...(dbEx.equipment_tags || []));
        is_superset[dbEx.id] = false;
        superset_group[dbEx.id] = 0;
      }
    }

    return {
      id: day.id,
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
      },
    ];
  }

  updateDay(dayIndex: number, newName: string | null | undefined) {
    if (dayIndex < 0 || dayIndex >= this.days.length) return;
    this.days = this.days.map((day, i) =>
      i === dayIndex ? { ...day, day_name: newName ?? day.day_name } : day
    );
  }

  removeDay(dayIndex: number) {
    this.days = this.days.filter((_, i) => i !== dayIndex);
  }

  moveDayUp(dayIndex: number) {
    if (dayIndex === 0) return;
    const updated = [...this.days];
    [updated[dayIndex - 1], updated[dayIndex]] = [updated[dayIndex], updated[dayIndex - 1]];
    this.days = updated;
  }

  moveDayDown(dayIndex: number) {
    if (dayIndex === this.days.length - 1) return;
    const updated = [...this.days];
    [updated[dayIndex], updated[dayIndex + 1]] = [updated[dayIndex + 1], updated[dayIndex]];
    this.days = updated;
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
      },
      cssClass: 'exercise-picker-modal',
    });

    modal.onDidDismiss().then((result) => {
      if (result?.data?.selected) {
        const selected: DbExercise = result.data.selected;
        void this.addExerciseToDay(dayIndex, selected);
      }
    });

    await modal.present();
  }

  private async addExerciseToDay(dayIndex: number, exercise: DbExercise) {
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
        equipment: [...new Set([...day.equipment, ...(exercise.equipment_tags || [])])],
      };
    });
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
  }

  moveExerciseUp(dayIndex: number, exIndex: number) {
    if (exIndex === 0) return;
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      const updated = [...day.exercises];
      [updated[exIndex - 1], updated[exIndex]] = [updated[exIndex], updated[exIndex - 1]];
      return { ...day, exercises: updated };
    });
  }

  moveExerciseDown(dayIndex: number, exIndex: number) {
    if (exIndex === this.days[dayIndex].exercises.length - 1) return;
    this.days = this.days.map((day, i) => {
      if (i !== dayIndex) return day;
      const updated = [...day.exercises];
      [updated[exIndex], updated[exIndex + 1]] = [updated[exIndex + 1], updated[exIndex]];
      return { ...day, exercises: updated };
    });
  }

  calculateDayDuration(dayIndex: number): number {
    const day = this.days[dayIndex];
    if (!day.exercises.length) return 0;

    let totalSeconds = 0;
    for (const ex of day.exercises) {
      const sets = day.sets[ex.id] || 3;
      const rest = day.rest_seconds[ex.id] || 90;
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
        case 'sets':
          updated.sets = { ...updated.sets, [exerciseId]: value as number };
          break;
        case 'reps':
          updated.reps = { ...updated.reps, [exerciseId]: value as string };
          break;
        case 'rest_seconds':
          updated.rest_seconds = { ...updated.rest_seconds, [exerciseId]: value as number };
          break;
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
        case 'superset_group':
          updated.superset_group = { ...updated.superset_group, [exerciseId]: value as number };
          break;
      }
      return updated;
    });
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
    const value = (event.target as HTMLInputElement).valueAsNumber;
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
    return this.form.valid && this.days.length > 0;
  }

  trackByDay(_index: number, day: ManualDay): string {
    return day.day_name + Date.now().toString();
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

  selectCoverColor(color: string) {
    this.form.patchValue({ cover_color: color });
  }

  onGoalToggle(goal: string) {
    const current = this.form.get('goal_category')?.value as string[] | null;
    const arr = current ?? [];
    if (arr.includes(goal)) {
      this.form.patchValue({ goal_category: arr.filter((g) => g !== goal) });
    } else if (arr.length < 3) {
      this.form.patchValue({ goal_category: [...arr, goal] });
    }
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
  }

  onScheduleDayToggle(day: string) {
    const current = this.form.value.schedule_days as string[] || [];
    const updated = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
    this.form.patchValue({ schedule_days: updated });
  }

  onFocusMuscleToggle(muscle: string) {
    const current = this.form.value.focus_muscles as string[] || [];
    const updated = current.includes(muscle) ? current.filter(m => m !== muscle) : [...current, muscle];
    this.form.patchValue({ focus_muscles: updated });
  }

  onVolumeTargetChange(muscle: string, value: number) {
    const current = (this.form.value.volume_targets as unknown as Record<string, number>) || {};
    this.form.patchValue({ volume_targets: { ...current, [muscle]: value } });
  }

  onExcludedMovementToggle(pattern: string) {
    const current = this.form.value.excluded_movements as string[] || [];
    const updated = current.includes(pattern) ? current.filter(p => p !== pattern) : [...current, pattern];
    this.form.patchValue({ excluded_movements: updated });
  }

  onDayNotesChange(event: Event, dayIndex: number) {
    const value = (event.target as HTMLTextAreaElement).value;
    this.days = this.days.map((d, i) => i === dayIndex ? { ...d, day_notes: value } : d);
  }

  async saveProgram() {
    if (this.form.invalid) {
      void this.toastService.error('Please fill in all required fields.');
      return;
    }

    if (this.days.length === 0) {
      void this.toastService.error('Add at least one workout day.');
      return;
    }

    this.saving = true;
    try {
      const formValue = this.form.value;

      const programData: NewProgramData = {
        title: formValue.title ?? '',
        description: formValue.description ?? null,
        cover_color: formValue.cover_color ?? '#6c5ce7',
        difficulty: formValue.difficulty ?? 'intermediate',
        goal_category: (formValue.goal_category as string[]) ?? [],
        is_public: !!formValue.is_public,
        generator_settings: {
          session_time_minutes: formValue.session_time_minutes ?? 60,
          default_rest_seconds: formValue.default_rest_seconds ?? 90,
          supersets: formValue.supersets_enabled ?? false,
          rpe_targets: formValue.rpe_targets_enabled ?? false,
          tempo: formValue.tempo_enabled ?? false,
          exercise_type: formValue.exercise_type ?? 'all',
          push_pull_balance: formValue.push_pull_balance ?? 'balanced',
          focus_muscles: formValue.focus_muscles ?? [],
          volume_targets: (formValue.volume_targets as unknown as Record<string, number>) ?? {},
          excluded_movements: formValue.excluded_movements ?? [],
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
        program = await this.programService.createProgram(programData);
        await this.syncAllWithDb(program.id);
      }

      await this.toastService.success(
        this.isEditMode ? 'Program updated!' : 'Program created!'
      );
      this.router.navigate(['/programs', program.id]);
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to save program.');
    } finally {
      this.saving = false;
    }
  }

  private async syncAllWithDb(programId: string) {
    const existingDays = await this.fetchExistingDays(programId);

    for (let i = 0; i < this.days.length; i++) {
      const builderDay = this.days[i];
      let dayId = builderDay.id;

      if (!dayId) {
        const newDay = await this.programService.addDay(programId, builderDay.day_name);
        dayId = newDay.id;
        this.days = this.days.map((d, idx) => (idx === i ? { ...d, id: dayId } : d));
      } else {
        const existing = existingDays.find((d) => d.id === dayId);
        if (existing && existing.day_name !== builderDay.day_name) {
          await this.programService.updateDay(dayId, { day_name: builderDay.day_name });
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

    const newIdSet = new Set(exerciseIds);
    for (const ex of existingArr) {
      if (!newIdSet.has(ex.exercise_id)) {
        await this.programService.removeExercise(ex.id);
      }
    }

    for (let i = 0; i < exerciseIds.length; i++) {
      const exId = exerciseIds[i];
      const exists = existingArr.find((e) => e.exercise_id === exId);
      if (!exists) {
        await this.programService.addExercise(dayId, exId);
        const { data: newlyAdded, error } = await supabase
          .from('workout_exercises')
          .select('id')
          .eq('day_id', dayId)
          .eq('exercise_id', exId)
          .single();
        if (!error && newlyAdded) {
          await this.programService.updateExercise(newlyAdded.id, { sort_order: i });
        }
      }
    }

    for (let i = 0; i < exerciseIds.length; i++) {
      const exId = exerciseIds[i];
      const existingEx = existingArr.find((e) => e.exercise_id === exId);
      if (existingEx && existingEx.sort_order !== i) {
        await this.programService.updateExercise(existingEx.id, { sort_order: i });
      }
    }

    for (let i = 0; i < exerciseIds.length; i++) {
      const exId = exerciseIds[i];
      const existingEx = existingArr.find((e) => e.exercise_id === exId);
      let exRecordId = existingEx?.id;

      if (!existingEx) {
        const { data: fresh, error } = await supabase
          .from('workout_exercises')
          .select('id')
          .eq('day_id', dayId)
          .eq('exercise_id', exId)
          .single();
        if (!error && fresh) {
          exRecordId = fresh.id;
        }
      }

      if (exRecordId) {
        const notesParts = [];
        if (builderDay.notes[exId]) notesParts.push(builderDay.notes[exId]);
        if (builderDay.rpe[exId]) notesParts.push(`RPE ${builderDay.rpe[exId]}`);
        if (builderDay.tempo[exId]) notesParts.push(`Tempo ${builderDay.tempo[exId]}`);
        if (builderDay.is_superset[exId]) notesParts.push(`Superset Group ${builderDay.superset_group[exId]}`);

        await this.programService.updateExercise(exRecordId, {
          sets: builderDay.sets[exId] || 3,
          reps: builderDay.reps[exId] || '8-12',
          rest_seconds: builderDay.rest_seconds[exId] || 90,
          notes: notesParts.join(' | ') || null,
        });
      }
    }
  }

  navigateBack() {
    this.navCtrl.back();
  }
}
