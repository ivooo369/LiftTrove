import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, NgModule, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { DifficultyLabelPipe, DifficultyLabelPipeModule } from './difficulty-label.pipe';
import { DbWorkoutProgramWithStats } from '../../models/database.types';

@Component({
  selector: 'app-program-card',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="program-card program-card--diary" (click)="open.emit(program)">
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
          <div class="diary-index-tab level-{{ program.difficulty }}">
            <span class="tab-bullet"></span>
            <span>{{ program.difficulty | difficultyLabel }}</span>
          </div>

          <div class="card-actions">
            @if (isOwner) {
              <button class="action-btn" (click)="$event.stopPropagation(); togglePublic.emit(program)"
                [attr.aria-label]="program.is_public ? 'Make private' : 'Make public'"
                [title]="program.is_public ? 'Make private' : 'Make public'">
                <ion-icon [name]="program.is_public ? 'globe-outline' : 'lock-closed-outline'"></ion-icon>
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

        <!-- Training goal tags -->
        @if (program.goal_category && program.goal_category.length > 0) {
          <div class="diary-tags">
            @for (goal of program.goal_category; track goal) {
              <span class="diary-tag">{{ goalLabel(goal) }}</span>
            }
          </div>
        }

        <!-- Program overview metrics -->
        <div class="diary-log-grid">
          <div class="diary-log-cell">
            <span class="log-cell-label">Schedule</span>
            <span class="log-cell-val">
              <ion-icon name="calendar-outline"></ion-icon>
              <span>{{ program.day_count }} day{{ program.day_count !== 1 ? 's' : '' }}</span>
            </span>
          </div>
          <div class="diary-log-cell">
            <span class="log-cell-label">Volume</span>
            <span class="log-cell-val">
              <ion-icon name="barbell-outline"></ion-icon>
              <span>{{ program.exercise_count }} move{{ program.exercise_count !== 1 ? 's' : '' }}</span>
            </span>
          </div>
          <div class="diary-log-cell">
            <span class="log-cell-label">Est. Time</span>
            <span class="log-cell-val">
              <ion-icon name="time-outline"></ion-icon>
              <span>{{ formatDuration(program) }}</span>
            </span>
          </div>
        </div>

        <!-- Program clone and bookmark counts -->
        @if ((program.clone_count && program.clone_count > 0) || (program.bookmark_count && program.bookmark_count > 0)) {
          <div class="diary-stamps">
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
              <span class="author-name" [title]="authorDisplayName()">{{ authorDisplayName() }}</span>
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
      min-height: 22rem;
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
      gap: 0.5rem;
      margin-bottom: 0.625rem;
    }

    .diary-index-tab {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      padding: 0.2rem 0.5rem;
      border-radius: 0.25rem;
      display: inline-flex;
      align-items: center;
      gap: 0.3125rem;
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

    .level-advanced {
      color: #ff7171;
      background: rgba(255, 113, 113, 0.16);
      border: 1px solid rgba(255, 113, 113, 0.35);
    }

    .card-actions {
      display: flex;
      align-items: center;
      gap: 0.125rem;
      margin-left: auto;
    }

    .action-btn {
      width: 1.75rem;
      height: 1.75rem;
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
      font-size: 1.125rem;
      font-weight: 800;
      color: #ffffff;
      line-height: 1.35;
      margin: 0 0 0.625rem;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      min-height: 2.9rem;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
      letter-spacing: -0.2px;
    }

    /* ─── Goal Tags ─── */
    .diary-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      margin-bottom: 0.625rem;
    }

    .diary-tag {
      font-size: 0.6875rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 0.15rem 0.45rem;
      border-radius: 0.25rem;
      background: rgba(229, 177, 58, 0.12);
      color: #E5B13A;
      border-left: 2px solid #E5B13A;
    }

    .diary-log-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.375rem;
      margin-bottom: 0.625rem;
      padding: 0.45rem 0.55rem;
      background: rgba(18, 19, 28, 0.55);
      border: 1px solid rgba(229, 177, 58, 0.2);
      border-radius: 0.5rem;
    }

    .diary-log-cell {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .diary-log-cell:not(:last-child) {
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      padding-right: 0.25rem;
    }

    .log-cell-label {
      font-size: 0.5625rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: rgba(229, 177, 58, 0.75);
    }

    .log-cell-val {
      font-size: 0.8125rem;
      font-weight: 700;
      color: #ffffff;
      display: flex;
      align-items: center;
      gap: 0.25rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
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

    .author-name {
      font-size: 0.75rem;
      font-weight: 700;
      color: #ffffff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 8.5rem;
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
    }

    .log-date-wrapper ion-icon {
      font-size: 0.8125rem;
      color: rgba(229, 177, 58, 0.7);
    }
  `]
})

export class ProgramCardComponent {
  private router = inject(Router);

  @Input({ required: true }) program!: DbWorkoutProgramWithStats;
  @Input({ required: true }) isOwner!: boolean;
  @Input() isBookmarked = false;

  @Output() open = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() delete = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() duplicate = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() togglePublic = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() bookmark = new EventEmitter<DbWorkoutProgramWithStats>();
  @Output() unbookmark = new EventEmitter<DbWorkoutProgramWithStats>();

  avatarFailed = signal(false);

  authorDisplayName = computed(() => {
    const rawUsername = this.program?.author_username;
    if (rawUsername && rawUsername.trim()) {
      const clean = rawUsername.trim().replace(/^@/, '');
      return `@${clean}`;
    }
    const rawName = this.program?.author_name;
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
    if (this.program?.author_avatar && this.program.author_avatar.trim()) {
      return this.program.author_avatar;
    }
    const name = (this.program?.author_username || this.program?.author_name || 'Athlete')
      .replace(/^@/, '')
      .trim();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1E1E2E&color=E5B13A&bold=true&size=128&rounded=true`;
  });

  authorInitials = computed(() => {
    const name = (this.program?.author_username || this.program?.author_name || 'A')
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

  formatDuration(program: DbWorkoutProgramWithStats): string {
    const estMinutes = Math.round(program.exercise_count * 5);
    if (estMinutes < 60) return `${estMinutes} min`;
    const hours = Math.floor(estMinutes / 60);
    const mins = estMinutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
}

@NgModule({
  imports: [CommonModule, IonicModule, DifficultyLabelPipeModule],
  declarations: [ProgramCardComponent],
  exports: [ProgramCardComponent],
})
export class ProgramCardComponentModule {}
