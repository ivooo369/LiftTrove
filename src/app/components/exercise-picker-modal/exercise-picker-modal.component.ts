import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { DbExercise, ExerciseFilterOptions, getExerciseThumb } from '../../models/database.types';
import { formatMuscleList } from '../../shared/muscle-map';
import { formatEquipmentName } from '../../shared/equipment-icons';
import { ExerciseService, ExerciseQuery } from '../../services/exercise.service';
import {
  InjuryArea,
  InjuryRiskLevel,
  evaluateExerciseForInjuries,
  formatInjuryListLabel,
  injuryRiskRank,
  normalizeInjuryExclusions,
} from '../../services/program-generator/selection/injury-rules';

@Component({
  selector: 'app-exercise-picker-modal',
  templateUrl: './exercise-picker-modal.component.html',
  styleUrls: ['./exercise-picker-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
})
export class ExercisePickerModalComponent implements OnInit, OnDestroy {
  @Input() excludeIds: string[] = [];
  @Input() excludedMovements: string[] = [];

  private readonly defaultBatchSize = 24;
  private readonly injuryBatchSize = 150;

  readonly exercises = signal<DbExercise[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly error = signal<string | null>(null);

  readonly search = signal('');
  readonly selectedMuscle = signal<string | null>(null);
  readonly selectedEquipment = signal<string | null>(null);
  readonly sort = signal<'popularity_desc' | 'name_asc'>('popularity_desc');
  readonly openMenu = signal<'equipment' | 'muscle' | null>(null);
  readonly selectedExercise = signal<DbExercise | null>(null);

  readonly activeInjuries = signal<InjuryArea[]>([]);
  readonly hideInjuryExcluded = signal<boolean>(true);
  readonly hiddenCount = signal<number>(0);
  readonly injuryRisks = signal<Record<string, InjuryRiskLevel>>({});
  readonly injuryReasons = signal<Record<string, string>>({});
  readonly activeInjuryLabel = computed(() => formatInjuryListLabel(this.activeInjuries()));

  readonly filterOptions = signal<ExerciseFilterOptions>({
    muscles: [],
    secondaryMuscles: [],
    equipment: [],
    force_type: [],
    difficulty: [],
    mechanic: [],
    category: [],
  });

  readonly equipmentOptions = computed(() => {
    const counts = this.filterOptions().equipmentCounts;
    return [...this.filterOptions().equipment].sort((a, b) => {
      const cA = counts?.[a] || 0;
      const cB = counts?.[b] || 0;
      if (cB !== cA) return cB - cA;
      return a.localeCompare(b);
    });
  });

  getEquipmentCount(eq: string): number {
    return this.filterOptions().counts?.equipment?.[eq] || this.filterOptions().equipmentCounts?.[eq] || 0;
  }

  getMuscleCount(m: string): number {
    return this.filterOptions().counts?.muscles?.[m] || 0;
  }

  formatEquipment(eq: string): string {
    return formatEquipmentName(eq);
  }

  readonly muscleOptions = computed(() => {
    const counts = this.filterOptions().counts?.muscles;
    return [...this.filterOptions().muscles].sort((a, b) => {
      const cA = counts?.[a] || 0;
      const cB = counts?.[b] || 0;
      if (cB !== cA) return cB - cA;
      return a.localeCompare(b);
    });
  });

  readonly hasActiveFilters = computed(
    () =>
      this.search().trim() !== '' ||
      this.selectedMuscle() !== null ||
      this.selectedEquipment() !== null
  );

  readonly canLoadMore = computed(
    () => this.visibleCount() < this.visibleTotalCount() || this.fetchedRawCount() < this.total()
  );

  private rawExercises: DbExercise[] = [];
  private currentPage = 1;
  private displayLimit = 24;
  private readonly visibleCount = signal(0);
  private readonly visibleTotalCount = signal(0);
  private readonly fetchedRawCount = signal(0);

  private readonly search$ = new Subject<{ query: string; reload: boolean }>();
  private searchSub?: Subscription;
  private loadRequestId = 0;

  private readonly sortLookup: Record<string, { sortBy: string; sortAsc: boolean }> = {
    popularity_desc: { sortBy: 'popularity', sortAsc: false },
    name_asc: { sortBy: 'name', sortAsc: true },
  };

  constructor(
    private exerciseService: ExerciseService,
    private modalCtrl: ModalController
  ) {}

  ngOnInit() {
    this.activeInjuries.set(normalizeInjuryExclusions(this.excludedMovements));
    this.searchSub = this.search$
      .pipe(debounceTime(300))
      .subscribe(({ query, reload }) => {
        if (!reload || query !== this.search()) return;
        void this.load(1);
      });
    void this.loadFilterOptions();
    void this.load(1);
  }

  ngOnDestroy() {
    this.searchSub?.unsubscribe();
  }

  @HostListener('document:click')
  onDocumentClick() {
    if (this.openMenu() !== null) {
      this.openMenu.set(null);
    }
  }

  toggleMenu(menu: 'equipment' | 'muscle', event: Event) {
    event.stopPropagation();
    this.openMenu.update((current) => (current === menu ? null : menu));
  }

  onSearch(value: string | null | undefined) {
    const next = value ?? '';
    if (next === this.search()) return;
    this.search.set(next);
    this.search$.next({ query: next, reload: true });
  }

  clearSearch() {
    this.search.set('');
    this.search$.next({ query: '', reload: false });
    void this.load(1);
  }

  selectMuscle(muscle: string | null, event?: Event) {
    event?.stopPropagation();
    this.openMenu.set(null);
    if (this.selectedMuscle() === muscle) return;
    this.selectedMuscle.set(muscle);
    void this.load(1);
  }

  selectEquipment(equipment: string | null, event?: Event) {
    event?.stopPropagation();
    this.openMenu.set(null);
    if (this.selectedEquipment() === equipment) return;
    this.selectedEquipment.set(equipment);
    void this.load(1);
  }

  toggleSort() {
    this.sort.update((s) => (s === 'popularity_desc' ? 'name_asc' : 'popularity_desc'));
    void this.load(1);
  }

  clearAllFilters() {
    this.search.set('');
    this.search$.next({ query: '', reload: false });
    this.selectedMuscle.set(null);
    this.selectedEquipment.set(null);
    this.openMenu.set(null);
    void this.load(1);
  }

  toggleHideInjuryExcluded() {
    this.hideInjuryExcluded.update((v) => !v);
    this.applyInjuryFilterAndSort(this.rawExercises);
  }

  async load(page: number, append = false) {
    const requestId = ++this.loadRequestId;
    if (append) {
      this.loadingMore.set(true);
    } else {
      this.loading.set(true);
      this.displayLimit = this.defaultBatchSize;
    }
    this.error.set(null);

    try {
      const sort = this.sortLookup[this.sort()] ?? { sortBy: 'name', sortAsc: true };
      const hasInjuries = this.activeInjuries().length > 0;
      const batchSize = hasInjuries ? this.injuryBatchSize : this.defaultBatchSize;

      const query: ExerciseQuery = {
        page,
        pageSize: batchSize,
        search: this.search(),
        muscle: this.selectedMuscle() ? [this.selectedMuscle()!] : [],
        secondaryMuscle: [],
        equipment: this.selectedEquipment() ? [this.selectedEquipment()!] : [],
        force_type: [],
        difficulty: [],
        mechanic: [],
        category: [],
        sortBy: sort.sortBy,
        sortAsc: sort.sortAsc,
      };

      const result = await this.exerciseService.getExercises(query);
      if (requestId !== this.loadRequestId) return;

      this.currentPage = page;
      if (append) {
        const seen = new Set(this.rawExercises.map((e) => e.id));
        const merged = [...this.rawExercises];
        for (const ex of result.exercises) {
          if (!seen.has(ex.id)) {
            seen.add(ex.id);
            merged.push(ex);
          }
        }
        this.rawExercises = merged;
      } else {
        this.rawExercises = result.exercises;
      }

      this.fetchedRawCount.set(this.rawExercises.length);
      this.total.set(result.total);
      this.applyInjuryFilterAndSort(this.rawExercises);
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to load exercises.');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
        this.loadingMore.set(false);
      }
    }
  }

  async loadMore() {
    if (this.visibleCount() < this.visibleTotalCount()) {
      this.displayLimit += this.defaultBatchSize;
      this.applyInjuryFilterAndSort(this.rawExercises);
      return;
    }
    if (this.fetchedRawCount() < this.total()) {
      this.displayLimit += this.defaultBatchSize;
      await this.load(this.currentPage + 1, true);
    }
  }

  private applyInjuryFilterAndSort(list: DbExercise[]) {
    const withoutUsed = list.filter((ex) => !this.excludeIds.includes(ex.id));
    const injuries = this.activeInjuries();
    if (!injuries.length) {
      this.injuryRisks.set({});
      this.injuryReasons.set({});
      this.hiddenCount.set(0);
      this.visibleTotalCount.set(withoutUsed.length);
      const sliced = withoutUsed.slice(0, this.displayLimit);
      this.visibleCount.set(sliced.length);
      this.exercises.set(sliced);
      return;
    }

    const riskMap: Record<string, InjuryRiskLevel> = {};
    const reasonMap: Record<string, string> = {};
    const deltaMap: Record<string, number> = {};
    let excludedTotal = 0;

    for (const ex of withoutUsed) {
      const evaluation = evaluateExerciseForInjuries(ex, injuries);
      riskMap[ex.id] = evaluation.risk;
      deltaMap[ex.id] = evaluation.scoreDelta;
      if (evaluation.reason) reasonMap[ex.id] = evaluation.reason;
      if (evaluation.risk === 'excluded') excludedTotal++;
    }

    const visible = this.hideInjuryExcluded()
      ? withoutUsed.filter((ex) => riskMap[ex.id] !== 'excluded')
      : [...withoutUsed];

    // Stable rank: safe first (prioritizing RepDB safety/rehab tags), caution second, excluded last
    visible.sort((a, b) => {
      const rankDiff = injuryRiskRank(riskMap[a.id]) - injuryRiskRank(riskMap[b.id]);
      if (rankDiff !== 0) return rankDiff;
      return (deltaMap[b.id] ?? 0) - (deltaMap[a.id] ?? 0);
    });

    this.injuryRisks.set(riskMap);
    this.injuryReasons.set(reasonMap);
    this.hiddenCount.set(excludedTotal);
    this.visibleTotalCount.set(visible.length);

    // Reveal all loaded rows when "Show All" is active so excluded options aren't hidden past the page slice
    const limit = this.hideInjuryExcluded()
      ? this.displayLimit
      : Math.max(this.displayLimit, visible.length);
    const sliced = visible.slice(0, limit);
    this.visibleCount.set(sliced.length);
    this.exercises.set(sliced);
  }

  private async loadFilterOptions() {
    try {
      this.filterOptions.set(await this.exerciseService.getFilterOptions());
    } catch {
      // Filter options are optional
    }
  }

  selectExercise(exercise: DbExercise) {
    this.selectedExercise.set(exercise);
  }

  confirmSelection() {
    const selected = this.selectedExercise();
    if (!selected) return;
    void this.modalCtrl.dismiss({ selected });
  }

  pickImmediate(exercise: DbExercise) {
    this.selectedExercise.set(exercise);
    void this.modalCtrl.dismiss({ selected: exercise });
  }

  cancel() {
    void this.modalCtrl.dismiss();
  }

  getThumbUrl(ex: DbExercise): string {
    return getExerciseThumb(ex);
  }

  formatList(values?: string[] | null, fallback = 'General'): string {
    if (!values?.length) return fallback;
    return formatMuscleList(values).join(', ');
  }

  formatLabel(value: string): string {
    return value
      .replace(/[-_]/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  trackById(_index: number, exercise: DbExercise) {
    return exercise.id;
  }
}
