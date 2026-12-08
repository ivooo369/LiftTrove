import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { SharedModule } from '../../shared.module';

interface HomeFeatureCard {
  icon: string;
  accent: 'gold' | 'cyan' | 'purple' | 'emerald';
  badge: string;
  title: string;
  description: string;
  highlights: string[];
  route: string;
  ctaLabel: string;
}

interface HomeBuilderMode {
  icon: string;
  tag: string;
  title: string;
  description: string;
  route: string;
}

interface HomeStep {
  number: string;
  title: string;
  description: string;
}

@Component({
  selector: 'app-home',
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  readonly authService = inject(AuthService);

  readonly stats = [
    { value: '700+', label: 'RepDB Exercises' },
    { value: '6', label: 'Proven Training Splits' },
    { value: '70-125%', label: 'Volume Spectrum Guardrails' },
    { value: '3', label: 'Program Builders' },
  ];

  readonly features: HomeFeatureCard[] = [
    {
      icon: 'sparkles-outline',
      accent: 'gold',
      badge: 'PROGRAM ARCHITECT',
      title: 'AI & Smart Routine Generation',
      description:
        'Generate full multi-day splits tailored to your exact gym equipment, session duration, joint sensitivities, and weekly muscle volume targets.',
      highlights: [
        'Day-aware dynamic warm-ups built from upcoming lifts',
        'Automatic 70-125% weekly set balancing per muscle',
        'Optional supersets, RPE targets, tempo & AMRAP sets',
      ],
      route: '/programs/new',
      ctaLabel: 'Open Program Studio',
    },
    {
      icon: 'barbell-outline',
      accent: 'cyan',
      badge: 'EXERCISE LIBRARY',
      title: '700+ Visual RepDB Movements',
      description:
        'Explore a deep catalog of strength, mobility, olympic, and conditioning drills with start/peak form illustrations and muscle breakdowns.',
      highlights: [
        'Primary & secondary muscle group heatmaps',
        'Filter by equipment, mechanic, difficulty & goal',
        '1-tap biomechanical swaps inside any routine',
      ],
      route: '/tabs/exercises',
      ctaLabel: 'Browse Exercises',
    },
    {
      icon: 'stats-chart-outline',
      accent: 'purple',
      badge: 'WORKOUT LOGBOOK',
      title: 'Live Session Tracking & PRs',
      description:
        'Run any workout day live with rest timers, warm-up/drop/failure set tags, built-in plate calculator, and automatic e1RM progression.',
      highlights: [
        'Instant personal record detection & history trends',
        'Estimated 1RM tracking across major lifts',
        'Clean session summaries & exportable history',
      ],
      route: '/tabs/history',
      ctaLabel: 'Open Logbook',
    },
    {
      icon: 'compass-outline',
      accent: 'emerald',
      badge: 'COMMUNITY DISCOVERY',
      title: 'Discover & Clone Proven Splits',
      description:
        'Browse community-shared Push/Pull/Legs, Upper/Lower, PHUL, Arnold, and Full Body routines, inspect their volume spectrum, and make them yours.',
      highlights: [
        'Full muscle heatmap & session time previews',
        'Clone any routine directly to your library',
        'Share your own programs with lifter profiles',
      ],
      route: '/tabs/discovery',
      ctaLabel: 'Browse Discover',
    },
  ];

  readonly builderModes: HomeBuilderMode[] = [
    {
      icon: 'flash-outline',
      tag: 'AI COACH',
      title: 'Prompt-to-Program',
      description:
        'Type what you want in plain English - like "4-day dumbbell upper/lower, 45 min" - and get a complete program with smart warm-ups.',
      route: '/programs/generator',
    },
    {
      icon: 'options-outline',
      tag: 'SMART WIZARD',
      title: 'Auto Split Engine',
      description:
        'Fine-tune split type, focus muscles, 1RMs, injury exclusions, volume targets, and optional warm-up sequences.',
      route: '/programs/generator',
    },
    {
      icon: 'construct-outline',
      tag: 'FULL CONTROL',
      title: 'Manual Builder & Importer',
      description:
        'Assemble every day, set, rep, rest, and warm-up manually - or import an existing routine from text or a workout screenshot.',
      route: '/programs/manually',
    },
  ];

  readonly steps: HomeStep[] = [
    {
      number: '01',
      title: 'Dial In Your Equipment',
      description:
        'Save what gear you actually have - from home dumbbells to a full commercial gym - and bodyweight drills are always ready by default.',
    },
    {
      number: '02',
      title: 'Build or Generate Your Plan',
      description:
        'Use the AI Prompt Coach, Smart Generator, or Manual Builder with automatic day-specific warm-ups and volume guardrails.',
    },
    {
      number: '03',
      title: 'Log Sets & Chase PRs',
      description:
        'Track every set live, monitor weekly muscle stimulus, and watch your estimated 1RMs climb week after week.',
    },
  ];

  readonly isLoggedIn = computed(() => !!this.authService.currentUserId());
}
