import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { SupabaseService } from '../../services/supabase.service';
import { AiService } from '../../services/ai.service';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
  standalone: false,
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  activeTab = 'discovery';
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

    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateActiveTab(e.urlAfterRedirects);
        void this.loadProfileUsername();
        this.cdr.markForCheck();
      });
    this.subAvatar = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
      void this.loadProfileUsername();
      void this.aiService.loadCredits(this.authService.user?.id);
      this.cdr.markForCheck();
    });
    void this.loadProfileUsername();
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
    const match = url.match(/\/tabs\/([\w-]+)/);
    if (match) {
      this.activeTab = match[1];
    } else if (url.startsWith('/pricing')) {
      this.activeTab = 'pricing';
    } else {
      this.activeTab = '';
    }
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
    return this.router.url.startsWith('/programs');
  }

  get isLoggedIn() {
    return !!this.authService.session;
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
    this.navCtrl.navigateRoot('/tabs/discovery');
  }

  async logout() {
    await this.authService.signOut();
    this.navCtrl.navigateRoot('/auth/sign-in');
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
