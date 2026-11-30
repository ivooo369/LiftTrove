import {
  Directive,
  ElementRef,
  Input,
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
  @Input() autoplayInterval = 1500;

  private timer?: ReturnType<typeof setInterval>;
  private on = false;
  private observer?: IntersectionObserver;
  private isIntersecting = false;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngOnInit() {
    if (this.autoplay) {
      this.observer = new IntersectionObserver(
        ([entry]) => {
          this.isIntersecting = entry.isIntersecting;
          if (entry.isIntersecting) {
            this.start(this.autoplayInterval);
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
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['appHoverAnim'] && this.autoplay && this.isIntersecting) {
      this.start(this.autoplayInterval);
    }
  }

  ngOnDestroy() {
    this.stop();
    this.observer?.disconnect();
    this.el.nativeElement.removeEventListener('mouseenter', this.onEnter);
    this.el.nativeElement.removeEventListener('mouseleave', this.onLeave);
  }

  private onEnter = () => this.start(500);

  private onLeave = () => this.stop();

  private start(interval: number) {
    this.stop();
    if (!this.appHoverAnim || this.appHoverAnim.length < 2) {
      return;
    }

    // Pre-trigger loading of frame-1 if not yet triggered
    const frame = this.el.nativeElement.querySelector<HTMLImageElement>('.frame-1');
    if (frame && !frame.complete && frame.loading === 'lazy') {
      frame.loading = 'eager';
    }

    this.timer = setInterval(() => {
      const f = this.el.nativeElement.querySelector<HTMLImageElement>('.frame-1');
      if (!f) {
        return;
      }
      // If frame has finished loading or is ready, toggle swap
      if (f.complete && f.naturalWidth !== 0) {
        this.on = !this.on;
        this.el.nativeElement.classList.toggle('swap', this.on);
      }
    }, interval);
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
