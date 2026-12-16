import { Component, DestroyRef, OnInit, signal, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { NavController, AlertController, ModalController } from '@ionic/angular';
import { generatePagination, promptGoToPage } from '../../shared/pagination.utils';
import { promptReportSubmission } from '../../shared/report-dialog.utils';
import { ProfileService } from '../../services/profile.service';
import { ProgramService } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AchievementsService } from '../../services/achievements.service';
import { BadgeTier, EvaluatedBadge } from '../../models/achievement.models';
import { DbProfile, DbProfileWithStats, DbWorkoutProgramWithStats } from '../../models/database.types';

@Component({
  selector: 'app-public-profile',
  templateUrl: './public-profile.page.html',
  styleUrls: ['./public-profile.page.scss'],
  standalone: false,
})
export class PublicProfilePage implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private navCtrl = inject(NavController);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private profileService = inject(ProfileService);
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private achievementsService = inject(AchievementsService);
  private destroyRef = inject(DestroyRef);
  private profileRequestId = 0;
  private socialRequestId = 0;
  private readonly busyProgramIds = new Set<string>();

  readonly pageSize = 12;
  userId: string | null = null;
  loading = signal(true);
  error = signal<string | null>(null);

  profile = signal<DbProfileWithStats | null>(null);
  activeTab = signal<'published' | 'saved' | 'bookmarked'>('published');
  page = signal(1);

  publishedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  savedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  bookmarkedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  bookmarkedIds = signal<Set<string>>(new Set());

  readonly activeTabPrograms = computed(() => {
    const tab = this.activeTab();
    if (tab === 'saved') return this.savedPrograms();
    if (tab === 'bookmarked') return this.bookmarkedPrograms();
    return this.publishedPrograms();
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.activeTabPrograms().length / this.pageSize))
  );

  readonly pagedPrograms = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.activeTabPrograms().slice(start, start + this.pageSize);
  });

  readonly paginationItems = computed(() =>
    generatePagination(this.page(), this.totalPages())
  );

  readonly rangeStart = computed(() =>
    this.activeTabPrograms().length === 0 ? 0 : (this.page() - 1) * this.pageSize + 1
  );

  readonly rangeEnd = computed(() =>
    Math.min(this.page() * this.pageSize, this.activeTabPrograms().length)
  );

  // Social Modal (Followers / Following)
  socialModalOpen = signal(false);
  socialModalType = signal<'followers' | 'following'>('followers');
  socialListLoading = signal(false);
  socialList = signal<DbProfile[]>([]);
  followBusy = signal(false);
  showcaseBadges = signal<EvaluatedBadge[]>([]);
  unlockedBadgesCount = signal(0);

  readonly isOwner = computed(() => {
    const current = this.authService.user?.id;
    return !!current && current === this.profile()?.id;
  });

  readonly isSignedIn = computed(() => !!this.authService.user);

  ngOnInit() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (id) {
          this.userId = id;
          void this.loadProfileData(id);
        } else {
          // If no ID passed, try viewing self
          const selfId = this.authService.user?.id;
          if (selfId) {
            this.userId = selfId;
            void this.loadProfileData(selfId);
          } else {
            this.error.set('Athlete profile not found.');
            this.loading.set(false);
          }
        }
      });
  }

  async loadProfileData(targetId: string) {
    const requestId = ++this.profileRequestId;
    this.loading.set(true);
    this.error.set(null);
    this.page.set(1);

    try {
      const isSelf = this.authService.user?.id === targetId;

      const [prof, programs, saved] = await Promise.all([
        this.profileService.getProfileWithStats(targetId),
        this.programService.getUserPrograms(targetId),
        isSelf ? this.programService.getSavedPrograms().catch(() => []) : Promise.resolve([]),
      ]);

      if (requestId !== this.profileRequestId) return;

      if (!prof) {
        this.error.set('Athlete not found or profile unavailable.');
        return;
      }

      const publishedList = programs.filter((p) => p.is_public);
      this.profile.set(prof);
      this.publishedPrograms.set(publishedList);

      if (isSelf) {
        this.savedPrograms.set(programs.filter((p) => !p.is_public));
        this.bookmarkedPrograms.set(saved);
      } else {
        if (this.activeTab() !== 'published') {
          this.activeTab.set('published');
        }
        this.savedPrograms.set([]);
        this.bookmarkedPrograms.set([]);
      }

      if (this.authService.user) {
        const bmIds = await this.programService.getUserBookmarkIds().catch(() => new Set<string>());
        if (requestId === this.profileRequestId) {
          this.bookmarkedIds.set(bmIds);
        }
      } else {
        this.bookmarkedIds.set(new Set());
      }

      try {
        const ach = await this.achievementsService.getPublicShowcaseBadges(targetId, prof, publishedList);
        if (requestId !== this.profileRequestId) return;
        this.showcaseBadges.set(ach.showcase);
        this.unlockedBadgesCount.set(ach.totalUnlocked);
      } catch {
        if (requestId === this.profileRequestId) {
          this.showcaseBadges.set([]);
        }
      }
    } catch (err: any) {
      if (requestId !== this.profileRequestId) return;
      this.error.set(err?.message || 'Failed to load athlete profile.');
    } finally {
      if (requestId === this.profileRequestId) {
        this.loading.set(false);
      }
    }
  }

  getAvatarUrl(): string {
    const prof = this.profile();
    if (prof?.avatar_url && prof.avatar_url.trim()) {
      return prof.avatar_url;
    }
    const name = (prof?.username || prof?.full_name || 'Athlete').replace(/^@/, '').trim();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(
      name
    )}&background=1E1E2E&color=E5B13A&bold=true&size=180&rounded=true`;
  }

  getMemberSince(): string {
    const created = this.profile()?.created_at;
    if (!created) return 'Member';
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        year: 'numeric',
      }).format(new Date(created));
    } catch {
      return 'Member';
    }
  }

  async toggleFollow() {
    if (!this.isSignedIn()) {
      void this.toastService.error('Please sign in to follow athletes.');
      void this.router.navigate(['/auth/sign-in']);
      return;
    }

    const prof = this.profile();
    if (!prof || this.isOwner() || this.followBusy()) return;

    this.followBusy.set(true);
    const currentlyFollowing = prof.is_following;

    // Optimistic update
    this.profile.update((p) =>
      p
        ? {
            ...p,
            is_following: !currentlyFollowing,
            followers_count: Math.max(0, p.followers_count + (currentlyFollowing ? -1 : 1)),
          }
        : p
    );

    try {
      if (currentlyFollowing) {
        await this.profileService.unfollowUser(prof.id);
        void this.toastService.success(`Unfollowed @${prof.username || 'athlete'}`);
      } else {
        await this.profileService.followUser(prof.id);
        void this.toastService.success(`Following @${prof.username || 'athlete'}`);
      }
    } catch (err: any) {
      // Revert optimistic update
      this.profile.update((p) =>
        p
          ? {
              ...p,
              is_following: currentlyFollowing,
              followers_count: Math.max(0, p.followers_count + (currentlyFollowing ? 1 : -1)),
            }
          : p
      );
      void this.toastService.error(err?.message || 'Failed to update follow status.');
    } finally {
      this.followBusy.set(false);
    }
  }

  async openSocialModal(type: 'followers' | 'following') {
    const prof = this.profile();
    if (!prof) return;

    const requestId = ++this.socialRequestId;
    this.socialModalType.set(type);
    this.socialModalOpen.set(true);
    this.socialListLoading.set(true);

    try {
      const list =
        type === 'followers'
          ? await this.profileService.getFollowers(prof.id)
          : await this.profileService.getFollowing(prof.id);
      if (requestId !== this.socialRequestId) return;
      this.socialList.set(list);
    } catch (err) {
      if (requestId === this.socialRequestId) {
        this.socialList.set([]);
      }
    } finally {
      if (requestId === this.socialRequestId) {
        this.socialListLoading.set(false);
      }
    }
  }

  closeSocialModal() {
    this.socialRequestId++;
    this.socialModalOpen.set(false);
    this.socialList.set([]);
  }

  goToUserProfile(userId: string) {
    this.closeSocialModal();
    void this.router.navigate(['/profile', userId]);
  }

  editSettings() {
    void this.router.navigate(['/tabs/profile']);
  }

  openAchievements() {
    void this.router.navigate(['/tabs/achievements']);
  }

  async reportProfile() {
    const prof = this.profile();
    if (!prof) return;
    if (!this.isSignedIn()) {
      void this.toastService.info('Please sign in to report an athlete profile.');
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    const submission = await promptReportSubmission(this.modalCtrl, 'Profile');
    if (!submission) return;
    try {
      await this.profileService.reportProfile(prof.id, submission.category, submission.reason);
      void this.toastService.success('Report submitted. Thank you for helping keep LiftTrove safe.');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to submit report.');
    }
  }

  setTab(tab: 'published' | 'saved' | 'bookmarked') {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.page.set(1);
  }

  setPage(p: number) {
    if (p < 1 || p > this.totalPages()) return;
    this.page.set(p);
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

  tierLabel(tier: BadgeTier): string {
    return tier.charAt(0).toUpperCase() + tier.slice(1);
  }

  back() {
    this.navCtrl.back();
  }

  openProgram(program: DbWorkoutProgramWithStats) {
    void this.router.navigate(['/programs', program.id]);
  }

  async duplicateProgram(program: DbWorkoutProgramWithStats) {
    if (!this.isSignedIn()) {
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    const key = `dup:${program.id}`;
    if (this.busyProgramIds.has(key)) return;
    this.busyProgramIds.add(key);
    try {
      await this.programService.cloneProgram(program.id);
      void this.toastService.success('Program duplicated to your library!');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to duplicate program.');
    } finally {
      this.busyProgramIds.delete(key);
    }
  }

  isBookmarked(programId: string): boolean {
    return this.bookmarkedIds().has(programId);
  }

  async deleteProgram(program: DbWorkoutProgramWithStats) {
    const key = `del:${program.id}`;
    if (this.busyProgramIds.has(key)) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Program',
      message: `Are you sure you want to delete "${program.title}"? This action cannot be undone.`,
      cssClass: 'alert-gold',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            this.busyProgramIds.add(key);
            try {
              await this.programService.deleteProgram(program.id);
              this.publishedPrograms.update((list) => list.filter((p) => p.id !== program.id));
              this.savedPrograms.update((list) => list.filter((p) => p.id !== program.id));
              this.bookmarkedPrograms.update((list) => list.filter((p) => p.id !== program.id));
              if (this.page() > this.totalPages()) {
                this.page.set(this.totalPages());
              }
              void this.toastService.success('Program deleted.');
            } catch (err: any) {
              void this.toastService.error(err?.message || 'Failed to delete program.');
            } finally {
              this.busyProgramIds.delete(key);
            }
          },
        },
      ],
    });
    await alert.present();
  }

  async toggleProgramVisibility(program: DbWorkoutProgramWithStats) {
    const key = `vis:${program.id}`;
    if (this.busyProgramIds.has(key)) return;
    this.busyProgramIds.add(key);
    try {
      const nextPublic = !program.is_public;
      await this.programService.updateProgram(program.id, { is_public: nextPublic });
      const updated = { ...program, is_public: nextPublic };
      if (nextPublic) {
        this.savedPrograms.update((list) => list.filter((p) => p.id !== program.id));
        this.publishedPrograms.update((list) => [updated, ...list.filter((p) => p.id !== program.id)]);
      } else {
        this.publishedPrograms.update((list) => list.filter((p) => p.id !== program.id));
        this.savedPrograms.update((list) => [updated, ...list.filter((p) => p.id !== program.id)]);
      }
      if (this.page() > this.totalPages()) {
        this.page.set(this.totalPages());
      }
      void this.toastService.success(nextPublic ? 'Program published to Discovery!' : 'Program moved to Saved.');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to update visibility.');
    } finally {
      this.busyProgramIds.delete(key);
    }
  }

  async bookmarkProgram(program: DbWorkoutProgramWithStats) {
    if (!this.isSignedIn()) {
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    const key = `bm:${program.id}`;
    if (this.busyProgramIds.has(key)) return;
    this.busyProgramIds.add(key);
    try {
      await this.programService.bookmarkProgram(program.id);
      this.bookmarkedIds.update((set) => new Set([...set, program.id]));
      if (this.isOwner()) {
        this.bookmarkedPrograms.update((list) =>
          list.some((p) => p.id === program.id) ? list : [program, ...list]
        );
      }
      void this.toastService.success('Program saved to bookmarks!');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to bookmark.');
    } finally {
      this.busyProgramIds.delete(key);
    }
  }

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
    const key = `bm:${program.id}`;
    if (this.busyProgramIds.has(key)) return;
    this.busyProgramIds.add(key);
    try {
      await this.programService.unbookmarkProgram(program.id);
      this.bookmarkedIds.update((set) => {
        const next = new Set(set);
        next.delete(program.id);
        return next;
      });
      this.bookmarkedPrograms.update((list) => list.filter((p) => p.id !== program.id));
      if (this.page() > this.totalPages()) {
        this.page.set(this.totalPages());
      }
      void this.toastService.success('Removed from bookmarks.');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to remove.');
    } finally {
      this.busyProgramIds.delete(key);
    }
  }
}
