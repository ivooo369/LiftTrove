import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavController, AlertController } from '@ionic/angular';
import { ProfileService } from '../../services/profile.service';
import { ProgramService } from '../../services/program.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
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
  private profileService = inject(ProfileService);
  private programService = inject(ProgramService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);

  userId: string | null = null;
  loading = signal(true);
  error = signal<string | null>(null);

  profile = signal<DbProfileWithStats | null>(null);
  activeTab = signal<'published' | 'saved' | 'bookmarked'>('published');

  publishedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  savedPrograms = signal<DbWorkoutProgramWithStats[]>([]);
  bookmarkedPrograms = signal<DbWorkoutProgramWithStats[]>([]);

  // Social Modal (Followers / Following)
  socialModalOpen = signal(false);
  socialModalType = signal<'followers' | 'following'>('followers');
  socialListLoading = signal(false);
  socialList = signal<DbProfile[]>([]);
  followBusy = signal(false);

  readonly isOwner = computed(() => {
    const current = this.authService.user?.id;
    return !!current && current === this.profile()?.id;
  });

  readonly isSignedIn = computed(() => !!this.authService.user);

  ngOnInit() {
    this.route.paramMap.subscribe((params) => {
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
    this.loading.set(true);
    this.error.set(null);

    try {
      const prof = await this.profileService.getProfileWithStats(targetId);
      if (!prof) {
        this.error.set('Athlete not found or profile unavailable.');
        return;
      }
      this.profile.set(prof);

      // Load Published Programs
      const isSelf = this.authService.user?.id === targetId;
      const programs = await this.programService.getUserPrograms(targetId);
      const filtered = isSelf ? programs : programs.filter((p) => p.is_public);
      this.publishedPrograms.set(filtered);

      // If viewing self, also load Saved & Bookmarked programs
      if (isSelf) {
        const [saved, bookmarked] = await Promise.all([
          this.programService.getSavedPrograms().catch(() => []),
          this.programService.getBookmarkedPrograms().catch(() => []),
        ]);
        this.savedPrograms.set(saved);
        this.bookmarkedPrograms.set(bookmarked);
      }
    } catch (err: any) {
      this.error.set(err?.message || 'Failed to load athlete profile.');
    } finally {
      this.loading.set(false);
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

    this.socialModalType.set(type);
    this.socialModalOpen.set(true);
    this.socialListLoading.set(true);

    try {
      const list =
        type === 'followers'
          ? await this.profileService.getFollowers(prof.id)
          : await this.profileService.getFollowing(prof.id);
      this.socialList.set(list);
    } catch (err) {
      this.socialList.set([]);
    } finally {
      this.socialListLoading.set(false);
    }
  }

  closeSocialModal() {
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
    try {
      await this.programService.cloneProgram(program.id);
      void this.toastService.success('Program duplicated to your library!');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to duplicate program.');
    }
  }

  async bookmarkProgram(program: DbWorkoutProgramWithStats) {
    if (!this.isSignedIn()) {
      void this.router.navigate(['/auth/sign-in']);
      return;
    }
    try {
      await this.programService.bookmarkProgram(program.id);
      void this.toastService.success('Program saved to bookmarks!');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to bookmark.');
    }
  }

  async unbookmarkProgram(program: DbWorkoutProgramWithStats) {
    try {
      await this.programService.unbookmarkProgram(program.id);
      this.bookmarkedPrograms.update((list) => list.filter((p) => p.id !== program.id));
      void this.toastService.success('Removed from bookmarks.');
    } catch (err: any) {
      void this.toastService.error(err?.message || 'Failed to remove.');
    }
  }
}
