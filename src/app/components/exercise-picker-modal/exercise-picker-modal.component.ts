import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';

import { IonicModule, ModalController } from '@ionic/angular';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { DbExercise, ExerciseFilterOptions } from '../../models/database.types';
import { ExerciseService, ExerciseQuery } from '../../services/exercise.service';
import { ExerciseCardComponent } from '../exercise-card/exercise-card.component';

@Component({
  selector: 'app-exercise-picker-modal',
  templateUrl: './exercise-picker-modal.component.html',
  styleUrls: ['./exercise-picker-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [IonicModule, ExerciseCardComponent],
})
export class ExercisePickerModalComponent implements OnInit, OnDestroy {
  @Input() excludeIds: string[] = [];

  readonly pageSize = 24;

  readonly exercises = signal<DbExercise[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal('');
  readonly selectedMuscle = signal<string | null>(null);
  readonly selectedEquipment = signal<string | null>(null);
  readonly sort = signal('popularity_desc');

  readonly filterOptions = signal<ExerciseFilterOptions>({
    muscles: [],
    secondaryMuscles: [],
    equipment: [],
    force: [],
    level: [],
    mechanic: [],
    category: [],
  });

  private search$ = new Subject<string>();
  private searchSub?: Subscription;
  private loadRequestId = 0;

  private readonly sortLookup: Record<string, { sortBy: string; sortAsc: boolean }> = {
    popularity_desc: { sortBy: 'popularity', sortAsc: false },
    name_asc: { sortBy: 'name', sortAsc: true },
  };

  constructor(
    private exerciseService: ExerciseService,
    private modalCtrl: ModalController
  ) {}

  ngOnInit() {
    this.searchSub = this.search$
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((value) => {
        this.search.set(value);
        void this.load(1);
      });
    void this.loadFilterOptions();
    void this.load(1);
  }

  ngOnDestroy() {
    this.searchSub?.unsubscribe();
  }

  onSearch(value: string | null | undefined) {
    this.search$.next(value ?? '');
  }

  async selectMuscle(muscle: string) {
    this.selectedMuscle.set(muscle);
    void this.load(1);
  }

  async selectEquipment(equipment: string) {
    this.selectedEquipment.set(equipment);
    void this.load(1);
  }

  clearMuscle() {
    this.selectedMuscle.set(null);
    void this.load(1);
  }

  clearEquipment() {
    this.selectedEquipment.set(null);
    void this.load(1);
  }

  clearAllFilters() {
    this.search.set('');
    this.selectedMuscle.set(null);
    this.selectedEquipment.set(null);
    void this.load(1);
  }

  get hasActiveFilters(): boolean {
    return this.search() !== '' || this.selectedMuscle() !== null || this.selectedEquipment() !== null;
  }

  async load(page: number) {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set(null);

    try {
      const sort = this.sortLookup[this.sort()] ?? { sortBy: 'name', sortAsc: true };

      const query: ExerciseQuery = {
        page,
        pageSize: this.pageSize,
        search: this.search(),
        muscle: this.selectedMuscle() ? [this.selectedMuscle()!] : [],
        secondaryMuscle: [],
        equipment: this.selectedEquipment() ? [this.selectedEquipment()!] : [],
        force: [],
        level: [],
        mechanic: [],
        category: [],
        sortBy: sort.sortBy,
        sortAsc: sort.sortAsc,
      };

      const result = await this.exerciseService.getExercises(query);
      const filtered = result.exercises.filter((ex) => !this.excludeIds.includes(ex.id));

      if (requestId !== this.loadRequestId) return;
      this.exercises.set(filtered);
      this.total.set(result.total);
    } catch (err) {
      if (requestId !== this.loadRequestId) return;
      this.error.set(err instanceof Error ? err.message : 'Failed to load exercises.');
    } finally {
      if (requestId === this.loadRequestId) {
        this.loading.set(false);
      }
    }
  }

  private async loadFilterOptions() {
    try {
      this.filterOptions.set(await this.exerciseService.getFilterOptions());
    } catch {
      // Filter options are optional
    }
  }

  pick(exercise: DbExercise) {
    this.modalCtrl.dismiss({ selected: exercise });
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  trackById(_index: number, exercise: DbExercise) {
    return exercise.id;
  }

  capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
