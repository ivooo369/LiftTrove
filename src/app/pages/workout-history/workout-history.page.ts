import { ChangeDetectionStrategy, Component, OnInit, computed, effect, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { WorkoutHistoryService } from '../../services/workout-history.service';
import { BodyweightService } from '../../services/bodyweight.service';
import { AuthService } from '../../services/auth.service';
import { AiService } from '../../services/ai.service';
import { ToastService } from '../../services/toast.service';
import { DbWorkoutLog, DbExerciseProgressionPoint, DbUserExercisePr } from '../../models/database.types';
import { formatMuscleName } from '../../shared/muscle-map';
import type { SvgChartPoint } from '../../models/interfaces';
export type { SvgChartPoint } from '../../models/interfaces';


@Component({
  selector: 'app-workout-history',
  templateUrl: './workout-history.page.html',
  styleUrls: ['./workout-history.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class WorkoutHistoryPage implements OnInit {
  readonly Math = Math;
  readonly THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  readonly isProMember = this.aiService.isProMember;

  activeTab = signal<'analytics' | 'history' | 'prs' | 'bodyweight' | 'backup'>('analytics');
  bwWeightInput = signal('');
  bwNotesInput = signal('');
  selectedExerciseId = signal<string | null>(null);
  chartMetric = signal<'e1rm' | 'max_weight' | 'volume'>('e1rm');
  timeframe = signal<'1M' | '3M' | '6M' | '1Y' | 'ALL'>('1M');
  hoveredPointIndex = signal<number | null>(null);
  expandedLogIds = signal<Set<string>>(new Set());
  importing = signal(false);
  submittingBodyweight = signal(false);
  deletingBwIds = signal<Set<string>>(new Set());

  /** Free accounts see recent 30 days of workout logs; Pro/Lifetime unlock lifetime logs. */
  readonly visibleWorkoutLogs = computed(() => {
    const logs = this.historyService.workoutLogs();
    if (this.isProMember()) return logs;
    const cutoff = Date.now() - this.THIRTY_DAYS_MS;
    return logs.filter((log) => new Date(log.completed_at).getTime() >= cutoff);
  });

  readonly archivedOlderLogsCount = computed(() => {
    if (this.isProMember()) return 0;
    return Math.max(0, this.historyService.workoutLogs().length - this.visibleWorkoutLogs().length);
  });

  readonly hiddenOlderProgressionCount = computed(() => {
    if (this.isProMember()) return 0;
    const exId = this.selectedExerciseId();
    if (!exId) return 0;
    const allPoints = this.historyService.getExerciseProgression(exId);
    const cutoff = Date.now() - this.THIRTY_DAYS_MS;
    return allPoints.filter((p) => new Date(p.date).getTime() < cutoff).length;
  });

  // SVG Chart Geometry Constants
  readonly svgWidth = 600;
  readonly svgHeight = 260;
  readonly paddingX = 45;
  readonly paddingTop = 30;
  readonly paddingBottom = 40;

  /** Filtered progression points for the currently selected exercise & timeframe */
  readonly currentProgressionPoints = computed(() => {
    const exId = this.selectedExerciseId();
    if (!exId) return [];

    const allPoints = this.historyService.getExerciseProgression(exId);
    const isPro = this.isProMember();
    const tf = isPro ? this.timeframe() : '1M';
    if (tf === 'ALL' && isPro) return allPoints;

    const now = Date.now();
    let daysCutoff = 30;
    if (tf === '3M') daysCutoff = 90;
    if (tf === '6M') daysCutoff = 180;
    if (tf === '1Y') daysCutoff = 365;

    const cutoffMs = now - daysCutoff * 24 * 60 * 60 * 1000;
    return allPoints.filter((p) => new Date(p.date).getTime() >= cutoffMs);
  });

  /** Computed SVG Path & coordinates for the progression line chart */
  readonly chartData = computed(() => {
    const points = this.currentProgressionPoints();
    const metric = this.chartMetric();

    if (points.length === 0) {
      return { svgPoints: [], pathD: '', areaD: '', yMin: 0, yMax: 0, trendPct: 0, trendDelta: 0 };
    }

    const values = points.map((p) => {
      if (metric === 'e1rm') return p.bestE1rm;
      if (metric === 'max_weight') return p.maxWeight;
      return p.totalVolume;
    });

    let yMin = Math.min(...values);
    let yMax = Math.max(...values);

    // Give visual breathing room
    if (yMin === yMax) {
      yMin = Math.max(0, yMin - 10);
      yMax = yMax + 10;
    } else {
      const diff = yMax - yMin;
      yMin = Math.max(0, Math.floor(yMin - diff * 0.1));
      yMax = Math.ceil(yMax + diff * 0.1);
    }

    const innerW = this.svgWidth - this.paddingX * 2;
    const innerH = this.svgHeight - this.paddingTop - this.paddingBottom;

    const svgPoints: SvgChartPoint[] = points.map((p, idx) => {
      const val = values[idx];
      const x =
        points.length === 1
          ? this.svgWidth / 2
          : this.paddingX + (idx / (points.length - 1)) * innerW;
      const y = this.svgHeight - this.paddingBottom - ((val - yMin) / (yMax - yMin)) * innerH;

      return { x, y, data: p, val };
    });

    // Generate Path
    let pathD = '';
    if (svgPoints.length === 1) {
      const pt = svgPoints[0];
      pathD = `M ${pt.x - 20} ${pt.y} L ${pt.x + 20} ${pt.y}`;
    } else {
      pathD = svgPoints.reduce((acc, pt, i) => {
        return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
      }, '');
    }

    // Generate Area fill polygon
    const bottomY = this.svgHeight - this.paddingBottom;
    let areaD = '';
    if (svgPoints.length > 1) {
      const first = svgPoints[0];
      const last = svgPoints[svgPoints.length - 1];
      areaD = `${pathD} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
    }

    // Trend calculation
    const firstVal = values[0];
    const lastVal = values[values.length - 1];
    const trendDelta = Math.round((lastVal - firstVal) * 10) / 10;
    const trendPct = firstVal > 0 ? Math.round((trendDelta / firstVal) * 100) : 0;

    return { svgPoints, pathD, areaD, yMin, yMax, trendPct, trendDelta };
  });

  constructor(
    readonly historyService: WorkoutHistoryService,
    readonly bodyweightService: BodyweightService,
    readonly authService: AuthService,
    readonly aiService: AiService,
    private alertCtrl: AlertController,
    private toastService: ToastService,
    private router: Router
  ) {
    effect(() => {
      const isPro = this.isProMember();
      untracked(() => {
        const tf = this.timeframe();
        if (isPro && tf === '1M') {
          this.timeframe.set('ALL');
        } else if (!isPro && tf !== '1M') {
          this.timeframe.set('1M');
        }
      });
    });
    effect(() => {
      const exList = this.historyService.loggedExercisesList();
      const currentId = this.selectedExerciseId();
      if (exList.length === 0) {
        if (currentId !== null) this.selectedExerciseId.set(null);
      } else if (!currentId || !exList.some((ex) => ex.id === currentId)) {
        this.selectedExerciseId.set(exList[0].id);
      }
    });
  }

  ngOnInit(): void {
    void this.historyService.loadHistory().then(() => {
      // Auto-select first exercise if available
      const exList = this.historyService.loggedExercisesList();
      if (exList.length > 0 && !this.selectedExerciseId()) {
        this.selectedExerciseId.set(exList[0].id);
      }
    });
  }

  setTab(tab: 'analytics' | 'history' | 'prs' | 'bodyweight' | 'backup'): void {
    this.activeTab.set(tab);
  }

  async submitBodyweight(): Promise<void> {
    if (this.submittingBodyweight()) return;
    const val = Number(this.bwWeightInput());
    if (!val || isNaN(val) || val < 20 || val > 400) {
      await this.toastService.error('Please enter a valid bodyweight between 20 and 400.');
      return;
    }
    this.submittingBodyweight.set(true);
    try {
      await this.bodyweightService.logWeight(val, undefined, this.bwNotesInput());
      this.bwWeightInput.set('');
      this.bwNotesInput.set('');
    } finally {
      this.submittingBodyweight.set(false);
    }
  }

  async deleteBodyweightLog(id: string): Promise<void> {
    if (this.deletingBwIds().has(id)) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Weight Entry?',
      message: 'Remove this bodyweight entry from your log?',
      cssClass: 'custom-alert',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          cssClass: 'alert-danger',
          handler: async () => {
            this.deletingBwIds.update((s) => new Set(s).add(id));
            try {
              await this.bodyweightService.deleteLog(id);
            } finally {
              this.deletingBwIds.update((s) => {
                const next = new Set(s);
                next.delete(id);
                return next;
              });
            }
          },
        },
      ],
    });
    await alert.present();
  }

  get athleteBodyweight(): number | null {
    const meta = this.authService.user?.user_metadata;
    const w = meta?.['weight'] ? Number(meta['weight']) : null;
    return w && w > 0 && !isNaN(w) ? w : null;
  }

  get athleteUnits(): string {
    return this.authService.user?.user_metadata?.['units'] === 'lbs' ? 'lbs' : 'kg';
  }

  /**
   * Calculate Relative Strength Ratio (Estimated 1RM / Bodyweight).
   * Follows peer-reviewed strength standard thresholds (Kilgore, Rippetoe & Pendlay).
   */
  getRelativeStrength(pr: DbUserExercisePr): { ratio: number; label: string; classTag: string } | null {
    const bw = this.athleteBodyweight;
    if (!bw || !pr.best_e1rm || pr.best_e1rm <= 0) return null;

    let liftWeight = Number(pr.best_e1rm);
    const userUnit = this.athleteUnits;
    if (pr.unit !== userUnit) {
      if (pr.unit === 'lbs' && userUnit === 'kg') {
        liftWeight = liftWeight * 0.45359237;
      } else if (pr.unit === 'kg' && userUnit === 'lbs') {
        liftWeight = liftWeight * 2.20462;
      }
    }

    const ratio = Math.round((liftWeight / bw) * 100) / 100;
    if (ratio <= 0 || isNaN(ratio)) return null;

    let label = 'Novice';
    let classTag = 'tier-novice';
    if (ratio >= 2.5) {
      label = 'Elite';
      classTag = 'tier-elite';
    } else if (ratio >= 2.0) {
      label = 'Advanced';
      classTag = 'tier-advanced';
    } else if (ratio >= 1.5) {
      label = 'Proficient';
      classTag = 'tier-proficient';
    } else if (ratio >= 1.0) {
      label = 'Intermediate';
      classTag = 'tier-intermediate';
    }

    return { ratio, label, classTag };
  }

  onExerciseChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.selectedExerciseId.set(val);
    this.hoveredPointIndex.set(null);
  }

  setChartMetric(metric: 'e1rm' | 'max_weight' | 'volume'): void {
    this.chartMetric.set(metric);
  }

  async setTimeframe(tf: '1M' | '3M' | '6M' | '1Y' | 'ALL'): Promise<void> {
    if (tf !== '1M' && !this.isProMember()) {
      await this.promptProHistoryUpgrade('multi-month and All-Time progression charts');
      return;
    }
    this.timeframe.set(tf);
    this.hoveredPointIndex.set(null);
  }

  async promptProHistoryUpgrade(feature = 'lifetime workout history'): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Pro Analytics & Lifetime History',
      message: `Free accounts include the most recent 30 days of training history and charts. Your older sessions remain safely stored — upgrade to LiftTrove Pro to unlock ${feature}.`,
      cssClass: 'custom-alert',
      buttons: [
        {
          text: 'Upgrade to Pro',
          handler: () => {
            void this.router.navigate(['/pricing']);
          },
        },
        {
          text: 'Maybe Later',
          role: 'cancel',
        },
      ],
    });
    await alert.present();
  }

  setHoveredPoint(idx: number | null): void {
    this.hoveredPointIndex.set(idx);
  }

  toggleExpandLog(id: string): void {
    const set = new Set(this.expandedLogIds());
    if (set.has(id)) {
      set.delete(id);
    } else {
      set.add(id);
    }
    this.expandedLogIds.set(set);
  }

  isLogExpanded(id: string): boolean {
    return this.expandedLogIds().has(id);
  }

  async confirmDeleteWorkout(log: DbWorkoutLog, event?: Event): Promise<void> {
    if (event) event.stopPropagation();

    const alert = await this.alertCtrl.create({
      header: 'Delete Workout?',
      message: `Are you sure you want to delete "${log.program_title} • ${log.day_name}"? This will remove this workout from your logbook.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            await this.historyService.deleteWorkout(log.id);
            void this.toastService.success('Workout deleted.');
          },
        },
      ],
    });
    await alert.present();
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.importing.set(true);
    try {
      await this.historyService.importDataFromJson(file);
    } finally {
      this.importing.set(false);
      input.value = '';
    }
  }

  exportJson(): void {
    this.historyService.exportDataAsJson();
  }

  async exportCsv(): Promise<void> {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to export CSV spreadsheets.');
      void this.router.navigate(['/auth/sign-in'], {
        queryParams: { returnUrl: '/tabs/history' },
      });
      return;
    }
    if (this.historyService.workoutLogs().length === 0) {
      await this.toastService.info('No workout logs to export.');
      return;
    }
    const allowed = await this.aiService.consumeExportSpark('export_csv');
    if (!allowed) return;
    this.historyService.exportDataAsCsv();
  }

  async exportPdf(): Promise<void> {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to export PDF progress reports.');
      void this.router.navigate(['/auth/sign-in'], {
        queryParams: { returnUrl: '/tabs/history' },
      });
      return;
    }
    if (this.historyService.workoutLogs().length === 0 && this.historyService.prs().length === 0) {
      await this.toastService.info('No workout data to export yet.');
      return;
    }
    const allowed = await this.aiService.consumeExportSpark('export_pdf');
    if (!allowed) return;
    const name = this.authService.user?.user_metadata?.['username'] || 'Athlete';
    await this.historyService.exportDataAsPdf(name);
  }

  formatDuration(seconds: number): string {
    const mins = Math.round(seconds / 60);
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  formatMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }

  goToDiscovery(): void {
    void this.router.navigate(['/tabs/discovery']);
  }
}
