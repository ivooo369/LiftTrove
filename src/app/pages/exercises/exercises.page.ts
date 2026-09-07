import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  WritableSignal,
  computed,
  signal,
} from '@angular/core';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { addIcons } from 'ionicons';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { DbExercise, ExerciseFilterOptions } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';

@Component({
  selector: 'app-exercises',
  templateUrl: './exercises.page.html',
  styleUrls: ['./exercises.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ExercisesPage implements OnInit, OnDestroy {
  readonly pageSize = 12;

  readonly exercises = signal<DbExercise[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal('');
  readonly muscle = signal<string[]>([]);
  readonly secondaryMuscle = signal<string[]>([]);
  readonly equipment = signal<string[]>([]);
  readonly force = signal<string[]>([]);
  readonly level = signal<string[]>([]);
  readonly mechanic = signal<string[]>([]);
  readonly category = signal<string[]>([]);
  readonly sort = signal('name_asc');
  readonly sortOpen = signal(false);
  readonly sortOptions = [
    { value: 'name_asc', label: 'Name (A–Z)' },
    { value: 'name_desc', label: 'Name (Z–A)' },
    { value: 'level_asc', label: 'Level: Beginner first' },
    { value: 'level_desc', label: 'Level: Expert first' },
  ];
  readonly selectedSortLabel = computed(
    () => this.sortOptions.find((o) => o.value === this.sort())?.label ?? 'Sort'
  );
  readonly filtersOpen = signal(false);
  readonly openFilter = signal<string | null>(null);
  readonly selectedChips = computed(() => {
    const chips: { group: string; label: string; value: string }[] = [];
    const push = (group: string, label: string, values: string[]) => {
      for (const v of values) {
        chips.push({ group, label, value: v });
      }
    };
    push('muscle', 'Muscle', this.muscle());
    push('secondaryMuscle', 'Secondary', this.secondaryMuscle());
    push('equipment', 'Equipment', this.equipment());
    push('force', 'Force', this.force());
    push('level', 'Level', this.level());
    push('mechanic', 'Mechanic', this.mechanic());
    push('category', 'Category', this.category());
    return chips;
  });
  readonly filterOptions = signal<ExerciseFilterOptions>({
    muscles: [],
    secondaryMuscles: [],
    equipment: [],
    force: [],
    level: [],
    mechanic: [],
    category: [],
  });

  readonly filterDefinitions = [
    {
      key: 'muscle',
      label: 'Muscle',
      icon: 'accessibility-outline',
      values: this.muscle,
      options: () => this.filterOptions().muscles,
      format: (v: string) => v,
    },
    {
      key: 'secondaryMuscle',
      label: 'Secondary',
      icon: 'person-outline',
      values: this.secondaryMuscle,
      options: () => this.filterOptions().secondaryMuscles,
      format: (v: string) => v,
    },
    {
      key: 'equipment',
      label: 'Equipment',
      icon: 'barbell-outline',
      values: this.equipment,
      options: () => this.filterOptions().equipment,
      format: (v: string) => v,
    },
    {
      key: 'force',
      label: 'Force',
      icon: 'flash-outline',
      values: this.force,
      options: () => this.filterOptions().force,
      format: (v: string) => this.capitalize(v),
    },
    {
      key: 'level',
      label: 'Level',
      icon: 'speedometer-outline',
      values: this.level,
      options: () => this.filterOptions().level,
      format: (v: string) => this.capitalize(v),
    },
    {
      key: 'mechanic',
      label: 'Mechanic',
      icon: 'settings-outline',
      values: this.mechanic,
      options: () => this.filterOptions().mechanic,
      format: (v: string) => this.capitalize(v),
    },
    {
      key: 'category',
      label: 'Category',
      icon: 'flag-outline',
      values: this.category,
      options: () => this.filterOptions().category,
      format: (v: string) => this.capitalize(v),
    },
  ] as const;

  readonly page = signal(1);
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize))
  );
  readonly pages = computed(() =>
    pageWindow(this.page(), this.totalPages())
  );
  readonly rangeStart = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1
  );
  readonly rangeEnd = computed(() =>
    Math.min(this.page() * this.pageSize, this.total())
  );

  private readonly search$ = new Subject<string>();
  private searchSub?: Subscription;
  private querySub?: Subscription;
  private loadRequestId = 0;
  private readonly sortLookup: Record<string, { sortBy: string; sortAsc: boolean }> = {
    name_asc: { sortBy: 'name', sortAsc: true },
    name_desc: { sortBy: 'name', sortAsc: false },
    level_asc: { sortBy: 'level', sortAsc: true },
    level_desc: { sortBy: 'level', sortAsc: false },
  };
  private onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.filter-dd') || target?.closest('.sort-dd')) {
      return;
    }
    if (this.openFilter()) {
      this.closeFilter();
    }
    if (this.sortOpen()) {
      this.sortOpen.set(false);
    }
  };

  constructor(
    private exerciseService: ExerciseService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    addIcons({ 'bench-outline': 'assets/icons/bench-outline.svg' });
  }

  ngOnInit() {
    this.querySub = this.route.queryParams.subscribe((params) => {
      const muscleParam = params['muscle'];
      if (typeof muscleParam === 'string') {
        this.muscle.set([muscleParam]);
        this.page.set(1);
        this.load();
      }
    });
    this.searchSub = this.search$
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((value) => {
        this.search.set(value);
        this.page.set(1);
        this.load();
      });
    void this.loadFilterOptions();
    void this.load();
    document.addEventListener('click', this.onDocClick);
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.onDocClick);
    this.searchSub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  onSearchChange(value: string | null | undefined) {
    this.search$.next(value ?? '');
  }

  onFilterChange() {
    this.page.set(1);
    this.load();
  }

  toggleFilter(key: string) {
    if (this.sortOpen()) {
      this.sortOpen.set(false);
    }
    this.openFilter.update((current) => (current === key ? null : key));
  }

  toggleSort() {
    if (this.openFilter()) {
      this.closeFilter();
    }
    this.sortOpen.update((v) => !v);
  }

  selectSort(value: string) {
    this.sort.set(value);
    this.sortOpen.set(false);
    this.page.set(1);
    this.load();
  }

  toggleFilters() {
    this.filtersOpen.update((v) => !v);
    if (!this.filtersOpen()) {
      this.openFilter.set(null);
      this.sortOpen.set(false);
    }
  }

  closeFilter() {
    this.openFilter.set(null);
  }

  toggleOption(key: string, value: string) {
    const def = this.filterDefinitions.find((f) => f.key === key);
    if (!def) {
      return;
    }
    const has = def.values().includes(value);
    def.values.set(
      has
        ? def.values().filter((v) => v !== value)
        : [...def.values(), value]
    );
    this.onFilterChange();
  }

  clearFilter(key: string) {
    const def = this.filterDefinitions.find((f) => f.key === key);
    if (def) {
      def.values.set([]);
      this.onFilterChange();
    }
  }

  removeFilter(group: string, value: string) {
    this.toggleOption(group, value);
  }

  clearFilters() {
    this.muscle.set([]);
    this.secondaryMuscle.set([]);
    this.equipment.set([]);
    this.force.set([]);
    this.level.set([]);
    this.mechanic.set([]);
    this.category.set([]);
    this.onSearchChange('');
    this.page.set(1);
    this.load();
  }

  hasActiveFilters() {
    return (
      this.muscle().length > 0 ||
      this.secondaryMuscle().length > 0 ||
      this.equipment().length > 0 ||
      this.force().length > 0 ||
      this.level().length > 0 ||
      this.mechanic().length > 0 ||
      this.category().length > 0 ||
      this.search() !== ''
    );
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages()) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  trackById(_index: number, exercise: DbExercise) {
    return exercise.id;
  }

  capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  openDetail(exercise: DbExercise) {
    this.router.navigate(['/exercises', exercise.id]);
  }

  async load() {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const sort = this.sortLookup[this.sort()] ?? { sortBy: 'name', sortAsc: true };
      const result = await this.exerciseService.getExercises({
        page: this.page(),
        pageSize: this.pageSize,
        search: this.search(),
        muscle: this.muscle(),
        secondaryMuscle: this.secondaryMuscle(),
        equipment: this.equipment(),
        force: this.force(),
        level: this.level(),
        mechanic: this.mechanic(),
        category: this.category(),
        sortBy: sort.sortBy,
        sortAsc: sort.sortAsc,
      });
      if (requestId !== this.loadRequestId) {
        return;
      }
      this.exercises.set(result.exercises);
      this.total.set(result.total);
    } catch (err) {
      if (requestId !== this.loadRequestId) {
        return;
      }
      this.error.set(err instanceof Error ? err.message : 'Failed to load exercises');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  private async loadFilterOptions() {
    try {
      this.filterOptions.set(await this.exerciseService.getFilterOptions());
    } catch {
      // Filter options are optional - the grid still loads without them
    }
  }
}

function pageWindow(current: number, total: number): number[] {
  const start = Math.max(1, Math.min(current - 1, total - 2));
  const end = Math.min(total, start + 2);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  return pages;
}