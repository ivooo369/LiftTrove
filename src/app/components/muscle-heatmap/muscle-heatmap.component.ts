import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
  signal,
} from '@angular/core';
import { BodyChart, ViewSide } from 'body-muscles';
import {
  buildBodyState,
  muscleDisplayName,
  muscleNameFromId,
} from '../../shared/muscle-map';

@Component({
  selector: 'app-muscle-heatmap',
  standalone: true,
  templateUrl: './muscle-heatmap.component.html',
  styleUrls: ['./muscle-heatmap.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MuscleHeatmapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() target: string[] = [];
  @Input() secondary: string[] = [];
  @Output() muscleClick = new EventEmitter<string>();

  @ViewChild('frontEl', { read: ElementRef }) frontEl?: ElementRef<HTMLElement>;
  @ViewChild('backEl', { read: ElementRef }) backEl?: ElementRef<HTMLElement>;

  readonly hovered = signal<{ id: string; name: string } | null>(null);

  private frontChart?: BodyChart;
  private backChart?: BodyChart;

  ngAfterViewInit() {
    if (!this.frontEl || !this.backEl) {
      return;
    }
    const options = {
      onMuscleClick: (id: string) => this.handleClick(id),
      onMuscleHover: (id: string | null) => this.handleHover(id),
      enableTransitions: true,
      ariaLabel: 'Interactive muscle map',
      className: 'muscle-heatmap-chart',
    };
    this.frontChart = new BodyChart(this.frontEl.nativeElement, {
      view: ViewSide.FRONT,
      bodyState: {},
      ...options,
    });
    this.backChart = new BodyChart(this.backEl.nativeElement, {
      view: ViewSide.BACK,
      bodyState: {},
      ...options,
    });
    this.cropViewBox(this.frontEl);
    this.cropViewBox(this.backEl);
    this.applyState();
  }

  private cropViewBox(el: ElementRef<HTMLElement>) {
    const svg = el.nativeElement.querySelector('svg.body-chart-svg') as SVGSVGElement | null;
    if (!svg) {
      return;
    }
    const bb = svg.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) {
      return;
    }
    const pad = 1.5;
    svg.setAttribute(
      'viewBox',
      `${bb.x - pad} ${bb.y - pad} ${bb.width + pad * 2} ${bb.height + pad * 2}`
    );
  }

  ngOnChanges() {
    if (this.frontChart && this.backChart) {
      this.applyState();
    }
  }

  ngOnDestroy() {
    this.frontChart?.destroy();
    this.backChart?.destroy();
  }

  private applyState() {
    const state = buildBodyState(this.target, this.secondary);
    this.frontChart?.update({ bodyState: state });
    this.backChart?.update({ bodyState: state });
    this.updateSvgTitles();
  }

  private updateSvgTitles() {
    for (const chart of [this.frontChart, this.backChart]) {
      if (!chart) continue;
      const map = (chart as unknown as { musclePaths?: Map<string, SVGPathElement> }).musclePaths;
      if (!map) continue;
      map.forEach((path, id) => {
        const title = path.querySelector('title');
        const friendly = muscleDisplayName(id);
        if (title && friendly) {
          title.textContent = friendly;
        }
        path.setAttribute('aria-label', friendly);
      });
    }
  }

  private handleClick(id: string) {
    const name = muscleNameFromId(id);
    if (name) {
      this.muscleClick.emit(name);
    }
  }

  private handleHover(id: string | null) {
    if (!id) {
      this.hovered.set(null);
      return;
    }
    this.hovered.set({ id, name: muscleDisplayName(id) });
  }
}