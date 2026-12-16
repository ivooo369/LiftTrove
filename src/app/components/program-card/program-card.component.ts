import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, NgModule, OnChanges, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { DifficultyLabelPipe, DifficultyLabelPipeModule } from './difficulty-label.pipe';
import { ProBadgeComponent } from '../pro-badge/pro-badge.component';
import { DbWorkoutProgramWithStats } from '../../models/database.types';
import {
  GeneratorSettings,
  PhaseType,
  SPLIT_CONFIGS,
  getProgramDurationWeeks,
} from '../../services/program-generator/models/generator.types';
import { PhasePlannerService } from '../../services/program-generator/phase/phase-planner.service';
import { formatEquipmentName } from '../../shared/equipment-icons';
import {
  STANDARD_SCHEDULE_DISTRIBUTIONS,
  DAY_NORMALIZE_MAP,
  WEEK_DAYS_ORDER,
} from '../../shared/schedule-planner.utils';

@Component({
  selector: 'app-program-card',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="program-card program-card--diary" [class.program-card--multiweek]="isMultiWeek()" (click)="open.emit(program)">
      <!-- Decorative spine coil -->
      <div class="diary-spine" aria-hidden="true">
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
        <div class="spiral-coil"><span class="punch-hole"></span><span class="wire-ring"></span></div>
      </div>

      <!-- Card body -->
      <div class="diary-paper">
        <!-- Difficulty indicator and actions -->
        <div class="diary-header">
          <div class="diary-header-badges">
            <div class="diary-index-tab level-{{ program.difficulty }}">
              <span class="tab-bullet"></span>
              <span>{{ program.difficulty | difficultyLabel }}</span>
            </div>
            @if (isMultiWeek()) {
              <span class="diary-duration-pill">
                <ion-icon name="layers-outline"></ion-icon>
                <span>{{ durationWeeks() }}W</span>
              </span>
            }
            @if (isOwner && program.is_archived) {
              <span class="diary-archived-pill">
                <ion-icon name="archive-outline"></ion-icon>
                <span>Archived</span>
              </span>
            }
          </div>

          <div class="card-actions">
            @if (isOwner) {
              <button class="action-btn" (click)="$event.stopPropagation(); togglePublic.emit(program)"
                [attr.aria-label]="program.is_public ? 'Make private' : 'Make public'"
                [title]="program.is_public ? 'Make private' : 'Make public'">
                <ion-icon [name]="program.is_public ? 'globe-outline' : 'lock-closed-outline'"></ion-icon>
              </button>
              <button class="action-btn" (click)="$event.stopPropagation(); toggleArchive.emit(program)"
                [attr.aria-label]="program.is_archived ? 'Restore active program' : 'Archive program'"
                [title]="program.is_archived ? 'Restore to active library' : 'Archive program (frees 1 slot)'">
                <ion-icon [name]="program.is_archived ? 'arrow-undo-outline' : 'archive-outline'"></ion-icon>
              </button>
              <button class="action-btn" (click)="$event.stopPropagation(); duplicate.emit(program)"
                aria-label="Duplicate program" title="Duplicate program">
                <ion-icon name="copy-outline"></ion-icon>
              </button>
              <button class="action-btn" (click)="$event.stopPropagation(); delete.emit(program)"
                aria-label="Delete program" title="Delete program">
                <ion-icon name="trash-outline"></ion-icon>
              </button>
            } @else {
              <button class="action-btn" (click)="$event.stopPropagation(); duplicate.emit(program)"
                aria-label="Duplicate to my programs" title="Duplicate to my programs">
                <ion-icon name="copy-outline"></ion-icon>
              </button>
              @if (isBookmarked) {
                <button class="action-btn action-btn--active" (click)="$event.stopPropagation(); unbookmark.emit(program)"
                  aria-label="Remove from saved" title="Remove from saved">
                  <ion-icon name="bookmark"></ion-icon>
                </button>
              } @else {
                <button class="action-btn" (click)="$event.stopPropagation(); bookmark.emit(program)"
                  aria-label="Save program" title="Save program">
                  <ion-icon name="bookmark-outline"></ion-icon>
                </button>
              }
            }
          </div>
        </div>

        <!-- Program title -->
        <h3 class="diary-title">{{ program.title }}</h3>

        <!-- Split & training goal tags -->
        <div class="diary-tags">
          @if (splitName(); as split) {
            <span class="diary-tag diary-tag--split">{{ split }}</span>
          }
          @for (goal of (program.goal_category || []).slice(0, 2); track goal) {
            <span class="diary-tag">{{ goalLabel(goal) }}</span>
          }
        </div>

        <!-- Program 2x2 overview grid -->
        <div class="diary-log-grid">
          <div class="diary-log-cell">
            <span class="log-cell-label">Schedule</span>
            <span class="log-cell-val">
              <ion-icon name="calendar-outline"></ion-icon>
              <span>@if (isMultiWeek()) { {{ durationWeeks() }}w &bull; }{{ program.day_count }} day{{ program.day_count !== 1 ? 's' : '' }}/wk</span>
            </span>
          </div>
          <div class="diary-log-cell">
            <span class="log-cell-label">Session</span>
            <span class="log-cell-val">
              <ion-icon name="time-outline"></ion-icon>
              <span>{{ formatDuration(program) }}</span>
            </span>
          </div>
          <div class="diary-log-cell">
            <span class="log-cell-label">Volume</span>
            <span class="log-cell-val">
              <ion-icon name="barbell-outline"></ion-icon>
              <span>{{ program.exercise_count }} moves</span>
            </span>
          </div>
          <div class="diary-log-cell">
            <span class="log-cell-label">{{ isMultiWeek() ? 'Progression' : 'Equipment' }}</span>
            <span class="log-cell-val" [title]="isMultiWeek() ? progressionShortLabel() : equipmentSummary()">
              <ion-icon [name]="isMultiWeek() ? 'trending-up-outline' : 'construct-outline'"></ion-icon>
              <span>{{ isMultiWeek() ? progressionShortLabel() : equipmentSummary() }}</span>
            </span>
          </div>
        </div>

        <!-- Visual Strip: Mesocycle Phase Map (Multi-Week) or 7-Day Rhythm (1-Week) -->
        @if (isMultiWeek()) {
          <div class="card-rhythm-box card-rhythm-box--multi">
            <div class="rhythm-head">
              <span class="rhythm-lbl">Mesocycle Arc</span>
              <span class="rhythm-sub">{{ periodizationSummary() }}</span>
            </div>
            <div class="phase-mini-bars">
              @for (ph of cachedPhaseMap; track $index) {
                <span
                  class="phase-mini-bar"
                  [class]="'phase-mini-bar phase-mini-bar--' + ph"
                  [title]="'Week ' + ($index + 1) + ': ' + phaseLabel(ph)"
                ></span>
              }
            </div>
          </div>
        } @else {
          <div class="card-rhythm-box">
            <div class="rhythm-head">
              <span class="rhythm-lbl">Weekly Rhythm</span>
              <span class="rhythm-sub">{{ program.day_count }} train &bull; {{ MathMax0(7 - program.day_count) }} rest</span>
            </div>
            <div class="day-rhythm-dots">
              @for (slot of cachedWeekDots; track $index) {
                <span class="rhythm-dot" [class.active]="slot.active">{{ slot.short }}</span>
              }
            </div>
          </div>
        }

        <!-- Program clone, bookmark & visibility stamps -->
        @if ((program.clone_count && program.clone_count > 0) || (program.bookmark_count && program.bookmark_count > 0) || (isOwner && !program.is_public)) {
          <div class="diary-stamps">
            @if (isOwner && !program.is_public) {
              <div class="stamp-badge stamp-badge--private">
                <ion-icon name="lock-closed-outline"></ion-icon>
                <span>Private</span>
              </div>
            }
            @if (program.clone_count && program.clone_count > 0) {
              <div class="stamp-badge">
                <ion-icon name="copy-outline"></ion-icon>
                <span>{{ program.clone_count }} Clones</span>
              </div>
            }
            @if (program.bookmark_count && program.bookmark_count > 0) {
              <div class="stamp-badge">
                <ion-icon name="bookmark-outline"></ion-icon>
                <span>{{ program.bookmark_count }} Saves</span>
              </div>
            }
          </div>
        }

        <!-- Card footer: author and date -->
        <div class="diary-footer">
          <div class="author-sign" (click)="$event.stopPropagation(); navigateToAuthor(program.author_id)" [style.cursor]="program.author_id ? 'pointer' : 'default'">
            <div class="author-avatar" [attr.aria-label]="authorDisplayName()">
              @if (authorAvatarUrl()) {
                <img [src]="authorAvatarUrl()" [alt]="authorDisplayName()" (error)="onAvatarError()">
              } @else {
                <span class="author-initials">{{ authorInitials() }}</span>
              }
            </div>
            <div class="author-meta">
              <span class="author-prefix">LOGGED BY</span>
              <div class="author-name-row">
                <span class="author-name" [title]="authorDisplayName()">{{ authorDisplayName() }}</span>
                <app-pro-badge size="xs" [tier]="program.author_tier"></app-pro-badge>
              </div>
            </div>
          </div>

          <div class="log-date-wrapper">
            <ion-icon name="calendar-clear-outline"></ion-icon>
            <span class="log-date">{{ program.created_at | date: 'MMM d, yyyy' }}</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      height: 100%;
    }

    .program-card--diary {
      position: relative;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 19.5rem;
      border-radius: 0.75rem;
      background: #252738;
      color: var(--ion-text-color, #f0f0f5);
      border: 0.0625rem solid rgba(229, 177, 58, 0.2);
      overflow: hidden;
      box-shadow: 0 0.25rem 1rem rgba(0, 0, 0, 0.45);
      transition:
        transform 0.22s ease,
        box-shadow 0.22s ease,
        border-color 0.22s ease;
    }

    .program-card--diary:hover {
      transform: translateY(-0.25rem);
      border-color: var(--ion-color-tertiary, #E5B13A);
      box-shadow:
        0 0.75rem 1.75rem rgba(0, 0, 0, 0.6),
        0 0 1rem rgba(229, 177, 58, 0.16);
    }

    .diary-spine {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 2rem;
      background: linear-gradient(90deg, rgba(18, 19, 28, 0.75) 0%, rgba(26, 28, 40, 0.5) 100%);
      border-radius: 0.75rem 0 0 0.75rem;
      display: flex;
      flex-direction: column;
      justify-content: space-evenly;
      align-items: center;
      padding: 1.25rem 0;
      z-index: 2;
      border-right: 1px solid rgba(229, 177, 58, 0.15);
    }

    .spiral-coil {
      position: relative;
      width: 1.25rem;
      height: 0.625rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .punch-hole {
      position: absolute;
      right: 0.125rem;
      width: 0.375rem;
      height: 0.5rem;
      background: rgba(10, 11, 16, 0.8);
      border-radius: 0.1875rem;
    }

    .wire-ring {
      position: absolute;
      left: 0;
      width: 1.0625rem;
      height: 0.5625rem;
      border: 1.5px solid rgba(229, 177, 58, 0.45);
      border-radius: 0.3125rem;
      background: rgba(229, 177, 58, 0.07);
      transition: border-color 0.2s ease, background 0.2s ease;
    }

    .program-card--diary:hover .wire-ring {
      border-color: rgba(229, 177, 58, 0.85);
      background: rgba(229, 177, 58, 0.15);
    }

    .diary-paper {
      position: relative;
      margin-left: 2rem;
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      padding: 0.875rem 1rem 1rem 1rem;
      border-radius: 0 0.75rem 0.75rem 0;
      background-color: #252738;

        background-image: repeating-linear-gradient(
        to bottom,
        transparent,
        transparent 26px,
        rgba(255, 255, 255, 0.025) 27px
      );
      background-position: 0 0.375rem;
      background-repeat: repeat;
    }

    .diary-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.35rem;
      margin-bottom: 0.625rem;
    }

    .diary-header-badges {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.3rem;
      min-width: 0;
      flex: 1 1 auto;
    }

    .diary-index-tab {
      font-size: 0.64rem;
      font-weight: 800;
      letter-spacing: 0.45px;
      text-transform: uppercase;
      padding: 0.18rem 0.44rem;
      border-radius: 0.25rem;
      display: inline-flex;
      align-items: center;
      gap: 0.28rem;
      white-space: nowrap;
    }

    .tab-bullet {
      width: 0.3125rem;
      height: 0.3125rem;
      border-radius: 50%;
      background: currentColor;
    }

    .level-beginner {
      color: #2dd55b;
      background: rgba(45, 213, 91, 0.16);
      border: 1px solid rgba(45, 213, 91, 0.35);
    }

    .level-intermediate {
      color: #E5B13A;
      background: rgba(229, 177, 58, 0.16);
      border: 1px solid rgba(229, 177, 58, 0.4);
    }

    .diary-archived-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.22rem;
      font-size: 0.62rem;
      font-weight: 800;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      padding: 0.16rem 0.42rem;
      border-radius: 0.25rem;
      color: #a5b4fc;
      background: rgba(99, 102, 241, 0.16);
      border: 1px solid rgba(129, 140, 248, 0.35);
    }

    .level-advanced {
      color: #ff7171;
      background: rgba(255, 113, 113, 0.16);
      border: 1px solid rgba(255, 113, 113, 0.35);
    }

    .program-card--diary.program-card--multiweek {
      border-color: rgba(0, 206, 201, 0.38);
      box-shadow:
        0 0.25rem 1rem rgba(0, 0, 0, 0.45),
        inset 0 2px 0 rgba(0, 206, 201, 0.45);
    }

    .program-card--diary.program-card--multiweek:hover {
      border-color: #00cec9;
      box-shadow:
        0 0.75rem 1.75rem rgba(0, 0, 0, 0.6),
        0 0 1rem rgba(0, 206, 201, 0.22),
        inset 0 2px 0 #00cec9;
    }

    .diary-duration-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.2rem;
      padding: 0.15rem 0.4rem;
      border-radius: 999px;
      background: linear-gradient(135deg, rgba(0, 206, 201, 0.22), rgba(229, 177, 58, 0.16));
      border: 1px solid rgba(0, 206, 201, 0.45);
      color: #6df2ed;
      font-size: 0.62rem;
      font-weight: 800;
      letter-spacing: 0.3px;
      white-space: nowrap;

      ion-icon {
        font-size: 0.68rem;
      }
    }

    .card-actions {
      display: flex;
      align-items: center;
      flex-shrink: 0;
      gap: 0.1rem;
      margin-left: auto;
    }

    .action-btn {
      width: 1.625rem;
      height: 1.625rem;
      padding: 0;
      background: transparent;
      border: none;
      border-radius: 0.375rem;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--ion-color-tertiary, #E5B13A);
      transition: background 0.18s ease, color 0.18s ease;
    }

    .action-btn ion-icon {
      font-size: 1.125rem;
    }

    .action-btn:hover {
      background: rgba(229, 177, 58, 0.15);
      color: #ffd05b;
    }

    .action-btn--active {
      color: #ffd05b;
      background: rgba(229, 177, 58, 0.2);
    }

    /* ─── Program Title ─── */
    .diary-title {
      font-size: 1.1rem;
      font-weight: 800;
      color: #ffffff;
      line-height: 1.32;
      margin: 0 0 0.55rem;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      min-height: 2.85rem;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
      letter-spacing: -0.2px;
    }

    /* ─── Goal & Split Tags ─── */
    .diary-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      margin-bottom: 0.65rem;
    }

    .diary-tag {
      font-size: 0.65rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.35px;
      padding: 0.14rem 0.45rem;
      border-radius: 0.25rem;
      background: rgba(229, 177, 58, 0.12);
      color: #E5B13A;
      border-left: 2px solid #E5B13A;

      &--split {
        background: rgba(116, 185, 255, 0.14);
        color: #8fd0ff;
        border-left-color: #74b9ff;
      }
    }

    .diary-log-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.55rem 0.65rem;
      margin-bottom: 0.65rem;
      padding: 0.58rem 0.7rem;
      background: rgba(16, 17, 26, 0.62);
      border: 1px solid rgba(229, 177, 58, 0.2);
      border-radius: 0.55rem;
    }

    .diary-log-cell {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      overflow: hidden;
    }

    .diary-log-cell:nth-child(odd) {
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      padding-right: 0.5rem;
    }

    .card-rhythm-box {
      padding: 0.45rem 0.55rem;
      margin-bottom: 0.6rem;
      border-radius: 0.5rem;
      background: rgba(14, 15, 24, 0.52);
      border: 1px solid rgba(255, 255, 255, 0.08);

      &--multi {
        border-color: rgba(0, 206, 201, 0.28);
      }
    }

    .rhythm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.35rem;
      margin-bottom: 0.35rem;
    }

    .rhythm-lbl {
      font-size: 0.58rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.45px;
      color: rgba(255, 255, 255, 0.6);
    }

    .rhythm-sub {
      font-size: 0.62rem;
      font-weight: 700;
      color: #8fece7;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .phase-mini-bars {
      display: flex;
      align-items: flex-end;
      gap: 0.22rem;
      height: 0.52rem;
    }

    .phase-mini-bar {
      flex: 1;
      border-radius: 999px;
      height: 100%;

      &--prep { background: #74b9ff; height: 70%; }
      &--build { background: #00cec9; height: 85%; }
      &--peak { background: #fd79a8; height: 100%; }
      &--deload { background: #a29bfe; height: 48%; opacity: 0.85; }
    }

    .day-rhythm-dots {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0.22rem;
    }

    .rhythm-dot {
      text-align: center;
      padding: 0.14rem 0;
      border-radius: 0.28rem;
      font-size: 0.6rem;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.32);
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.05);

      &.active {
        background: rgba(229, 177, 58, 0.18);
        border-color: rgba(229, 177, 58, 0.45);
        color: #f8d477;
      }
    }

    .stamp-badge--private {
      background: rgba(162, 155, 254, 0.12);
      color: #c2bcff;
      border-color: rgba(162, 155, 254, 0.35);
    }

    .log-cell-label {
      font-size: 0.5625rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: rgba(229, 177, 58, 0.75);
    }

    .log-cell-val {
      font-size: 0.8rem;
      font-weight: 700;
      color: #ffffff;
      display: flex;
      align-items: center;
      gap: 0.28rem;
      min-width: 0;
    }

    .log-cell-val span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .log-cell-val ion-icon {
      font-size: 0.875rem;
      color: var(--ion-color-tertiary, #E5B13A);
      flex-shrink: 0;
    }

    .diary-stamps {
      display: flex;
      gap: 0.375rem;
      margin-bottom: 0.625rem;
    }

    .stamp-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.15rem 0.45rem;
      border-radius: 0.25rem;
      background: rgba(229, 177, 58, 0.12);
      color: #E5B13A;
      border: 1px dashed rgba(229, 177, 58, 0.35);
    }

    .stamp-badge ion-icon {
      font-size: 0.8125rem;
    }

    .diary-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: auto;
      padding-top: 0.5rem;
      border-top: 1px dashed rgba(255, 255, 255, 0.12);
      gap: 0.5rem;
    }

    .author-sign {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
      flex: 1 1 auto;
    }

    .author-avatar {
      width: 1.875rem;
      height: 1.875rem;
      min-width: 1.875rem;
      border-radius: 50%;
      border: 1.5px solid #E5B13A;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #1E1E2E;
      flex-shrink: 0;
      box-shadow: 0 0.125rem 0.375rem rgba(0, 0, 0, 0.4);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .author-initials {
        font-size: 0.6875rem;
        font-weight: 800;
        color: #E5B13A;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        letter-spacing: 0.5px;
        line-height: 1;
        user-select: none;
      }
    }

    .author-meta {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .author-prefix {
      font-size: 0.5rem;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: rgba(229, 177, 58, 0.75);
    }

    .author-name-row {
      display: flex;
      align-items: center;
      gap: 0.3125rem;
      min-width: 0;
    }

    .author-name {
      display: block;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.25;
      padding: 0.0625rem 0 0.0625rem 0.0625rem;
      color: #ffffff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 7.25rem;
    }

    .log-date-wrapper {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.6875rem;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.6);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      letter-spacing: 0.25px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .log-date-wrapper ion-icon {
      font-size: 0.8125rem;
      color: rgba(229, 177, 58, 0.7);
    }
  `]
})

export class ProgramCardComponent implements OnChanges {
  private router = inject(Router);
  private phasePlanner = inject(PhasePlannerService);

  @Input({ required: true }) program!: DbWorkoutProgramWithStats;
  @Input({ required: true }) isOwner!: boolean;
  @Input() isBookmarked = false;

  @Output() open = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() delete = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() duplicate = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() togglePublic = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() toggleArchive = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() bookmark = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() unbookmark = new EventEmitter<DbWorkoutProgramWithStats>();

  avatarFailed = signal(false);
  private readonly programSignal = signal<DbWorkoutProgramWithStats | null>(null);
  cachedPhaseMap: PhaseType[] = [];
  cachedWeekDots: Array<{ short: string; active: boolean }> = [];

  ngOnChanges(): void {
    this.programSignal.set(this.program ?? null);
    this.avatarFailed.set(false);
    this.cachedPhaseMap = this.computePhaseMap();
    this.cachedWeekDots = this.computeWeekDots();
  }

  authorDisplayName = computed(() => {
    const program = this.programSignal() ?? this.program;
    const rawUsername = program?.author_username;
    if (rawUsername && rawUsername.trim()) {
      const clean = rawUsername.trim().replace(/^@/, '');
      return `@${clean}`;
    }
    const rawName = program?.author_name;
    if (rawName && rawName.trim()) {
      const trimmed = rawName.trim();
      if (trimmed.startsWith('@')) {
        return trimmed;
      }
      if (!trimmed.includes(' ') && trimmed.toLowerCase() !== 'athlete' && trimmed.toLowerCase() !== 'you') {
        return `@${trimmed}`;
      }
      return trimmed;
    }
    return 'Athlete';
  });

  authorAvatarUrl = computed(() => {
    if (this.avatarFailed()) return '';
    const program = this.programSignal() ?? this.program;
    if (program?.author_avatar && program.author_avatar.trim()) {
      return program.author_avatar;
    }
    const name = (program?.author_username || program?.author_name || 'Athlete')
      .replace(/^@/, '')
      .trim();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1E1E2E&color=E5B13A&bold=true&size=128&rounded=true`;
  });

  authorInitials = computed(() => {
    const program = this.programSignal() ?? this.program;
    const name = (program?.author_username || program?.author_name || 'A')
      .replace(/^@/, '')
      .trim();
    const parts = name.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  navigateToAuthor(authorId?: string | null) {
    if (authorId) {
      void this.router.navigate(['/profile', authorId]);
    }
  }

  onAvatarError() {
    this.avatarFailed.set(true);
  }

  goalLabel(goal: string): string {
    const labels: Record<string, string> = {
      strength: 'Strength',
      hypertrophy: 'Hypertrophy',
      'fat-loss': 'Fat Loss',
      endurance: 'Endurance',
      power: 'Power',
      'general-fitness': 'General Fitness',
    };
    return labels[goal] ?? goal;
  }

  durationWeeks(): number {
    return getProgramDurationWeeks(this.program?.generator_settings);
  }

  isMultiWeek(): boolean {
    return this.durationWeeks() > 1;
  }

  formatDuration(program: DbWorkoutProgramWithStats): string {
    const rawTime = program?.generator_settings?.session_time_minutes;
    if (typeof rawTime === 'number' && rawTime > 0) {
      return `~${rawTime} min`;
    }
    const perDayMoves = program.exercise_count / Math.max(1, program.day_count || 1);
    const estMinutes = Math.max(25, Math.round(perDayMoves * 9));
    return `~${estMinutes} min`;
  }

  splitName(): string | null {
    const split = this.program?.generator_settings?.split_type;
    if (split && SPLIT_CONFIGS[split]) {
      return SPLIT_CONFIGS[split].name;
    }
    return null;
  }

  equipmentSummary(): string {
    const gear = (this.program?.generator_settings?.equipment ?? []).filter(Boolean);
    if (gear.length === 0) return 'Any Gear';
    if (gear.length === 1) return formatEquipmentName(gear[0]);
    if (gear.length >= 5) return 'Full Gym';
    return `${formatEquipmentName(gear[0])} +${gear.length - 1}`;
  }

  progressionShortLabel(): string {
    const model = this.program?.generator_settings?.progression_model ?? 'double_progression';
    const map: Record<string, string> = {
      double_progression: 'Double Prog',
      linear_load: 'Linear Load',
      rpe_ramp: 'RPE Ramp',
    };
    return map[model] ?? 'Double Prog';
  }

  periodizationSummary(): string {
    const gs = this.program?.generator_settings;
    const modelMap: Record<string, string> = {
      linear: 'Linear',
      block: 'Block',
      undulating: 'DUP',
    };
    const pModel = modelMap[gs?.periodization_model ?? 'linear'] ?? 'Linear';
    const deloadMap: Record<string, string> = {
      every_4: 'Deload q4w',
      final_week: 'Final Deload',
      off: 'No Deload',
    };
    const deload = deloadMap[gs?.deload_cadence ?? 'every_4'] ?? 'Deload q4w';
    return `${pModel} • ${deload}`;
  }

  phaseLabel(phase: PhaseType): string {
    const map: Record<PhaseType, string> = {
      prep: 'Prep',
      build: 'Build',
      peak: 'Peak',
      deload: 'Deload',
    };
    return map[phase] ?? phase;
  }

  MathMax0(n: number): number {
    return Math.max(0, n);
  }

  private computePhaseMap(): PhaseType[] {
    const weeks = this.durationWeeks();
    if (weeks <= 1) return [];
    const gs = this.program?.generator_settings;
    if (gs?.progression_plan && gs.progression_plan.length > 1) {
      return gs.progression_plan.map((w) => w.phase);
    }
    const normalized: GeneratorSettings = {
      ...(gs as GeneratorSettings),
      split_type: gs?.split_type ?? 'ppl',
      duration_weeks: weeks as any,
    };
    return this.phasePlanner.getAllPhases(normalized, weeks);
  }

  private computeWeekDots(): Array<{ short: string; active: boolean }> {
    const count = Math.min(7, Math.max(0, this.program?.day_count || 0));
    const rawPref =
      (this.program?.schedule_days?.length ? this.program.schedule_days : null) ||
      (this.program?.generator_settings?.selected_days?.length
        ? this.program.generator_settings.selected_days
        : null) ||
      this.program?.generator_settings?.schedule_days ||
      [];

    let activeFullDays: string[];
    if (rawPref.length >= count && count > 0) {
      activeFullDays = rawPref.slice(0, count).map((d) => DAY_NORMALIZE_MAP[d.toLowerCase()] ?? d);
    } else if (count > 0) {
      activeFullDays = STANDARD_SCHEDULE_DISTRIBUTIONS[count] || STANDARD_SCHEDULE_DISTRIBUTIONS[3];
    } else {
      activeFullDays = [];
    }

    const activeSet = new Set(activeFullDays);
    return WEEK_DAYS_ORDER.map((wd) => ({
      short: wd.short.slice(0, 1),
      active: activeSet.has(wd.full),
    }));
  }
}

@NgModule({
  imports: [CommonModule, IonicModule, DifficultyLabelPipeModule, ProBadgeComponent],
  declarations: [ProgramCardComponent],
  exports: [ProgramCardComponent],
})
export class ProgramCardComponentModule {}
