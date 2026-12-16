import { Component, DestroyRef, signal, OnInit, inject, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, NavigationEnd } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';
import { ProgramService, DbWorkoutProgramWithStats } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { AiService } from '../../services/ai.service';
import { ToastService } from '../../services/toast.service';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { getProgramDurationWeeks } from '../../services/program-generator/models/generator.types';
import {
  FREE_ACTIVE_PROGRAM_LIMIT,
  isFreeProgramLimitError,
  promptFreeProgramLimit,
} from '../../shared/tier-limit.utils';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-my-programs',
  templateUrl: './my-programs.page.html',
  styleUrls: ['./my-programs.page.scss'],
  standalone: false,
})
export class MyProgramsPage implements OnInit {
  readonly FREE_PROGRAM_LIMIT = FREE_ACTIVE_PROGRAM_LIMIT;
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  readonly aiService = inject(AiService);
  private toastService = inject(ToastService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private loadRequestId = 0;

  readonly pageSize = 12;
  loading = signal(false);
  error = signal<string | null>(null);
  createdPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  savedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  activeTab = signal<'created' | 'saved'>('created');
  archiveFilter = signal<'active' | 'archived'>('active');
  durationFilter = signal<'all' | 'weekly' | 'multiweek'>('all');
  createdPage = signal(1);
  savedPage = signal(1);

  activeCreatedCount = computed(() =>
    this.createdPrograms().filter((p) => !p.is_archived).length
  );
  archivedCreatedCount = computed(() =>
    this.createdPrograms().filter((p) => !!p.is_archived).length
  );

  private matchesDurationFilter(p: DbWorkoutProgramWithStats): boolean {
    const mode = this.durationFilter();
    if (mode === 'all') return true;
    const isMulti = getProgramDurationWeeks(p.generator_settings) > 1;
    return mode === 'multiweek' ? isMulti : !isMulti;
  }

  filteredCreatedPrograms = computed(() => {
    const wantArchived = this.archiveFilter() === 'archived';
    return this.createdPrograms().filter(
      (p) => Boolean(p.is_archived) === wantArchived && this.matchesDurationFilter(p)
    );
  });

  filteredSavedPrograms = computed(() =>
    this.savedPrograms().filter((p) => this.matchesDurationFilter(p))
  );

  activeTabDurationCounts = computed(() => {
    const source =
      this.activeTab() === 'created'
        ? this.createdPrograms().filter((p) => Boolean(p.is_archived) === (this.archiveFilter() === 'archived'))
        : this.savedPrograms();
    let multiweek = 0;
    for (const p of source) {
      if (getProgramDurationWeeks(p.generator_settings) > 1) multiweek++;
    }
    return {
      all: source.length,
      weekly: source.length - multiweek,
      multiweek,
    };
  });

  totalCreatedPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredCreatedPrograms().length / this.pageSize))
  );
  totalSavedPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredSavedPrograms().length / this.pageSize))
  );

  createdPages = computed(() => {
    const total = this.totalCreatedPages();
    const current = this.createdPage();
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

  savedPages = computed(() => {
    const total = this.totalSavedPages();
    const current = this.savedPage();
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

  createdPaginationItems = computed(() =>
    generatePagination(this.createdPage(), this.totalCreatedPages())
  );

  savedPaginationItems = computed(() =>
    generatePagination(this.savedPage(), this.totalSavedPages())
  );

  pagedCreatedPrograms = computed(() => {
    const start = (this.createdPage() - 1) * this.pageSize;
    return this.filteredCreatedPrograms().slice(start, start + this.pageSize);
  });

  pagedSavedPrograms = computed(() => {
    const start = (this.savedPage() - 1) * this.pageSize;
    return this.filteredSavedPrograms().slice(start, start + this.pageSize);
  });

  createdRangeStart = computed(() =>
    this.filteredCreatedPrograms().length === 0 ? 0 : (this.createdPage() - 1) * this.pageSize + 1
  );
  createdRangeEnd = computed(() =>
    Math.min(this.createdPage() * this.pageSize, this.filteredCreatedPrograms().length)
  );
  savedRangeStart = computed(() =>
    this.filteredSavedPrograms().length === 0 ? 0 : (this.savedPage() - 1) * this.pageSize + 1
  );
  savedRangeEnd = computed(() =>
    Math.min(this.savedPage() * this.pageSize, this.filteredSavedPrograms().length)
  );

  setArchiveFilter(mode: 'active' | 'archived') {
    this.archiveFilter.set(mode);
    this.createdPage.set(1);
  }

  setDurationFilter(mode: 'all' | 'weekly' | 'multiweek') {
    this.durationFilter.set(mode);
    this.createdPage.set(1);
    this.savedPage.set(1);
  }

  ngOnInit() {
    void this.loadData();

    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      filter((event) => event.urlAfterRedirects.split('?')[0].startsWith('/tabs/my-programs')),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => {
      void this.loadData();
    });
  }

  setCreatedPage(page: number) {
    if (page < 1 || page > this.totalCreatedPages()) return;
    this.createdPage.set(page);
  }

  setSavedPage(page: number) {
    if (page < 1 || page > this.totalSavedPages()) return;
    this.savedPage.set(page);
  }

  openCreatedJumpPrompt(suggested?: number) {
    promptGoToPage(
      this.modalCtrl,
      this.totalCreatedPages(),
      this.createdPage(),
      suggested,
      (p) => this.setCreatedPage(p)
    );
  }

  openSavedJumpPrompt(suggested?: number) {
    promptGoToPage(
      this.modalCtrl,
      this.totalSavedPages(),
      this.savedPage(),
      suggested,
      (p) => this.setSavedPage(p)
    );
  }

  async loadData() {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const [created, saved] = await Promise.all([
        this.programService.getUserPrograms(),
        this.programService.getSavedPrograms(),
      ]);
      if (requestId !== this.loadRequestId) return;
      const currentUser = this.authService.user;
      const currentAvatar =
        this.authService.avatarUrl$.value ||
        (currentUser?.user_metadata?.['avatar_url'] as string | undefined);
      const rawUser = (currentUser?.user_metadata?.['username'] as string | undefined) || null;
      const currentUsername = rawUser ? rawUser.replace(/^@/, '') : null;
      const currentName =
        currentUsername
          ? `@${currentUsername}`
          : (currentUser?.user_metadata?.['full_name'] as string | undefined) ||
            currentUser?.email?.split('@')[0] ||
            'You';

      const enrichedCreated = (created ?? []).map((p) => ({
        ...p,
        author_name: p.author_name || currentName,
        author_username: p.author_username || currentUsername,
        author_avatar: p.author_avatar || currentAvatar || null,
      }));

      this.createdPrograms.set(enrichedCreated);
      this.savedPrograms.set(saved ?? []);
      this.createdPage.set(1);
      this.savedPage.set(1);
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to load programs');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  async refresh() {
    await this.loadData();
    await this.toastService.success('Refreshed');
  }

  async openProgram(program: DbWorkoutProgramWithStats) {
    this.router.navigate(['/programs', program.id]);
  }

  async deleteProgram(program: DbWorkoutProgramWithStats) {
    const confirmed = await this.showConfirm('Delete Program', `Delete "${program.title}"? This cannot be undone.`);
    if (!confirmed) return;

    this.loading.set(true);
    try {
      await this.programService.deleteProgram(program.id);
      this.createdPrograms.update(list => list.filter(p => p.id !== program.id));
      if (this.createdPage() > this.totalCreatedPages()) {
        this.createdPage.set(this.totalCreatedPages());
      }
      await this.toastService.success('Program deleted');
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to delete program');
    } finally {
      this.loading.set(false);
    }
  }

  async togglePublic(program: DbWorkoutProgramWithStats) {
    this.loading.set(true);
    try {
      await this.programService.updateProgram(program.id, { is_public: !program.is_public });
      this.createdPrograms.update(list => list.map(p => p.id === program.id ? { ...p, is_public: !p.is_public } : p));
      await this.toastService.success(program.is_public ? 'Program is now private' : 'Program is now public');
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to update program');
    } finally {
      this.loading.set(false);
    }
  }

  async toggleArchive(program: DbWorkoutProgramWithStats) {
    const nextArchived = !program.is_archived;
    if (
      !nextArchived &&
      !this.aiService.isProMember() &&
      this.activeCreatedCount() >= this.FREE_PROGRAM_LIMIT
    ) {
      await promptFreeProgramLimit(this.alertCtrl, this.router, 'unarchive');
      return;
    }

    this.loading.set(true);
    try {
      await this.programService.setProgramArchived(program.id, nextArchived);
      this.createdPrograms.update((list) =>
        list.map((p) => (p.id === program.id ? { ...p, is_archived: nextArchived } : p))
      );
      await this.toastService.success(
        nextArchived
          ? 'Program archived (1 active slot freed).'
          : 'Program restored to active library.'
      );
    } catch (err) {
      if (isFreeProgramLimitError(err)) {
        await promptFreeProgramLimit(this.alertCtrl, this.router, 'unarchive');
      } else {
        await this.toastService.error(err instanceof Error ? err.message : 'Failed to update program');
      }
    } finally {
      this.loading.set(false);
    }
  }

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
    this.loading.set(true);
    try {
      await this.programService.unbookmarkProgram(program.id);
      this.savedPrograms.update(list => list.filter(p => p.id !== program.id));
      if (this.savedPage() > this.totalSavedPages()) {
        this.savedPage.set(this.totalSavedPages());
      }
      await this.toastService.success('Removed from saved');
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to remove bookmark');
    } finally {
      this.loading.set(false);
    }
  }

  async duplicateProgram(program: DbWorkoutProgramWithStats) {
    if (!this.aiService.isProMember() && this.activeCreatedCount() >= this.FREE_PROGRAM_LIMIT) {
      await promptFreeProgramLimit(this.alertCtrl, this.router, 'clone');
      return;
    }
    this.loading.set(true);
    try {
      const cloned = await this.programService.cloneProgram(program.id);
      await this.toastService.success('Program duplicated');

      const currentUser = this.authService.user;
      const rawUser = (currentUser?.user_metadata?.['username'] as string | undefined) || null;
      const currentUsername = rawUser ? rawUser.replace(/^@/, '') : null;
      const currentName = currentUsername
        ? `@${currentUsername}`
        : (currentUser?.user_metadata?.['full_name'] as string | undefined) || 'You';
      const currentAvatar = this.authService.avatarUrl$.value || (currentUser?.user_metadata?.['avatar_url'] as string | undefined) || null;

      // Add the new program to the list with initial stats
      const newProgram: DbWorkoutProgramWithStats = {
        ...cloned,
        exercise_count: program.exercise_count,
        day_count: program.day_count,
        clone_count: 0,
        bookmark_count: 0,
        author_name: currentName,
        author_username: currentUsername,
        author_avatar: currentAvatar,
      };

      this.createdPrograms.update(list => [newProgram, ...list]);
      this.archiveFilter.set('active');
      this.activeTab.set('created');

      // Update the clone count of the original program
      this.createdPrograms.update(list =>
        list.map(p => p.id === program.id ? { ...p, clone_count: p.clone_count + 1 } : p)
      );
    } catch (err) {
      if (isFreeProgramLimitError(err)) {
        await promptFreeProgramLimit(this.alertCtrl, this.router, 'clone');
      } else {
        await this.toastService.error(err instanceof Error ? err.message : 'Failed to duplicate program');
      }
    } finally {
      this.loading.set(false);
    }
  }

  async goToBuilder() {
    if (!this.aiService.isProMember() && this.activeCreatedCount() >= this.FREE_PROGRAM_LIMIT) {
      await promptFreeProgramLimit(this.alertCtrl, this.router, 'create');
      return;
    }
    this.router.navigate(['/programs/new']);
  }

  private showConfirm(header: string, message: string): Promise<boolean> {
    return new Promise(resolve => {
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