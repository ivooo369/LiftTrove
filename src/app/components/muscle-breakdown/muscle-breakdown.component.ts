import { ChangeDetectionStrategy, Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DbExercise } from '../../models/database.types';
import {
  ExerciseMuscleBreakdownGroup,
  calculateExerciseMuscleBreakdown,
} from '../../services/program-generator/models/generator.types';

@Component({
  selector: 'app-muscle-breakdown',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (groups().length > 0) {
      <div class="breakdown-wrap">
        <div class="breakdown-header">
          <span class="breakdown-title">Muscle Engagement Split</span>
          <span
            class="breakdown-sub"
            title="Estimated directional split based on joint angles, line of pull, and movement biomechanics"
          >
            Est. % by biomechanics &amp; angle
          </span>
        </div>

        <div class="breakdown-list">
          @for (group of groups(); track group.muscle) {
            <div class="breakdown-group" [class.is-primary]="group.isPrimary">
              <div class="group-top">
                <div class="group-name-wrap">
                  <span class="group-name">{{ group.label }}</span>
                  <span class="group-role">{{ group.isPrimary ? 'Primary' : 'Secondary' }}</span>
                </div>
                <span class="group-pct">{{ group.percent }}%</span>
              </div>

              <div class="group-bar">
                <div class="group-fill" [style.width.%]="group.percent"></div>
              </div>

              @if (group.subparts.length > 0) {
                <div class="subpart-chips">
                  @for (sp of group.subparts; track sp.key) {
                    <span class="subpart-pill" [title]="sp.percent + '% of ' + group.label + ' stimulus'">
                      <span class="sp-name">{{ sp.label }}</span>
                      <span class="sp-pct">{{ sp.percent }}%</span>
                    </span>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .breakdown-wrap {
      margin-top: 1rem;
      padding-top: 0.875rem;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .breakdown-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.625rem;
    }

    .breakdown-title {
      font-size: 0.72rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08rem;
      color: #e5b13a;
    }

    .breakdown-sub {
      font-size: 0.66rem;
      color: rgba(255, 255, 255, 0.52);
    }

    .breakdown-list {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
    }

    .breakdown-group {
      padding: 0.55rem 0.6875rem;
      border-radius: 0.625rem;
      background: rgba(18, 18, 26, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.07);

      &.is-primary {
        border-color: rgba(229, 177, 58, 0.28);
        background: rgba(229, 177, 58, 0.06);

        .group-pct { color: #e5b13a; }
        .group-fill { background: linear-gradient(90deg, #f1c40f, #e5b13a); }
        .group-role {
          background: rgba(229, 177, 58, 0.16);
          color: #f8d477;
        }
      }
    }

    .group-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
    }

    .group-name-wrap {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      min-width: 0;
    }

    .group-name {
      font-size: 0.8125rem;
      font-weight: 700;
      color: #ffffff;
    }

    .group-role {
      font-size: 0.58rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03rem;
      padding: 0.08rem 0.35rem;
      border-radius: 0.25rem;
      background: rgba(255, 255, 255, 0.1);
      color: #b8bbd0;
    }

    .group-pct {
      font-size: 0.875rem;
      font-weight: 800;
      color: #74b9ff;
      font-variant-numeric: tabular-nums;
    }

    .group-bar {
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }

    .group-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #74b9ff, #00cec9);
      transition: width 0.25s ease;
    }

    .subpart-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.325rem;
      margin-top: 0.45rem;
    }

    .subpart-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.14rem 0.45rem;
      border-radius: 0.375rem;
      background: rgba(255, 255, 255, 0.045);
      border: 1px solid rgba(255, 255, 255, 0.09);
      font-size: 0.675rem;
      line-height: 1.3;

      .sp-name {
        color: rgba(255, 255, 255, 0.78);
        font-weight: 600;
      }

      .sp-pct {
        color: #00cec9;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
      }
    }
  `],
})
export class MuscleBreakdownComponent {
  private readonly exSig = signal<DbExercise | null | undefined>(null);

  @Input({ required: true }) set exercise(value: DbExercise | null | undefined) {
    this.exSig.set(value);
  }

  readonly groups = computed<ExerciseMuscleBreakdownGroup[]>(() =>
    calculateExerciseMuscleBreakdown(this.exSig())
  );
}
