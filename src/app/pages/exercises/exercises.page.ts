import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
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
  readonly filtersOpen = signal(false);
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
  }

  ngOnDestroy() {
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

  setMuscle(value: Event) {
    this.muscle.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setSecondary(value: Event) {
    this.secondaryMuscle.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setEquipment(value: Event) {
    this.equipment.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setForce(value: Event) {
    this.force.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setLevel(value: Event) {
    this.level.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setMechanic(value: Event) {
    this.mechanic.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  setCategory(value: Event) {
    this.category.set((value as CustomEvent).detail.value);
    this.onFilterChange();
  }

  toggleFilters() {
    this.filtersOpen.update((v) => !v);
  }

  removeFilter(group: string, value: string) {
    const setters = {
      muscle: 'muscle',
      secondaryMuscle: 'secondaryMuscle',
      equipment: 'equipment',
      force: 'force',
      level: 'level',
      mechanic: 'mechanic',
      category: 'category',
    } as const;
    const key = (setters as Record<string, string>)[group];
    if (!key) {
      return;
    }
    const sig = this[key as keyof this] as {
      update: (fn: (v: string[]) => string[]) => void;
    };
    sig.update((vals) => vals.filter((v) => v !== value));
    this.onFilterChange();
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
    this.loading.set(true);
    this.error.set(null);
    try {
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
      });
      this.exercises.set(result.exercises);
      this.total.set(result.total);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to load exercises');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadFilterOptions() {
    try {
      this.filterOptions.set(await this.exerciseService.getFilterOptions());
    } catch {
      // Filter options are optional — the grid still loads without them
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