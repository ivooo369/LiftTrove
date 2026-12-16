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
  private rafId?: number;
  private lastMeasuredWidth = -1;

  constructor(el: ElementRef<HTMLElement>) {
    this.el = el;
  }

  ngOnInit() {
    this.ro = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? this.el.nativeElement.clientWidth);
      if (width === this.lastMeasuredWidth) return;
      this.scheduleMeasure();
    });
    this.ro.observe(this.el.nativeElement);
  }

  ngOnChanges() {
    this.dirty = true;
    this.lastMeasuredWidth = -1;
  }

  ngAfterViewChecked() {
    if (this.dirty) {
      this.dirty = false;
      this.measure();
    }
  }

  ngOnDestroy() {
    if (this.rafId !== undefined) {
      cancelAnimationFrame(this.rafId);
    }
    this.ro?.disconnect();
  }

  private scheduleMeasure(): void {
    if (this.rafId !== undefined) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = undefined;
      this.measure();
    });
  }

  private measure(): void {
    const host = this.el.nativeElement;
    this.lastMeasuredWidth = host.clientWidth;
    const primaryCounter = host.querySelector<HTMLElement>('.tag-more-primary');
    const secondaryCounter = host.querySelector<HTMLElement>('.tag-more-secondary, .tag-counter');
    if (!primaryCounter && !secondaryCounter) {
      return;
    }

    const primaryChips = Array.from(
      host.querySelectorAll<HTMLElement>('.tag-muscle:not(.tag-more-primary)')
    );
    const secondaryChips = Array.from(
      host.querySelectorAll<HTMLElement>('.tag-secondary')
    );

    // Reset visibility
    for (const chip of primaryChips) {
      chip.style.display = '';
    }
    for (const chip of secondaryChips) {
      chip.style.display = '';
    }
    if (primaryCounter) {
      primaryCounter.style.display = 'none';
      primaryCounter.textContent = '';
      primaryCounter.removeAttribute('title');
    }
    if (secondaryCounter) {
      secondaryCounter.style.display = 'none';
      secondaryCounter.textContent = '';
      secondaryCounter.removeAttribute('title');
    }

    if (host.scrollWidth <= host.clientWidth) {
      return;
    }

    // Phase 1: Hide secondary chips first from right to left
    const hiddenSecondary: HTMLElement[] = [];
    if (secondaryCounter && secondaryChips.length > 0) {
      for (let i = secondaryChips.length - 1; i >= 0; i--) {
        const chip = secondaryChips[i];
        chip.style.display = 'none';
        hiddenSecondary.unshift(chip);

        secondaryCounter.textContent = `+${hiddenSecondary.length}`;
        secondaryCounter.style.display = '';

        if (host.scrollWidth <= host.clientWidth) {
          this.setCounterTitles(primaryCounter, [], secondaryCounter, hiddenSecondary);
          return;
        }
      }
    }

    // Phase 2: If still overflowing, hide primary chips from right to left (preserving first primary chip)
    const hiddenPrimary: HTMLElement[] = [];
    if (primaryCounter && primaryChips.length > 1) {
      for (let i = primaryChips.length - 1; i >= 1; i--) {
        const chip = primaryChips[i];
        chip.style.display = 'none';
        hiddenPrimary.unshift(chip);

        primaryCounter.textContent = `+${hiddenPrimary.length}`;
        primaryCounter.style.display = '';

        if (host.scrollWidth <= host.clientWidth) {
          this.setCounterTitles(primaryCounter, hiddenPrimary, secondaryCounter, hiddenSecondary);
          return;
        }
      }
    }

    // Phase 3: If still overflowing and secondaryCounter is pushed beyond width, hide secondaryCounter
    if (secondaryCounter && host.scrollWidth > host.clientWidth) {
      secondaryCounter.style.display = 'none';
    }

    this.setCounterTitles(primaryCounter, hiddenPrimary, secondaryCounter, hiddenSecondary);
  }

  private setCounterTitles(
    primaryCounter: HTMLElement | null,
    hiddenPrimary: HTMLElement[],
    secondaryCounter: HTMLElement | null,
    hiddenSecondary: HTMLElement[]
  ): void {
    if (primaryCounter && hiddenPrimary.length > 0 && primaryCounter.style.display !== 'none') {
      primaryCounter.title = this.formatTooltipNames(hiddenPrimary);
    }
    if (secondaryCounter && hiddenSecondary.length > 0 && secondaryCounter.style.display !== 'none') {
      secondaryCounter.title = this.formatTooltipNames(hiddenSecondary);
    }
  }

  private formatTooltipNames(chips: HTMLElement[]): string {
    return chips
      .map((c) => c.textContent?.trim() ?? '')
      .filter(Boolean)
      .map((name) =>
        name
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
      )
      .join(', ');
  }
}
