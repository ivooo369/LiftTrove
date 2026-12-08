import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { DbExercise, getExerciseThumb } from '../../models/database.types';
import { formatMuscleList } from '../../shared/muscle-map';
import { formatEquipmentName } from '../../shared/equipment-icons';
import { ExerciseService, ExerciseQuery } from '../../services/exercise.service';
import { AiService, AiExerciseSwapRecommendation } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import {
  InjuryArea,
  InjuryRiskLevel,
  evaluateExerciseForInjuries,
  formatInjuryListLabel,
  normalizeInjuryExclusions,
} from '../../services/program-generator/selection/injury-rules';
import type { ScoredExercise } from '../../models/interfaces';
export type { ScoredExercise } from '../../models/interfaces';


@Component({
  selector: 'app-exercise-swap-modal',
  templateUrl: './exercise-swap-modal.component.html',
  styleUrls: ['./exercise-swap-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
})
export class ExerciseSwapModalComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) currentExercise!: DbExercise;
  @Input() excludedMovements: string[] = [];

  readonly loading = signal<boolean>(true);
  readonly searching = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly allSubstitutes = signal<ScoredExercise[]>([]);
  readonly activeInjuries = signal<InjuryArea[]>([]);
  readonly hideInjuryExcluded = signal<boolean>(true);
  readonly selectedEquipment = signal<string>('all');
  readonly searchQuery = signal<string>('');
  readonly selectedExercise = signal<DbExercise | null>(null);
  readonly aiRecommending = signal<boolean>(false);
  readonly aiRecommendation = signal<AiExerciseSwapRecommendation | null>(null);

  readonly activeInjuryLabel = computed(() => formatInjuryListLabel(this.activeInjuries()));
  readonly excludedCount = computed(() =>
    this.allSubstitutes().filter(
      (s) => s.exercise.id !== this.currentExercise.id && s.injuryRisk === 'excluded'
    ).length
  );
  readonly visibleSubstitutes = computed(() => {
    const list = this.allSubstitutes();
    if (!this.activeInjuries().length || !this.hideInjuryExcluded()) {
      return list;
    }
    return list.filter(
      (item) => item.exercise.id === this.currentExercise.id || item.injuryRisk !== 'excluded'
    );
  });

  private readonly searchSubject = new Subject<string>();
  private searchSub?: Subscription;

  readonly equipmentFilters = computed(() => {
    const subs = this.visibleSubstitutes();
    const counts = new Map<string, number>();
    let totalAlternatives = 0;

    for (const item of subs) {
      if (item.exercise.id === this.currentExercise.id) continue;
      totalAlternatives++;

      const eqs = item.exercise.equipment ? [item.exercise.equipment] : [];
      const uniqueForEx = new Set(
        eqs.map((e) => e.toLowerCase().trim()).filter(Boolean)
      );
      for (const eq of uniqueForEx) {
        counts.set(eq, (counts.get(eq) || 0) + 1);
      }
    }

    const list: { label: string; value: string; count: number }[] = [
      { label: 'All Equipment', value: 'all', count: totalAlternatives },
    ];

    const sortedKeys = Array.from(counts.keys()).sort((a, b) => {
      const diff = (counts.get(b) || 0) - (counts.get(a) || 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

    for (const eq of sortedKeys) {
      list.push({
        label: this.formatEquipment(eq),
        value: eq,
        count: counts.get(eq) || 0,
      });
    }

    return list;
  });

  readonly isCurrentSelected = computed(() => {
    const sel = this.selectedExercise();
    return !sel || sel.id === this.currentExercise.id;
  });

  readonly hasOverflow = signal<boolean>(false);
  readonly canScrollLeft = signal<boolean>(false);
  readonly canScrollRight = signal<boolean>(false);
  readonly thumbLeft = signal<number>(0);
  readonly thumbWidth = signal<number>(25);
  readonly isDraggingThumb = signal<boolean>(false);

  private filterStripEl?: HTMLElement;
  private filterStripWheelListener?: (e: WheelEvent) => void;
  private continuousScrollTimeout?: any;
  private continuousScrollRaf?: number;
  private isHoldingArrow = false;
  private readonly scrollUpdateTimers = new Set<ReturnType<typeof setTimeout>>();
  private activeThumbCleanup?: () => void;
  private remoteSearchRequestId = 0;
  @ViewChild('scrollTrack', { static: false }) scrollTrackRef?: ElementRef<HTMLElement>;

  @ViewChild('filterStrip', { static: false })
  set filterStripRef(ref: ElementRef<HTMLElement> | undefined) {
    if (this.filterStripEl && this.filterStripWheelListener) {
      this.filterStripEl.removeEventListener('wheel', this.filterStripWheelListener);
    }
    this.filterStripEl = ref?.nativeElement;
    if (this.filterStripEl) {
      this.filterStripWheelListener = (e: WheelEvent) => {
        if (this.filterStripEl && this.filterStripEl.scrollWidth > this.filterStripEl.clientWidth) {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            this.filterStripEl.scrollLeft += e.deltaY;
            this.updateScrollState();
          }
        }
      };
      this.filterStripEl.addEventListener('wheel', this.filterStripWheelListener, { passive: false });
      this.scheduleScrollUpdate(80);
    }
  }

  readonly filteredSubstitutes = computed(() => {
    let list = this.visibleSubstitutes();
    const eq = this.selectedEquipment().toLowerCase();
    const query = this.searchQuery().trim().toLowerCase();

    if (eq !== 'all') {
      list = list.filter((item) => {
        const eqs = item.exercise.equipment ? [item.exercise.equipment.toLowerCase().trim()] : [];

        return eqs.some((e) => {
          if (e === eq) return true;
          const normE = e.replace(/[-_]/g, ' ').replace(/s$/, '');
          const normEq = eq.replace(/[-_]/g, ' ').replace(/s$/, '');
          return normE === normEq || normE.includes(normEq) || normEq.includes(normE);
        });
      });
    }

    if (query) {
      list = list.filter((item) =>
        item.exercise.name_en.toLowerCase().includes(query)
      );
    }

    return list;
  });

  constructor(
    private exerciseService: ExerciseService,
    private modalCtrl: ModalController,
    private cdr: ChangeDetectorRef,
    private aiService: AiService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    this.activeInjuries.set(normalizeInjuryExclusions(this.excludedMovements));
    // Default the selected exercise to the one currently in the program
    this.selectedExercise.set(this.currentExercise);

    this.searchSub = this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((query) => {
        void this.handleRemoteSearch(query);
      });

    await this.loadSubstitutes();
  }

  ngAfterViewInit(): void {
    this.scheduleScrollUpdate(100);
    this.scheduleScrollUpdate(350);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updateScrollState();
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
    this.stopContinuousScroll();
    this.activeThumbCleanup?.();
    if (this.filterStripEl && this.filterStripWheelListener) {
      this.filterStripEl.removeEventListener('wheel', this.filterStripWheelListener);
    }
    for (const t of this.scrollUpdateTimers) {
      clearTimeout(t);
    }
    this.scrollUpdateTimers.clear();
  }

  private scheduleScrollUpdate(delayMs: number): void {
    const timer = setTimeout(() => {
      this.scrollUpdateTimers.delete(timer);
      this.updateScrollState();
    }, delayMs);
    this.scrollUpdateTimers.add(timer);
  }

  onSearchChange(value: string): void {
    const q = value ?? '';
    this.searchQuery.set(q);
    this.searchSubject.next(q.trim());
  }

  toggleHideInjuryExcluded(): void {
    this.hideInjuryExcluded.update((v) => !v);
    this.scheduleScrollUpdate(50);
  }

  async loadSubstitutes(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const primaryMuscles =
        this.currentExercise.primary_muscles && this.currentExercise.primary_muscles.length > 0
          ? this.currentExercise.primary_muscles
          : this.currentExercise.secondary_muscles || [];
      const excludeId = this.currentExercise.id;

      // 1. Fetch direct similar exercises for all target muscles and variation group
      const directCandidates: DbExercise[] = [];
      for (const m of primaryMuscles) {
        try {
          const sim = await this.exerciseService.getSimilarExercises(
            m,
            excludeId,
            40,
            this.currentExercise.variation_group
          );
          directCandidates.push(...sim);
        } catch (e) {
          console.warn('[ExerciseSwap] Failed to fetch direct similar for muscle', m, e);
        }
      }

      // 2. Fetch comprehensive candidate pool for all target muscles without artificial cap
      const paged = await this.exerciseService.getExercises({
        page: 1,
        pageSize: 250,
        search: '',
        muscle: primaryMuscles,
        secondaryMuscle: [],
        equipment: [],
        force_type: [],
        difficulty: [],
        mechanic: [],
        category: primaryMuscles.length === 0 && this.currentExercise.category ? [this.currentExercise.category] : [],
        sortBy: 'popularity',
        sortAsc: false,
      });

      // 3. If candidates pool is modest (< 60) and current exercise has secondary muscles,
      // also fetch exercises where these are secondary muscles to broaden options
      let secondaryCandidates: DbExercise[] = [];
      if (paged.exercises.length < 60 && this.currentExercise.secondary_muscles?.length) {
        try {
          const secPaged = await this.exerciseService.getExercises({
            page: 1,
            pageSize: 100,
            search: '',
            muscle: [],
            secondaryMuscle: this.currentExercise.secondary_muscles,
            equipment: [],
            force_type: [],
            difficulty: [],
            mechanic: [],
            category: [],
            sortBy: 'popularity',
            sortAsc: false,
          });
          secondaryCandidates = secPaged.exercises || [];
        } catch (e) {
          console.warn('[ExerciseSwap] Failed to fetch secondary muscle candidates', e);
        }
      }

      const combined = [...directCandidates, ...(paged.exercises || []), ...secondaryCandidates];
      const scored = this.scoreAndDeduplicate(combined, primaryMuscles, excludeId);
      this.allSubstitutes.set(scored);
      setTimeout(() => this.updateScrollState(), 100);

      // Ensure the checkmark remains on current exercise by default
      if (!this.selectedExercise()) {
        this.selectedExercise.set(this.currentExercise);
      }
    } catch (err: any) {
      this.error.set(err?.message || 'Failed to load exercise alternatives');
    } finally {
      this.loading.set(false);
    }
  }

  private async handleRemoteSearch(query: string): Promise<void> {
    if (!query || query.length < 2) {
      this.remoteSearchRequestId++;
      this.searching.set(false);
      return;
    }

    const requestId = ++this.remoteSearchRequestId;
    this.searching.set(true);
    try {
      const paged = await this.exerciseService.getExercises({
        page: 1,
        pageSize: 100,
        search: query,
        muscle: [],
        secondaryMuscle: [],
        equipment: [],
        force_type: [],
        difficulty: [],
        mechanic: [],
        category: [],
        sortBy: 'popularity',
        sortAsc: false,
      });

      if (requestId !== this.remoteSearchRequestId) return;

      if (paged.exercises && paged.exercises.length > 0) {
        const primaryMuscles = this.currentExercise.primary_muscles || [];
        const existing = this.allSubstitutes()
          .map((s) => s.exercise)
          .filter((e) => e.id !== this.currentExercise.id);
        const combined = [...existing, ...paged.exercises];
        const scored = this.scoreAndDeduplicate(combined, primaryMuscles, this.currentExercise.id);
        this.allSubstitutes.set(scored);
      }
    } catch (e) {
      if (requestId === this.remoteSearchRequestId) {
        console.warn('[ExerciseSwap] Remote search error:', e);
      }
    } finally {
      if (requestId === this.remoteSearchRequestId) {
        this.searching.set(false);
      }
    }
  }

  private scoreAndDeduplicate(
    exercises: DbExercise[],
    primaryMuscles: string[],
    excludeId: string
  ): ScoredExercise[] {
    const map = new Map<string, DbExercise>();
    for (const ex of exercises) {
      if (ex.id !== excludeId && !map.has(ex.id)) {
        map.set(ex.id, ex);
      }
    }

    const injuries = this.activeInjuries();
    const scored: ScoredExercise[] = Array.from(map.values()).map((ex) => {
      let score = 0;
      const reasons: string[] = [];

      const injuryEval = evaluateExerciseForInjuries(ex, injuries);
      score += injuryEval.scoreDelta;

      // Direct Variation Group Match (25 pts - direct family alternative)
      if (
        this.currentExercise.variation_group &&
        ex.variation_group === this.currentExercise.variation_group
      ) {
        score += 25;
        reasons.unshift('Direct Variation');
      }

      // Primary target muscle match (12 pts per matching target muscle)
      const sharedTarget = (ex.primary_muscles || []).filter((m) =>
        primaryMuscles.includes(m)
      );
      if (sharedTarget.length > 0) {
        score += sharedTarget.length * 12;
        reasons.push(`Target: ${sharedTarget.map((m) => this.capitalize(m)).join(', ')}`);
      }

      // Secondary muscle match (4 pts)
      const currentSecondary = this.currentExercise.secondary_muscles || [];
      const sharedSecondary = (ex.secondary_muscles || []).filter((m) =>
        primaryMuscles.includes(m) || currentSecondary.includes(m)
      );
      if (sharedSecondary.length > 0) {
        score += sharedSecondary.length * 4;
      }

      // Mechanic match (compound vs isolation: 8 pts)
      if (this.currentExercise.mechanic && ex.mechanic === this.currentExercise.mechanic) {
        score += 8;
        reasons.push(this.capitalize(ex.mechanic));
      }

      // Force match (push / pull: 5 pts)
      if (this.currentExercise.force_type && ex.force_type === this.currentExercise.force_type) {
        score += 5;
      }

      // Category match (3 pts)
      if (this.currentExercise.category && ex.category === this.currentExercise.category) {
        score += 3;
      }

      // Popularity boost
      score += Math.min(10, Math.floor((ex.popularity || 0) / 10));

      // Match Reason presentation
      let primaryReason = 'Alternative Movement';
      const currEquip = this.currentExercise.equipment;
      const newEquip = ex.equipment;

      if (currEquip && newEquip && currEquip.toLowerCase() !== newEquip.toLowerCase()) {
        primaryReason = `${this.formatEquipment(newEquip)} Variation`;
      } else if (ex.mechanic === this.currentExercise.mechanic && sharedTarget.length > 0) {
        primaryReason = 'Direct Biomechanical Substitute';
      } else if (sharedTarget.length > 0) {
        primaryReason = 'Same Target Muscles';
      }

      return {
        exercise: ex,
        score,
        matchReason: primaryReason,
        injuryRisk: injuryEval.risk,
        injuryReason: injuryEval.reason,
      };
    });

    scored.sort((a, b) => b.score - a.score);

    // Prepend the current exercise at the very top as the first entry
    const currentEval = evaluateExerciseForInjuries(this.currentExercise, injuries);
    const currentScored: ScoredExercise = {
      exercise: this.currentExercise,
      score: 99999,
      matchReason: 'Current in Program',
      injuryRisk: currentEval.risk,
      injuryReason: currentEval.reason,
    };

    return [currentScored, ...scored];
  }

  updateScrollState(): void {
    if (!this.filterStripEl) return;
    const { scrollLeft, scrollWidth, clientWidth } = this.filterStripEl;
    const overflow = scrollWidth > clientWidth + 2;
    this.hasOverflow.set(overflow);

    this.canScrollLeft.set(scrollLeft > 2);
    this.canScrollRight.set(scrollLeft + clientWidth < scrollWidth - 2);

    if (overflow) {
      const maxScroll = Math.max(1, scrollWidth - clientWidth);
      const ratio = clientWidth / scrollWidth;
      const widthPercent = Math.max(12, Math.min(88, ratio * 100));
      const scrollRatio = Math.max(0, Math.min(1, scrollLeft / maxScroll));
      const leftPercent = scrollRatio * (100 - widthPercent);

      this.thumbWidth.set(widthPercent);
      this.thumbLeft.set(leftPercent);
    } else {
      this.thumbWidth.set(100);
      this.thumbLeft.set(0);
    }

    this.cdr.markForCheck();
  }

  startContinuousScroll(direction: number, event: PointerEvent): void {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();

    this.stopContinuousScroll();
    this.isHoldingArrow = true;

    // 1. Instant step on initial press
    this.stepScroll(direction * 160);

    // 2. Continuous smooth glide when held longer than 220ms
    this.continuousScrollTimeout = setTimeout(() => {
      if (!this.isHoldingArrow || !this.filterStripEl) return;

      this.filterStripEl.style.scrollBehavior = 'auto';
      let lastTime = performance.now();
      const speed = 550; // pixels per second

      const scrollLoop = (now: number) => {
        if (!this.isHoldingArrow || !this.filterStripEl) return;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const maxScroll = this.filterStripEl.scrollWidth - this.filterStripEl.clientWidth;
        this.filterStripEl.scrollLeft = Math.max(
          0,
          Math.min(maxScroll, this.filterStripEl.scrollLeft + direction * speed * dt)
        );
        this.updateScrollState();

        if (
          (direction < 0 && this.filterStripEl.scrollLeft <= 0) ||
          (direction > 0 && this.filterStripEl.scrollLeft >= maxScroll)
        ) {
          this.stopContinuousScroll();
          return;
        }

        this.continuousScrollRaf = requestAnimationFrame(scrollLoop);
      };

      this.continuousScrollRaf = requestAnimationFrame(scrollLoop);
    }, 220);
  }

  stopContinuousScroll(): void {
    this.isHoldingArrow = false;
    if (this.continuousScrollTimeout) {
      clearTimeout(this.continuousScrollTimeout);
      this.continuousScrollTimeout = undefined;
    }
    if (this.continuousScrollRaf) {
      cancelAnimationFrame(this.continuousScrollRaf);
      this.continuousScrollRaf = undefined;
    }
    if (this.filterStripEl && !this.isDraggingThumb()) {
      this.filterStripEl.style.scrollBehavior = '';
    }
    this.updateScrollState();
  }

  stepScroll(amount: number): void {
    if (!this.filterStripEl) return;
    this.filterStripEl.scrollBy({ left: amount, behavior: 'smooth' });
    this.scheduleScrollUpdate(200);
  }

  onTrackClick(e: MouseEvent): void {
    if (!this.filterStripEl || !this.scrollTrackRef) return;
    if ((e.target as HTMLElement).classList.contains('custom-scrollbar-thumb')) return;

    const track = this.scrollTrackRef.nativeElement;
    const rect = track.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const trackWidth = rect.width;
    const thumbW = (this.thumbWidth() / 100) * trackWidth;
    const targetThumbLeft = clickX - thumbW / 2;
    const effectiveTrack = Math.max(1, trackWidth - thumbW);
    const ratio = Math.max(0, Math.min(1, targetThumbLeft / effectiveTrack));

    const maxScroll = this.filterStripEl.scrollWidth - this.filterStripEl.clientWidth;
    this.filterStripEl.scrollTo({
      left: ratio * maxScroll,
      behavior: 'smooth',
    });
    this.scheduleScrollUpdate(200);
  }

  startThumbDrag(e: PointerEvent): void {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (!this.filterStripEl || !this.scrollTrackRef) return;

    this.activeThumbCleanup?.();

    const target = e.currentTarget as HTMLElement;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {}

    this.isDraggingThumb.set(true);
    // Instant 1:1 tracking without smooth-scroll lag during drag
    this.filterStripEl.style.scrollBehavior = 'auto';

    const startX = e.clientX;
    const startScrollLeft = this.filterStripEl.scrollLeft;
    const trackWidth = this.scrollTrackRef.nativeElement.clientWidth;
    const maxScroll = this.filterStripEl.scrollWidth - this.filterStripEl.clientWidth;
    const thumbW = (this.thumbWidth() / 100) * trackWidth;
    const effectiveTrack = Math.max(1, trackWidth - thumbW);

    let rafId: number | null = null;

    const onPointerMove = (moveEv: PointerEvent) => {
      moveEv.preventDefault();
      if (!this.filterStripEl || effectiveTrack <= 0) return;

      const deltaX = moveEv.clientX - startX;
      const scrollChange = (deltaX / effectiveTrack) * maxScroll;
      const targetScroll = Math.max(0, Math.min(maxScroll, startScrollLeft + scrollChange));

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (this.filterStripEl) {
          this.filterStripEl.scrollLeft = targetScroll;
          this.updateScrollState();
        }
      });
    };

    const cleanup = (pointerId?: number) => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (pointerId !== undefined) {
        try {
          target.releasePointerCapture(pointerId);
        } catch {}
      }
      this.isDraggingThumb.set(false);
      if (this.filterStripEl && !this.isHoldingArrow) {
        this.filterStripEl.style.scrollBehavior = '';
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (this.activeThumbCleanup === detach) {
        this.activeThumbCleanup = undefined;
      }
    };

    const detach = () => cleanup();

    const onPointerUp = (upEv: PointerEvent) => {
      cleanup(upEv.pointerId);
      this.updateScrollState();
    };

    this.activeThumbCleanup = detach;
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  setEquipmentFilter(filter: string): void {
    this.selectedEquipment.set(filter);
    this.scheduleScrollUpdate(50);
  }

  async askAiRecommendation(): Promise<void> {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to ask AI Coach for a recommendation.');
      return;
    }

    const availableCandidates = this.visibleSubstitutes()
      .filter((item) => item.exercise.id !== this.currentExercise.id && item.injuryRisk !== 'excluded')
      .slice(0, 15);

    if (availableCandidates.length === 0) {
      await this.toastService.info('No eligible candidate exercises found to recommend.');
      return;
    }

    this.aiRecommending.set(true);
    this.cdr.markForCheck();

    try {
      const payload = {
        currentExercise: {
          name_en: this.currentExercise.name_en,
          primary_muscles: this.currentExercise.primary_muscles || [],
          equipment: this.currentExercise.equipment,
          mechanic: this.currentExercise.mechanic,
          tags: this.currentExercise.tags || [],
        },
        candidateExercises: availableCandidates.map((item) => ({
          id: item.exercise.id,
          name_en: item.exercise.name_en,
          primary_muscles: item.exercise.primary_muscles || [],
          equipment: item.exercise.equipment,
          mechanic: item.exercise.mechanic,
          tags: item.exercise.tags || [],
        })),
        injuryAreas: this.activeInjuries(),
        equipmentFilter: this.selectedEquipment(),
      };

      const result = await this.aiService.recommendExerciseSwap(payload);
      if (result) {
        this.aiRecommendation.set(result);

        // Find the recommended exercise in our candidates and select it automatically
        const matched = availableCandidates.find(
          (item) => item.exercise.id === result.recommendedExerciseId
        );
        if (matched) {
          this.selectExercise(matched.exercise);
          // Highlight with AI Badge
          matched.matchReason = result.matchReason || 'AI Coach Choice';
        }
        await this.toastService.success(`AI Coach recommends: ${result.recommendedExerciseName}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI Coach recommendation failed.';
      await this.toastService.error(msg);
    } finally {
      this.aiRecommending.set(false);
      this.cdr.markForCheck();
    }
  }

  selectExercise(exercise: DbExercise): void {
    this.selectedExercise.set(exercise);
  }

  confirmSwap(): void {
    const selected = this.selectedExercise();
    if (!selected || selected.id === this.currentExercise.id) return;

    void this.modalCtrl.dismiss({
      swappedExercise: selected,
    });
  }

  dismiss(): void {
    void this.modalCtrl.dismiss();
  }

  getThumbUrl(ex: DbExercise): string {
    return getExerciseThumb(ex);
  }

  formatMuscles(muscles?: string[]): string {
    if (!muscles || muscles.length === 0) return 'Any Target';
    return formatMuscleList(muscles).join(', ');
  }

  formatEquipment(equipment?: string | null): string {
    if (!equipment) return 'Bodyweight';
    return formatEquipmentName(equipment);
  }

  capitalize(s: string): string {
    if (!s) return '';
    return s
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }
}
