import {
  AfterViewChecked,
  Directive,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
} from '@angular/core';

@Directive({
  selector: '[appTruncateChips]',
  standalone: true,
})
export class TruncateChipsDirective implements OnChanges, OnInit, AfterViewChecked, OnDestroy {
  @Input() appTruncateChips: unknown;

  private readonly el: ElementRef<HTMLElement>;
  private dirty = true;
  private ro?: ResizeObserver;

  constructor(el: ElementRef<HTMLElement>) {
    this.el = el;
  }

  ngOnInit() {
    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(this.el.nativeElement);
  }

  ngOnChanges() {
    this.dirty = true;
  }

  ngAfterViewChecked() {
    if (this.dirty) {
      this.dirty = false;
      this.measure();
    }
  }

  ngOnDestroy() {
    this.ro?.disconnect();
  }

  private measure(): void {
    const host = this.el.nativeElement;
    const counter = host.querySelector<HTMLElement>('.tag-counter');
    if (!counter) {
      return;
    }

    const chips = Array.from(host.querySelectorAll<HTMLElement>('.tag-secondary'));
    for (const chip of chips) {
      chip.style.display = '';
    }
    counter.style.display = 'none';
    counter.textContent = '';
    counter.removeAttribute('title');

    if (host.scrollWidth <= host.clientWidth) {
      return;
    }

    let hidden = 0;
    while (hidden < chips.length) {
      counter.textContent = `+${hidden + 1}`;
      counter.style.display = '';
      if (host.scrollWidth <= host.clientWidth) {
        break;
      }
      counter.style.display = 'none';
      chips[chips.length - 1 - hidden].style.display = 'none';
      hidden++;
    }

    counter.textContent = hidden > 0 ? `+${hidden}` : '';
    counter.style.display = hidden > 0 ? '' : 'none';
    if (hidden > 0) {
      const hiddenNames = chips
        .slice(-hidden)
        .map((c) => c.textContent?.trim() ?? '')
        .map((name) =>
          name
            .split(' ')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ')
        )
        .join(', ');
      counter.title = hiddenNames;
    }
  }
}
