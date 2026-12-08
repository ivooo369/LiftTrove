import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  NgZone,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowUpOutline } from 'ionicons/icons';
import { filter } from 'rxjs/operators';

interface BoundScrollHost {
  ionContent: HTMLElement;
  scrollEl: HTMLElement;
  listener: () => void;
}

@Component({
  selector: 'app-scroll-to-top',
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="scroll-top-fab"
      [class.is-visible]="visible()"
      [style.bottom]="'calc(' + bottomOffsetPx() + 'px + env(safe-area-inset-bottom, 0px))'"
      (click)="scrollToTop()"
      aria-label="Scroll to top"
      title="Back to top"
      [attr.tabindex]="visible() ? 0 : -1"
    >
      <ion-icon name="arrow-up-outline"></ion-icon>
    </button>
  `,
  styles: [`
    .scroll-top-fab {
      position: fixed;
      right: 1.35rem;
      bottom: calc(5.75rem + env(safe-area-inset-bottom, 0px));
      z-index: 960;
      width: 2.85rem;
      height: 2.85rem;
      border-radius: 999px;
      border: 1.5px solid rgba(229, 177, 58, 0.55);
      background: rgba(22, 23, 36, 0.92);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: var(--ion-color-tertiary, #E5B13A);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow:
        0 8px 24px rgba(0, 0, 0, 0.55),
        0 0 14px rgba(229, 177, 58, 0.22);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transform: translateY(14px) scale(0.9);
      transition:
        opacity 0.22s ease,
        transform 0.22s cubic-bezier(0.16, 1, 0.3, 1),
        visibility 0.22s ease,
        bottom 0.06s linear,
        background 0.18s ease,
        color 0.18s ease,
        border-color 0.18s ease,
        box-shadow 0.18s ease;

      ion-icon {
        font-size: 1.25rem;
      }

      &.is-visible {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
        transform: translateY(0) scale(1);
      }

      &:hover {
        background: linear-gradient(135deg, #e5b13a 0%, #c9972a 100%);
        border-color: #e5b13a;
        color: #12121c;
        transform: translateY(-3px) scale(1.04);
        box-shadow:
          0 12px 28px rgba(0, 0, 0, 0.65),
          0 0 18px rgba(229, 177, 58, 0.42);
      }

      &:active {
        transform: translateY(-1px) scale(0.97);
      }
    }
  `],
})
export class ScrollToTopComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = signal(false);
  readonly bottomOffsetPx = signal(14);

  private readonly desktopBottomPx = 14;
  private readonly mobileMinBottomPx = 14;
  private readonly mobileBreakpointPx = 768;
  private readonly scrollThresholdPx = 240;
  private boundHosts = new Map<HTMLElement, BoundScrollHost>();
  private mutationObserver?: MutationObserver;
  private bindTimer?: ReturnType<typeof setTimeout>;
  private windowScrollListener?: () => void;
  private windowResizeListener?: () => void;
  private destroyed = false;

  constructor() {
    addIcons({ arrowUpOutline });
  }

  ngOnInit(): void {
    this.ngZone.runOutsideAngular(() => {
      this.windowScrollListener = () => this.evaluateVisibility();
      this.windowResizeListener = () => this.evaluateVisibility();
      window.addEventListener('scroll', this.windowScrollListener, { passive: true });
      window.addEventListener('resize', this.windowResizeListener, { passive: true });

      const appRoot = document.querySelector('ion-app') ?? document.body;
      this.mutationObserver = new MutationObserver(() => {
        this.scheduleBind();
      });
      this.mutationObserver.observe(appRoot, { childList: true, subtree: true });

      void this.bindScrollHosts();
    });

    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.scheduleBind(80);
      });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.bindTimer) {
      clearTimeout(this.bindTimer);
    }
    this.mutationObserver?.disconnect();
    if (this.windowScrollListener) {
      window.removeEventListener('scroll', this.windowScrollListener);
    }
    if (this.windowResizeListener) {
      window.removeEventListener('resize', this.windowResizeListener);
    }
    for (const bound of this.boundHosts.values()) {
      bound.scrollEl.removeEventListener('scroll', bound.listener);
    }
    this.boundHosts.clear();
  }

  async scrollToTop(): Promise<void> {
    const promises: Promise<unknown>[] = [];

    for (const bound of this.boundHosts.values()) {
      if (!this.isElementVisible(bound.ionContent)) continue;
      if (bound.scrollEl.scrollTop > 0) {
        const ionEl = bound.ionContent as HTMLElement & { scrollToTop?: (duration?: number) => Promise<void> };
        if (typeof ionEl.scrollToTop === 'function') {
          promises.push(ionEl.scrollToTop(420));
        } else {
          bound.scrollEl.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    }

    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    await Promise.all(promises.map((p) => p.catch(() => undefined)));
  }

  private scheduleBind(delayMs = 120): void {
    if (this.bindTimer) {
      clearTimeout(this.bindTimer);
    }
    this.bindTimer = setTimeout(() => {
      void this.bindScrollHosts();
    }, delayMs);
  }

  private async bindScrollHosts(): Promise<void> {
    // Clean up stale hosts detached from DOM
    for (const [ionContent, bound] of this.boundHosts.entries()) {
      if (!ionContent.isConnected || !bound.scrollEl.isConnected) {
        bound.scrollEl.removeEventListener('scroll', bound.listener);
        this.boundHosts.delete(ionContent);
      }
    }

    const contents = Array.from(document.querySelectorAll('ion-content')) as Array<
      HTMLElement & { getScrollElement?: () => Promise<HTMLElement> }
    >;

    for (const ionContent of contents) {
      // Skip modal-hosted ion-content so global button tracks main app pages only
      if (ionContent.closest('ion-modal') || this.boundHosts.has(ionContent)) {
        continue;
      }
      if (typeof ionContent.getScrollElement !== 'function') continue;

      try {
        const scrollEl = await ionContent.getScrollElement();
        if (this.destroyed || !scrollEl || !ionContent.isConnected || this.boundHosts.has(ionContent)) continue;

        const listener = () => this.evaluateVisibility();
        scrollEl.addEventListener('scroll', listener, { passive: true });
        this.boundHosts.set(ionContent, { ionContent, scrollEl, listener });
      } catch {
        // Element may not have initialized its shadow root yet; next mutation/navigation pass retries
      }
    }

    if (!this.destroyed) {
      this.evaluateVisibility();
    }
  }

  private evaluateVisibility(): void {
    let shouldShow = window.scrollY > this.scrollThresholdPx;

    if (!shouldShow) {
      for (const bound of this.boundHosts.values()) {
        if (this.isElementVisible(bound.ionContent) && bound.scrollEl.scrollTop > this.scrollThresholdPx) {
          shouldShow = true;
          break;
        }
      }
    }

    const nextBottom = this.computeBottomOffsetPx();

    if (shouldShow !== this.visible() || nextBottom !== this.bottomOffsetPx()) {
      this.ngZone.run(() => {
        this.visible.set(shouldShow);
        this.bottomOffsetPx.set(nextBottom);
      });
    }
  }

  private computeBottomOffsetPx(): number {
    const workoutBar = document.querySelector('app-active-workout-bar .active-workout-bar') as HTMLElement | null;

    if (window.innerWidth >= this.mobileBreakpointPx) {
      let offset = this.desktopBottomPx;
      if (workoutBar && this.isElementVisible(workoutBar)) {
        const barRect = workoutBar.getBoundingClientRect();
        // Only raise desktop FAB when the centered bar reaches near the bottom-right corner
        if (barRect.top < window.innerHeight && barRect.right >= window.innerWidth - 88) {
          offset = Math.max(offset, Math.round(window.innerHeight - barRect.top + 12));
        }
      }
      return offset;
    }

    let offset = this.mobileMinBottomPx;
    const mobileNav = document.querySelector('app-mobile-bottom-nav .mobile-bottom-nav') as HTMLElement | null;
    if (mobileNav && this.isElementVisible(mobileNav)) {
      const navRect = mobileNav.getBoundingClientRect();
      if (navRect.top < window.innerHeight) {
        offset = Math.max(offset, Math.round(window.innerHeight - navRect.top + 12));
      }
    }

    const footers = Array.from(document.querySelectorAll('app-footer')) as HTMLElement[];

    for (const footer of footers) {
      if (!this.isElementVisible(footer) || footer.closest('ion-modal')) continue;
      const rect = footer.getBoundingClientRect();
      if (rect.top < window.innerHeight) {
        const visibleHeight = Math.max(0, window.innerHeight - rect.top);
        offset = Math.max(offset, Math.round(visibleHeight + 12));
      }
    }

    if (workoutBar && this.isElementVisible(workoutBar)) {
      const barRect = workoutBar.getBoundingClientRect();
      if (barRect.top < window.innerHeight) {
        offset = Math.max(offset, Math.round(window.innerHeight - barRect.top + 12));
      }
    }

    return offset;
  }

  private isElementVisible(el: HTMLElement): boolean {
    if (!el.isConnected) return false;
    if (el.closest('.ion-page-hidden')) return false;
    const rect = el.getBoundingClientRect();
    return rect.height > 0 && rect.width > 0;
  }
}
