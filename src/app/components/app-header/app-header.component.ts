import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { SupabaseService } from '../../services/supabase.service';
import { AiService } from '../../services/ai.service';
import { isProMember } from '../pro-badge/pro-badge.component';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
  standalone: false,
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  activeTab = 'discovery';
  activeProfileTab = 'profile';
  avatarUrl = '';
  profileUsername = '';
  sparksOpen = false;
  sparksEvent?: Event;
  private sparksCloseTimer?: ReturnType<typeof setTimeout>;
  private sub?: Subscription;
  private subAvatar?: Subscription;

  constructor(
    private router: Router,
    private navCtrl: NavController,
    private authService: AuthService,
    private supabaseService: SupabaseService,
    public aiService: AiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.updateActiveTab(this.router.url);
    void this.aiService.loadCredits(this.authService.user?.id);
    void this.loadProfileUsername();

    let isFirstAvatarEmit = true;
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateActiveTab(e.urlAfterRedirects);
        void this.loadProfileUsername();
        this.cdr.markForCheck();
      });
    this.subAvatar = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
      if (!isFirstAvatarEmit) {
        void this.loadProfileUsername();
        void this.aiService.loadCredits(this.authService.user?.id);
      }
      isFirstAvatarEmit = false;
      this.cdr.markForCheck();
    });
  }

  async loadProfileUsername() {
    const user = this.authService.user;
    if (!user) {
      this.profileUsername = '';
      return;
    }
    const metaUsername = user.user_metadata?.['username'];
    if (metaUsername) {
      this.profileUsername = String(metaUsername);
      return;
    }
    try {
      const { data } = await this.supabaseService.supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();
      if (data?.username) {
        this.profileUsername = data.username;
        this.cdr.markForCheck();
      }
    } catch {}
  }

  private updateActiveTab(url: string) {
    const [pathPart, queryPart] = url.split('#')[0].split('?');
    const match = pathPart.match(/\/tabs\/([\w-]+)/);
    if (match) {
      this.activeTab = match[1];
    } else if (pathPart.startsWith('/home')) {
      this.activeTab = 'home';
    } else if (pathPart.startsWith('/pricing')) {
      this.activeTab = 'pricing';
    } else if (pathPart.startsWith('/contact')) {
      this.activeTab = 'contact';
    } else {
      this.activeTab = '';
    }

    const params = new URLSearchParams(queryPart || '');
    const pTab = params.get('tab');
    this.activeProfileTab =
      pTab === 'science' || pTab === 'equipment' || pTab === 'security' ? pTab : 'profile';
  }

  ngOnDestroy() {
    clearTimeout(this.sparksCloseTimer);
    this.sub?.unsubscribe();
    this.subAvatar?.unsubscribe();
  }

  onSparksEnter(ev?: Event) {
    clearTimeout(this.sparksCloseTimer);
    if (ev && !this.sparksOpen) {
      this.sparksEvent = ev;
    }
    this.sparksOpen = true;
  }

  onSparksLeave() {
    clearTimeout(this.sparksCloseTimer);
    this.sparksCloseTimer = setTimeout(() => {
      this.sparksOpen = false;
      this.cdr.markForCheck();
    }, 200);
  }

  get isOnProgramCreation(): boolean {
    const path = this.router.url.split('?')[0].split('#')[0];
    return (
      path === '/programs/new' ||
      path.startsWith('/programs/generator') ||
      path === '/programs/manually' ||
      /^\/programs\/[^/]+\/edit(\/manual)?$/.test(path)
    );
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  get isProUser(): boolean {
    return isProMember(this.aiService.subscriptionTier());
  }

  get displayName(): string {
    const user = this.authService.user;
    if (!user) return '';
    const raw = this.profileUsername || user.user_metadata?.['username'];
    if (typeof raw === 'string' && raw.trim()) {
      const clean = raw.trim().replace(/^@/, '');
      return `@${clean}`;
    }
    const email = user.email;
    if (email) {
      const prefix = email.split('@')[0];
      return `@${prefix}`;
    }
    return 'Lifter';
  }

  async goHome() {
    this.navCtrl.navigateRoot('/home');
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
  }

  async goToProfileTab(tab: 'profile' | 'science' | 'equipment' | 'security') {
    await this.router.navigate(['/tabs/profile'], { queryParams: { tab } });
  }

  async goToLogbook() {
    await this.navCtrl.navigateRoot('/tabs/history');
  }

  async goToAchievements() {
    await this.navCtrl.navigateRoot('/tabs/achievements');
  }

  async goToContact() {
    await this.navCtrl.navigateRoot('/contact');
  }

  async navigateToCreateProgram(event: MouseEvent) {
    event.preventDefault();
    const target = event.target as HTMLElement;
    target?.blur?.();
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
    document.body.focus();
    await new Promise(r => setTimeout(r, 50));
    try {
      await this.authService.refreshSession();
    } catch {}
    await this.router.navigate(['/programs', 'new']);
  }
}
