import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  WritableSignal,
  computed,
  signal,
  inject,
} from '@angular/core';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { addIcons } from 'ionicons';
import { Router, ActivatedRoute } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { DbExercise, ExerciseFilterOptions } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { ToastService } from '../../services/toast.service';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';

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
  readonly partnerMode = signal<'all' | 'solo' | 'partner'>('all');
  readonly sort = signal('popularity_desc');

  // Primary muscle/body region tabs
  readonly muscleTabs = [
    { value: 'all', label: 'All', muscles: [] as string[] },
    { value: 'chest', label: 'Chest', muscles: ['chest'] },
    { value: 'back', label: 'Back', muscles: ['lats', 'middle back', 'lower back', 'traps'] },
    { value: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
    { value: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
    { value: 'legs', label: 'Legs', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors'] },
    { value: 'core', label: 'Core', muscles: ['abdominals'] },
  ];

  readonly activeMuscleTab = computed(() => {
    const current = this.muscle();
    if (current.length === 0) return 'all';
    for (const tab of this.muscleTabs) {
      if (tab.value === 'all') continue;
      if (
        tab.muscles.length === current.length &&
        tab.muscles.every((m) => current.includes(m))
      ) {
        return tab.value;
      }
    }
    if (current.length === 1) {
      for (const tab of this.muscleTabs) {
        if (tab.value === 'all') continue;
        if (tab.muscles.includes(current[0])) {
          return tab.value;
        }
      }
    }
    return 'custom';
  });

  // Level options
  readonly levelOptions = [
    { value: 'all', label: 'All Levels' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'expert', label: 'Expert' },
  ];

  readonly selectedLevel = computed(() => {
    const lvls = this.level();
    if (lvls.length === 0) return 'all';
    if (lvls.length === 1) return lvls[0];
    return 'custom';
  });

  // Sort options
  readonly sortOptions = [
    { value: 'popularity_desc', label: 'Popularity' },
    { value: 'name_asc', label: 'Name (A-Z)' },
  ];

  // Active open dropdown: 'muscle' | 'secondaryMuscle' | 'equipment' | 'category' | 'mechanic' | 'force' | null
  readonly openDropdown = signal<string | null>(null);

  // Search input for dropdowns
  readonly equipmentSearch = signal('');
  readonly muscleSearch = signal('');
  readonly secondaryMuscleSearch = signal('');

  // Filter options loaded from DB
  readonly filterOptions = signal<ExerciseFilterOptions>({
    muscles: [],
    secondaryMuscles: [],
    equipment: [],
    force: [],
    level: [],
    mechanic: [],
    category: [],
  });

  readonly filteredEquipment = computed(() => {
    const q = this.equipmentSearch().toLowerCase().trim();
    const all = this.filterOptions().equipment;
    if (!q) return all;
    return all.filter(
      (e) =>
        e.toLowerCase().includes(q) ||
        this.formatEquipment(e).toLowerCase().includes(q)
    );
  });

  readonly filteredMuscles = computed(() => {
    const q = this.muscleSearch().toLowerCase().trim();
    const all = this.filterOptions().muscles;
    if (!q) return all;
    return all.filter((m) => m.toLowerCase().includes(q));
  });

  readonly filteredSecondaryMuscles = computed(() => {
    const q = this.secondaryMuscleSearch().toLowerCase().trim();
    const all = this.filterOptions().secondaryMuscles;
    if (!q) return all;
    return all.filter((m) => m.toLowerCase().includes(q));
  });

  readonly selectedChips = computed(() => {
    const chips: { group: string; label: string; value: string; rawValue: string }[] = [];
    const push = (
      group: string,
      label: string,
      values: string[],
      formatter?: (v: string) => string
    ) => {
      for (const v of values) {
        chips.push({
          group,
          label,
          value: formatter ? formatter(v) : this.capitalize(v),
          rawValue: v,
        });
      }
    };
    push('muscle', 'Main', this.muscle());
    push('secondaryMuscle', 'Secondary', this.secondaryMuscle());
    push('equipment', 'Equipment', this.equipment(), (v) => this.formatEquipment(v));
    push('force', 'Force', this.force());
    push('level', 'Level', this.level());
    push('mechanic', 'Mechanic', this.mechanic());
    push('category', 'Category', this.category());
    return chips;
  });

  readonly page = signal(1);
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize))
  );
  readonly pages = computed(() =>
    pageWindow(this.page(), this.totalPages())
  );
  readonly paginationItems = computed(() =>
    generatePagination(this.page(), this.totalPages())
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
    popularity_desc: { sortBy: 'popularity', sortAsc: false },
  };

  private onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.filter-dd-wrapper')) {
      return;
    }
    if (this.openDropdown()) {
      this.openDropdown.set(null);
    }
  };

  private modalCtrl = inject(ModalController);
  private toastService = inject(ToastService);

  constructor(
    private exerciseService: ExerciseService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    addIcons({ 'bench-outline': 'assets/images/bench-outline.svg' });
  }

  ngOnInit() {
    this.querySub = this.route.queryParams.subscribe((params) => {
      const muscleParam = params['muscle'];
      if (typeof muscleParam === 'string' && muscleParam.trim()) {
        this.muscle.set([muscleParam.trim()]);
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

  onEquipmentSearchChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.equipmentSearch.set(input?.value ?? '');
  }

  onMuscleSearchChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.muscleSearch.set(input?.value ?? '');
  }

  onSecondaryMuscleSearchChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.secondaryMuscleSearch.set(input?.value ?? '');
  }

  onFilterChange() {
    this.page.set(1);
    this.load();
  }

  setMuscleTab(tabValue: string) {
    const tab = this.muscleTabs.find((t) => t.value === tabValue);
    if (!tab || tab.value === 'all') {
      this.muscle.set([]);
    } else {
      this.muscle.set([...tab.muscles]);
    }
    this.onFilterChange();
  }

  setLevel(levelValue: string) {
    if (levelValue === 'all') {
      this.level.set([]);
    } else {
      this.level.set([levelValue]);
    }
    this.onFilterChange();
  }

  setPartnerMode(mode: 'all' | 'solo' | 'partner') {
    this.partnerMode.set(mode);
    this.openDropdown.set(null);
    this.onFilterChange();
  }

  selectSort(sortValue: string) {
    this.sort.set(sortValue);
    this.page.set(1);
    this.load();
  }

  toggleDropdown(key: string) {
    this.openDropdown.update((cur) => (cur === key ? null : key));
  }

  closeDropdown() {
    this.openDropdown.set(null);
  }

  toggleOption(group: string, value: string) {
    let sig: WritableSignal<string[]> | null = null;
    switch (group) {
      case 'muscle': sig = this.muscle; break;
      case 'secondaryMuscle': sig = this.secondaryMuscle; break;
      case 'equipment': sig = this.equipment; break;
      case 'force': sig = this.force; break;
      case 'level': sig = this.level; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
    }
    if (!sig) return;
    const current = sig();
    const has = current.includes(value);
    sig.set(has ? current.filter((v) => v !== value) : [...current, value]);
    this.onFilterChange();
  }

  removeFilter(group: string, rawValue: string) {
    if (group === 'partner') {
      this.partnerMode.set('all');
      this.onFilterChange();
      return;
    }
    let sig: WritableSignal<string[]> | null = null;
    switch (group) {
      case 'muscle': sig = this.muscle; break;
      case 'secondaryMuscle': sig = this.secondaryMuscle; break;
      case 'equipment': sig = this.equipment; break;
      case 'force': sig = this.force; break;
      case 'level': sig = this.level; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
    }
    if (sig) {
      sig.set(sig().filter((v) => v !== rawValue));
      this.onFilterChange();
    }
  }

  clearFilter(group: string) {
    let sig: WritableSignal<string[]> | null = null;
    switch (group) {
      case 'muscle': sig = this.muscle; break;
      case 'secondaryMuscle': sig = this.secondaryMuscle; break;
      case 'equipment': sig = this.equipment; break;
      case 'force': sig = this.force; break;
      case 'level': sig = this.level; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
    }
    if (sig) {
      sig.set([]);
      this.onFilterChange();
    }
  }

  clearFilters() {
    this.muscle.set([]);
    this.secondaryMuscle.set([]);
    this.equipment.set([]);
    this.force.set([]);
    this.level.set([]);
    this.mechanic.set([]);
    this.category.set([]);
    this.partnerMode.set('all');
    this.equipmentSearch.set('');
    this.muscleSearch.set('');
    this.secondaryMuscleSearch.set('');
    this.search.set('');
    this.search$.next('');
    this.page.set(1);
    this.load();
  }

  hasActiveFilters(): boolean {
    return (
      this.muscle().length > 0 ||
      this.secondaryMuscle().length > 0 ||
      this.equipment().length > 0 ||
      this.force().length > 0 ||
      this.level().length > 0 ||
      this.mechanic().length > 0 ||
      this.category().length > 0 ||
      this.partnerMode() !== 'all' ||
      this.search().trim().length > 0
    );
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages()) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  openJumpPrompt(suggested?: number) {
    promptGoToPage(
      this.modalCtrl,
      this.totalPages(),
      this.page(),
      suggested,
      (p) => this.goToPage(p)
    );
  }

  trackById(_index: number, exercise: DbExercise) {
    return exercise.id;
  }

  capitalize(value: string): string {
    if (!value) return '';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  formatEquipment(eq: string): string {
    if (!eq) return '';
    if (eq === 'e-z-bar') return 'E-Z Bar';
    if (eq === 'suspension-trx') return 'TRX Suspension';
    return eq
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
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
        partnerMode: this.partnerMode(),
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
