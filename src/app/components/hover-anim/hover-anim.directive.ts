import {
  Directive,
  ElementRef,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';

@Directive({
  selector: '[appHoverAnim]',
  standalone: true,
})
export class HoverAnimDirective implements OnInit, OnDestroy {
  @Input() appHoverAnim: string[] = [];
  @Input() autoplay = false;
  @Input() autoplayInterval = 1500;

  private timer?: ReturnType<typeof setInterval>;
  private on = false;
  private observer?: IntersectionObserver;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngOnInit() {
    if (this.autoplay) {
      this.observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            this.start(this.autoplayInterval);
          } else {
            this.stop();
          }
        },
        { threshold: 0.2 }
      );
      this.observer.observe(this.el.nativeElement);
    } else {
      this.el.nativeElement.addEventListener('mouseenter', this.onEnter);
      this.el.nativeElement.addEventListener('mouseleave', this.onLeave);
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
    if (this.appHoverAnim.length < 2) {
      return;
    }

    this.timer = setInterval(() => {
      // Only crossfade once the second frame is actually loaded — no blank flash.
      const frame = this.el.nativeElement.querySelector<HTMLImageElement>('.frame-1');
      if (!frame || !frame.complete) {
        return;
      }
      this.on = !this.on;
      this.el.nativeElement.classList.toggle('swap', this.on);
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
