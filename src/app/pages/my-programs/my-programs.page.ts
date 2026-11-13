import { Component, signal, OnInit, inject, computed } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { ProgramService, DbWorkoutProgramWithStats } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-my-programs',
  templateUrl: './my-programs.page.html',
  styleUrls: ['./my-programs.page.scss'],
  standalone: false,
})
export class MyProgramsPage implements OnInit {
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private modalCtrl = inject(ModalController);
  private router = inject(Router);

  readonly pageSize = 12;
  loading = signal(false);
  error = signal<string | null>(null);
  createdPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  savedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  activeTab = signal<'created' | 'saved'>('created');
  createdPage = signal(1);
  savedPage = signal(1);

  totalCreatedPages = computed(() =>
    Math.max(1, Math.ceil(this.createdPrograms().length / this.pageSize))
  );
  totalSavedPages = computed(() =>
    Math.max(1, Math.ceil(this.savedPrograms().length / this.pageSize))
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
    return this.createdPrograms().slice(start, start + this.pageSize);
  });

  pagedSavedPrograms = computed(() => {
    const start = (this.savedPage() - 1) * this.pageSize;
    return this.savedPrograms().slice(start, start + this.pageSize);
  });

  createdRangeStart = computed(() =>
    this.createdPrograms().length === 0 ? 0 : (this.createdPage() - 1) * this.pageSize + 1
  );
  createdRangeEnd = computed(() =>
    Math.min(this.createdPage() * this.pageSize, this.createdPrograms().length)
  );
  savedRangeStart = computed(() =>
    this.savedPrograms().length === 0 ? 0 : (this.savedPage() - 1) * this.pageSize + 1
  );
  savedRangeEnd = computed(() =>
    Math.min(this.savedPage() * this.pageSize, this.savedPrograms().length)
  );

  ngOnInit() {
    this.loadData();

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.loadData();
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
    this.loading.set(true);
    this.error.set(null);
    try {
      const [created, saved] = await Promise.all([
        this.programService.getUserPrograms(),
        this.programService.getSavedPrograms(),
      ]);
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
      this.error.set(err instanceof Error ? err.message : 'Failed to load programs');
    } finally {
      this.loading.set(false);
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

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
    this.loading.set(true);
    try {
      await this.programService.unbookmarkProgram(program.id);
      this.savedPrograms.update(list => list.filter(p => p.id !== program.id));
      await this.toastService.success('Removed from saved');
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to remove bookmark');
    } finally {
      this.loading.set(false);
    }
  }

  async duplicateProgram(program: DbWorkoutProgramWithStats) {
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

      // Update the clone count of the original program
      this.createdPrograms.update(list =>
        list.map(p => p.id === program.id ? { ...p, clone_count: p.clone_count + 1 } : p)
      );
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to duplicate program');
    } finally {
      this.loading.set(false);
    }
  }

  goToBuilder() {
    this.router.navigate(['/programs/new']);
  }

  private showConfirm(header: string, message: string): Promise<boolean> {
    return new Promise(resolve => {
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