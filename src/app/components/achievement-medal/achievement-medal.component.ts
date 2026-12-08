import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  BadgeEmblemKey,
  BadgeFrameType,
  BadgePaletteKey,
  BadgeTier,
} from '../../models/achievement.models';

interface TierMetalPalette {
  label: string;
  rim1: string;
  rim2: string;
  rim3: string;
  glow: string;
}

interface JewelCorePalette {
  c1: string;
  c2: string;
  c3: string;
  accent: string;
}

const TIER_METALS: Record<BadgeTier, TierMetalPalette> = {
  bronze: {
    label: 'Bronze',
    rim1: '#f0b27a',
    rim2: '#b86b35',
    rim3: '#6e3814',
    glow: 'rgba(208, 136, 80, 0.34)',
  },
  silver: {
    label: 'Silver',
    rim1: '#ffffff',
    rim2: '#94a3b8',
    rim3: '#475569',
    glow: 'rgba(203, 213, 225, 0.32)',
  },
  gold: {
    label: 'Gold',
    rim1: '#fff1b8',
    rim2: '#e5b13a',
    rim3: '#9a6708',
    glow: 'rgba(229, 177, 58, 0.44)',
  },
  mythic: {
    label: 'Mythic',
    rim1: '#f5d0fe',
    rim2: '#a855f7',
    rim3: '#e5b13a',
    glow: 'rgba(192, 132, 252, 0.5)',
  },
  locked: {
    label: 'Locked',
    rim1: '#64748b',
    rim2: '#475569',
    rim3: '#1e293b',
    glow: 'transparent',
  },
};

const CORE_PALETTES: Record<BadgePaletteKey, JewelCorePalette> = {
  crimsonFlame: { c1: '#fb7185', c2: '#be123c', c3: '#4c0519', accent: '#fde047' },
  solarAmber: { c1: '#fbbf24', c2: '#d97706', c3: '#451a03', accent: '#fff7ed' },
  magmaCore: { c1: '#fb923c', c2: '#c2410c', c3: '#431407', accent: '#fef08a' },
  electricCyan: { c1: '#22d3ee', c2: '#0284c7', c3: '#082f49', accent: '#bae6fd' },
  royalCobalt: { c1: '#60a5fa', c2: '#2563eb', c3: '#172554', accent: '#fde68a' },
  arcticTitanium: { c1: '#38bdf8', c2: '#0f766e', c3: '#042f2e', accent: '#f0f9ff' },
  jadeEmerald: { c1: '#34d399', c2: '#059669', c3: '#022c22', accent: '#fef08a' },
  royalAmethyst: { c1: '#c084fc', c2: '#7e22ce', c3: '#2e1065', accent: '#fde047' },
  mintTeal: { c1: '#2dd4bf', c2: '#0d9488', c3: '#042f2e', accent: '#ccfbf1' },
  goldImperial: { c1: '#fde68a', c2: '#ca8a04', c3: '#422006', accent: '#ffffff' },
};

const FRAME_PATHS: Record<BadgeFrameType, { outer: string; inner: string }> = {
  heaterShield: {
    outer: 'M40 6 L70 16 V39 C70 57 56 69 40 75 C24 69 10 57 10 39 V16 Z',
    inner: 'M40 11 L65 19.5 V38.5 C65 53.5 53.5 63.5 40 69 C26.5 63.5 15 53.5 15 38.5 V19.5 Z',
  },
  facetedHex: {
    outer: 'M40 5 L69 21.5 V58.5 L40 75 L11 58.5 V21.5 Z',
    inner: 'M40 10.5 L64 24.2 V55.8 L40 69.5 L16 55.8 V24.2 Z',
  },
  octaSeal: {
    outer: 'M27 7 H53 L73 27 V53 L53 73 H27 L7 53 V27 Z',
    inner: 'M29 12 H51 L68 29 V51 L51 68 H29 L12 51 V29 Z',
  },
  diamondCrest: {
    outer: 'M40 4 L75 34 L63 72 H17 L5 34 Z',
    inner: 'M40 10 L69 35.5 L59 67 H21 L11 35.5 Z',
  },
  sunburst: {
    outer: 'M40 4 L48 11 L58 8 L62 18 L72 21 L70 31 L76 40 L70 49 L72 59 L62 62 L58 72 L48 69 L40 76 L32 69 L22 72 L18 62 L8 59 L10 49 L4 40 L10 31 L8 21 L18 18 L22 8 L32 11 Z',
    inner: 'M40 12 A28 28 0 1 1 39.9 12 Z',
  },
  laurelCrest: {
    outer: 'M40 7 C57 7 71 21 71 38 C71 57 57 71 40 74 C23 71 9 57 9 38 C9 21 23 7 40 7 Z',
    inner: 'M40 13 A25 25 0 1 1 39.9 13 Z',
  },
};

export function getTierColorPalette(tier: BadgeTier): TierMetalPalette {
  return TIER_METALS[tier] || TIER_METALS.locked;
}

@Component({
  selector: 'app-achievement-medal',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 80 80"
      class="medal-svg"
      [class.medal-locked]="tier === 'locked'"
      [class.medal-mythic]="tier === 'mythic'"
      [style.filter]="tier === 'locked' || tier === 'mythic' ? null : 'drop-shadow(0 4px 10px ' + metal.glow + ')'"
      aria-hidden="true"
    >
      <defs>
        <linearGradient [attr.id]="'rim_' + uid" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" [attr.stop-color]="metal.rim1" />
          <stop offset="50%" [attr.stop-color]="metal.rim2" />
          <stop offset="100%" [attr.stop-color]="metal.rim3" />
        </linearGradient>
        <radialGradient [attr.id]="'core_' + uid" cx="35%" cy="28%" r="75%">
          <stop offset="0%" [attr.stop-color]="core.c1" />
          <stop offset="55%" [attr.stop-color]="core.c2" />
          <stop offset="100%" [attr.stop-color]="core.c3" />
        </radialGradient>
        <linearGradient [attr.id]="'sheen_' + uid" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="white" stop-opacity="0.34" />
          <stop offset="52%" stop-color="white" stop-opacity="0.02" />
          <stop offset="100%" stop-color="black" stop-opacity="0.22" />
        </linearGradient>
      </defs>

      <!-- Outer metallic frame -->
      <path
        [attr.d]="framePaths.outer"
        [attr.fill]="'url(#rim_' + uid + ')'"
        [attr.stroke]="metal.rim1"
        stroke-opacity="0.55"
        stroke-width="0.9"
        stroke-linejoin="round"
      />

      <!-- Jewel-tone inner medallion -->
      <path
        [attr.d]="framePaths.inner"
        [attr.fill]="'url(#core_' + uid + ')'"
        stroke="#0b0c14"
        stroke-opacity="0.45"
        stroke-width="1.2"
        stroke-linejoin="round"
      />

      <!-- Specular gloss bevel -->
      <path [attr.d]="framePaths.inner" [attr.fill]="'url(#sheen_' + uid + ')'" />

      <!-- Frame filigree details -->
      @switch (frame) {
        @case ('heaterShield') {
          <circle cx="17" cy="21" r="1.4" fill="white" opacity="0.55" />
          <circle cx="63" cy="21" r="1.4" fill="white" opacity="0.55" />
        }
        @case ('facetedHex') {
          <path
            d="M40 5 V10.5 M69 21.5 L64 24.2 M69 58.5 L64 55.8 M40 75 V69.5 M11 58.5 L16 55.8 M11 21.5 L16 24.2"
            stroke="white"
            stroke-opacity="0.32"
            stroke-width="1"
          />
        }
        @case ('octaSeal') {
          <circle
            cx="40"
            cy="40"
            r="24"
            fill="none"
            stroke="white"
            stroke-opacity="0.2"
            stroke-dasharray="2.5 3"
            stroke-width="1"
          />
        }
        @case ('diamondCrest') {
          <path d="M12 35 L40 10 L68 35" fill="none" stroke="white" stroke-opacity="0.35" stroke-width="1.2" />
        }
        @case ('sunburst') {
          <circle cx="40" cy="40" r="24.5" fill="none" stroke="white" stroke-opacity="0.28" stroke-width="1" />
        }
        @case ('laurelCrest') {
          <path
            d="M13 46 C10 38 11 29 16 22 M67 46 C70 38 69 29 64 22 M18 57 C24 65 31 69 37 70 M62 57 C56 65 49 69 43 70"
            fill="none"
            stroke="white"
            stroke-opacity="0.55"
            stroke-width="2"
            stroke-linecap="round"
          />
        }
      }

      <!-- Centerpiece emblem -->
      @switch (emblem) {
        @case ('firstSpark') {
          <path
            d="M40 21 L45 34 L59 35 L48 44 L52 57 L40 49 L28 57 L32 44 L21 35 L35 34 Z"
            [attr.fill]="core.accent"
            opacity="0.95"
          />
          <circle cx="40" cy="40" r="4.5" fill="#141420" opacity="0.45" />
        }
        @case ('barbellGrind') {
          <rect x="20" y="37" width="40" height="6" rx="2" fill="white" opacity="0.9" />
          <rect x="23" y="29" width="5.5" height="22" rx="1.8" [attr.fill]="core.accent" />
          <rect x="51.5" y="29" width="5.5" height="22" rx="1.8" [attr.fill]="core.accent" />
          <rect x="17" y="33" width="4.5" height="14" rx="1.5" fill="white" opacity="0.85" />
          <rect x="58.5" y="33" width="4.5" height="14" rx="1.5" fill="white" opacity="0.85" />
        }
        @case ('infernoFlame') {
          <path
            d="M41 19 C41 28 31 33 31 44 A10 10 0 0 0 51 44 C51 37 47 33 44 29 C46 33 45 37 42 38 C43 32 46 25 41 19 Z"
            [attr.fill]="core.accent"
          />
          <path
            d="M40 35 C37 39 36 42 36 45 A4 4 0 0 0 44 45 C44 41 42 38 40 35 Z"
            fill="white"
            opacity="0.9"
          />
        }
        @case ('chronoIron') {
          <circle cx="40" cy="42" r="14" fill="none" stroke="white" stroke-width="2.6" opacity="0.9" />
          <rect x="35" y="22" width="10" height="3.5" rx="1.5" [attr.fill]="core.accent" />
          <path
            d="M40 34 V42 L46 46"
            fill="none"
            [attr.stroke]="core.accent"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle cx="40" cy="42" r="2.2" fill="white" />
        }
        @case ('prTrophy') {
          <path d="M30 25 H50 V37 C50 43.5 45.5 48 40 48 C34.5 48 30 43.5 30 37 Z" [attr.fill]="core.accent" />
          <path
            d="M30 28 H24 C24 35 26.5 38.5 30 39 M50 28 H56 C56 35 53.5 38.5 50 39"
            fill="none"
            stroke="white"
            stroke-width="2.5"
            stroke-linecap="round"
          />
          <rect x="37.5" y="48" width="5" height="7" fill="white" opacity="0.9" />
          <rect x="32" y="54" width="16" height="4" rx="1.5" [attr.fill]="core.accent" />
          <polygon
            points="40,30 42,34 46.5,34.5 43,37.5 44,42 40,39.5 36,42 37,37.5 33.5,34.5 38,34"
            fill="#141420"
            opacity="0.5"
          />
        }
        @case ('ratioScale') {
          <path d="M40 22 V55 M27 56 H53" stroke="white" stroke-width="2.8" stroke-linecap="round" />
          <path
            d="M24 31 L40 26 L56 31"
            fill="none"
            [attr.stroke]="core.accent"
            stroke-width="2.8"
            stroke-linecap="round"
          />
          <path d="M24 31 L19 42 H29 Z M56 31 L51 42 H61 Z" fill="white" opacity="0.88" />
          <circle cx="40" cy="26" r="3" [attr.fill]="core.accent" />
        }
        @case ('tonnageStack') {
          <path d="M26 48 H54 L57 55 H23 Z" [attr.fill]="core.accent" />
          <path d="M29 38 H51 L54 45 H26 Z" fill="white" opacity="0.92" />
          <path d="M33 28 H47 L50 35 H30 Z" [attr.fill]="core.accent" opacity="0.9" />
          <circle cx="40" cy="23.5" r="2.8" fill="white" />
        }
        @case ('fullSpectrum') {
          <polygon
            points="40,22 55,31 55,49 40,58 25,49 25,31"
            fill="none"
            stroke="white"
            stroke-width="2.2"
            opacity="0.9"
          />
          <polygon points="40,27 50,33 50,47 40,53 30,47 30,33" [attr.fill]="core.accent" opacity="0.88" />
          <circle cx="40" cy="40" r="4.5" fill="#141420" opacity="0.65" />
        }
        @case ('blueprintQuill') {
          <rect x="27" y="23" width="26" height="32" rx="3.5" fill="white" opacity="0.16" stroke="white" stroke-width="2.2" />
          <path
            d="M32 32 H48 M32 39 H45 M32 46 H40"
            [attr.stroke]="core.accent"
            stroke-width="2.6"
            stroke-linecap="round"
          />
          <circle cx="47" cy="47" r="4.5" [attr.fill]="core.accent" />
        }
        @case ('twinClones') {
          <rect x="24" y="31" width="20" height="22" rx="3.5" fill="white" opacity="0.45" stroke="white" stroke-width="2" />
          <rect x="35" y="24" width="20" height="22" rx="3.5" [attr.fill]="core.accent" stroke="white" stroke-width="1.5" />
          <path d="M45 30 V40 M40 35 H50" stroke="#141420" stroke-width="2.5" stroke-linecap="round" />
        }
        @case ('ribbonBookmark') {
          <path
            d="M29 22 H51 V57 L40 49 L29 57 Z"
            [attr.fill]="core.accent"
            stroke="white"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
          <polygon
            points="40,28 42.5,33 48,33.8 44,37.6 45,43 40,40.4 35,43 36,37.6 32,33.8 37.5,33"
            fill="#141420"
            opacity="0.55"
          />
        }
        @case ('tribeCrest') {
          <circle cx="40" cy="31" r="5.5" [attr.fill]="core.accent" />
          <path d="M29 52 C29 44 34 40 40 40 C46 40 51 44 51 52 Z" [attr.fill]="core.accent" />
          <circle cx="26.5" cy="35" r="3.8" fill="white" opacity="0.82" />
          <circle cx="53.5" cy="35" r="3.8" fill="white" opacity="0.82" />
          <path
            d="M20 51 C20 45 24 42 28 42 M60 51 C60 45 56 42 52 42"
            fill="none"
            stroke="white"
            stroke-width="2.2"
            stroke-linecap="round"
            opacity="0.82"
          />
        }
        @case ('gearWrench') {
          <path
            d="M27 52 L48 31 A7.5 7.5 0 0 1 56 24 L51 29 L54 32 L59 27 A7.5 7.5 0 0 1 51 35 L30 56 A3 3 0 0 1 27 52 Z"
            [attr.fill]="core.accent"
          />
          <path d="M26 26 L54 54" stroke="white" stroke-width="3.2" stroke-linecap="round" opacity="0.85" />
          <circle cx="26" cy="26" r="4" fill="white" />
          <circle cx="54" cy="54" r="4" fill="white" />
        }
        @case ('scaleDial') {
          <rect x="24" y="24" width="32" height="32" rx="7" fill="white" opacity="0.16" stroke="white" stroke-width="2.4" />
          <path d="M31 39 A9 9 0 0 1 49 39" fill="none" [attr.stroke]="core.accent" stroke-width="2.8" stroke-linecap="round" />
          <path d="M40 42 L45 34" stroke="white" stroke-width="2.6" stroke-linecap="round" />
          <circle cx="40" cy="42" r="2.5" [attr.fill]="core.accent" />
        }
        @case ('aiBolt') {
          <polygon
            points="43,20 27,42 38,42 36,59 53,36 41,36"
            [attr.fill]="core.accent"
            stroke="white"
            stroke-width="1.4"
            stroke-linejoin="round"
          />
        }
        @case ('imperialCrown') {
          <path
            d="M22 49 L19 30 L30 38 L40 24 L50 38 L61 30 L58 49 Z"
            [attr.fill]="core.accent"
            stroke="white"
            stroke-width="1.4"
            stroke-linejoin="round"
          />
          <rect x="22" y="51.5" width="36" height="4.5" rx="2" fill="white" opacity="0.92" />
          <circle cx="40" cy="40" r="2.6" fill="#141420" opacity="0.6" />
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

    @keyframes mythicPulse {
      0%, 100% {
        filter: drop-shadow(0 0 7px rgba(192, 132, 252, 0.55)) drop-shadow(0 0 13px rgba(229, 177, 58, 0.35));
      }
      50% {
        filter: drop-shadow(0 0 12px rgba(229, 177, 58, 0.72)) drop-shadow(0 0 19px rgba(168, 85, 247, 0.55));
      }
    }

    .medal-svg {
      display: block;
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), filter 0.22s ease;
    }

    .medal-mythic {
      animation: mythicPulse 3.2s ease-in-out infinite;
    }

    .medal-locked {
      filter: saturate(0.08) brightness(0.68);
      opacity: 0.62;
    }
  `],
})
export class AchievementMedalComponent {
  private static nextUid = 0;
  readonly uid = ++AchievementMedalComponent.nextUid;

  @Input({ required: true }) frame!: BadgeFrameType;
  @Input({ required: true }) palette!: BadgePaletteKey;
  @Input({ required: true }) emblem!: BadgeEmblemKey;
  @Input() tier: BadgeTier = 'locked';
  @Input() size = 64;

  get metal(): TierMetalPalette {
    return TIER_METALS[this.tier] || TIER_METALS.locked;
  }

  get core(): JewelCorePalette {
    return CORE_PALETTES[this.palette] || CORE_PALETTES.solarAmber;
  }

  get framePaths(): { outer: string; inner: string } {
    return FRAME_PATHS[this.frame] || FRAME_PATHS.heaterShield;
  }
}
