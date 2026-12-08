import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import {
  MesocycleBlock,
  PeriodizationModel,
  PhaseType,
  ProgressionModel,
  ProgressionWeek,
  scaleRepsForProgressionWeek,
  scaleSetsForProgressionWeek,
} from '../../services/program-generator/models/generator.types';
import { buildWeeklySlots, cleanDayName, WEEK_DAYS_ORDER } from '../../shared/schedule-planner.utils';

export interface MultiWeekExerciseInput {
  id?: string;
  name: string;
  sets: number;
  reps?: string | null;
  is_warmup?: boolean;
}

export interface MultiWeekDayInput {
  day_name: string;
  exercises: MultiWeekExerciseInput[];
}

export type MultiWeekViewMode = 'focus' | 'calendar' | 'matrix';

@Component({
  selector: 'app-multi-week-calendar',
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (progressionPlan.length > 1) {
      <section class="mw-shell" [class.mw-shell--compact]="compact">
        <!-- Header & Mode Switcher -->
        <div class="mw-top-bar">
          <div class="mw-identity">
            <span class="mw-duration-pill">
              <ion-icon name="layers-outline"></ion-icon>
              <span>{{ progressionPlan.length }}-Week Program</span>
            </span>
            @if (progressionModelLabel; as modelLabel) {
              <span class="mw-model-pill">{{ modelLabel }}</span>
            }
            @if (currentActiveWeek; as currentWk) {
              <span class="mw-now-pill">
                <ion-icon name="navigate-outline"></ion-icon>
                <span>Current: Week {{ currentWk }}</span>
              </span>
            }
          </div>

          <div class="mw-mode-tabs" role="tablist" aria-label="Multi-week view mode">
            <button
              type="button"
              role="tab"
              class="mw-mode-btn"
              [class.active]="viewMode === 'focus'"
              [attr.aria-selected]="viewMode === 'focus'"
              (click)="viewMode = 'focus'"
            >
              <ion-icon name="pulse-outline"></ion-icon>
              <span>Week Focus</span>
            </button>
            <button
              type="button"
              role="tab"
              class="mw-mode-btn"
              [class.active]="viewMode === 'calendar'"
              [attr.aria-selected]="viewMode === 'calendar'"
              (click)="viewMode = 'calendar'"
            >
              <ion-icon name="calendar-outline"></ion-icon>
              <span>Full Calendar</span>
            </button>
            <button
              type="button"
              role="tab"
              class="mw-mode-btn"
              [class.active]="viewMode === 'matrix'"
              [attr.aria-selected]="viewMode === 'matrix'"
              (click)="viewMode = 'matrix'"
            >
              <ion-icon name="grid-outline"></ion-icon>
              <span>All Weeks Diff</span>
            </button>
          </div>
        </div>

        <!-- Phase Arc Bar Chart (Interactive Week Selector) -->
        <div class="mw-arc-wrap">
          <div class="mw-arc-legend">
            <span class="mw-arc-title">Mesocycle Volume & Intensity Arc (click any week)</span>
            <div class="mw-phase-legend">
              <span class="leg-dot leg-prep"><i></i>Prep</span>
              <span class="leg-dot leg-build"><i></i>Build</span>
              <span class="leg-dot leg-peak"><i></i>Peak</span>
              <span class="leg-dot leg-deload"><i></i>Deload</span>
            </div>
          </div>

          <div class="mw-arc-bars" [style.--week-count]="progressionPlan.length">
            @for (wk of progressionPlan; track wk.week) {
              <button
                type="button"
                class="mw-bar-col"
                [class.selected]="wk.week === selectedWeek"
                [class.is-deload]="wk.phase === 'deload'"
                [class.is-done]="isWeekCompleted(wk.week)"
                [class.is-current]="currentActiveWeek === wk.week"
                [style.--phase-color]="phaseColor(wk.phase)"
                (click)="selectWeek(wk.week)"
                [title]="'Week ' + wk.week + ' • ' + phaseLabel(wk.phase) + ' • ' + volumePct(wk) + '% sets'"
              >
                <span class="bar-top-val">{{ volumePct(wk) }}%</span>
                <div class="bar-track">
                  <div class="bar-fill" [style.height.%]="barHeightPct(wk)"></div>
                </div>
                <span class="bar-week-lbl">
                  W{{ wk.week }}
                  @if (isWeekCompleted(wk.week)) {
                    <ion-icon name="checkmark-circle" class="bar-done-icon"></ion-icon>
                  }
                </span>
                <span class="bar-rpe-lbl">@if (wk.target_rpe) { RPE {{ wk.target_rpe }} } @else { {{ phaseLabel(wk.phase) }} }</span>
              </button>
            }
          </div>
        </div>

        <!-- Active Week Delta Summary Banner -->
        @if (activeWeek; as wk) {
          <div class="mw-active-banner" [style.--phase-color]="phaseColor(wk.phase)">
            <div class="mw-active-left">
              <div class="mw-active-title-row">
                <span class="mw-phase-badge" [style.background]="phaseColor(wk.phase)">
                  {{ phaseLabel(wk.phase) }}
                </span>
                <h3>Week {{ wk.week }} of {{ progressionPlan.length }}</h3>
                @if (hasMultipleBlocks) {
                  <span class="mw-block-chip">Block {{ wk.block }}</span>
                }
              </div>
              <p class="mw-delta-summary">{{ weekDeltaSummary(wk) }}</p>
              @if (wk.notes) {
                <p class="mw-active-notes">{{ wk.notes }}</p>
              }
            </div>

            <div class="mw-active-right">
              <div class="mw-stat-chip">
                <span class="stat-k">Sets</span>
                <span class="stat-v">{{ volumePct(wk) }}%</span>
              </div>
              @if (wk.target_rpe) {
                <div class="mw-stat-chip stat-rpe">
                  <span class="stat-k">RPE</span>
                  <span class="stat-v">{{ wk.target_rpe }}</span>
                </div>
              }
              @if (wk.load_change_pct !== undefined && wk.load_change_pct !== 0) {
                <div class="mw-stat-chip" [class.stat-deload]="wk.load_change_pct < 0">
                  <span class="stat-k">Load</span>
                  <span class="stat-v">{{ wk.load_change_pct > 0 ? '+' : '' }}{{ wk.load_change_pct }}%</span>
                </div>
              }
              <div class="mw-stepper">
                <button
                  type="button"
                  class="step-btn"
                  [disabled]="wk.week <= 1"
                  (click)="selectWeek(wk.week - 1)"
                  aria-label="Previous week"
                >
                  <ion-icon name="chevron-back-outline"></ion-icon>
                </button>
                <button
                  type="button"
                  class="step-btn"
                  [disabled]="wk.week >= progressionPlan.length"
                  (click)="selectWeek(wk.week + 1)"
                  aria-label="Next week"
                >
                  <ion-icon name="chevron-forward-outline"></ion-icon>
                </button>
              </div>
            </div>
          </div>
        }

        <!-- FULL CALENDAR VIEW (W1..WN x Mon..Sun) -->
        @if (viewMode === 'calendar') {
          <div class="mw-calendar-wrap">
            <div class="mw-calendar-head">
              <div class="cal-week-col-hdr">Week / Phase</div>
              @for (wd of weekDays; track wd.short) {
                <div class="cal-day-hdr">{{ wd.short }}</div>
              }
            </div>

            @for (wk of progressionPlan; track wk.week) {
              @let slots = getCalendarSlotsForWeek(wk);
              <div
                class="mw-calendar-row"
                [class.is-selected]="wk.week === selectedWeek"
                [class.is-deload]="wk.phase === 'deload'"
                [class.is-done]="isWeekCompleted(wk.week)"
                [style.--phase-color]="phaseColor(wk.phase)"
              >
                <button type="button" class="cal-week-cell" (click)="selectWeek(wk.week)">
                  <div class="cal-wk-top">
                    <span class="cal-wk-num">W{{ wk.week }}</span>
                    <span class="cal-wk-phase" [style.color]="phaseColor(wk.phase)">{{ phaseLabel(wk.phase) }}</span>
                  </div>
                  <span class="cal-wk-meta">
                    {{ volumePct(wk) }}% sets
                    @if (wk.target_rpe) { • RPE {{ wk.target_rpe }} }
                  </span>
                </button>

                @for (slot of slots; track slot.dayFull) {
                  @if (slot.isWorkout && slot.day) {
                    <button
                      type="button"
                      class="cal-slot cal-slot--workout"
                      [class.cal-slot--done]="isDayCompleted(wk.week, slot.workoutDayIndex!)"
                      (click)="onCalendarDayClick(wk.week, slot.workoutDayIndex!)"
                      [title]="'W' + wk.week + ' ' + slot.dayFull + ': ' + slot.workoutDayName"
                    >
                      <div class="cal-slot-top">
                        <span class="cal-day-tag">D{{ slot.workoutDayIndex! + 1 }}</span>
                        @if (isDayCompleted(wk.week, slot.workoutDayIndex!)) {
                          <ion-icon name="checkmark-circle" class="cal-done-tick"></ion-icon>
                        }
                      </div>
                      <span class="cal-day-title">{{ slot.workoutDayName }}</span>
                      <span class="cal-day-sets">{{ getScaledDayTotalSets(slot.day, wk) }} sets</span>
                    </button>
                  } @else {
                    <div class="cal-slot cal-slot--rest" (click)="selectWeek(wk.week)">
                      <span>Rest</span>
                    </div>
                  }
                }
              </div>
            }
          </div>
        }

        <!-- ALL WEEKS MATRIX VIEW (Exercise x Week comparison) -->
        @if (viewMode === 'matrix') {
          <div class="mw-matrix-wrap">
            @for (day of baseDays; track $index; let dayIdx = $index) {
              <div class="mw-matrix-day">
                <div class="mw-matrix-day-hdr">
                  <span class="day-badge">Day {{ dayIdx + 1 }}</span>
                  <h4>{{ cleanTitle(day.day_name) || ('Day ' + (dayIdx + 1)) }}</h4>
                </div>

                <div class="mw-matrix-scroll">
                  <table class="mw-matrix-table" [style.--week-count]="progressionPlan.length">
                    <thead>
                      <tr>
                        <th class="sticky-ex-col">Exercise (Week 1 Base)</th>
                        @for (wk of progressionPlan; track wk.week) {
                          <th
                            class="wk-col-hdr"
                            [class.active]="wk.week === selectedWeek"
                            [class.deload]="wk.phase === 'deload'"
                            [style.--phase-color]="phaseColor(wk.phase)"
                            (click)="selectWeek(wk.week)"
                          >
                            <span class="th-wk">W{{ wk.week }}</span>
                            <span class="th-phase">{{ phaseLabel(wk.phase) }}</span>
                          </th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (ex of getWorkingExercises(day); track $index; let exIdx = $index) {
                        <tr>
                          <td class="sticky-ex-col ex-title-cell">
                            <span class="ex-name-text" [title]="ex.name">{{ ex.name }}</span>
                            <span class="ex-base-sub">{{ ex.sets }}×{{ ex.reps || '8-12' }} base</span>
                          </td>
                          @for (wk of progressionPlan; track wk.week) {
                            @let cell = getMatrixCell(dayIdx, exIdx, ex, wk);
                            <td
                              class="wk-val-cell"
                              [class.active]="wk.week === selectedWeek"
                              [class.is-up]="cell.diff > 0"
                              [class.is-deload]="wk.phase === 'deload'"
                              [class.is-swapped]="cell.swapped"
                              (click)="selectWeek(wk.week)"
                            >
                              <span class="cell-sets">{{ cell.sets }}×{{ cell.reps }}</span>
                              @if (cell.swapped) {
                                <span class="cell-tag cell-tag--swap" [title]="cell.exerciseName">
                                  {{ cell.shortSwapName }}
                                </span>
                              } @else if (wk.target_rpe) {
                                <span class="cell-tag">RPE {{ wk.target_rpe }}</span>
                              }
                            </td>
                          }
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .mw-shell {
      margin: 0 0 1.25rem;
      padding: 1rem 1.125rem;
      border-radius: 1rem;
      background: linear-gradient(155deg, rgba(22, 24, 38, 0.94), rgba(30, 32, 48, 0.88));
      border: 1px solid rgba(229, 177, 58, 0.3);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.32);
    }

    .mw-shell--compact {
      margin-bottom: 1.25rem;
    }

    .mw-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-bottom: 0.9rem;
    }

    .mw-identity {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .mw-duration-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.28rem 0.65rem;
      border-radius: 999px;
      background: linear-gradient(135deg, rgba(229, 177, 58, 0.22), rgba(0, 206, 201, 0.14));
      border: 1px solid rgba(229, 177, 58, 0.45);
      color: #f8d477;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }

    .mw-model-pill {
      padding: 0.25rem 0.6rem;
      border-radius: 999px;
      background: rgba(116, 185, 255, 0.14);
      border: 1px solid rgba(116, 185, 255, 0.3);
      color: #8fd0ff;
      font-size: 0.7rem;
      font-weight: 700;
    }

    .mw-now-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.25rem 0.6rem;
      border-radius: 999px;
      background: rgba(0, 206, 201, 0.14);
      border: 1px solid rgba(0, 206, 201, 0.35);
      color: #5ef2ec;
      font-size: 0.7rem;
      font-weight: 700;
    }

    .mw-mode-tabs {
      display: inline-flex;
      padding: 0.2rem;
      border-radius: 0.65rem;
      background: rgba(12, 13, 22, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.1);
      gap: 0.2rem;
    }

    .mw-mode-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.38rem 0.7rem;
      border: none;
      border-radius: 0.5rem;
      background: transparent;
      color: rgba(255, 255, 255, 0.68);
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;

      ion-icon {
        font-size: 0.9rem;
      }

      &:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.06);
      }

      &.active {
        background: linear-gradient(135deg, #e5b13a, #c9972a);
        color: #12121c;
        box-shadow: 0 2px 10px rgba(229, 177, 58, 0.35);
      }
    }

    /* Phase Arc */
    .mw-arc-wrap {
      padding: 0.75rem 0.85rem;
      border-radius: 0.85rem;
      background: rgba(12, 13, 22, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.08);
      margin-bottom: 0.85rem;
    }

    .mw-arc-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.65rem;
    }

    .mw-arc-title {
      font-size: 0.72rem;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.65);
      text-transform: uppercase;
      letter-spacing: 0.45px;
    }

    .mw-phase-legend {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }

    .leg-dot {
      display: inline-flex;
      align-items: center;
      gap: 0.28rem;
      font-size: 0.68rem;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.72);

      i {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        display: inline-block;
      }

      &.leg-prep i { background: #74b9ff; }
      &.leg-build i { background: #00cec9; }
      &.leg-peak i { background: #fd79a8; }
      &.leg-deload i { background: #a29bfe; }
    }

    .mw-arc-bars {
      display: grid;
      grid-template-columns: repeat(var(--week-count, 8), minmax(2.5rem, 1fr));
      gap: 0.38rem;
      overflow-x: auto;
      padding-bottom: 0.15rem;
    }

    .mw-bar-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
      padding: 0.4rem 0.25rem;
      border-radius: 0.65rem;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.03);
      cursor: pointer;
      transition: all 0.16s ease;

      &:hover {
        border-color: rgba(229, 177, 58, 0.45);
        background: rgba(255, 255, 255, 0.06);
      }

      &.is-deload {
        border-style: dashed;
        border-color: rgba(162, 155, 254, 0.38);
      }

      &.is-current:not(.selected) {
        border-color: rgba(0, 206, 201, 0.55);
      }

      &.selected {
        border-color: #e5b13a;
        background: rgba(229, 177, 58, 0.14);
        box-shadow: 0 0 0 1px rgba(229, 177, 58, 0.35);
      }
    }

    .bar-top-val {
      font-size: 0.64rem;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.72);
    }

    .bar-track {
      width: 100%;
      max-width: 1.35rem;
      height: 2.8rem;
      border-radius: 0.35rem;
      background: rgba(255, 255, 255, 0.06);
      display: flex;
      align-items: flex-end;
      overflow: hidden;
      padding: 0.1rem;
    }

    .bar-fill {
      width: 100%;
      border-radius: 0.25rem;
      background: var(--phase-color, #00cec9);
      min-height: 20%;
      transition: height 0.25s ease;
    }

    .bar-week-lbl {
      display: inline-flex;
      align-items: center;
      gap: 0.15rem;
      font-size: 0.74rem;
      font-weight: 800;
      color: #ffffff;
    }

    .bar-done-icon {
      color: #2dd55b;
      font-size: 0.78rem;
    }

    .bar-rpe-lbl {
      font-size: 0.6rem;
      font-weight: 600;
      color: var(--phase-color, rgba(255, 255, 255, 0.6));
      white-space: nowrap;
    }

    /* Active Week Summary Banner */
    .mw-active-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.85rem;
      padding: 0.8rem 0.95rem;
      border-radius: 0.8rem;
      background: rgba(255, 255, 255, 0.04);
      border-left: 4px solid var(--phase-color, #e5b13a);
    }

    .mw-active-left {
      flex: 1 1 18rem;
      min-width: 0;
    }

    .mw-active-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
      margin-bottom: 0.25rem;

      h3 {
        margin: 0;
        font-size: 0.98rem;
        font-weight: 800;
        color: #ffffff;
      }
    }

    .mw-phase-badge {
      padding: 0.14rem 0.5rem;
      border-radius: 999px;
      font-size: 0.64rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #10111a;
    }

    .mw-block-chip {
      padding: 0.14rem 0.5rem;
      border-radius: 999px;
      font-size: 0.66rem;
      font-weight: 700;
      color: #e5b13a;
      background: rgba(229, 177, 58, 0.14);
      border: 1px solid rgba(229, 177, 58, 0.3);
    }

    .mw-delta-summary {
      margin: 0;
      font-size: 0.78rem;
      font-weight: 600;
      color: #8fece7;
    }

    .mw-active-notes {
      margin: 0.25rem 0 0;
      font-size: 0.74rem;
      color: rgba(255, 255, 255, 0.68);
      line-height: 1.4;
    }

    .mw-active-right {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .mw-stat-chip {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 3.1rem;
      padding: 0.3rem 0.55rem;
      border-radius: 0.55rem;
      background: rgba(12, 13, 22, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.08);

      .stat-k {
        font-size: 0.58rem;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.5);
        font-weight: 700;
      }

      .stat-v {
        font-size: 0.8rem;
        font-weight: 800;
        color: #e5b13a;
      }

      &.stat-rpe .stat-v {
        color: #00cec9;
      }

      &.stat-deload .stat-v {
        color: #a29bfe;
      }
    }

    .mw-stepper {
      display: inline-flex;
      gap: 0.25rem;
    }

    .step-btn {
      width: 2rem;
      height: 2rem;
      border-radius: 0.5rem;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.05);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      &:hover:not(:disabled) {
        border-color: #e5b13a;
        color: #e5b13a;
      }

      &:disabled {
        opacity: 0.35;
        cursor: not-allowed;
      }
    }

    /* Full Multi-Week Calendar Grid */
    .mw-calendar-wrap {
      margin-top: 0.9rem;
      overflow-x: auto;
      border-radius: 0.85rem;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(12, 13, 22, 0.75);
      padding: 0.55rem;
    }

    .mw-calendar-head,
    .mw-calendar-row {
      display: grid;
      grid-template-columns: 7.2rem repeat(7, minmax(5.2rem, 1fr));
      gap: 0.35rem;
      min-width: 44rem;
    }

    .mw-calendar-head {
      padding-bottom: 0.45rem;
      margin-bottom: 0.35rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .cal-week-col-hdr,
    .cal-day-hdr {
      font-size: 0.68rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.45px;
      color: rgba(255, 255, 255, 0.55);
      text-align: center;
    }

    .cal-week-col-hdr {
      text-align: left;
      padding-left: 0.35rem;
    }

    .mw-calendar-row {
      padding: 0.32rem;
      border-radius: 0.65rem;
      margin-bottom: 0.3rem;
      border: 1px solid transparent;
      background: rgba(255, 255, 255, 0.02);

      &.is-deload {
        background: rgba(162, 155, 254, 0.07);
        border: 1px dashed rgba(162, 155, 254, 0.32);
      }

      &.is-selected {
        background: rgba(229, 177, 58, 0.09);
        border: 1px solid rgba(229, 177, 58, 0.5);
      }
    }

    .cal-week-cell {
      text-align: left;
      padding: 0.35rem 0.45rem;
      border-radius: 0.5rem;
      border: none;
      border-left: 3px solid var(--phase-color, #e5b13a);
      background: rgba(255, 255, 255, 0.04);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.15rem;

      .cal-wk-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.25rem;
      }

      .cal-wk-num {
        font-size: 0.78rem;
        font-weight: 800;
        color: #ffffff;
      }

      .cal-wk-phase {
        font-size: 0.62rem;
        font-weight: 800;
        text-transform: uppercase;
      }

      .cal-wk-meta {
        font-size: 0.62rem;
        color: rgba(255, 255, 255, 0.6);
      }
    }

    .cal-slot {
      border-radius: 0.5rem;
      padding: 0.35rem 0.4rem;
      min-height: 3.5rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: left;
    }

    .cal-slot--workout {
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(34, 37, 56, 0.9);
      cursor: pointer;
      transition: border-color 0.15s ease, transform 0.15s ease;

      &:hover {
        border-color: #e5b13a;
        transform: translateY(-1px);
      }

      &.cal-slot--done {
        border-color: rgba(45, 213, 91, 0.45);
        background: rgba(45, 213, 91, 0.08);
      }

      .cal-slot-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .cal-day-tag {
        font-size: 0.6rem;
        font-weight: 800;
        color: #e5b13a;
        text-transform: uppercase;
      }

      .cal-done-tick {
        font-size: 0.8rem;
        color: #2dd55b;
      }

      .cal-day-title {
        font-size: 0.67rem;
        font-weight: 700;
        color: #f0f0f8;
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .cal-day-sets {
        font-size: 0.61rem;
        color: #7ee8e3;
        font-weight: 600;
      }
    }

    .cal-slot--rest {
      align-items: center;
      justify-content: center;
      border: 1px dashed rgba(255, 255, 255, 0.07);
      color: rgba(255, 255, 255, 0.28);
      font-size: 0.64rem;
      font-weight: 600;
    }

    /* Progression Matrix View */
    .mw-matrix-wrap {
      margin-top: 0.9rem;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .mw-matrix-day {
      border-radius: 0.8rem;
      background: rgba(12, 13, 22, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }

    .mw-matrix-day-hdr {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.6rem 0.85rem;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);

      .day-badge {
        padding: 0.14rem 0.5rem;
        border-radius: 0.35rem;
        background: rgba(229, 177, 58, 0.2);
        color: #e5b13a;
        font-size: 0.68rem;
        font-weight: 800;
      }

      h4 {
        margin: 0;
        font-size: 0.86rem;
        font-weight: 700;
        color: #ffffff;
      }
    }

    .mw-matrix-scroll {
      overflow-x: auto;
    }

    .mw-matrix-table {
      --ex-col-w: 13.5rem;
      width: 100%;
      min-width: calc(var(--ex-col-w) + var(--week-count, 8) * 5rem);
      table-layout: fixed;
      border-collapse: collapse;

      @media (max-width: 640px) {
        --ex-col-w: 10.5rem;
      }

      th,
      td {
        padding: 0.45rem 0.45rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        text-align: center;
        font-size: 0.72rem;
      }

      .sticky-ex-col {
        position: sticky;
        left: 0;
        z-index: 1;
        text-align: left;
        width: var(--ex-col-w);
        min-width: var(--ex-col-w);
        max-width: var(--ex-col-w);
        background: #141522;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }

      .wk-col-hdr {
        cursor: pointer;
        border-top: 2px solid var(--phase-color, #e5b13a);
        min-width: 5rem;

        &.active {
          background: rgba(229, 177, 58, 0.14);
        }

        &.deload {
          background: rgba(162, 155, 254, 0.08);
        }

        .th-wk {
          display: block;
          font-weight: 800;
          color: #ffffff;
        }

        .th-phase {
          display: block;
          font-size: 0.58rem;
          color: var(--phase-color, #a0a0b5);
          text-transform: uppercase;
        }
      }

      .ex-title-cell {
        .ex-name-text {
          display: block;
          font-weight: 700;
          color: #f0f0f8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .ex-base-sub {
          font-size: 0.62rem;
          color: rgba(255, 255, 255, 0.48);
        }
      }

      .wk-val-cell {
        cursor: pointer;

        &.active {
          background: rgba(229, 177, 58, 0.1);
        }

        &.is-up .cell-sets {
          color: #5ef2ec;
        }

        &.is-deload .cell-sets {
          color: #b4adff;
        }

        &.is-swapped {
          background: rgba(229, 177, 58, 0.08);
        }

        .cell-sets {
          display: block;
          font-weight: 800;
          color: #ffffff;
        }

        .cell-tag {
          display: inline-block;
          font-size: 0.58rem;
          color: rgba(255, 255, 255, 0.58);
        }

        .cell-tag--swap {
          color: #f8d477;
          font-weight: 700;
          max-width: 5.5rem;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      }
    }
  `],
})
export class MultiWeekCalendarComponent {
  readonly weekDays = WEEK_DAYS_ORDER;

  @Input() progressionPlan: ProgressionWeek[] = [];
  @Input() mesocycleBlocks?: MesocycleBlock[];
  @Input() periodizationModel?: PeriodizationModel;
  @Input() progressionModel?: ProgressionModel;
  @Input() baseDays: MultiWeekDayInput[] = [];
  @Input() selectedDaysPref?: string[];
  @Input() selectedWeek = 1;
  @Input() completedWorkoutsCount = 0;
  @Input() compact = false;

  @Output() weekSelected = new EventEmitter<number>();
  @Output() daySelected = new EventEmitter<{ week: number; dayIndex: number }>();

  viewMode: MultiWeekViewMode = 'focus';

  get activeWeek(): ProgressionWeek | undefined {
    return this.progressionPlan.find((w) => w.week === this.selectedWeek) ?? this.progressionPlan[0];
  }

  get hasMultipleBlocks(): boolean {
    const blocks = new Set(this.progressionPlan.map((w) => w.block));
    return blocks.size > 1;
  }

  get currentActiveWeek(): number | null {
    if (this.completedWorkoutsCount <= 0 || this.baseDays.length === 0) return null;
    const daysPerWeek = Math.max(1, this.baseDays.length);
    return Math.min(this.progressionPlan.length, Math.floor(this.completedWorkoutsCount / daysPerWeek) + 1);
  }

  get progressionModelLabel(): string | null {
    if (!this.progressionModel) return null;
    const map: Record<ProgressionModel, string> = {
      double_progression: 'Double Progression',
      linear_load: 'Linear Load',
      rpe_ramp: 'RPE Ramp',
    };
    return map[this.progressionModel] ?? null;
  }

  selectWeek(week: number): void {
    const clamped = Math.max(1, Math.min(this.progressionPlan.length, week));
    this.weekSelected.emit(clamped);
  }

  onCalendarDayClick(week: number, dayIndex: number): void {
    this.selectWeek(week);
    this.daySelected.emit({ week, dayIndex });
  }

  phaseColor(phase: PhaseType): string {
    const colors: Record<PhaseType, string> = {
      prep: '#74b9ff',
      build: '#00cec9',
      peak: '#fd79a8',
      deload: '#a29bfe',
    };
    return colors[phase] ?? '#74b9ff';
  }

  phaseLabel(phase: PhaseType): string {
    const labels: Record<PhaseType, string> = {
      prep: 'Prep',
      build: 'Build',
      peak: 'Peak',
      deload: 'Deload',
    };
    return labels[phase] ?? phase;
  }

  volumePct(wk: ProgressionWeek): number {
    const fallback: Record<PhaseType, number> = { prep: 85, build: 100, peak: 115, deload: 60 };
    return Math.round((wk.volume_multiplier ?? fallback[wk.phase] / 100) * 100);
  }

  barHeightPct(wk: ProgressionWeek): number {
    const pct = this.volumePct(wk);
    return Math.max(22, Math.min(100, Math.round((pct / 120) * 100)));
  }

  isWeekCompleted(weekNum: number): boolean {
    if (this.completedWorkoutsCount <= 0 || this.baseDays.length === 0) return false;
    return this.completedWorkoutsCount >= weekNum * this.baseDays.length;
  }

  isDayCompleted(weekNum: number, dayIndex: number): boolean {
    if (this.completedWorkoutsCount <= 0 || this.baseDays.length === 0) return false;
    const ordinal = (weekNum - 1) * this.baseDays.length + dayIndex + 1;
    return this.completedWorkoutsCount >= ordinal;
  }

  weekDeltaSummary(wk: ProgressionWeek): string {
    const w1 = this.progressionPlan[0];
    if (wk.week === 1) {
      return 'Baseline Week 1 - establishes starting working sets, reps, and RPE.';
    }
    if (wk.phase === 'deload') {
      return `Recovery Deload: -${Math.max(10, 100 - this.volumePct(wk))}% working volume & ~20% lighter loads to clear fatigue.`;
    }
    const basePct = w1 ? this.volumePct(w1) : 100;
    const diffPct = this.volumePct(wk) - basePct;
    const volPart =
      diffPct > 0
        ? `+${diffPct}% volume vs Week 1`
        : diffPct < 0
          ? `${diffPct}% volume vs Week 1`
          : 'Same working sets as Week 1';
    const loadPart =
      wk.load_change_pct && wk.load_change_pct !== 0
        ? ` • ${wk.load_change_pct > 0 ? '+' : ''}${wk.load_change_pct}% target load`
        : '';
    const blockSwap = this.hasBlockSwapInWeek(wk) ? ` • Block ${wk.block} exercise variations` : '';
    return `${volPart}${loadPart}${blockSwap}`;
  }

  cleanTitle(name: string): string {
    return cleanDayName(name);
  }

  getDaysForWeek(wk: ProgressionWeek): MultiWeekDayInput[] {
    const block = this.mesocycleBlocks?.find((b) => wk.week >= b.week_start && wk.week <= b.week_end);
    if (!block?.days?.length) return this.baseDays;
    return block.days.map((d) => ({
      day_name: d.day_name,
      exercises: d.exercises.map((ex) => ({
        id: ex.exercise.id,
        name: ex.exercise.name_en,
        sets: ex.sets,
        reps: ex.reps,
        is_warmup: ex.is_warmup,
      })),
    }));
  }

  getCalendarSlotsForWeek(wk: ProgressionWeek) {
    const days = this.getDaysForWeek(wk);
    return buildWeeklySlots(days, (d) => d.day_name, this.selectedDaysPref);
  }

  getScaledDayTotalSets(day: MultiWeekDayInput, wk: ProgressionWeek): number {
    return day.exercises.reduce(
      (sum, ex) => sum + scaleSetsForProgressionWeek(ex.sets, wk, ex.is_warmup),
      0
    );
  }

  getWorkingExercises(day: MultiWeekDayInput): MultiWeekExerciseInput[] {
    return (day.exercises ?? []).filter((ex) => !ex.is_warmup);
  }

  getMatrixCell(
    dayIdx: number,
    workingExIdx: number,
    baseEx: MultiWeekExerciseInput,
    wk: ProgressionWeek
  ): {
    sets: number;
    reps: string;
    diff: number;
    swapped: boolean;
    exerciseName: string;
    shortSwapName: string;
  } {
    const weekDays = this.getDaysForWeek(wk);
    const weekWorking = this.getWorkingExercises(weekDays[dayIdx] ?? { day_name: '', exercises: [] });
    const target = weekWorking[workingExIdx] ?? baseEx;
    const w1 = this.progressionPlan[0];
    const w1Sets = w1 ? scaleSetsForProgressionWeek(baseEx.sets, w1, baseEx.is_warmup) : baseEx.sets;
    const scaledSets = scaleSetsForProgressionWeek(target.sets, wk, target.is_warmup);
    const scaledReps = scaleRepsForProgressionWeek(
      target.reps,
      wk,
      target.is_warmup,
      this.periodizationModel,
      this.progressionModel
    );
    const swapped =
      wk.week > 1 &&
      Boolean(target.id && baseEx.id ? target.id !== baseEx.id : target.name !== baseEx.name);

    return {
      sets: scaledSets,
      reps: scaledReps,
      diff: scaledSets - w1Sets,
      swapped,
      exerciseName: target.name,
      shortSwapName: `↻ ${target.name}`,
    };
  }

  private hasBlockSwapInWeek(wk: ProgressionWeek): boolean {
    if (!this.mesocycleBlocks?.length || wk.week <= 1) return false;
    const blockDays = this.getDaysForWeek(wk);
    return blockDays.some((bd, dIdx) => {
      const base = this.baseDays[dIdx];
      if (!base) return false;
      const bdWorking = this.getWorkingExercises(bd);
      const baseWorking = this.getWorkingExercises(base);
      return bdWorking.some((ex, exIdx) => {
        const bEx = baseWorking[exIdx];
        return Boolean(bEx && ((ex.id && bEx.id && ex.id !== bEx.id) || ex.name !== bEx.name));
      });
    });
  }
}
