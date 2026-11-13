import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ViewEncapsulation,
} from '@angular/core';

import { IonicModule, ModalController } from '@ionic/angular';
import { GeneratedProgram, GeneratedProgramDay, GeneratedProgramExercise, GeneratedProgramMetrics, PhaseType } from '../../services/program-generator/models/generator.types';
import { equipmentIcon } from '../../shared/equipment-icons';
import { ExerciseCardComponent } from '../exercise-card/exercise-card.component';
import { ExerciseDetailModalComponent } from '../exercise-detail-modal/exercise-detail-modal.component';
import { ExerciseSwapModalComponent } from '../exercise-swap-modal/exercise-swap-modal.component';
import { DbExercise } from '../../models/database.types';
import { HoverAnimDirective } from '../hover-anim/hover-anim.directive';
import { addIcons } from 'ionicons';
import { PdfExportService } from '../../services/pdf-export.service';
import { ToastService } from '../../services/toast.service';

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
  bands: '#55efc4',
  bodyweight: '#81ecec',
  'smith-machine': '#fdcb6e',
  'pull-up-bar': '#00cec9',
  rope: '#fab1a0',
  'glute-ham-raise': '#fd79a8',
  'medicine-ball': '#e17055',
  'stability-ball': '#00b894',
  'suspension-trx': '#6c5ce7',
  rings: '#fdcb6e',
  'battle-ropes': '#e17055',
  'foam-roll': '#b2bec3',
  'flat-bench': '#ffeaa7',
  'incline-bench': '#ffeaa7',
  'decline-bench': '#ffeaa7',
  'preacher-bench': '#ffeaa7',
  'dip-station': '#81ecec',
  'leverage-machine': '#a29bfe',
};

const EQUIPMENT_COLOR_FALLBACKS = ['#74b9ff', '#fd79a8', '#55efc4', '#fdcb6e', '#a29bfe', '#00cec9', '#ff7675', '#81ecec'];

@Component({
  selector: 'app-program-preview-modal',
  templateUrl: './program-preview-modal.component.html',
  styleUrls: ['./program-preview-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [IonicModule, ExerciseCardComponent, ExerciseDetailModalComponent, HoverAnimDirective],
})
export class ProgramPreviewModalComponent implements OnInit, OnChanges {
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

  progressionExpanded = false;

  exerciseDetailModalOpen = false;
  exerciseDetailId: string | null = null;

  readonly muscleKeys = [
    'chest', 'back', 'shoulders', 'biceps', 'triceps',
    'quads', 'hamstrings', 'glutes', 'calves', 'abs'
  ];

  constructor(
    private pdfExportService: PdfExportService,
    private toastService: ToastService,
    private modalCtrl: ModalController,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
  ) {
    addIcons({ 'bench-outline': 'assets/icons/bench-outline.svg' });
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
    if (data?.swappedExercise && this.program?.days[dayIndex]?.exercises[exIndex]) {
      const swapped: DbExercise = data.swappedExercise;
      this.ngZone.run(() => {
        if (!this.program?.days[dayIndex]?.exercises[exIndex]) return;

        // Immutably clone exercises array with the swapped item
        const updatedExercises = this.program.days[dayIndex].exercises.map((item, idx) => {
          if (idx === exIndex) {
            return {
              ...item,
              exercise: swapped,
            };
          }
          return item;
        });

        // Immutably clone days array
        const updatedDays = this.program.days.map((day, dIdx) => {
          if (dIdx === dayIndex) {
            return {
              ...day,
              exercises: updatedExercises,
            };
          }
          return day;
        });

        // Reassign program reference
        this.program = {
          ...this.program,
          days: updatedDays,
        };

        this.syncDerived();
        this.programChange.emit(this.program);
        this.cdr.markForCheck();
        this.cdr.detectChanges();
        void this.toastService.success(`Swapped to ${swapped.name}`);
      });
    }
  }

  exportPdf() {
    if (!this.program) return;
    try {
      this.pdfExportService.exportGeneratedProgram(this.program);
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
      this.syncDerived();
      this.expandAllDays();
    }
  }

  private syncDerived() {
    this.uniqueEquipment = this.collectUniqueEquipment();
    this.primaryMuscles = this.collectPrimaryMuscles();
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

  getDayEstimatedTime(day: GeneratedProgramDay): number {
    const sessionTime = this.program?.metrics.session_times[day.day_name];
    if (!sessionTime) return 0;
    return typeof sessionTime === 'number' ? sessionTime : sessionTime.actual;
  }

  getAvgSessionTime(): number {
    if (!this.program?.metrics.session_times) return 0;
    const times = Object.values(this.program.metrics.session_times);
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

  private collectUniqueEquipment(): string[] {
    if (!this.program) return [];
    const equipment = new Set<string>();
    for (const day of this.program.days) {
      for (const ex of day.exercises) {
        for (const eq of ex.exercise.equipments) {
          equipment.add(eq);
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
        for (const m of ex.exercise.target_muscles) {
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
    return eq.replace(/-/g, ' ');
  }

  muscleMeta(muscle: string): { label: string; icon: string; color: string } {
    const key = muscle.toLowerCase();
    return MUSCLE_META[key] || {
      label: this.titleCase(muscle),
      icon: 'fitness-outline',
      color: '#00cec9',
    };
  }

  getMuscleStatus(muscle: string): { status: 'good' | 'low' | 'high'; text: string } {
    const data = this.program?.metrics.sets_per_muscle[muscle];
    if (!data) return { status: 'good', text: 'N/A' };
    const { target, actual, secondary_sets } = data;
    const total = actual + secondary_sets;
    const breakdown = secondary_sets > 0 ? ` (${actual} primary + ${secondary_sets} secondary)` : '';
    if (total >= target) return { status: 'good', text: `${total}/${target}${breakdown}` };
    if (total >= target * 0.75) return { status: 'low', text: `${total}/${target}${breakdown}` };
    return { status: 'high', text: `${total}/${target}${breakdown}` };
  }

  getVolumePercentage(muscle: string): number {
    const data = this.program?.metrics.sets_per_muscle[muscle];
    if (!data) return 0;
    const total = data.actual + data.secondary_sets;
    return Math.min(100, (total / data.target) * 100);
  }

  getSecondarySets(muscle: string): number {
    return this.program?.metrics.sets_per_muscle[muscle]?.secondary_sets ?? 0;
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
    this.exerciseDetailId = exercise.id;
    this.exerciseDetailModalOpen = true;
  }

  closeExerciseDetail() {
    this.exerciseDetailModalOpen = false;
    this.exerciseDetailId = null;
  }

  // ===== Progression Plan =====
  hasProgressionPlan(): boolean {
    return false;
  }

  getProgressionWeeks(): any[] {
    return [];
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

  getPhaseVolumeModifier(phase: PhaseType): number {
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
}
