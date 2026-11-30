import { Component, signal, OnInit, inject, computed } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { ProgramService, DbWorkoutProgramWithStats, ProgramQuery } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ProfileService } from '../../services/profile.service';
import { ToastService } from '../../services/toast.service';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-discovery',
  templateUrl: './discovery.page.html',
  styleUrls: ['./discovery.page.scss'],
  standalone: false,
})
export class DiscoveryPage implements OnInit {
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  private profileService = inject(ProfileService);
  private toastService = inject(ToastService);
  private modalCtrl = inject(ModalController);
  private router = inject(Router);

  readonly pageSize = 12;
  loading = signal(false);
  error = signal<string | null>(null);

  programs = signal<DbWorkoutProgramWithStats[]>([]);
  totalPrograms = signal(0);
  page = signal(1);

  searchTerm = signal('');
  activeGoal = signal<string>('all');
  selectedDifficulty = signal<string>('all');
  selectedSort = signal<'newest' | 'most_cloned' | 'most_bookmarked'>('newest');
  bookmarkedIds = signal<Set<string>>(new Set());

  readonly goalTabs = [
    { value: 'all', label: 'All Programs', icon: 'compass-outline' },
    { value: 'following', label: 'Following Feed', icon: 'people-outline' },
    { value: 'hypertrophy', label: 'Hypertrophy', icon: 'fitness-outline' },
    { value: 'strength', label: 'Strength', icon: 'barbell-outline' },
    { value: 'fat-loss', label: 'Fat Loss', icon: 'flame-outline' },
    { value: 'endurance', label: 'Endurance', icon: 'speedometer-outline' },
  ];

  readonly difficultyFilters = [
    { value: 'all', label: 'All Levels' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ];

  readonly sortOptions = [
    { value: 'newest', label: 'Newest' },
    { value: 'most_cloned', label: 'Most Popular' },
    { value: 'most_bookmarked', label: 'Most Saved' },
  ] as const;

  totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalPrograms() / this.pageSize))
  );

  pages = computed(() => {
    const total = this.totalPages();
    const current = this.page();
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, current - Math.floor(maxVisible / 2));
    let end = Math.min(total, start + maxVisible - 1);
    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  });

  paginationItems = computed(() =>
    generatePagination(this.page(), this.totalPages())
  );

  rangeStart = computed(() =>
    this.totalPrograms() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1
  );

  rangeEnd = computed(() =>
    Math.min(this.page() * this.pageSize, this.totalPrograms())
  );

  hasActiveFilters = computed(() =>
    this.searchTerm().trim() !== '' ||
    this.activeGoal() !== 'all' ||
    this.selectedDifficulty() !== 'all' ||
    this.selectedSort() !== 'newest'
  );

  ngOnInit() {
    this.loadPrograms();

    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.loadPrograms();
      });
  }

  async loadPrograms() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const difficulty: string[] =
        this.selectedDifficulty() !== 'all' ? [this.selectedDifficulty()] : [];

      let authorIds: string[] | undefined = undefined;
      const isFollowingFilter = this.activeGoal() === 'following';

      if (isFollowingFilter) {
        const currentUser = this.authService.user;
        if (!currentUser) {
          this.programs.set([]);
          this.totalPrograms.set(0);
          this.loading.set(false);
          return;
        }

        const followed = await this.profileService.getFollowingUserIds(currentUser.id);
        if (followed.length === 0) {
          this.programs.set([]);
          this.totalPrograms.set(0);
          this.loading.set(false);
          return;
        }
        authorIds = followed;
      }

      const goal: string[] =
        !isFollowingFilter && this.activeGoal() !== 'all' ? [this.activeGoal()] : [];

      const query: ProgramQuery = {
        page: this.page(),
        pageSize: this.pageSize,
        search: this.searchTerm(),
        difficulty,
        goal,
        authorIds,
        sortBy: this.selectedSort(),
        sortAsc: false,
      };

      const [pageResult, bookmarkSet] = await Promise.all([
        this.programService.getPublicPrograms(query),
        this.programService.getUserBookmarkIds(),
      ]);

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
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : 'Failed to discover programs'
      );
    } finally {
      this.loading.set(false);
    }
  }

  onSearchChange(value: string | undefined | null) {
    this.searchTerm.set(value ?? '');
    this.page.set(1);
    this.loadPrograms();
  }

  setGoal(goal: string) {
    this.activeGoal.set(goal);
    this.page.set(1);
    this.loadPrograms();
  }

  setDifficulty(diff: string) {
    this.selectedDifficulty.set(diff);
    this.page.set(1);
    this.loadPrograms();
  }

  setSort(sort: 'newest' | 'most_cloned' | 'most_bookmarked') {
    this.selectedSort.set(sort);
    this.page.set(1);
    this.loadPrograms();
  }

  setPage(p: number) {
    if (p < 1 || p > this.totalPages()) return;
    this.page.set(p);
    this.loadPrograms();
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
    this.activeGoal.set('all');
    this.selectedDifficulty.set('all');
    this.selectedSort.set('newest');
    this.page.set(1);
    this.loadPrograms();
  }

  isOwner(program: DbWorkoutProgramWithStats): boolean {
    return !!this.authService.user && this.authService.user.id === program.author_id;
  }

  isBookmarked(programId: string): boolean {
    return this.bookmarkedIds().has(programId);
  }

  openProgram(program: DbWorkoutProgramWithStats) {
    this.router.navigate(['/programs', program.id]);
  }

  async duplicateProgram(program: DbWorkoutProgramWithStats) {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to duplicate programs');
      return;
    }

    this.loading.set(true);
    try {
      await this.programService.cloneProgram(program.id);
      await this.toastService.success('Program copied to your programs!');
      this.programs.update((list) =>
        list.map((p) =>
          p.id === program.id ? { ...p, clone_count: (p.clone_count || 0) + 1 } : p
        )
      );
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to duplicate program'
      );
    } finally {
      this.loading.set(false);
    }
  }

  async bookmarkProgram(program: DbWorkoutProgramWithStats) {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to save programs');
      return;
    }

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
      await this.toastService.success('Saved to your programs');
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to save program'
      );
    }
  }

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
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
      await this.toastService.success('Removed from saved');
    } catch (err) {
      await this.toastService.error(
        err instanceof Error ? err.message : 'Failed to remove bookmark'
      );
    }
  }

  async togglePublic(program: DbWorkoutProgramWithStats) {
    this.loading.set(true);
    try {
      await this.programService.updateProgram(program.id, {
        is_public: !program.is_public,
      });
      this.programs.update((list) =>
        list.map((p) =>
          p.id === program.id ? { ...p, is_public: !p.is_public } : p
        )
      );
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
      this.totalPrograms.update((total) => Math.max(0, total - 1));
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
      const alert = document.createElement('ion-alert');
      alert.header = header;
      alert.message = message;
      alert.buttons = [
        { text: 'Cancel', role: 'cancel', handler: () => resolve(false) },
        { text: 'Confirm', role: 'destructive', handler: () => resolve(true) },
      ];
      alert.cssClass = 'custom-alert';
      document.body.appendChild(alert);
      alert.present().then(() => {
        alert.onDidDismiss().then(() => alert.remove());
      });
    });
  }
}
