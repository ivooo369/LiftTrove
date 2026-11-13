import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { InjuryArea } from '../../services/program-generator/selection/injury-rules';

/**
 * Renders a compact 24x24 anatomical icon highlighting the specific injured joint or muscle region.
 */
@Component({
  selector: 'app-injury-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="injury-svg" viewBox="0 0 24 24" aria-hidden="true">
      @switch (area) {
        @case ('lower_back') {
          <path class="body-line" d="M6.5 4.5C7 8 7.5 11.5 6 15.5L5 19.5M17.5 4.5C17 8 16.5 11.5 18 15.5L19 19.5" />
          <path class="body-line" d="M6.2 15.5C8.8 16.5 15.2 16.5 17.8 15.5" />
          <line class="body-line" x1="12" y1="4" x2="12" y2="10" />
          <rect class="injury-zone" x="9.2" y="10.2" width="5.6" height="5.2" rx="1.8" />
          <line class="injury-stroke" x1="10.5" y1="12.8" x2="13.5" y2="12.8" />
        }
        @case ('shoulder') {
          <path class="body-line" d="M8 3.5L9 7L14.8 8.4C16.8 9 18 10.8 18 13.4V20.5" />
          <path class="body-line" d="M5.5 7.5V20.5M13.5 13.8V20.5" />
          <circle class="injury-zone" cx="14.6" cy="10.8" r="2.9" />
          <circle class="injury-dot" cx="14.6" cy="10.8" r="1.1" />
        }
        @case ('knee') {
          <path class="body-line" d="M7.5 3.5L12 11.5L9.5 20.5M12.5 3.5L17 11.2C17.4 11.9 17.3 12.7 16.8 13.4L14 20.5" />
          <circle class="injury-zone" cx="14.8" cy="11.8" r="2.8" />
          <circle class="injury-dot" cx="14.8" cy="11.8" r="1.1" />
        }
        @case ('wrist_forearm') {
          <path class="body-line" d="M4.5 16L9.8 11.2V7.8C9.8 7 11 7 11.3 7.8L11.8 9.6L15.6 5.4C16.5 4.6 17.9 5.1 18.3 6.2L18.5 9.8C18.5 11.2 17.8 12.5 16.6 13.4L14 15.2L8.5 20.5" />
          <circle class="injury-zone" cx="11.5" cy="13" r="2.6" />
          <line class="injury-stroke" x1="9.6" y1="11.2" x2="13.6" y2="15" />
        }
        @case ('elbow') {
          <path class="body-line" d="M6.5 4.5V14.2C6.5 16.2 8 17.4 9.8 17L16.5 14.5M10.5 4.5V12.5L16.5 10.5" />
          <rect class="body-line" x="16.5" y="10" width="3.5" height="4.6" rx="1.2" />
          <circle class="injury-zone" cx="8.2" cy="15.2" r="2.8" />
          <circle class="injury-dot" cx="8.2" cy="15.2" r="1.1" />
        }
        @case ('hip') {
          <path class="body-line" d="M7.5 4.5C7.5 7 6.5 8.8 5.2 11C4.6 12.3 4.8 14.5 5.5 19.5M16.5 4.5C16.5 7 17.5 8.8 18.8 11C19.4 12.3 19.2 14.5 18.5 19.5" />
          <path class="body-line" d="M9.5 19.5L12 15.2L14.5 19.5" />
          <circle class="injury-zone" cx="6.8" cy="12" r="2.3" />
          <circle class="injury-zone" cx="17.2" cy="12" r="2.3" />
        }
        @case ('neck') {
          <ellipse class="body-line" cx="12" cy="6.2" rx="3.1" ry="3.5" />
          <path class="body-line" d="M9.8 9.5V13L4.5 15.8V20M14.2 9.5V13L19.5 15.8V20" />
          <rect class="injury-zone" x="9.5" y="9.8" width="5" height="3.8" rx="1.3" />
        }
        @case ('ankle_foot') {
          <path class="body-line" d="M8 4V14.5C8 16 7 17 7 18.2C7 19.5 8.2 20 10.2 20H18.2C19.4 20 20 19.2 19.8 18.3C19.5 17.2 17.2 16.5 14 14.8L12.5 13.5V4" />
          <circle class="injury-zone" cx="9.2" cy="15.5" r="2.6" />
          <circle class="injury-dot" cx="9.2" cy="15.5" r="1" />
        }
        @case ('hamstring') {
          <path class="body-line" d="M9.5 3.5C7 5.5 7.2 10 9 13.5C8 15.5 8.2 18 9.2 20.5M14.8 3.5C15.6 7 15.3 10.5 14.5 13.2L13.5 20.5" />
          <ellipse class="injury-zone" cx="8.6" cy="9.2" rx="2.1" ry="3.8" />
        }
        @case ('upper_back') {
          <path class="body-line" d="M10 3.5V5.8L4.5 8.2L5.5 19.5M14 3.5V5.8L19.5 8.2L18.5 19.5" />
          <line class="body-line" x1="12" y1="6.5" x2="12" y2="19.5" />
          <path class="injury-zone" d="M7.5 8.6L12 7.5L16.5 8.6L15 13.5L12 14.4L9 13.5Z" />
        }
        @case ('chest') {
          <path class="body-line" d="M9.5 3.5V6L4.5 8.5L6 20M14.5 3.5V6L19.5 8.5L18 20" />
          <path class="injury-zone" d="M6.8 9.2H11.2V12.5C11.2 13.5 10.2 14.2 8.8 14.2C7.4 14.2 6.8 13.4 6.8 12.2Z" />
          <path class="injury-zone" d="M12.8 9.2H17.2V12.2C17.2 13.4 16.6 14.2 15.2 14.2C13.8 14.2 12.8 13.5 12.8 12.5Z" />
        }
        @case ('core_hernia') {
          <path class="body-line" d="M6 4.5L7.2 13L6.2 19.5M18 4.5L16.8 13L17.8 19.5" />
          <rect class="injury-zone" x="9.2" y="7.5" width="5.6" height="9.5" rx="2" />
          <line class="injury-stroke" x1="12" y1="8.2" x2="12" y2="16.3" />
          <line class="injury-stroke" x1="9.8" y1="12.2" x2="14.2" y2="12.2" />
        }
      }
    </svg>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .injury-svg {
      width: 1.125rem;
      height: 1.125rem;
      display: block;
      overflow: visible;
    }

    .body-line {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: 0.78;
      transition: opacity 0.2s;
    }

    .injury-zone {
      fill: rgba(255, 118, 117, 0.25);
      stroke: #ff7675;
      stroke-width: 1.25;
      stroke-linejoin: round;
      opacity: 0.9;
      transition: fill 0.2s, opacity 0.2s;
    }

    .injury-dot {
      fill: #ff7675;
      opacity: 0.95;
    }

    .injury-stroke {
      fill: none;
      stroke: #ff7675;
      stroke-width: 1.3;
      stroke-linecap: round;
      opacity: 0.95;
    }

    :host-context(.active) .body-line,
    :host-context(.selected) .body-line {
      opacity: 1;
    }

    :host-context(.active) .injury-zone,
    :host-context(.selected) .injury-zone {
      fill: rgba(255, 118, 117, 0.42);
      opacity: 1;
    }
  `],
})
export class InjuryIconComponent {
  @Input({ required: true }) area!: InjuryArea;
}
