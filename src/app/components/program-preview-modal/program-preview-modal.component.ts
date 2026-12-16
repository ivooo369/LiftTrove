import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  ViewEncapsulation,
} from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';
import { IonicModule, ModalController } from '@ionic/angular';
import {
  GeneratedProgram,
  GeneratedProgramDay,
  GeneratedProgramExercise,
  GeneratedProgramMetrics,
  PhaseType,
  ProgressionWeek,
  ExerciseWeekDeltaBadge,
  ExerciseWeekPoint,
  describeExerciseWeekDelta,
  scaleRepsForProgressionWeek,
  scaleRestForProgressionWeek,
  scaleSetsForProgressionWeek,
  scaleWeightForProgressionWeek,
} from '../../services/program-generator/models/generator.types';
import { MultiWeekCalendarComponent, MultiWeekDayInput } from '../multi-week-calendar/multi-week-calendar.component';
import { equipmentIcon, formatEquipmentName, registerCustomEquipmentIcons } from '../../shared/equipment-icons';
import { formatMuscleName } from '../../shared/muscle-map';
import { ExerciseCardComponent } from '../exercise-card/exercise-card.component';
import { ExerciseDetailModalComponent } from '../exercise-detail-modal/exercise-detail-modal.component';
import { ExerciseSwapModalComponent } from '../exercise-swap-modal/exercise-swap-modal.component';
import { DbExercise, getExerciseImages } from '../../models/database.types';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { addIcons } from 'ionicons';
import { PdfExportService } from '../../services/pdf-export.service';
import { normalizeProgramTextArray } from '../../services/program.service';
import { ToastService } from '../../services/toast.service';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { MetricsCalculator } from '../../services/program-generator/metrics/metrics-calculator';
import {
  buildWeeklySlots,
  buildDetailedSchedule,
  cleanDayName,
  WeekDaySlot,
  DetailedScheduleItem,
} from '../../shared/schedule-planner.utils';
import type { VolumeStatusInfo } from '../../models/interfaces';
import type { VolumeStatusType } from '../../models/types';
export type { VolumeStatusInfo } from '../../models/interfaces';
export type { VolumeStatusType } from '../../models/types';


const MUSCLE_META: Record<string, { label: string; icon: string; color: string }> = {
  chest: { label: 'Chest', icon: 'heart-outline', color: '#ff6b6b' },
  back: { label: 'Back', icon: 'layers-outline', color: '#4dabf7' },
  lats: { label: 'Lats', icon: 'layers-outline', color: '#4dabf7' },
  shoulders: { label: 'Shoulders', icon: 'triangle-outline', color: '#ffa94d' },
  biceps: { label: 'Biceps', icon: 'barbell-outline', color: '#da77f2' },
  triceps: { label: 'Triceps', icon: 'flash-outline', color: '#845ef7' },
  quads: { label: 'Quads', icon: 'walk-outline', color: '#69db7c' },
  quadriceps: { label: 'Quads', icon: 'walk-outline', color: '#69db7c' },
  hamstrings: { label: 'Hamstrings', icon: 'swap-vertical-outline', color: '#38d9a9' },
  glutes: { label: 'Glutes', icon: 'ellipse-outline', color: '#ff8787' },
  calves: { label: 'Calves', icon: 'footsteps-outline', color: '#74c0fc' },
  abs: { label: 'Abs', icon: 'grid-outline', color: '#ffd43b' },
  core: { label: 'Core', icon: 'grid-outline', color: '#ffd43b' },
};

const EQUIPMENT_COLORS: Record<string, string> = {
  barbell: '#E5B13A',
  dumbbell: '#74b9ff',
  kettlebell: '#ff7675',
  cable: '#a29bfe',
  resistance_band: '#55efc4',
  loop_band: '#55efc4',
  bodyweight: '#81ecec',
  smith_machine: '#fdcb6e',
  pull_up_bar: '#00cec9',
  ez_bar: '#fab1a0',
  glute_ham_developer: '#fd79a8',
  medicine_ball: '#e17055',
  stability_ball: '#00b894',
  suspension_trainer: '#6c5ce7',
  rings: '#fdcb6e',
  battle_rope: '#e17055',
  flat_bench: '#ffeaa7',
  dip_station: '#81ecec',
  chest_press_machine: '#a29bfe',
};

const EQUIPMENT_COLOR_FALLBACKS = ['#74b9ff', '#fd79a8', '#55efc4', '#fdcb6e', '#a29bfe', '#00cec9', '#ff7675', '#81ecec'];

@Component({
  selector: 'app-program-preview-modal',
  templateUrl: './program-preview-modal.component.html',
  styleUrls: ['./program-preview-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [
    IonicModule,
    NgTemplateOutlet,
    ExerciseCardComponent,
    ExerciseDetailModalComponent,
    HoverAnimDirective,
    MultiWeekCalendarComponent,
  ],
})
export class ProgramPreviewModalComponent implements OnInit, OnChanges, OnDestroy {
  readonly getExerciseImages = getExerciseImages;
  @Input() program: GeneratedProgram | null = null;
  @Input() generating = false;
  @Input() saving = false;
  @Input() isOpen = false;

  @Output() onDismiss = new EventEmitter<void>();
  @Output() onConfirm = new EventEmitter<void>();
  @Output() onRegenerate = new EventEmitter<void>();
  @Output() onEditInBuilder = new EventEmitter<void>();
  @Output() programChange = new EventEmitter<GeneratedProgram>();

  expandedDays: Set<number> = new Set();
  uniqueEquipment: string[] = [];
  primaryMuscles: string[] = [];

  progressionExpanded = true;
  selectedPreviewWeek = 1;
  private cachedProgramRef: GeneratedProgram | null = null;
  private cachedWeekNum = 0;
  private cachedWeekMetrics: GeneratedProgramMetrics | null = null;
  private selfEmittedProgram: GeneratedProgram | null = null;
  private scrollTimer: ReturnType<typeof setTimeout> | null = null;

  exerciseDetailModalOpen = false;
  exerciseDetailId: string | null = null;

  readonly muscleKeys = [
    'chest', 'back', 'shoulders', 'biceps', 'triceps',
    'quads', 'hamstrings', 'glutes', 'calves', 'abs'
  ];

  aiPolishing = false;

  constructor(
    private pdfExportService: PdfExportService,
    private toastService: ToastService,
    private modalCtrl: ModalController,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private aiService: AiService,
    private authService: AuthService,
    private metricsCalculator: MetricsCalculator
  ) {
    registerCustomEquipmentIcons();
  }

  async polishWithAi() {
    if (!this.program) return;

    if (!this.authService.user) {
      await this.toastService.info('Please sign in to polish your routine with AI.');
      return;
    }

    const totalExercises = (this.program.days || []).reduce((acc, d) => acc + (d.exercises || []).length, 0);
    if (totalExercises === 0) {
      await this.toastService.info('No exercises found in this generated program.');
      return;
    }

    this.aiPolishing = true;
    this.cdr.markForCheck();

    try {
      const gs = this.program.generator_settings as any;
      const weeks = this.getProgressionWeeks();
      const durationWeeks = weeks.length > 1 ? weeks.length : (gs?.duration_weeks ?? 1);
      const payload = {
        days: this.program.days.map((d) => ({
          name: d.day_name,
          exercises: d.exercises
            .filter((e) => !e.is_warmup)
            .map((e) => ({
              name: e.exercise.name_en,
              sets: e.sets,
              targetMuscles: e.exercise.primary_muscles || [],
            })),
        })),
        equipment: gs?.equipment || this.uniqueEquipment || [],
        sessionTimeMinutes: gs?.session_time_minutes || 60,
        focusMuscles: gs?.focus_muscles || this.primaryMuscles || [],
        exerciseType: gs?.exercise_type || 'all',
        pushPullBalance: gs?.push_pull_balance || 'balanced',
        supersets: !!gs?.supersets,
        rpeTargets: !!gs?.rpe_targets,
        tempo: !!gs?.tempo,
        splitType: gs?.split_type || `${this.program.days.length}-Day Split`,
        ...(durationWeeks > 1
          ? {
              durationWeeks,
              periodizationModel: gs?.periodization_model ?? 'linear',
              progressionModel: gs?.progression_model ?? 'double_progression',
              deloadCadence: gs?.deload_cadence ?? 'every_4',
            }
          : {}),
      };

      const result = await this.aiService.polishMetadata(payload);
      if (result) {
        // Map returned goal tags to valid internal goal keys
        const validGoals: string[] = [];
        for (const tag of result.goalTags || []) {
          const lower = tag.toLowerCase().replace(/\s+/g, '-');
          if (!validGoals.includes(lower) && validGoals.length < 3) {
            validGoals.push(lower);
          }
        }

        const validDiff = (['beginner', 'intermediate', 'advanced'] as const).includes(result.difficulty)
          ? result.difficulty
          : 'intermediate';

        // Update generator_settings with polished difficulty and goals if present
        const currentSettings = this.program.generator_settings || {};
        const fallbackGoals = normalizeProgramTextArray((currentSettings as any).goal_category, ['hypertrophy']);
        const updatedSettings = {
          ...currentSettings,
          difficulty: validDiff,
          goal_category: validGoals.length > 0 ? validGoals : fallbackGoals,
        };

        const updatedProgram: GeneratedProgram = {
          ...this.program,
          title: result.title || this.program.title,
          description: result.description || this.program.description,
          generator_settings: updatedSettings as any,
        };

        this.selfEmittedProgram = updatedProgram;
        this.program = updatedProgram;
        this.programChange.emit(updatedProgram);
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

  async openExerciseSwap(event: Event, dayIndex: number, exIndex: number, currentEx: DbExercise) {
    event.stopPropagation();
    const modal = await this.modalCtrl.create({
      component: ExerciseSwapModalComponent,
      componentProps: {
        currentExercise: currentEx,
        excludedMovements: this.program?.generator_settings?.excluded_movements ?? [],
      },
      cssClass: 'exercise-swap-modal-sheet',
    });
    await modal.present();

    const { data } = await modal.onWillDismiss();
    if (data?.swappedExercise && this.program) {
      const swapped: DbExercise = data.swappedExercise;
      this.ngZone.run(() => {
        if (!this.program) return;

        // Update active block (if viewing Block 2+) or base days while preserving base prescription
        const blocks = this.program.mesocycle_blocks ?? this.program.generator_settings?.mesocycle_blocks;
        const activeWk = this.getActiveProgressionWeek();
        const activeBlock =
          activeWk && blocks
            ? blocks.find((b) => activeWk.week >= b.week_start && activeWk.week <= b.week_end)
            : undefined;
        const targetDays = activeBlock?.days ?? this.program.days;
        if (!targetDays[dayIndex]?.exercises[exIndex]) return;

        const updatedBlocks =
          activeBlock && blocks
            ? blocks.map((b) =>
                b.block === activeBlock.block
                  ? {
                      ...b,
                      days: b.days.map((bd, dIdx) =>
                        dIdx === dayIndex
                          ? {
                              ...bd,
                              exercises: bd.exercises.map((exItem, idx) =>
                                idx === exIndex ? { ...exItem, exercise: swapped } : exItem
                              ),
                            }
                          : bd
                      ),
                    }
                  : b
              )
            : blocks;

        const updatedDays =
          !activeBlock || activeBlock.block === 1
            ? this.program.days.map((day, dIdx) =>
                dIdx === dayIndex
                  ? {
                      ...day,
                      exercises: day.exercises.map((item, idx) =>
                        idx === exIndex ? { ...item, exercise: swapped } : item
                      ),
                    }
                  : day
              )
            : this.program.days;

        const recomputedMetrics =
          !this.hasProgressionPlan() && this.program.generator_settings
            ? this.metricsCalculator.compute(updatedDays, this.program.generator_settings)
            : this.program.metrics;

        const updatedProgram: GeneratedProgram = {
          ...this.program,
          days: updatedDays,
          metrics: recomputedMetrics,
          ...(updatedBlocks ? { mesocycle_blocks: updatedBlocks } : {}),
          ...(this.program.generator_settings && updatedBlocks
            ? { generator_settings: { ...this.program.generator_settings, mesocycle_blocks: updatedBlocks } }
            : {}),
        };

        this.selfEmittedProgram = updatedProgram;
        this.program = updatedProgram;

        this.syncDerived(false);
        this.programChange.emit(updatedProgram);
        this.cdr.markForCheck();
        this.cdr.detectChanges();
        void this.toastService.success(`Swapped to ${swapped.name_en}`);
      });
    }
  }

  async exportPdf() {
    if (!this.program) return;
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to export PDF routines.');
      return;
    }
    const allowed = await this.aiService.consumeExportSpark('export_pdf');
    if (!allowed) return;
    try {
      await this.pdfExportService.exportGeneratedProgram(this.program);
      void this.toastService.success('PDF exported successfully!');
    } catch (err) {
      void this.toastService.error(
        err instanceof Error ? err.message : 'Failed to export PDF.'
      );
    }
  }

  ngOnInit() {
    this.syncDerived();
    this.expandAllDays();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['program']) {
      const isSelfUpdate =
        Boolean(changes['program'].currentValue) &&
        changes['program'].currentValue === this.selfEmittedProgram;
      this.syncDerived(!isSelfUpdate);
      if (!isSelfUpdate) {
        this.expandAllDays();
      }
    }
  }

  ngOnDestroy() {
    if (this.scrollTimer) {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = null;
    }
  }

  private syncDerived(resetWeek = true) {
    this.uniqueEquipment = this.collectUniqueEquipment();
    this.primaryMuscles = this.collectPrimaryMuscles();
    if (resetWeek) {
      this.selectedPreviewWeek = 1;
    }
    this.cachedProgramRef = null;
    this.cachedWeekMetrics = null;
  }

  private expandAllDays() {
    this.expandedDays = new Set();
    if (this.program?.days) {
      this.program.days.forEach((_day: GeneratedProgramDay, i: number) => this.expandedDays.add(i));
    }
  }

  toggleDay(dayIndex: number) {
    if (this.expandedDays.has(dayIndex)) {
      this.expandedDays.delete(dayIndex);
    } else {
      this.expandedDays.add(dayIndex);
    }
  }

  isDayExpanded(dayIndex: number): boolean {
    return this.expandedDays.has(dayIndex);
  }

  getDayExerciseCount(day: GeneratedProgramDay): number {
    return day.exercises.length;
  }

  getActiveMetrics(): GeneratedProgramMetrics | null {
    if (!this.program) return null;
    if (!this.hasProgressionPlan() || !this.program.generator_settings) {
      return this.program.metrics;
    }
    if (
      this.cachedProgramRef === this.program &&
      this.cachedWeekNum === this.selectedPreviewWeek &&
      this.cachedWeekMetrics
    ) {
      return this.cachedWeekMetrics;
    }
    this.cachedWeekMetrics = this.metricsCalculator.compute(
      this.getActivePreviewDays(),
      this.program.generator_settings
    );
    this.cachedProgramRef = this.program;
    this.cachedWeekNum = this.selectedPreviewWeek;
    return this.cachedWeekMetrics;
  }

  getDayEstimatedTime(day: GeneratedProgramDay): number {
    const sessionTime = this.getActiveMetrics()?.session_times[day.day_name];
    if (!sessionTime) return 0;
    return typeof sessionTime === 'number' ? sessionTime : sessionTime.actual;
  }

  getAvgSessionTime(): number {
    const timesMap = this.getActiveMetrics()?.session_times;
    if (!timesMap) return 0;
    const times = Object.values(timesMap);
    if (times.length === 0) return 0;
    const sum = times.reduce((a, b) => {
      const val = typeof b === 'number' ? b : b.actual;
      return a + val;
    }, 0);
    return Math.round(sum / times.length);
  }

  getDaySets(day: GeneratedProgramDay): number {
    return day.exercises.reduce((sum, ex) => sum + ex.sets, 0);
  }

  getActivePreviewDays(): GeneratedProgramDay[] {
    if (!this.program?.days) return [];
    const weeks = this.getProgressionWeeks();
    if (weeks.length <= 1) return this.program.days;

    const weekData = weeks.find((w) => w.week === this.selectedPreviewWeek) ?? weeks[0];
    const blocks = this.program.mesocycle_blocks ?? this.program.generator_settings?.mesocycle_blocks;
    const periodization = this.program.generator_settings?.periodization_model;
    const progressionModel = this.program.generator_settings?.progression_model;
    const blockDays =
      blocks?.find((b) => weekData.week >= b.week_start && weekData.week <= b.week_end)?.days ?? this.program.days;

    return blockDays.map((day) => ({
      ...day,
      exercises: day.exercises.map((ex) => ({
        ...ex,
        sets: scaleSetsForProgressionWeek(ex.sets, weekData, ex.is_warmup),
        reps: scaleRepsForProgressionWeek(ex.reps, weekData, ex.is_warmup, periodization, progressionModel),
        rest_seconds: scaleRestForProgressionWeek(ex.rest_seconds, weekData, ex.is_warmup),
        weight_kg: scaleWeightForProgressionWeek(ex.weight_kg, weekData),
        rpe: !ex.is_warmup && weekData.target_rpe ? weekData.target_rpe : ex.rpe,
      })),
    }));
  }

  getWeekSlots(): WeekDaySlot<GeneratedProgramDay>[] {
    const days = this.getActivePreviewDays();
    if (days.length === 0) return [];
    const pref =
      (this.program?.generator_settings?.selected_days?.length
        ? this.program.generator_settings.selected_days
        : null) || (this.program as any)?.schedule_days;
    return buildWeeklySlots(days, (d) => d.day_name, pref);
  }

  getDetailedSchedule(): DetailedScheduleItem<GeneratedProgramDay>[] {
    const days = this.getActivePreviewDays();
    if (days.length === 0) return [];
    const pref =
      (this.program?.generator_settings?.selected_days?.length
        ? this.program.generator_settings.selected_days
        : null) || (this.program as any)?.schedule_days;
    return buildDetailedSchedule(days, (d) => d.day_name, pref);
  }

  getWeeklyWorkoutCount(): number {
    return this.getWeekSlots().filter((s) => s.isWorkout).length;
  }

  cleanDayName(name: string): string {
    return cleanDayName(name);
  }

  scrollToSlot(slot: WeekDaySlot<GeneratedProgramDay>): void {
    if (!slot.isWorkout || slot.workoutDayIndex === undefined) return;
    const el = document.getElementById(`preview-day-block-${slot.workoutDayIndex}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  trackByScheduleItem(index: number, item: DetailedScheduleItem<GeneratedProgramDay>): string {
    if (item.type === 'workout' && item.day) {
      return `workout-${item.workoutDayIndex}-${item.day.day_name}`;
    }
    return `rest-${item.weekdayShort}`;
  }

  private collectUniqueEquipment(): string[] {
    if (!this.program) return [];
    const equipment = new Set<string>();
    for (const day of this.program.days) {
      for (const ex of day.exercises) {
        if (ex.exercise.equipment) {
          equipment.add(ex.exercise.equipment);
        }
      }
    }
    return Array.from(equipment).slice(0, 8);
  }

  private collectPrimaryMuscles(): string[] {
    if (!this.program) return [];
    const muscles = new Set<string>();
    for (const day of this.program.days) {
      for (const ex of day.exercises) {
        for (const m of ex.exercise?.primary_muscles ?? []) {
          muscles.add(m);
        }
      }
    }
    return Array.from(muscles).slice(0, 10);
  }

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
  }

  equipmentColor(eq: string): string {
    if (EQUIPMENT_COLORS[eq]) return EQUIPMENT_COLORS[eq];
    let hash = 0;
    for (let i = 0; i < eq.length; i++) hash = (hash + eq.charCodeAt(i) * (i + 1)) % 997;
    return EQUIPMENT_COLOR_FALLBACKS[hash % EQUIPMENT_COLOR_FALLBACKS.length];
  }

  formatEquipment(eq: string): string {
    return formatEquipmentName(eq);
  }

  muscleMeta(muscle: string): { label: string; icon: string; color: string } {
    const key = muscle.toLowerCase();
    const meta = MUSCLE_META[key];
    const friendly = formatMuscleName(muscle);
    return {
      label: meta?.label || friendly,
      icon: meta?.icon || 'fitness-outline',
      color: meta?.color || '#00cec9',
    };
  }

  getMuscleStatus(muscle: string): VolumeStatusInfo {
    const data = this.getActiveMetrics()?.sets_per_muscle[muscle];
    if (!data || data.target <= 0) {
      return {
        status: 'optimal',
        text: 'N/A',
        ratioText: 'N/A',
        percentText: '0%',
        breakdown: '',
        label: 'Optimal',
        icon: 'checkmark-circle',
        color: '#2ed573',
        gradient: 'linear-gradient(90deg, #00cec9, #2ed573)',
        percentage: 0,
      };
    }

    const { target, actual, secondary_sets, subparts } = data;
    const total = Math.round((actual + secondary_sets) * 2) / 2;
    const percentage = Math.round((total / target) * 100);
    const breakdown = secondary_sets > 0
      ? (actual > 0 ? `${actual} direct + ${secondary_sets} secondary` : `${secondary_sets} secondary`)
      : '';

    const tiers = [
      { max: 69, status: 'low' as const, label: 'Below Target', icon: 'arrow-down-circle-outline', color: '#74b9ff', gradient: 'linear-gradient(90deg, #74b9ff, #0984e3)' },
      { max: 89, status: 'approaching' as const, label: 'Moderate', icon: 'checkmark-circle-outline', color: '#00cec9', gradient: 'linear-gradient(90deg, #74b9ff, #00cec9)' },
      { max: 125, status: 'optimal' as const, label: 'On Target', icon: 'checkmark-circle', color: '#2ed573', gradient: 'linear-gradient(90deg, #00cec9, #2ed573)' },
      { max: 160, status: 'high' as const, label: 'Above Target', icon: 'trending-up-outline', color: '#e5b13a', gradient: 'linear-gradient(90deg, #f1c40f, #e5b13a)' },
    ];
    const tier = tiers.find((t) => percentage <= t.max) ?? {
      status: 'excessive' as const,
      label: 'Over Target',
      icon: 'alert-circle',
      color: '#ff7675',
      gradient: 'linear-gradient(90deg, #ff7675, #d63031)',
    };

    return {
      status: tier.status,
      text: `${total}/${target} (${percentage}%)`,
      ratioText: `${total}/${target}`,
      percentText: `${percentage}%`,
      breakdown,
      label: tier.label,
      icon: tier.icon,
      color: tier.color,
      gradient: tier.gradient,
      percentage,
      subparts,
    };
  }

  getVolumePercentage(muscle: string): number {
    const data = this.getActiveMetrics()?.sets_per_muscle[muscle];
    if (!data || data.target <= 0) return 0;
    const total = data.actual + data.secondary_sets;
    return Math.min(100, Math.round((total / data.target) * 100));
  }

  getSecondarySets(muscle: string): number {
    return this.getActiveMetrics()?.sets_per_muscle[muscle]?.secondary_sets ?? 0;
  }

  formatMuscleName(muscle: string): string {
    return this.muscleMeta(muscle).label;
  }

  private titleCase(value: string): string {
    return value.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  toggleProgression() {
    this.progressionExpanded = !this.progressionExpanded;
  }

  dismiss() {
    this.onDismiss.emit();
  }

  confirm() {
    this.onConfirm.emit();
  }

  regenerate() {
    this.onRegenerate.emit();
  }

  editInBuilder() {
    this.onEditInBuilder.emit();
  }

  trackByDay(_index: number, day: GeneratedProgramDay): string {
    return day.day_name;
  }

  trackByExercise(index: number, exercise: GeneratedProgramExercise): string {
    return `${index}_${exercise.exercise.id}`;
  }

  openExercise(exercise: any) {
    if (!exercise?.id || String(exercise.id).startsWith('imported_')) {
      void this.toastService.info('Custom imported exercise - no catalog page available.');
      return;
    }
    this.exerciseDetailId = exercise.id;
    this.exerciseDetailModalOpen = true;
  }

  closeExerciseDetail() {
    this.exerciseDetailModalOpen = false;
    this.exerciseDetailId = null;
  }

  // ===== Progression Plan =====
  hasProgressionPlan(): boolean {
    return this.getProgressionWeeks().length > 1;
  }

  getProgressionWeeks(): ProgressionWeek[] {
    return this.program?.progression_plan ?? this.program?.generator_settings?.progression_plan ?? [];
  }

  selectPreviewWeek(week: number, event?: Event): void {
    event?.stopPropagation();
    this.selectedPreviewWeek = week;
  }

  onCalendarDayJump(ev: { week: number; dayIndex: number }): void {
    this.selectedPreviewWeek = ev.week;
    this.expandedDays.add(ev.dayIndex);
    if (this.scrollTimer) {
      clearTimeout(this.scrollTimer);
    }
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = null;
      const el = document.getElementById(`preview-day-block-${ev.dayIndex}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }

  getBaseDaysForCalendar(): MultiWeekDayInput[] {
    return (this.program?.days ?? []).map((day) => ({
      day_name: day.day_name,
      exercises: day.exercises.map((ex) => ({
        id: ex.exercise.id,
        name: ex.exercise.name_en,
        sets: ex.sets,
        reps: ex.reps,
        is_warmup: ex.is_warmup,
      })),
    }));
  }

  getExerciseDeltas(dayIndex: number, exIndex: number, ex: GeneratedProgramExercise): ExerciseWeekDeltaBadge[] {
    if (!this.hasProgressionPlan()) return [];
    const weeks = this.getProgressionWeeks();
    const wk = this.getActiveProgressionWeek();
    const w1 = weeks[0];
    if (!wk || !w1) return [];

    const gs = this.program?.generator_settings;
    const baseEx = this.program?.days?.[dayIndex]?.exercises?.[exIndex];
    const w1Sets = baseEx ? scaleSetsForProgressionWeek(baseEx.sets, w1, baseEx.is_warmup) : ex.sets;
    const w1Reps = baseEx
      ? scaleRepsForProgressionWeek(baseEx.reps, w1, baseEx.is_warmup, gs?.periodization_model, gs?.progression_model)
      : ex.reps;
    const w1Rest = baseEx ? scaleRestForProgressionWeek(baseEx.rest_seconds, w1, baseEx.is_warmup) : ex.rest_seconds;
    const isBlockSwap = Boolean(baseEx && wk.week > 1 && baseEx.exercise.id !== ex.exercise.id);

    return describeExerciseWeekDelta({
      baseSets: w1Sets,
      scaledSets: ex.sets,
      baseReps: w1Reps,
      scaledReps: ex.reps,
      baseRest: w1Rest,
      scaledRest: ex.rest_seconds,
      week: wk,
      isWarmup: ex.is_warmup,
      isBlockSwap,
    });
  }

  getExerciseWeekTrajectory(dayIndex: number, exIndex: number, ex: GeneratedProgramExercise): ExerciseWeekPoint[] {
    if (!this.hasProgressionPlan() || ex.is_warmup) return [];
    const weeks = this.getProgressionWeeks();
    const gs = this.program?.generator_settings;
    const blocks = this.program?.mesocycle_blocks ?? gs?.mesocycle_blocks;
    const baseEx = this.program?.days?.[dayIndex]?.exercises?.[exIndex] ?? ex;

    return weeks.map((wk) => {
      const bDay = blocks?.find((b) => wk.week >= b.week_start && wk.week <= b.week_end)?.days?.[dayIndex];
      const targetEx = bDay?.exercises?.[exIndex] ?? baseEx;
      const swapped = wk.week > 1 && targetEx.exercise.id !== baseEx.exercise.id;
      return {
        week: wk.week,
        phase: wk.phase,
        sets: scaleSetsForProgressionWeek(targetEx.sets, wk, targetEx.is_warmup),
        reps: scaleRepsForProgressionWeek(
          targetEx.reps,
          wk,
          targetEx.is_warmup,
          gs?.periodization_model,
          gs?.progression_model
        ),
        restSeconds: scaleRestForProgressionWeek(targetEx.rest_seconds, wk, targetEx.is_warmup),
        rpe: wk.target_rpe,
        swapped,
      };
    });
  }

  getActiveProgressionWeek(): ProgressionWeek | undefined {
    const weeks = this.getProgressionWeeks();
    return weeks.find((w) => w.week === this.selectedPreviewWeek) ?? weeks[0];
  }

  getPhaseColor(phase: PhaseType): string {
    const colors: Record<PhaseType, string> = {
      prep: '#74b9ff',
      build: '#00cec9',
      peak: '#fd79a8',
      deload: '#a29bfe',
    };
    return colors[phase] ?? '#74b9ff';
  }

  getPhaseLabel(phase: PhaseType): string {
    const labels: Record<PhaseType, string> = {
      prep: 'Prep',
      build: 'Build',
      peak: 'Peak',
      deload: 'Deload',
    };
    return labels[phase] ?? phase;
  }

  getPhaseVolumeModifier(phase: PhaseType, week?: ProgressionWeek): number {
    if (week?.volume_multiplier !== undefined) {
      return week.volume_multiplier;
    }
    const modifiers: Record<PhaseType, number> = {
      prep: 0.8,
      build: 1.0,
      peak: 1.15,
      deload: 0.6,
    };
    return modifiers[phase] ?? 1.0;
  }

  // ===== Weight & Warmup Helpers =====

  isDeloadWeek(week: any): boolean {
    return week.phase === 'deload';
  }

  weightAdjustmentEntries(adjustments: Record<string, number>): { key: string; value: number }[] {
    return Object.entries(adjustments || {}).map(([key, value]) => ({ key, value }));
  }

  hasWeightAdjustments(adjustments: Record<string, number>): boolean {
    return Object.keys(adjustments || {}).length > 0;
  }

  hasWarmupExercises(day: GeneratedProgramDay): boolean {
    return (day.exercises ?? []).some((ex) => !!ex.is_warmup);
  }

  getWarmupCount(day: GeneratedProgramDay): number {
    return (day.exercises ?? []).filter((ex) => !!ex.is_warmup).length;
  }

  getWorkingCount(day: GeneratedProgramDay): number {
    return (day.exercises ?? []).filter((ex) => !ex.is_warmup).length;
  }
}
