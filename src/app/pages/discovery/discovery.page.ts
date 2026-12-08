import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Subject } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import {
  DiscoveryFilterOptions,
  DbWorkoutProgramWithStats,
  ProgramQuery,
  ProgramService,
  ProgramSortBy,
} from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ProfileService } from '../../services/profile.service';
import { ToastService } from '../../services/toast.service';
import { getProgramDurationWeeks } from '../../services/program-generator/models/generator.types';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { getEquipmentImageUrl } from '../../shared/asset-urls';
import { equipmentIcon, formatEquipmentName, registerCustomEquipmentIcons } from '../../shared/equipment-icons';

export type DiscoverViewMode = 'discover' | 'my-programs' | 'saved';

interface ActiveFilterChip {
  group: string;
  label: string;
  value: string;
  rawValue: string;
}

const EMPTY_FILTER_OPTIONS: DiscoveryFilterOptions = {
  total: 0,
  goals: {},
  difficulty: {},
  durations: {},
  daysBucket: {},
  splitType: {},
  equipment: {},
  focusMuscles: {},
  volumeLevel: {},
  sessionLength: {},
  exerciseVolume: {},
  features: {},
  creatorTier: {},
};

const GOAL_LABELS: Record<string, string> = {
  hypertrophy: 'Hypertrophy',
  strength: 'Strength',
  'fat-loss': 'Fat Loss',
  endurance: 'Endurance',
  power: 'Power',
  'general-fitness': 'General Fitness',
};

const SPLIT_LABELS: Record<string, string> = {
  ppl: 'Push / Pull / Legs',
  'upper-lower': 'Upper / Lower',
  'full-body': 'Full Body',
  arnold: 'Arnold Split',
  phul: 'PHUL',
  bro: 'Bro Split',
};

@Component({
  selector: 'app-discovery',
  templateUrl: './discovery.page.html',
  styleUrls: ['./discovery.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class DiscoveryPage implements OnInit {
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  private profileService = inject(ProfileService);
  private toastService = inject(ToastService);
  private modalCtrl = inject(ModalController);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  readonly pageSize = 12;
  loading = signal(false);
  error = signal<string | null>(null);

  isLoggedIn = signal<boolean>(!!this.authService.session);
  viewMode = signal<DiscoverViewMode>('discover');

  programs = signal<DbWorkoutProgramWithStats[]>([]);
  totalPrograms = signal(0);
  createdPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  savedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  page = signal(1);
  bookmarkedIds = signal<Set<string>>(new Set());

  // Filter signals
  searchTerm = signal('');
  followingOnly = signal(false);
  selectedGoals = signal<string[]>([]);
  selectedDifficulties = signal<string[]>([]);
  selectedDurations = signal<number[]>([]);
  selectedSplitTypes = signal<string[]>([]);
  selectedEquipment = signal<string[]>([]);
  selectedSort = signal<ProgramSortBy>('newest');

  // Open dropdown & searchable dropdown inputs
  openDropdown = signal<string | null>(null);
  equipmentSearch = signal('');

  // Server counts for Discover tab
  serverFilterOptions = signal<DiscoveryFilterOptions>(EMPTY_FILTER_OPTIONS);

  readonly sortOptions: ReadonlyArray<{ value: ProgramSortBy; label: string }> = [
    { value: 'newest', label: 'Newest First' },
    { value: 'most_cloned', label: 'Most Popular (Clones)' },
    { value: 'most_bookmarked', label: 'Most Saved' },
    { value: 'recently_updated', label: 'Recently Updated' },
    { value: 'oldest', label: 'Oldest First' },
    { value: 'title_asc', label: 'Title (A-Z)' },
    { value: 'title_desc', label: 'Title (Z-A)' },
    { value: 'days_desc', label: 'Days / Week (High-Low)' },
    { value: 'days_asc', label: 'Days / Week (Low-High)' },
    { value: 'exercises_desc', label: 'Most Exercises' },
  ];

  readonly difficultyOptions = [
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ];

  readonly durationOptions = [
    { value: 1, label: '1-Week Split' },
    { value: 4, label: '4 Weeks' },
    { value: 8, label: '8 Weeks' },
    { value: 12, label: '12 Weeks' },
  ];

  readonly splitTypeOptions = [
    { value: 'ppl', label: 'Push / Pull / Legs' },
    { value: 'upper-lower', label: 'Upper / Lower' },
    { value: 'full-body', label: 'Full Body' },
    { value: 'arnold', label: 'Arnold Split' },
    { value: 'phul', label: 'PHUL' },
    { value: 'bro', label: 'Bro Split' },
  ];

  // Computed active counts depending on viewMode (Discover server vs My Programs/Saved local)
  activeFilterOptions = computed<DiscoveryFilterOptions>(() => {
    const mode = this.viewMode();
    if (mode === 'discover') {
      return this.serverFilterOptions();
    }
    const source = mode === 'my-programs' ? this.createdPrograms() : this.savedPrograms();
    return this.computeLocalFilterOptions(source);
  });

  goalOptions = computed(() => {
    const counts = this.activeFilterOptions().goals;
    const keys = new Set([...Object.keys(GOAL_LABELS), ...Object.keys(counts)]);
    return Array.from(keys)
      .map((value) => ({
        value,
        label: GOAL_LABELS[value] || this.formatTokenLabel(value),
        count: counts[value] || 0,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  });

  equipmentList = computed(() => {
    const counts = this.activeFilterOptions().equipment;
    return Object.keys(counts).sort(
      (a, b) => (counts[b] || 0) - (counts[a] || 0) || this.formatEquipment(a).localeCompare(this.formatEquipment(b))
    );
  });

  filteredEquipment = computed(() => {
    const q = this.equipmentSearch().toLowerCase().trim();
    const all = this.equipmentList();
    if (!q) return all;
    return all.filter(
      (eq) => eq.toLowerCase().includes(q) || this.formatEquipment(eq).toLowerCase().includes(q)
    );
  });

  currentSortLabel = computed(() => {
    const current = this.selectedSort();
    return this.sortOptions.find((s) => s.value === current)?.label || 'Newest First';
  });

  selectedChips = computed<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    const push = (group: string, label: string, values: string[], formatter?: (v: string) => string) => {
      for (const v of values) {
        chips.push({
          group,
          label,
          value: formatter ? formatter(v) : this.capitalize(v),
          rawValue: v,
        });
      }
    };

    if (this.viewMode() === 'discover' && this.followingOnly()) {
      chips.push({ group: 'following', label: 'Feed', value: 'Following Only', rawValue: 'following' });
    }
    push('goals', 'Goal', this.selectedGoals(), (v) => GOAL_LABELS[v] || this.formatTokenLabel(v));
    push('difficulty', 'Level', this.selectedDifficulties());
    push(
      'duration',
      'Duration',
      this.selectedDurations().map(String),
      (v) => (v === '1' ? '1-Week Split' : `${v} Weeks`)
    );
    push('split', 'Split', this.selectedSplitTypes(), (v) => SPLIT_LABELS[v] || this.formatTokenLabel(v));
    push('equipment', 'Equipment', this.selectedEquipment(), (v) => this.formatEquipment(v));
    return chips;
  });

  filteredPersonalPrograms = computed(() => {
    const mode = this.viewMode();
    if (mode === 'discover') return [];
    const source = mode === 'my-programs' ? this.createdPrograms() : this.savedPrograms();
    return this.filterAndSortProgramsLocally(source);
  });

  displayedPrograms = computed(() => {
    if (this.viewMode() === 'discover') {
      return this.programs();
    }
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredPersonalPrograms().slice(start, start + this.pageSize);
  });

  displayedTotal = computed(() =>
    this.viewMode() === 'discover' ? this.totalPrograms() : this.filteredPersonalPrograms().length
  );

  totalPages = computed(() =>
    Math.max(1, Math.ceil(this.displayedTotal() / this.pageSize))
  );

  paginationItems = computed(() =>
    generatePagination(this.page(), this.totalPages())
  );

  rangeStart = computed(() =>
    this.displayedTotal() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1
  );

  rangeEnd = computed(() =>
    Math.min(this.page() * this.pageSize, this.displayedTotal())
  );

  hasActiveFilters = computed(() =>
    this.searchTerm().trim() !== '' ||
    this.selectedChips().length > 0 ||
    this.selectedSort() !== 'newest'
  );

  private createdLoaded = false;
  private savedLoaded = false;
  private discoverLoaded = false;
  private initialized = false;
  private lastMutationVersion = this.programService.mutationVersion;
  private loadRequestId = 0;
  private readonly search$ = new Subject<{ query: string; reload: boolean }>();

  private readonly onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.filter-dd-wrapper')) {
      return;
    }
    if (this.openDropdown()) {
      this.openDropdown.set(null);
    }
  };

  constructor() {
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    document.addEventListener('click', this.onDocClick);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('click', this.onDocClick);
    });

    this.search$
      .pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ query, reload }) => {
        if (!reload || query !== this.searchTerm()) return;
        this.triggerFilterReload();
      });

    void this.initDiscovery();

    this.authService.avatarUrl$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.initialized) return;
        const loggedIn = !!this.authService.session;
        const wasLoggedIn = this.isLoggedIn();
        this.isLoggedIn.set(loggedIn);

        if (!loggedIn) {
          this.createdPrograms.set([]);
          this.savedPrograms.set([]);
          this.createdLoaded = false;
          this.savedLoaded = false;
          this.bookmarkedIds.set(new Set());
          this.followingOnly.set(false);
          if (this.viewMode() !== 'discover') {
            this.viewMode.set('discover');
            this.page.set(1);
            void this.loadActiveView(true);
          } else {
            this.page.set(1);
            void this.loadActiveView(true);
          }
        } else if (!wasLoggedIn) {
          this.createdLoaded = false;
          this.savedLoaded = false;
          void this.loadActiveView(true);
        }
      });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (!this.initialized) return;
        const requestedView = params.get('view');
        const nextMode: DiscoverViewMode =
          this.isLoggedIn() && (requestedView === 'my-programs' || requestedView === 'saved')
            ? requestedView
            : 'discover';
        if (nextMode !== this.viewMode()) {
          this.viewMode.set(nextMode);
          this.page.set(1);
          void this.loadActiveView();
        }
      });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        filter((event) => event.urlAfterRedirects.startsWith('/tabs/discovery')),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        if (!this.initialized) return;
        this.isLoggedIn.set(!!this.authService.session);
        if (this.programService.mutationVersion !== this.lastMutationVersion) {
          this.discoverLoaded = false;
          this.createdLoaded = false;
          this.savedLoaded = false;
          void this.loadActiveView(true);
        }
      });
  }

  private async initDiscovery() {
    await this.syncAuthAndQueryParam();
    this.initialized = true;
    await Promise.all([
      this.loadFilterOptions(),
      this.loadActiveView(true),
    ]);
  }

  private async loadFilterOptions() {
    const opts = await this.programService.getDiscoveryFilterOptions();
    this.serverFilterOptions.set(opts);
  }

  private async syncAuthAndQueryParam() {
    if (!this.authService.session) {
      try {
        await this.authService.refreshSession();
      } catch {}
    }
    const loggedIn = !!this.authService.session;
    this.isLoggedIn.set(loggedIn);
    const requestedView = this.route.snapshot.queryParamMap.get('view');
    if (loggedIn && (requestedView === 'my-programs' || requestedView === 'saved')) {
      this.viewMode.set(requestedView);
    } else if (!loggedIn) {
      this.viewMode.set('discover');
    }
  }

  setViewMode(mode: DiscoverViewMode) {
    if ((mode === 'my-programs' || mode === 'saved') && !this.isLoggedIn()) {
      return;
    }
    if (this.viewMode() === mode) return;
    this.openDropdown.set(null);
    this.viewMode.set(mode);
    this.page.set(1);
    void this.loadActiveView();
  }

  async loadActiveView(force = false) {
    const mode = this.viewMode();
    if (mode === 'discover') {
      if (!force && this.discoverLoaded) return;
      await this.loadPrograms();
    } else {
      if (!force && ((mode === 'my-programs' && this.createdLoaded) || (mode === 'saved' && this.savedLoaded))) {
        return;
      }
      await this.loadPersonalPrograms(mode);
    }
  }

  async loadPrograms() {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);

    try {
      let authorIds: string[] | undefined = undefined;
      if (this.followingOnly()) {
        const currentUser = this.authService.user;
        if (!currentUser) {
          this.programs.set([]);
          this.totalPrograms.set(0);
          this.loading.set(false);
          return;
        }
        const followed = await this.profileService.getFollowingUserIds(currentUser.id);
        if (requestId !== this.loadRequestId) return;
        if (followed.length === 0) {
          this.programs.set([]);
          this.totalPrograms.set(0);
          this.loading.set(false);
          return;
        }
        authorIds = followed;
      }

      const query: ProgramQuery = {
        page: this.page(),
        pageSize: this.pageSize,
        search: this.searchTerm(),
        difficulty: this.selectedDifficulties(),
        goal: this.selectedGoals(),
        durations: this.selectedDurations(),
        splitTypes: this.selectedSplitTypes(),
        equipment: this.selectedEquipment(),
        authorIds,
        sortBy: this.selectedSort(),
        sortAsc: this.selectedSort() === 'oldest' || this.selectedSort() === 'title_asc' || this.selectedSort() === 'days_asc',
      };

      const [pageResult, bookmarkSet] = await Promise.all([
        this.programService.getPublicPrograms(query),
        this.programService.getUserBookmarkIds(),
      ]);

      if (requestId !== this.loadRequestId) return;

      const currentUser = this.authService.user;
      const currentAvatar =
        this.authService.avatarUrl$.value ||
        (currentUser?.user_metadata?.['avatar_url'] as string | undefined);
      const rawUser = (currentUser?.user_metadata?.['username'] as string | undefined) || null;
      const currentUsername = rawUser ? rawUser.replace(/^@/, '') : null;
      const currentFormattedName = currentUsername ? `@${currentUsername}` : null;

      const enriched = (pageResult.programs || []).map((p) => {
        if (currentUser && p.author_id === currentUser.id) {
          return {
            ...p,
            author_name: currentFormattedName || p.author_name,
            author_username: currentUsername || p.author_username,
            author_avatar: currentAvatar || p.author_avatar,
          };
        }
        return p;
      });

      this.programs.set(enriched);
      this.totalPrograms.set(pageResult.total);
      this.bookmarkedIds.set(bookmarkSet);
      this.discoverLoaded = true;
      this.lastMutationVersion = this.programService.mutationVersion;
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to discover programs');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  async loadPersonalPrograms(targetMode: 'my-programs' | 'saved' = this.viewMode() === 'saved' ? 'saved' : 'my-programs') {
    if (!this.authService.user) {
      this.viewMode.set('discover');
      await this.loadPrograms();
      return;
    }

    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      if (targetMode === 'my-programs') {
        const created = await this.programService.getUserPrograms();
        if (requestId !== this.loadRequestId) return;
        this.createdPrograms.set(created ?? []);
        this.createdLoaded = true;
      } else {
        const saved = await this.programService.getSavedPrograms();
        if (requestId !== this.loadRequestId) return;
        this.savedPrograms.set(saved ?? []);
        this.bookmarkedIds.update((prev) => {
          const next = new Set(prev);
          (saved ?? []).forEach((p) => next.add(p.id));
          return next;
        });
        this.savedLoaded = true;
      }
      this.lastMutationVersion = this.programService.mutationVersion;
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to load programs');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  toggleDropdown(name: string) {
    this.openDropdown.set(this.openDropdown() === name ? null : name);
  }

  onSearchChange(value: string | undefined | null) {
    const next = value ?? '';
    if (next === this.searchTerm()) return;
    this.searchTerm.set(next);
    this.search$.next({ query: next, reload: true });
  }

  onEquipmentSearchChange(event: Event) {
    this.equipmentSearch.set((event.target as HTMLInputElement)?.value || '');
  }

  toggleFollowingOnly() {
    this.followingOnly.set(!this.followingOnly());
    this.triggerFilterReload();
  }

  toggleOption(group: string, value: string) {
    if (group === 'duration') {
      const num = Number(value);
      const curr = this.selectedDurations();
      this.selectedDurations.set(curr.includes(num) ? curr.filter((x) => x !== num) : [...curr, num]);
      this.triggerFilterReload();
      return;
    }

    const sig = this.getArraySignal(group);
    if (!sig) return;
    const curr = sig();
    sig.set(curr.includes(value) ? curr.filter((v) => v !== value) : [...curr, value]);
    this.triggerFilterReload();
  }

  removeFilter(group: string, rawValue: string) {
    if (group === 'following') {
      this.followingOnly.set(false);
      this.triggerFilterReload();
      return;
    }
    if (group === 'duration') {
      const num = Number(rawValue);
      this.selectedDurations.set(this.selectedDurations().filter((x) => x !== num));
      this.triggerFilterReload();
      return;
    }
    const sig = this.getArraySignal(group);
    if (!sig) return;
    sig.set(sig().filter((v) => v !== rawValue));
    this.triggerFilterReload();
  }

  clearFilter(group: string) {
    if (group === 'following') {
      this.followingOnly.set(false);
    } else if (group === 'duration') {
      this.selectedDurations.set([]);
    } else {
      this.getArraySignal(group)?.set([]);
    }
    this.triggerFilterReload();
  }

  setSort(sort: ProgramSortBy) {
    this.selectedSort.set(sort);
    this.openDropdown.set(null);
    this.triggerFilterReload();
  }

  setPage(p: number) {
    if (p < 1 || p > this.totalPages()) return;
    this.page.set(p);
    if (this.viewMode() === 'discover') {
      void this.loadPrograms();
    }
  }

  openJumpPrompt(suggested?: number) {
    promptGoToPage(
      this.modalCtrl,
      this.totalPages(),
      this.page(),
      suggested,
      (p) => this.setPage(p)
    );
  }

  resetFilters() {
    this.searchTerm.set('');
    this.search$.next({ query: '', reload: false });
    this.followingOnly.set(false);
    this.selectedGoals.set([]);
    this.selectedDifficulties.set([]);
    this.selectedDurations.set([]);
    this.selectedSplitTypes.set([]);
    this.selectedEquipment.set([]);
    this.selectedSort.set('newest');
    this.equipmentSearch.set('');
    this.openDropdown.set(null);
    this.triggerFilterReload();
  }

  private triggerFilterReload() {
    this.page.set(1);
    if (this.viewMode() === 'discover') {
      void this.loadPrograms();
    }
  }

  private getArraySignal(group: string): WritableSignal<string[]> | null {
    const map: Record<string, WritableSignal<string[]>> = {
      goals: this.selectedGoals,
      difficulty: this.selectedDifficulties,
      split: this.selectedSplitTypes,
      equipment: this.selectedEquipment,
    };
    return map[group] || null;
  }

  // Option count & media helpers
  getCount(bucket: keyof Omit<DiscoveryFilterOptions, 'total'>, key: string | number): number {
    const rec = this.activeFilterOptions()[bucket];
    return rec?.[String(key)] || 0;
  }

  equipmentImg(eq: string): string | null {
    return getEquipmentImageUrl(eq);
  }

  equipmentIconName(eq: string): string {
    return equipmentIcon(eq);
  }

  formatEquipment(eq: string): string {
    return formatEquipmentName(eq);
  }

  capitalize(value: string): string {
    if (!value) return '';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  private formatTokenLabel(token: string): string {
    return token
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Local filtering/sorting/counts for My Programs & Saved views
  private computeLocalFilterOptions(source: DbWorkoutProgramWithStats[]): DiscoveryFilterOptions {
    const opts: DiscoveryFilterOptions = {
      total: source.length,
      goals: {},
      difficulty: {},
      durations: {},
      daysBucket: {},
      splitType: {},
      equipment: {},
      focusMuscles: {},
      volumeLevel: {},
      sessionLength: {},
      exerciseVolume: {},
      features: {
        supersets: 0,
        rpe_targets: 0,
        tempo: 0,
        amrap_final: 0,
        include_warmup: 0,
        periodized: 0,
      },
      creatorTier: {},
    };
    const inc = (rec: Record<string, number>, k: string) => {
      if (k) rec[k] = (rec[k] || 0) + 1;
    };

    for (const p of source) {
      const gs = p.generator_settings;
      if (p.difficulty) inc(opts.difficulty, p.difficulty.toLowerCase());
      for (const g of p.goal_category || []) inc(opts.goals, g.toLowerCase());
      const dur = getProgramDurationWeeks(gs);
      inc(opts.durations, String(dur));

      if ((p.day_count || 0) > 0) {
        const d = p.day_count;
        inc(opts.daysBucket, d <= 2 ? '1-2' : d === 3 ? '3' : d === 4 ? '4' : d === 5 ? '5' : '6+');
      }
      if (gs?.split_type) inc(opts.splitType, String(gs.split_type).toLowerCase());
      for (const eq of gs?.equipment || []) inc(opts.equipment, eq.toLowerCase().replace(/-/g, '_'));
      for (const m of gs?.focus_muscles || []) inc(opts.focusMuscles, m.toLowerCase().replace(/-/g, '_'));
      if (gs?.volume_level) inc(opts.volumeLevel, String(gs.volume_level).toLowerCase());
      if (gs?.session_time_minutes && gs.session_time_minutes > 0) {
        const sm = gs.session_time_minutes;
        inc(opts.sessionLength, sm <= 45 ? 'short' : sm <= 60 ? 'standard' : 'long');
      }
      const exCount = p.exercise_count || 0;
      inc(opts.exerciseVolume, exCount < 15 ? 'compact' : exCount <= 30 ? 'standard' : 'high');

      if (gs?.supersets) opts.features['supersets']++;
      if (gs?.rpe_targets) opts.features['rpe_targets']++;
      if (gs?.tempo) opts.features['tempo']++;
      if (gs?.amrap_final) opts.features['amrap_final']++;
      if (gs?.include_warmup) opts.features['include_warmup']++;
      if (dur > 1 || gs?.periodization_model === 'block' || gs?.periodization_model === 'undulating') {
        opts.features['periodized']++;
      }
      inc(opts.creatorTier, (p.author_tier || 'free').toLowerCase());
    }
    return opts;
  }

  private filterAndSortProgramsLocally(source: DbWorkoutProgramWithStats[]): DbWorkoutProgramWithStats[] {
    const q = this.searchTerm().trim().toLowerCase();
    const goals = this.selectedGoals();
    const diffs = this.selectedDifficulties();
    const durs = this.selectedDurations();
    const splits = this.selectedSplitTypes();
    const eqs = this.selectedEquipment();

    const filtered = source.filter((p) => {
      if (q) {
        const hay = `${p.title || ''} ${p.description || ''} ${p.author_name || ''} ${p.author_username || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (goals.length > 0 && !(p.goal_category || []).some((g) => goals.includes(g.toLowerCase()))) return false;
      if (diffs.length > 0 && !diffs.includes((p.difficulty || '').toLowerCase())) return false;

      const gs = p.generator_settings;
      const dur = getProgramDurationWeeks(gs);
      if (durs.length > 0 && !durs.includes(dur)) return false;
      if (splits.length > 0 && !splits.includes((gs?.split_type || '').toLowerCase())) return false;

      if (eqs.length > 0) {
        const pEq = (gs?.equipment || []).map((e) => e.toLowerCase().replace(/-/g, '_'));
        if (!pEq.some((e) => eqs.includes(e))) return false;
      }
      return true;
    });

    const sortBy = this.selectedSort();
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'most_cloned':
          return (b.clone_count || 0) - (a.clone_count || 0) || (b.bookmark_count || 0) - (a.bookmark_count || 0);
        case 'most_bookmarked':
          return (b.bookmark_count || 0) - (a.bookmark_count || 0) || (b.clone_count || 0) - (a.clone_count || 0);
        case 'oldest':
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case 'recently_updated':
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        case 'title_asc':
          return (a.title || '').localeCompare(b.title || '');
        case 'title_desc':
          return (b.title || '').localeCompare(a.title || '');
        case 'days_desc':
          return (b.day_count || 0) - (a.day_count || 0) || (b.exercise_count || 0) - (a.exercise_count || 0);
        case 'days_asc':
          return (a.day_count || 0) - (b.day_count || 0) || (a.exercise_count || 0) - (b.exercise_count || 0);
        case 'exercises_desc':
          return (b.exercise_count || 0) - (a.exercise_count || 0);
        case 'newest':
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });
  }

  goToBuilder() {
    void this.router.navigate(['/programs', 'new']);
  }

  isOwner(program: DbWorkoutProgramWithStats): boolean {
    return !!this.authService.user && this.authService.user.id === program.author_id;
  }

  isBookmarked(programId: string): boolean {
    return this.bookmarkedIds().has(programId);
  }

  openProgram(program: DbWorkoutProgramWithStats) {
    void this.router.navigate(['/programs', program.id]);
  }

  async duplicateProgram(program: DbWorkoutProgramWithStats) {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to duplicate programs');
      return;
    }

    this.loading.set(true);
    try {
      await this.programService.cloneProgram(program.id);
      await this.toastService.success('Program copied to My Programs!');
      this.programs.update((list) =>
        list.map((p) =>
          p.id === program.id ? { ...p, clone_count: (p.clone_count || 0) + 1 } : p
        )
      );
      this.createdLoaded = false;
      if (this.viewMode() === 'my-programs') {
        await this.loadPersonalPrograms('my-programs');
      }
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to duplicate program'
      );
    } finally {
      this.loading.set(false);
    }
  }

  private readonly busyBookmarkIds = new Set<string>();

  async bookmarkProgram(program: DbWorkoutProgramWithStats) {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to save programs');
      return;
    }
    if (this.busyBookmarkIds.has(program.id)) return;
    this.busyBookmarkIds.add(program.id);

    try {
      await this.programService.bookmarkProgram(program.id);
      this.bookmarkedIds.update((set) => {
        const next = new Set(set);
        next.add(program.id);
        return next;
      });
      this.programs.update((list) =>
        list.map((p) =>
          p.id === program.id
            ? { ...p, bookmark_count: (p.bookmark_count || 0) + 1 }
            : p
        )
      );
      this.savedLoaded = false;
      await this.toastService.success('Saved to your programs');
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to save program'
      );
    } finally {
      this.busyBookmarkIds.delete(program.id);
    }
  }

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
    if (this.busyBookmarkIds.has(program.id)) return;
    this.busyBookmarkIds.add(program.id);

    try {
      await this.programService.unbookmarkProgram(program.id);
      this.bookmarkedIds.update((set) => {
        const next = new Set(set);
        next.delete(program.id);
        return next;
      });
      this.programs.update((list) =>
        list.map((p) =>
          p.id === program.id
            ? { ...p, bookmark_count: Math.max(0, (p.bookmark_count || 1) - 1) }
            : p
        )
      );
      this.savedPrograms.update((list) => list.filter((p) => p.id !== program.id));
      if (this.page() > this.totalPages()) {
        this.page.set(this.totalPages());
      }
      await this.toastService.success('Removed from saved');
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to remove bookmark'
      );
    } finally {
      this.busyBookmarkIds.delete(program.id);
    }
  }

  async togglePublic(program: DbWorkoutProgramWithStats) {
    this.loading.set(true);
    try {
      await this.programService.updateProgram(program.id, {
        is_public: !program.is_public,
      });
      const toggleFn = (list: DbWorkoutProgramWithStats[]) =>
        list.map((p) => (p.id === program.id ? { ...p, is_public: !p.is_public } : p));
      this.programs.update(toggleFn);
      this.createdPrograms.update(toggleFn);
      await this.toastService.success(
        program.is_public ? 'Program is now private' : 'Program is now public'
      );
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to update program'
      );
    } finally {
      this.loading.set(false);
    }
  }

  async deleteProgram(program: DbWorkoutProgramWithStats) {
    const confirmed = await this.showConfirm(
      'Delete Program',
      `Delete "${program.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    this.loading.set(true);
    try {
      await this.programService.deleteProgram(program.id);
      this.programs.update((list) => list.filter((p) => p.id !== program.id));
      this.createdPrograms.update((list) => list.filter((p) => p.id !== program.id));
      this.totalPrograms.update((total) => Math.max(0, total - 1));
      if (this.page() > this.totalPages()) {
        this.page.set(this.totalPages());
      }
      await this.toastService.success('Program deleted');
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to delete program'
      );
    } finally {
      this.loading.set(false);
    }
  }

  private showConfirm(header: string, message: string): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const settle = (value: boolean) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };
      const alert = document.createElement('ion-alert');
      alert.header = header;
      alert.message = message;
      alert.buttons = [
        { text: 'Cancel', role: 'cancel', handler: () => settle(false) },
        { text: 'Confirm', role: 'destructive', handler: () => settle(true) },
      ];
      alert.cssClass = 'custom-alert';
      document.body.appendChild(alert);
      alert.present().then(() => {
        alert.onDidDismiss().then(() => {
          settle(false);
          alert.remove();
        });
      });
    });
  }
}
