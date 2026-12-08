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
import { Subject, Subscription, debounceTime } from 'rxjs';
import { addIcons } from 'ionicons';
import { Router, ActivatedRoute } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { DbExercise, ExerciseFilterOptions } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { ToastService } from '../../services/toast.service';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { getEquipmentImageUrl, getMuscleImageUrl } from '../../shared/asset-urls';
import { formatMuscleName } from '../../shared/muscle-map';
import { equipmentIcon, formatEquipmentName, registerCustomEquipmentIcons } from '../../shared/equipment-icons';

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
  readonly bodyPart = signal<string[]>([]);
  readonly equipment = signal<string[]>([]);
  readonly forceType = signal<string[]>([]);
  readonly difficulty = signal<string[]>([]);
  readonly mechanic = signal<string[]>([]);
  readonly category = signal<string[]>([]);
  readonly goals = signal<string[]>([]);
  readonly metTier = signal<string[]>([]);
  readonly unilateral = signal<'all' | 'unilateral' | 'bilateral'>('all');
  readonly sort = signal('popularity_desc');

  // Training Goal options sorted descending by frequency
  readonly goalOptions = computed(() => {
    const counts = this.filterOptions().counts?.goals;
    const base = [
      { value: 'hypertrophy', label: 'Hypertrophy' },
      { value: 'strength', label: 'Strength' },
      { value: 'endurance', label: 'Endurance' },
      { value: 'mobility', label: 'Mobility' },
      { value: 'power', label: 'Power' },
      { value: 'rehabilitation', label: 'Rehabilitation' },
      { value: 'core', label: 'Core Stability' },
    ];
    return base.sort((a, b) => {
      const cA = counts?.[a.value] || 0;
      const cB = counts?.[b.value] || 0;
      if (cB !== cA) return cB - cA;
      return a.label.localeCompare(b.label);
    });
  });

  // MET energy burn tier options sorted descending by frequency
  readonly metTierOptions = computed(() => {
    const counts = this.filterOptions().counts?.metTier;
    const base = [
      { value: 'moderate', label: 'Moderate', range: '3.0 - 6.0 METs' },
      { value: 'vigorous', label: 'Vigorous', range: '> 6.0 METs' },
      { value: 'light', label: 'Light', range: '< 3.0 METs' },
    ];
    return base.sort((a, b) => {
      const cA = counts?.[a.value] || 0;
      const cB = counts?.[b.value] || 0;
      if (cB !== cA) return cB - cA;
      return a.label.localeCompare(b.label);
    });
  });

  // Difficulty options
  readonly difficultyOptions = [
    { value: 'all', label: 'All Levels' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ];

  readonly selectedDifficulty = computed(() => {
    const lvls = this.difficulty();
    if (lvls.length === 0) return 'all';
    if (lvls.length === 1) return lvls[0];
    return 'custom';
  });

  // Sort options
  readonly sortOptions = [
    { value: 'popularity_desc', label: 'Most Popular' },
    { value: 'name_asc', label: 'Name (A-Z)' },
    { value: 'name_desc', label: 'Name (Z-A)' },
    { value: 'met_desc', label: 'Calorie Burn (High to Low)' },
    { value: 'met_asc', label: 'Calorie Burn (Low to High)' },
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
    force_type: [],
    difficulty: [],
    mechanic: [],
    category: [],
    bodyPart: [],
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
    return all.filter((m) => m.toLowerCase().includes(q) || this.formatMuscle(m).toLowerCase().includes(q));
  });

  readonly filteredSecondaryMuscles = computed(() => {
    const q = this.secondaryMuscleSearch().toLowerCase().trim();
    const all = this.filterOptions().secondaryMuscles;
    if (!q) return all;
    return all.filter((m) => m.toLowerCase().includes(q) || this.formatMuscle(m).toLowerCase().includes(q));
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
    push('bodyPart', 'Region', this.bodyPart(), (v) => this.formatBodyPart(v));
    push('muscle', 'Main', this.muscle(), (v) => this.formatMuscle(v));
    push('secondaryMuscle', 'Secondary', this.secondaryMuscle(), (v) => this.formatMuscle(v));
    push('equipment', 'Equipment', this.equipment(), (v) => this.formatEquipment(v));
    push('force_type', 'Force', this.forceType());
    push('difficulty', 'Difficulty', this.difficulty());
    push('mechanic', 'Mechanic', this.mechanic());
    push('category', 'Category', this.category());
    push('goals', 'Goal', this.goals());
    push('metTier', 'Energy', this.metTier(), (v) => {
      if (v === 'light') return 'Light (<3 METs)';
      if (v === 'moderate') return 'Moderate (3-6 METs)';
      if (v === 'vigorous') return 'Vigorous (>6 METs)';
      return this.capitalize(v);
    });
    if (this.unilateral() !== 'all') {
      chips.push({
        group: 'unilateral',
        label: 'Movement',
        value: this.unilateral() === 'unilateral' ? 'Unilateral' : 'Bilateral',
        rawValue: this.unilateral(),
      });
    }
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

  private readonly search$ = new Subject<{ query: string; reload: boolean }>();
  private searchSub?: Subscription;
  private querySub?: Subscription;
  private loadRequestId = 0;
  private readonly sortLookup: Record<string, { sortBy: string; sortAsc: boolean }> = {
    popularity_desc: { sortBy: 'popularity', sortAsc: false },
    name_asc: { sortBy: 'name', sortAsc: true },
    name_desc: { sortBy: 'name', sortAsc: false },
    met_desc: { sortBy: 'met', sortAsc: false },
    met_asc: { sortBy: 'met', sortAsc: true },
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
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    let initialized = false;
    let routeSetMuscle = false;
    let routeSetBodyPart = false;
    this.querySub = this.route.queryParams.subscribe((params) => {
      const muscleParam = params['muscle'];
      if (typeof muscleParam === 'string' && muscleParam.trim()) {
        this.muscle.set([muscleParam.trim()]);
        this.page.set(1);
        routeSetMuscle = true;
      } else if (routeSetMuscle) {
        this.muscle.set([]);
        this.page.set(1);
        routeSetMuscle = false;
      }
      const bodyPartParam = params['body_part'] || params['bodyPart'];
      if (typeof bodyPartParam === 'string' && bodyPartParam.trim()) {
        this.bodyPart.set([bodyPartParam.trim()]);
        this.page.set(1);
        routeSetBodyPart = true;
      } else if (routeSetBodyPart) {
        this.bodyPart.set([]);
        this.page.set(1);
        routeSetBodyPart = false;
      }
      if (initialized) {
        void this.load();
      }
    });
    initialized = true;
    this.searchSub = this.search$
      .pipe(debounceTime(350))
      .subscribe(({ query, reload }) => {
        if (!reload || query !== this.search()) return;
        this.page.set(1);
        void this.load();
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
    const next = value ?? '';
    if (next === this.search()) return;
    this.search.set(next);
    this.search$.next({ query: next, reload: true });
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

  setDifficulty(difficultyValue: string) {
    if (difficultyValue === 'all') {
      this.difficulty.set([]);
    } else {
      this.difficulty.set([difficultyValue]);
    }
    this.onFilterChange();
  }

  setUnilateral(mode: 'all' | 'unilateral' | 'bilateral') {
    this.unilateral.set(mode);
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
      case 'force_type': sig = this.forceType; break;
      case 'difficulty': sig = this.difficulty; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
      case 'bodyPart': sig = this.bodyPart; break;
      case 'goals': sig = this.goals; break;
      case 'metTier': sig = this.metTier; break;
    }
    if (!sig) return;
    const current = sig();
    const has = current.includes(value);
    sig.set(has ? current.filter((v) => v !== value) : [...current, value]);
    this.onFilterChange();
  }

  removeFilter(group: string, rawValue: string) {
    if (group === 'unilateral') {
      this.unilateral.set('all');
      this.onFilterChange();
      return;
    }
    let sig: WritableSignal<string[]> | null = null;
    switch (group) {
      case 'muscle': sig = this.muscle; break;
      case 'secondaryMuscle': sig = this.secondaryMuscle; break;
      case 'equipment': sig = this.equipment; break;
      case 'force_type': sig = this.forceType; break;
      case 'difficulty': sig = this.difficulty; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
      case 'bodyPart': sig = this.bodyPart; break;
      case 'goals': sig = this.goals; break;
      case 'metTier': sig = this.metTier; break;
    }
    if (sig) {
      sig.set(sig().filter((v) => v !== rawValue));
      this.onFilterChange();
    }
  }

  clearFilter(group: string) {
    if (group === 'unilateral') {
      this.unilateral.set('all');
      this.onFilterChange();
      return;
    }
    let sig: WritableSignal<string[]> | null = null;
    switch (group) {
      case 'muscle': sig = this.muscle; break;
      case 'secondaryMuscle': sig = this.secondaryMuscle; break;
      case 'equipment': sig = this.equipment; break;
      case 'force_type': sig = this.forceType; break;
      case 'difficulty': sig = this.difficulty; break;
      case 'mechanic': sig = this.mechanic; break;
      case 'category': sig = this.category; break;
      case 'bodyPart': sig = this.bodyPart; break;
      case 'goals': sig = this.goals; break;
      case 'metTier': sig = this.metTier; break;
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
    this.forceType.set([]);
    this.difficulty.set([]);
    this.mechanic.set([]);
    this.category.set([]);
    this.bodyPart.set([]);
    this.goals.set([]);
    this.metTier.set([]);
    this.unilateral.set('all');
    this.equipmentSearch.set('');
    this.muscleSearch.set('');
    this.secondaryMuscleSearch.set('');
    this.search.set('');
    this.search$.next({ query: '', reload: false });
    this.sort.set('popularity_desc');
    this.page.set(1);
    void this.load();
  }

  hasActiveFilters(): boolean {
    return (
      this.muscle().length > 0 ||
      this.secondaryMuscle().length > 0 ||
      this.equipment().length > 0 ||
      this.forceType().length > 0 ||
      this.difficulty().length > 0 ||
      this.mechanic().length > 0 ||
      this.category().length > 0 ||
      this.bodyPart().length > 0 ||
      this.goals().length > 0 ||
      this.metTier().length > 0 ||
      this.unilateral() !== 'all' ||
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
    return formatEquipmentName(eq);
  }

  openDetail(exercise: DbExercise) {
    this.router.navigate(['/exercises', exercise.id]);
  }

  async load() {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const sort = this.sortLookup[this.sort()] ?? { sortBy: 'popularity', sortAsc: false };
      const result = await this.exerciseService.getExercises({
        page: this.page(),
        pageSize: this.pageSize,
        search: this.search(),
        muscle: this.muscle(),
        secondaryMuscle: this.secondaryMuscle(),
        equipment: this.equipment(),
        force_type: this.forceType(),
        difficulty: this.difficulty(),
        mechanic: this.mechanic(),
        category: this.category(),
        bodyPart: this.bodyPart(),
        goals: this.goals(),
        metTier: this.metTier(),
        unilateral: this.unilateral(),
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

  getEquipmentCount(eq: string): number {
    return this.filterOptions().counts?.equipment?.[eq] || this.filterOptions().equipmentCounts?.[eq] || 0;
  }

  getMuscleCount(m: string): number {
    return this.filterOptions().counts?.muscles?.[m] || 0;
  }

  getSecondaryMuscleCount(sm: string): number {
    return this.filterOptions().counts?.secondaryMuscles?.[sm] || 0;
  }

  getCategoryCount(c: string): number {
    return this.filterOptions().counts?.category?.[c] || 0;
  }

  getDifficultyCount(diff: string): number {
    return this.filterOptions().counts?.difficulty?.[diff] || 0;
  }

  getForceTypeCount(f: string): number {
    return this.filterOptions().counts?.force_type?.[f] || 0;
  }

  getMechanicCount(mech: string): number {
    return this.filterOptions().counts?.mechanic?.[mech] || 0;
  }

  getGoalCount(g: string): number {
    return this.filterOptions().counts?.goals?.[g] || 0;
  }

  getBodyPartCount(bp: string): number {
    return this.filterOptions().counts?.bodyPart?.[bp] || 0;
  }

  formatBodyPart(bp: string): string {
    const map: Record<string, string> = {
      upper_legs: 'Upper Legs',
      back: 'Back',
      core: 'Core & Abs',
      shoulders: 'Shoulders',
      upper_arms: 'Upper Arms',
      chest: 'Chest',
      full_body: 'Full Body',
      lower_legs: 'Lower Legs',
      lower_arms: 'Lower Arms',
    };
    return map[bp] || this.capitalize(bp.replace(/_/g, ' '));
  }

  getMetTierCount(tier: string): number {
    return this.filterOptions().counts?.metTier?.[tier] || 0;
  }

  getUnilateralCount(type: 'unilateral' | 'bilateral'): number {
    return this.filterOptions().counts?.unilateral?.[type] || 0;
  }

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
  }

  equipmentImg(eq: string): string | null {
    return getEquipmentImageUrl(eq);
  }

  formatMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }

  muscleImg(muscle: string): string | null {
    return getMuscleImageUrl(muscle);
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
