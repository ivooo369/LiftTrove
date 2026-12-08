import { ChangeDetectionStrategy, Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { shieldCheckmarkOutline, timerOutline, layersOutline } from 'ionicons/icons';
import { DbExercise } from '../../models/database.types';

interface TrainingPrescription {
  goalLabel: string;
  sets: string;
  reps: string;
  rest: string;
}

interface ContextPill {
  label: string;
  isSafety: boolean;
}

const SAFETY_TAG_LABELS: Record<string, string> = {
  knee_safe: 'Knee Friendly',
  lower_back_safe: 'Lower-Back Friendly',
  shoulder_safe: 'Shoulder Friendly',
  no_axial_load: 'Spine Unloaded',
};

const CONTEXT_TAG_LABELS: Record<string, string> = {
  big_three: 'Big Three',
  push_day: 'Push Day',
  pull_day: 'Pull Day',
  leg_day: 'Leg Day',
  arm_day: 'Arm Day',
  back_day: 'Back Day',
  requires_bench: 'Requires Bench',
  shoulder_stability: 'Shoulder Stability',
  chest_focus: 'Chest Focus',
  back_focus: 'Back Focus',
  shoulder_focus: 'Shoulder Focus',
  glute_focus: 'Glute Focus',
  core_focus: 'Core Focus',
  calf_focus: 'Calf Focus',
  grip_focus: 'Grip Focus',
  full_body: 'Full Body',
  bodyweight: 'Bodyweight',
  calisthenics: 'Calisthenics',
  powerlifting: 'Powerlifting',
  ballistic: 'Explosive / Ballistic',
  conditioning: 'Conditioning',
  mobility: 'Mobility',
  rehab: 'Rehab / Prehab',
  core: 'Core',
  stretching: 'Flexibility',
  warm_up: 'Warm-Up',
  cardio: 'Cardio',
};

@Component({
  selector: 'app-exercise-insights',
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (prescriptions().length > 0 || contextPills().length > 0) {
      <div class="insights-wrap">
        @if (prescriptions().length > 0) {
          <div class="section">
            <h2>Training Guidelines</h2>
            <div class="rx-grid">
              @for (rx of prescriptions(); track rx.goalLabel) {
                <div class="rx-card">
                  <div class="rx-top">
                    <span class="rx-goal">{{ rx.goalLabel }}</span>
                    <span class="rx-rest">
                      <ion-icon name="timer-outline"></ion-icon>{{ rx.rest }}
                    </span>
                  </div>
                  <div class="rx-metrics">
                    <span class="rx-sets">{{ rx.sets }}</span>
                    <span class="rx-dot">·</span>
                    <span class="rx-reps">{{ rx.reps }}</span>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        @if (contextPills().length > 0) {
          <div class="section">
            <h2>Joint Safety &amp; Tags</h2>
            <div class="tags-wrap">
              @for (pill of contextPills(); track pill.label) {
                <span class="insight-pill" [class.is-safety]="pill.isSafety">
                  @if (pill.isSafety) {
                    <ion-icon name="shield-checkmark-outline"></ion-icon>
                  } @else {
                    <ion-icon name="layers-outline"></ion-icon>
                  }
                  {{ pill.label }}
                </span>
              }
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    .insights-wrap {
      display: flex;
      flex-direction: column;
      gap: 1.125rem;
      margin-top: 1.125rem;
    }

    .section {
      margin: 0;
    }

    .section h2 {
      margin: 0 0 0.625rem;
      font-size: 0.8125rem;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.125rem;
      color: var(--ion-color-tertiary, #e5b13a);
    }

    .rx-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11.5rem, 1fr));
      gap: 0.625rem;
    }

    .rx-card {
      padding: 0.65rem 0.8rem;
      border-radius: 0.625rem;
      background: rgba(18, 18, 26, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .rx-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .rx-goal {
      font-size: 0.72rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05rem;
      color: #e5b13a;
    }

    .rx-rest {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.7rem;
      color: rgba(255, 255, 255, 0.68);
      font-weight: 600;

      ion-icon {
        font-size: 0.8rem;
        color: #00cec9;
      }
    }

    .rx-metrics {
      display: flex;
      align-items: baseline;
      gap: 0.35rem;
      font-size: 0.84rem;
      font-weight: 700;
      color: #ffffff;
    }

    .rx-dot {
      color: rgba(255, 255, 255, 0.35);
    }

    .rx-reps {
      color: #00cec9;
    }

    .tags-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .insight-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.28rem 0.625rem;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 600;
      color: #cfe3ff;
      background: rgba(116, 185, 255, 0.1);
      border: 1px solid rgba(116, 185, 255, 0.24);

      ion-icon {
        font-size: 0.82rem;
        color: #74b9ff;
      }

      &.is-safety {
        color: #86efac;
        background: rgba(74, 222, 128, 0.1);
        border-color: rgba(74, 222, 128, 0.28);

        ion-icon {
          color: #4ade80;
        }
      }
    }
  `],
})
export class ExerciseInsightsComponent {
  private readonly exSig = signal<DbExercise | null | undefined>(null);

  constructor() {
    addIcons({ shieldCheckmarkOutline, timerOutline, layersOutline });
  }

  @Input({ required: true }) set exercise(value: DbExercise | null | undefined) {
    this.exSig.set(value);
  }

  readonly prescriptions = computed<TrainingPrescription[]>(() => {
    const ex = this.exSig();
    if (!ex) return [];

    if (ex.category === 'stretching') {
      return [
        { goalLabel: 'Mobility Hold', sets: '2-3 rounds', reps: '30-45s hold / side', rest: '15-30s rest' },
      ];
    }
    if (ex.category === 'warmup') {
      return [
        { goalLabel: 'Activation', sets: '1-2 sets', reps: '10-15 controlled reps', rest: '30s rest' },
      ];
    }
    if (ex.category === 'cardio') {
      return [
        { goalLabel: 'Steady / Intervals', sets: '1 session', reps: '15-30 min or 6-10 intervals', rest: '60s between intervals' },
      ];
    }

    const isCompound = ex.mechanic === 'compound';
    const mapGoal = (goal: string): TrainingPrescription | null => {
      switch (goal.toLowerCase()) {
        case 'hypertrophy':
          return {
            goalLabel: 'Hypertrophy',
            sets: '3-4 sets',
            reps: isCompound ? '8-12 reps' : '10-15 reps',
            rest: isCompound ? '90-120s rest' : '60-75s rest',
          };
        case 'strength':
          return {
            goalLabel: 'Strength',
            sets: '3-5 sets',
            reps: isCompound ? '3-6 reps' : '6-10 reps',
            rest: isCompound ? '2-3 min rest' : '90s rest',
          };
        case 'power':
          return {
            goalLabel: 'Power',
            sets: '3-5 sets',
            reps: '2-5 explosive reps',
            rest: '2-3 min rest',
          };
        case 'endurance':
          return {
            goalLabel: 'Endurance',
            sets: '2-3 sets',
            reps: '15-25 reps',
            rest: '30-45s rest',
          };
        case 'fat-loss':
          return {
            goalLabel: 'Metabolic / Fat Loss',
            sets: '3 sets',
            reps: '12-15 reps',
            rest: '45-60s rest',
          };
        case 'general-fitness':
          return {
            goalLabel: 'General Fitness',
            sets: '2-3 sets',
            reps: '8-12 reps',
            rest: '60-90s rest',
          };
        default:
          return null;
      }
    };

    const list = (ex.goals ?? [])
      .map(mapGoal)
      .filter((item): item is TrainingPrescription => item !== null)
      .slice(0, 3);

    if (list.length === 0) {
      return [
        {
          goalLabel: isCompound ? 'Compound Work' : 'Targeted Isolation',
          sets: '3 sets',
          reps: isCompound ? '8-12 reps' : '10-15 reps',
          rest: isCompound ? '90s rest' : '60s rest',
        },
      ];
    }
    return list;
  });

  readonly contextPills = computed<ContextPill[]>(() => {
    const ex = this.exSig();
    if (!ex || !ex.tags?.length) return [];

    const seen = new Set<string>();
    const safety: ContextPill[] = [];
    const context: ContextPill[] = [];

    for (const raw of ex.tags) {
      const slug = raw.toLowerCase().trim();
      if (seen.has(slug)) continue;
      seen.add(slug);

      if (SAFETY_TAG_LABELS[slug]) {
        safety.push({ label: SAFETY_TAG_LABELS[slug], isSafety: true });
      } else {
        const label =
          CONTEXT_TAG_LABELS[slug] ??
          slug.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        context.push({ label, isSafety: false });
      }
    }

    return [...safety, ...context];
  });
}
