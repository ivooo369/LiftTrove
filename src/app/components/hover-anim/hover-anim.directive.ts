import {
  Directive,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';

@Directive({
  selector: '[appHoverAnim]',
  standalone: true,
})
export class HoverAnimDirective implements OnInit, OnChanges, OnDestroy {
  @Input() appHoverAnim: string[] = [];
  @Input() autoplay = false;
  @Input() autoplayInterval = 1000;
  @Input() touchAutoplay = true;
  @Input() touchAutoplayInterval = 1000;

  private timer?: ReturnType<typeof setInterval>;
  private on = false;
  private observer?: IntersectionObserver;
  private isIntersecting = false;
  private cachedFrame0: HTMLImageElement | null = null;
  private cachedFrame: HTMLImageElement | null = null;
  private hoverListenersAttached = false;
  private lastImages: string[] = [];

  constructor(
    private el: ElementRef<HTMLElement>,
    private ngZone: NgZone
  ) {}

  private get effectiveAutoplay(): { enabled: boolean; interval: number } {
    if (this.autoplay) {
      return { enabled: true, interval: this.autoplayInterval };
    }
    const isTouchOnly =
      this.touchAutoplay &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: none)').matches;

    return isTouchOnly
      ? { enabled: true, interval: this.touchAutoplayInterval }
      : { enabled: false, interval: 1000 };
  }

  ngOnInit() {
    this.setupMode();
  }

  ngOnChanges(changes: SimpleChanges): void {
    let imagesChanged = false;
    if (changes['appHoverAnim']) {
      const next = Array.isArray(this.appHoverAnim) ? this.appHoverAnim : [];
      imagesChanged =
        next.length !== this.lastImages.length ||
        next.some((url, idx) => url !== this.lastImages[idx]);
      if (imagesChanged) {
        this.lastImages = [...next];
        this.cachedFrame0 = null;
        this.cachedFrame = null;
      }
    }
    if (
      changes['autoplay'] ||
      changes['touchAutoplay'] ||
      changes['autoplayInterval'] ||
      changes['touchAutoplayInterval']
    ) {
      if (this.observer || this.hoverListenersAttached) {
        this.teardownMode();
        this.setupMode();
        return;
      }
    }
    const mode = this.effectiveAutoplay;
    if (imagesChanged && mode.enabled && this.isIntersecting) {
      this.start(mode.interval);
    }
  }

  ngOnDestroy() {
    this.teardownMode();
  }

  private setupMode() {
    const mode = this.effectiveAutoplay;
    if (mode.enabled) {
      this.observer = new IntersectionObserver(
        ([entry]) => {
          this.isIntersecting = entry.isIntersecting;
          if (entry.isIntersecting) {
            this.start(mode.interval);
          } else {
            this.stop();
          }
        },
        { threshold: 0.15 }
      );
      this.observer.observe(this.el.nativeElement);
    } else {
      this.el.nativeElement.addEventListener('mouseenter', this.onEnter);
      this.el.nativeElement.addEventListener('mouseleave', this.onLeave);
      this.hoverListenersAttached = true;
    }
  }

  private teardownMode() {
    this.stop();
    this.observer?.disconnect();
    this.observer = undefined;
    if (this.hoverListenersAttached) {
      this.el.nativeElement.removeEventListener('mouseenter', this.onEnter);
      this.el.nativeElement.removeEventListener('mouseleave', this.onLeave);
      this.hoverListenersAttached = false;
    }
  }

  private onEnter = () => this.start(1000);

  private onLeave = () => this.stop();

  private start(interval: number) {
    this.stop();
    if (!this.appHoverAnim || this.appHoverAnim.length < 2) {
      return;
    }

    const frame0 =
      this.cachedFrame0 ?? this.el.nativeElement.querySelector<HTMLImageElement>('.frame-0');
    this.cachedFrame0 = frame0;
    const frame =
      this.cachedFrame ?? this.el.nativeElement.querySelector<HTMLImageElement>('.frame-1');
    this.cachedFrame = frame;
    if (frame && !frame.complete && frame.loading === 'lazy') {
      frame.loading = 'eager';
    }
    if (frame && typeof frame.decode === 'function') {
      frame.decode().catch(() => {});
    }

    this.ngZone.runOutsideAngular(() => {
      this.timer = setInterval(() => {
        const f0 =
          this.cachedFrame0 ?? this.el.nativeElement.querySelector<HTMLImageElement>('.frame-0');
        const f =
          this.cachedFrame ?? this.el.nativeElement.querySelector<HTMLImageElement>('.frame-1');
        if (!f) {
          return;
        }
        this.cachedFrame0 = f0;
        this.cachedFrame = f;
        const baseReady = !f0 || (f0.complete && f0.naturalWidth !== 0);
        if (baseReady && f.complete && f.naturalWidth !== 0) {
          this.on = !this.on;
          this.el.nativeElement.classList.toggle('swap', this.on);
        }
      }, interval);
    });
  }

  private stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.on = false;
    this.el.nativeElement.classList.remove('swap');
  }
}
