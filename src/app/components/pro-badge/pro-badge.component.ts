import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Preview toggle so all players display the Pro badge while evaluating the UI.
 * Flip to `false` once live `subscription_tier === 'pro'` gating is enabled everywhere.
 */
export const PREVIEW_ALL_PLAYERS_PRO = false;

export function isProMember(tier?: string | null): boolean {
  return PREVIEW_ALL_PLAYERS_PRO || tier === 'pro' || tier === 'lifetime';
}

@Component({
  selector: 'app-pro-badge',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      *ngIf="visible"
      class="pro-badge"
      [class.pro-badge--xs]="size === 'xs'"
      [class.pro-badge--sm]="size === 'sm'"
      [class.pro-badge--md]="size === 'md'"
      [title]="tooltip"
      aria-label="LiftTrove Pro Member"
    >
      <svg class="pro-crown" viewBox="1.5 4.5 21 15.5" fill="currentColor" aria-hidden="true">
        <path d="M3 18h18v2H3v-2zm0-2L1.5 6.5l5.5 4 5-6 5 6 5.5-4L21 16H3z" />
      </svg>
      <span class="pro-text">{{ label }}</span>
    </span>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      align-self: center;
      flex-shrink: 0;
      line-height: 1;
      vertical-align: middle;
    }

    .pro-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.2rem;
      border-radius: 9999px;
      background: linear-gradient(135deg, #ffe594 0%, #e5b13a 52%, #c98e14 100%);
      color: #141420;
      border: 1px solid rgba(255, 240, 185, 0.72);
      box-shadow:
        0 1px 6px rgba(229, 177, 58, 0.35),
        inset 0 1px 0 rgba(255, 255, 255, 0.55);
      font-weight: 900;
      letter-spacing: 0.055em;
      line-height: 1;
      text-transform: uppercase;
      white-space: nowrap;
      user-select: none;
    }

    .pro-badge--xs {
      height: 1.05rem;
      padding: 0 0.34rem;
      font-size: 0.5625rem;
      gap: 0.16rem;

      .pro-crown {
        width: 0.625rem;
        height: 0.625rem;
      }
    }

    .pro-badge--sm {
      height: 1.25rem;
      padding: 0 0.44rem;
      font-size: 0.625rem;

      .pro-crown {
        width: 0.72rem;
        height: 0.72rem;
      }
    }

    .pro-badge--md {
      height: 1.5rem;
      padding: 0 0.58rem;
      font-size: 0.6875rem;
      gap: 0.25rem;

      .pro-crown {
        width: 0.85rem;
        height: 0.85rem;
      }
    }

    .pro-crown {
      display: block;
      flex-shrink: 0;
    }

    .pro-text {
      display: inline-block;
      line-height: 1;
    }
  `],
})
export class ProBadgeComponent {
  @Input() tier?: string | null;
  @Input() size: 'xs' | 'sm' | 'md' = 'sm';
  @Input() label = 'PRO';
  @Input() tooltip = 'LiftTrove Pro Member';

  get visible(): boolean {
    return isProMember(this.tier);
  }
}
