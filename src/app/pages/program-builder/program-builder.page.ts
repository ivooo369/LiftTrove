import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators, FormArray } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ModalController, NavController } from '@ionic/angular';
import { ProgramService, NewProgramData, ProgramGeneratorService } from '../../services/program.service';
import { ToastService } from '../../services/toast.service';
import { AuthService } from '../../services/auth.service';
import { AiService } from '../../services/ai.service';
import {
  DbExercise,
  DbDayWithExercises,
  DbWorkoutProgram,
  GeneratorSettings,
} from '../../models/database.types';
import { ExercisePickerModalComponent } from '../../components/exercise-picker-modal/exercise-picker-modal.component';
import { ProgramPreviewModalComponent } from '../../components/program-preview-modal/program-preview-modal.component';
import { GeneratedProgram, GeneratorSettings as GeneratorSettingsType, VolumeLevel, computeVolumeTargets, SplitVariant, getSplitVariant, getPrimaryVariant, getSplitConfig, getSplitKeysInOrder, getSplitsInOrder, SplitConfig, SplitType } from '../../services/program-generator/models/generator.types';
import {
  INJURY_PROFILE_OPTIONS,
  InjuryArea,
  InjuryProfileOption,
  getInjuryProfileLabel,
  normalizeInjuryExclusions,
} from '../../services/program-generator/selection/injury-rules';
import { trigger, transition, style, animate } from '@angular/animations';

export interface BuilderDay {
  id?: string;
  day_name: string;
  exercises: DbExercise[];
  sets: Record<string, number>;
  reps: Record<string, string>;
  rest_seconds: Record<string, number>;
  notes: Record<string, string>;
}

const DEFAULT_GOALS: string[] = [
  'strength',
  'hypertrophy',
  'fat-loss',
  'endurance',
  'power',
  'general-fitness',
];
const DEFAULT_DIFFICULTY: ('beginner' | 'intermediate' | 'expert')[] = [
  'beginner',
  'intermediate',
  'expert',
];
const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Distributes workout days evenly across the 7-day week by training frequency.
 */
function getDistributedDays(daysCount: number): string[] {
  if (daysCount >= 7) return DAYS_OF_WEEK;
  if (daysCount <= 0) return [];

  // Day indices by weekly frequency (0 = Monday)
  const distributions: Record<number, number[]> = {
    1: [2],              // Wed
    2: [0, 3],           // Mon, Thu
    3: [0, 2, 4],        // Mon, Wed, Fri
    4: [0, 1, 3, 4],     // Mon, Tue, Thu, Fri
    5: [0, 1, 2, 3, 4],  // Mon-Fri
    6: [0, 1, 2, 3, 4, 5], // Mon-Sat
  };

  const indices = distributions[daysCount];
  if (!indices) return DAYS_OF_WEEK.slice(0, daysCount);

  return indices.map(i => DAYS_OF_WEEK[i]);
}

const GOAL_DESCRIPTIONS: Record<string, string> = {
  strength: 'heavier weights, fewer reps',
  hypertrophy: 'muscle growth, moderate reps',
  'fat-loss': 'burn calories, higher volume',
  endurance: 'lighter weights, more reps',
  power: 'explosive, low reps',
  'general-fitness': 'balanced mix',
};

const ONE_REP_MAX_FIELDS = [
  { key: 'bench_press', label: 'Bench Press' },
  { key: 'squat', label: 'Squat' },
  { key: 'deadlift', label: 'Deadlift' },
  { key: 'overhead_press', label: 'Overhead Press' },
  { key: 'barbell_row', label: 'Barbell Row' },
  { key: 'pull_up', label: 'Pull-Up (max reps)' },
];

const VOLUME_MUSCLE_LIST = [
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'biceps', label: 'Biceps' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'quads', label: 'Quads' },
  { key: 'hamstrings', label: 'Hamstrings' },
  { key: 'glutes', label: 'Glutes' },
  { key: 'calves', label: 'Calves' },
  { key: 'abs', label: 'Abs' },
];

const SPLIT_TEMPLATES: Record<NonNullable<GeneratorSettings['split_type']>, string[]> = {
  ppl: ['Push Day', 'Pull Day', 'Legs Day'],
  'upper-lower': ['Upper Body A', 'Lower Body A', 'Upper Body B', 'Lower Body B'],
  'full-body': ['Full Body Day 1', 'Full Body Day 2', 'Full Body Day 3'],
  arnold: [
    'Chest & Back Day 1',
    'Shoulders & Arms Day 2',
    'Legs Day 3',
    'Chest & Back Day 4',
    'Shoulders & Arms Day 5',
    'Legs Day 6',
  ],
  phul: ['Upper Power', 'Lower Power', 'Upper Hypertrophy', 'Lower Hypertrophy'],
  bro: ['Chest Day', 'Back Day', 'Shoulder Day', 'Leg Day', 'Arm Day'],
};

interface Step {
  title: string;
  desc: string;
}

const STEPS: Step[] = [
  { title: 'Basics', desc: 'Title, Goal, Level, Schedule, Split' },
  { title: 'Equipment', desc: 'Gym gear and fallbacks' },
  { title: 'Advanced', desc: 'Progression, volume, exercise style' },
  { title: 'Review', desc: 'Preview & generate your program' },
];

@Component({
  selector: 'app-program-builder',
  templateUrl: './program-builder.page.html',
  styleUrls: ['./program-builder.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(8px)' }),
        animate('200ms ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ]),
  ],
})
export class ProgramBuilderPage implements OnInit {
form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(100)]],
    description: [''],

    goal_category: this.fb.control(['hypertrophy'], { nonNullable: true }),
    difficulty: ['intermediate' as 'beginner' | 'intermediate' | 'expert'],
    selected_days: [[] as string[]],
    split_type: ['ppl' as NonNullable<GeneratorSettings['split_type']>],
    split_variant: ['ppl-6' as string],
    session_time_minutes: [60],

    one_rep_max: this.fb.group({
      bench_press: [''],
      squat: [''],
      deadlift: [''],
      overhead_press: [''],
      barbell_row: [''],
      pull_up: [''],
    }),

    equipment: [[] as string[]],
    focus_muscles: [[] as string[]],

    volume_level: ['medium' as VolumeLevel],
    volume_targets: this.fb.group({
      chest: [12, [Validators.min(0), Validators.max(25)]],
      back: [14, [Validators.min(0), Validators.max(25)]],
      shoulders: [10, [Validators.min(0), Validators.max(25)]],
      biceps: [8, [Validators.min(0), Validators.max(25)]],
      triceps: [8, [Validators.min(0), Validators.max(25)]],
      quads: [12, [Validators.min(0), Validators.max(25)]],
      hamstrings: [10, [Validators.min(0), Validators.max(25)]],
      glutes: [10, [Validators.min(0), Validators.max(25)]],
      calves: [10, [Validators.min(0), Validators.max(25)]],
      abs: [6, [Validators.min(0), Validators.max(25)]],
    }),

    excluded_movements: [[] as string[]],
    has_partner: [false],
    is_public: [true],
  });

  readonly goals = DEFAULT_GOALS;
  readonly difficulties = DEFAULT_DIFFICULTY;
  readonly daysOfWeek = DAYS_OF_WEEK;
  readonly oneRepMaxFields = ONE_REP_MAX_FIELDS;
  readonly volumeMuscleList = VOLUME_MUSCLE_LIST;

  readonly EQUIPMENT_CATEGORIES: {
    label: string;
    items: string[];
    alwaysAvailable: boolean;
    primary?: boolean;
  }[] = [
    {
      label: 'Essentials',
      items: ['bodyweight', 'barbell', 'dumbbell', 'flat-bench', 'pull-up-bar'],
      alwaysAvailable: true,
      primary: true,
    },
    {
      label: 'Common Additions',
      items: ['incline-bench', 'kettlebells', 'bands', 'cable', 'dip-station', 'plates', 'e-z-bar'],
      alwaysAvailable: false,
      primary: true,
    },
    {
      label: 'Benches & Racks',
      items: ['decline-bench', 'preacher-bench', 'parallel-bars', 'rings', 'suspension-trx', 'landmine'],
      alwaysAvailable: false,
    },
    {
      label: 'Plate-Loaded Machines',
      items: ['smith-machine', 'leverage-machine', 'leg-press', 'hack-squat'],
      alwaysAvailable: false,
    },
    {
      label: 'Selectorized Machines',
      items: [
        'chest-press', 'leg-curl', 'leg-extension', 'shoulder-press',
        'seated-row', 'pec-fly', 'calf-machine', 'ab-machine',
        'back-extension', 'reverse-hyper', 'thigh-abductor', 'thigh-adductor',
        'bicep-curl-machine', 'triceps-extension-machine', 'dip-machine', 'glute-ham-raise'
      ],
      alwaysAvailable: false,
    },
    {
      label: 'Cable Attachments',
      items: ['rope'],
      alwaysAvailable: false,
    },
    {
      label: 'Cardio',
      items: ['treadmill', 'stationary-bike', 'rowing-machine', 'elliptical', 'stairmaster'],
      alwaysAvailable: false,
    },
    {
      label: 'Specialty',
      items: ['sled', 'battle-ropes', 'chains', 'medicine-ball', 'stability-ball', 'foam-roll'],
      alwaysAvailable: false,
    },
  ];

  readonly MUSCLE_TAGS = [
    'chest',
    'back',
    'shoulders',
    'biceps',
    'triceps',
    'quads',
    'hamstrings',
    'glutes',
    'abs',
    'calves',
  ];

  readonly injuryOptions = INJURY_PROFILE_OPTIONS;

  loading = false;
  saving = false;
  generating = false;
  isAiParsing = false;
  aiPromptText = '';
  readonly aiPromptSuggestions: string[] = [
    '4-day dumbbell-only upper/lower focusing on shoulders and arms, 45 min',
    '3-day full body strength & hypertrophy, barbell only',
    '6-day PPL high volume bodybuilding routine',
    '4-day upper/lower focusing on chest and back, 60 mins',
  ];

  isEditMode = false;
  programId: string | null = null;

  generatedProgram: GeneratedProgram | null = null;
  previewModalOpen = false;

  readonly steps = STEPS;
  currentStep = 0;

  constructor(
    private fb: FormBuilder,
    private programService: ProgramService,
    private router: Router,
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private modalCtrl: ModalController,
    private toastService: ToastService,
    private authService: AuthService,
    private generatorService: ProgramGeneratorService,
    private aiService: AiService,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    const urlSegments = this.route.snapshot.url.map((s) => s.path);

    const isNew = urlSegments.includes('new');

    if (isNew) {
      this.isEditMode = false;
      await this.loadUserEquipment();
      const promptParam = this.route.snapshot.queryParamMap.get('prompt');
      if (promptParam) {
        this.aiPromptText = promptParam;
        setTimeout(() => {
          void this.applyAiPrompt(promptParam);
        }, 150);
      }
      return;
    }

    if (id) {
      this.isEditMode = true;
      this.programId = id;
      void this.loadProgram(id);
    }
  }

  private async loadUserEquipment(): Promise<void> {
    const user = this.authService.user;
    const meta = user?.user_metadata as Record<string, unknown> | undefined;
    const equipment = (meta?.['equipment'] as string[]) ?? ['bodyweight'];
    if (equipment.length) {
      this.form.patchValue({ equipment });
    }
  }

  goToStep(index: number) {
    if (index >= 0 && index < this.steps.length) {
      this.currentStep = index;
    }
  }

  nextStep() {
    if (this.currentStep < this.steps.length - 1) {
      this.currentStep++;
    }
  }

  prevStep() {
    if (this.currentStep > 0) {
      this.currentStep--;
    }
  }

  goalTagsDisplay(): string {
    const tags = this.goalTags;
    if (!tags || tags.length === 0) return 'None';
    return tags.map(g => this.goalLabel(g)).join(', ');
  }

  get stepProgress(): string {
    return `${(this.currentStep / (this.steps.length - 1)) * 100}%`;
  }

  isStepValid(index: number): boolean {
    switch (index) {
      case 0: // Basics
        return !!this.form.value.title &&
               this.form.value.title.trim().length > 0 &&
               this.goalTags.length > 0 &&
               this.selectedDaysCount() === this.getDaysPerWeek();
      case 1: // Equipment
        return this.equipmentList.length > 0;
      case 2: // Advanced - valid only if visited (optional content)
        return this.currentStep > 2;
      case 3: // Review - valid if can generate
        return this.canGenerate();
      default:
        return false;
    }
  }

  isStepCompleted(index: number): boolean {
    return this.currentStep > index && this.isStepValid(index);
  }

  getStepIcon(index: number): string {
    if (this.isStepCompleted(index)) return 'checkmark';
    return String(index + 1);
  }

  async loadProgram(id: string) {
    this.loading = true;
    try {
      const program = await this.programService.getProgramById(id);

      this.form.patchValue({
        title: program.title,
        description: program.description,
        difficulty: program.difficulty,
        goal_category: program.goal_category,
        is_public: program.is_public,
      });

if (program.generator_settings) {
        const gs = program.generator_settings;
        const sessionTime = gs.session_time_minutes ?? 60;
        const isPerDay = typeof sessionTime === 'object';
        // Support old format with days_per_week, new format with split_variant
        const splitVariant = gs.split_variant ?? this.deriveVariantFromDays(gs.split_type ?? 'ppl', gs.days_per_week ?? 4);
        this.form.patchValue({
          split_variant: splitVariant,
          selected_days: gs.selected_days ?? [],
          split_type: gs.split_type ?? 'ppl',
          session_time_minutes: sessionTime,
          equipment: gs.equipment ?? ['bodyweight'],
          focus_muscles: gs.focus_muscles ?? [],
          excluded_movements: normalizeInjuryExclusions(gs.excluded_movements),
          has_partner: !!gs.has_partner,
        });

        if (gs.one_rep_max) {
          const irm = gs.one_rep_max;
          this.form.patchValue({
            one_rep_max: {
              bench_press: String(irm['bench_press'] ?? ''),
              squat: String(irm['squat'] ?? ''),
              deadlift: String(irm['deadlift'] ?? ''),
              overhead_press: String(irm['overhead_press'] ?? ''),
              barbell_row: String(irm['barbell_row'] ?? ''),
              pull_up: String(irm['pull_up'] ?? ''),
            },
          });
        }

      if (gs.volume_level) {
        this.form.get('volume_level')?.setValue(gs.volume_level);
      }
      if (gs.volume_targets) {
        // Custom volume targets loaded
      }
    }
  } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to load program.');
      this.navCtrl.back();
    } finally {
      this.loading = false;
    }
  }

  private buildDayFromDb(day: DbDayWithExercises): BuilderDay {
    const exercises: DbExercise[] = [];
    const sets: Record<string, number> = {};
    const reps: Record<string, string> = {};
    const rest_seconds: Record<string, number> = {};
    const notes: Record<string, string> = {};

    for (const ex of day.exercises || []) {
      const dbEx = ex.exercise;
      if (dbEx) {
        exercises.push(dbEx);
        sets[dbEx.id] = ex.sets || 3;
        reps[dbEx.id] = ex.reps || '8-12';
        rest_seconds[dbEx.id] = ex.rest_seconds || 90;
        notes[dbEx.id] = ex.notes || '';
      }
    }

    return {
      id: day.id,
      day_name: day.day_name,
      exercises,
      sets,
      reps,
      rest_seconds,
      notes,
    };
  }

  onSplitVariantChange(variantKey: string | null | undefined) {
    if (!variantKey) return;
    const splitType = this.form.value.split_type as string;
    const variant = getSplitVariant(splitType as any, variantKey);
    const daysCount = variant?.daysPerWeek ?? 4;
    this.form.patchValue({ split_variant: variantKey });
    this.form.patchValue({
      selected_days: getDistributedDays(daysCount),
    });
  }

  onSplitChange() {
  }

  getAllEquipmentItems(): string[] {
    const items: string[] = [];
    for (const cat of this.EQUIPMENT_CATEGORIES) {
      items.push(...cat.items);
    }
    return items;
  }

  onEquipmentToggle(item: string) {
    const current = this.form.get('equipment')?.value as string[] | null;
    const arr = current ?? ['bodyweight'];
    if (arr.includes(item)) {
      this.form.patchValue({ equipment: arr.filter((i) => i !== item) });
    } else {
      this.form.patchValue({ equipment: [...arr, item] });
    }
  }

  isEquipmentSelected(item: string): boolean {
    if (item === 'bodyweight') return true;
    return (this.form.get('equipment')?.value as string[] | null ?? []).includes(item);
  }

  onFocusTag(goal: string) {
    const current = this.form.get('focus_muscles')?.value as string[] | null;
    const arr = current ?? [];
    if (arr.includes(goal)) {
      this.form.patchValue({ focus_muscles: arr.filter((g) => g !== goal) });
    } else {
      this.form.patchValue({ focus_muscles: [...arr, goal] });
    }
  }

  isFocusSelected(goal: string): boolean {
    return (this.form.get('focus_muscles')?.value as string[] | null ?? []).includes(goal);
  }

  onInjuryTag(tag: InjuryArea) {
    const normalized = normalizeInjuryExclusions(this.form.get('excluded_movements')?.value as string[] | null);
    if (normalized.includes(tag)) {
      this.form.patchValue({ excluded_movements: normalized.filter((t) => t !== tag) });
    } else {
      this.form.patchValue({ excluded_movements: [...normalized, tag] });
    }
  }

  isInjurySelected(tag: InjuryArea): boolean {
    return normalizeInjuryExclusions(this.form.get('excluded_movements')?.value as string[] | null).includes(tag);
  }

  get selectedInjuryOptions(): readonly InjuryProfileOption[] {
    const active = new Set(normalizeInjuryExclusions(this.form.get('excluded_movements')?.value as string[] | null));
    return this.injuryOptions.filter((opt) => active.has(opt.id));
  }

  setPartner(hasPartner: boolean): void {
    this.form.patchValue({ has_partner: hasPartner });
    this.cdr.markForCheck();
  }

  onDayToggle(day: string) {
    const current = this.form.get('selected_days')?.value as string[] | null;
    const arr = current ?? [];
    const maxDays = this.getDaysPerWeek();
    if (arr.includes(day)) {
      this.form.patchValue({ selected_days: arr.filter((d) => d !== day) });
    } else if (arr.length < maxDays) {
      this.form.patchValue({ selected_days: [...arr, day] });
    }
  }

  isDaySelected(day: string): boolean {
    return (this.form.get('selected_days')?.value as string[] | null ?? []).includes(day);
  }

  onGoalToggle(goal: string) {
    const current = this.form.get('goal_category')?.value as string[] | null;
    const arr = current ?? [];
    if (arr.includes(goal)) {
      this.form.patchValue({ goal_category: arr.filter((g) => g !== goal) });
    } else if (arr.length < 3) {
      this.form.patchValue({ goal_category: [...arr, goal] });
    }
  }

  isSelectedGoal(goal: string): boolean {
    return (this.form.get('goal_category')?.value as string[] | null ?? []).includes(goal);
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

  goalDescription(goal: string): string {
    return GOAL_DESCRIPTIONS[goal] ?? '';
  }

  difficultyLabel(diff: string | null | undefined): string {
    if (!diff) return '';
    return diff.charAt(0).toUpperCase() + diff.slice(1);
  }

  splitLabel(split: string | null | undefined): string {
    if (!split) return '';
    const labels: Record<string, string> = {
      ppl: 'Push/Pull/Legs',
      'upper-lower': 'Upper/Lower',
      'full-body': 'Full Body',
      arnold: 'Arnold Split',
      phul: 'PHUL',
      bro: 'Bro Split',
    };
    return labels[split] ?? split;
  }

  splitSubtitle(split: string | null | undefined): string {
    if (!split) return '';
    const labels: Record<string, string> = {
      ppl: 'High volume per muscle',
      'upper-lower': 'Balanced recovery',
      'full-body': 'Beginner friendly',
      arnold: 'Antagonist supersets, upper focus',
      phul: 'Power + hypertrophy combined',
      bro: 'One muscle per day',
    };
    return labels[split] ?? '';
  }

  selectSplit(split: string) {
    this.form.controls.split_type.setValue(
      split as NonNullable<GeneratorSettings['split_type']>
    );
    const primaryVariant = getPrimaryVariant(split as any);
    if (primaryVariant) {
      this.form.controls.split_variant.setValue(primaryVariant.key);
      const daysCount = primaryVariant.daysPerWeek;
      this.form.patchValue({
        selected_days: getDistributedDays(daysCount),
      });
    }
    this.onSplitChange();
  }

  
  get goalTags(): string[] {
    return this.form.get('goal_category')?.value as string[] | null ?? [];
  }

  get equipmentList(): string[] {
    return this.form.get('equipment')?.value as string[] | null ?? [];
  }

  get daysPerWeek(): number {
    return this.getDaysPerWeek();
  }

  selectedDaysCount(): number {
    return (this.form.get('selected_days')?.value as string[] | null ?? []).length;
  }

  isDayLimitReached(): boolean {
    return this.selectedDaysCount() >= this.daysPerWeek;
  }

  getOneRepMaxValue(key: string): string {
    return (this.form.get('one_rep_max')?.get(key)?.value as string) ?? '';
  }

  getOneRepMaxCtrl(key: string): FormControl {
    return this.form.get('one_rep_max')?.get(key) as FormControl;
  }

  getVolumeCtrl(key: string): FormControl {
    return this.form.get('volume_targets')?.get(key) as FormControl;
  }

  getVolumeValue(key: string): number {
    return this.form.get('volume_targets')?.get(key)?.value as number ?? 0;
  }

  getTrainingDays(): string[] {
    const selectedDays = this.form.value.selected_days as string[] | null ?? [];
    const splitType = this.form.value.split_type as string;
    const daysPerWeek = this.getDaysPerWeek();
    
    if (selectedDays.length > 0) {
      return selectedDays;
    }
    
    // Fallback to split template days
    const preview = this.getSplitDaysPreview(splitType);
    return preview.slice(0, daysPerWeek).map(d => d.split(' ')[0]);
  }

  get dayOptions(): number[] {
    return [1, 2, 3, 4, 5, 6, 7];
  }

  splitIcon(split: string): string {
    const icons: Record<string, string> = {
      ppl: 'repeat-outline',
      'upper-lower': 'swap-horizontal-outline',
      'full-body': 'body-outline',
      arnold: 'body-outline',
      phul: 'flash-outline',
      bro: 'dumbbell-outline',
    };
    return icons[split] ?? 'grid-outline';
  }

  goalIcon(goal: string): string {
    const icons: Record<string, string> = {
      strength: 'barbell-outline',
      hypertrophy: 'fitness-outline',
      'fat-loss': 'flame-outline',
      endurance: 'timer-outline',
      power: 'flash-outline',
      'general-fitness': 'pulse-outline',
    };
    return icons[goal] ?? 'fitness-outline';
  }

  getSplitDaysPreview(split: string | null | undefined): string[] {
    if (!split) return [];
    const map: Record<string, string[]> = {
      ppl: ['Push', 'Pull', 'Legs'],
      'upper-lower': ['Upper A', 'Lower A', 'Upper B', 'Lower B'],
      'full-body': ['Full Body 1', 'Full Body 2', 'Full Body 3'],
      arnold: ['Chest & Back', 'Shoulders & Arms', 'Legs'],
      phul: ['Upper Power', 'Lower Power', 'Upper Hyp.', 'Lower Hyp.'],
      bro: ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms'],
    };
    return map[split] ?? [];
  }

  getSplitVariants(split: string | null | undefined): SplitVariant[] {
    if (!split) return [];
    const config = getSplitConfig(split as any);
    return config.variants;
  }

  getSplitKeysInOrder(): SplitType[] {
    return getSplitKeysInOrder();
  }

  getSplitConfigsInOrder(): SplitConfig[] {
    return getSplitsInOrder();
  }

  getVariantLabel(variantKey: string | null | undefined): string {
    if (!variantKey) return '';
    const split = this.form.value.split_type as string;
    const variant = getSplitVariant(split as any, variantKey);
    return variant?.label ?? variantKey;
  }

  getVariantDays(variantKey: string | null | undefined): number {
    if (!variantKey) return 0;
    const split = this.form.value.split_type as string;
    const variant = getSplitVariant(split as any, variantKey);
    return variant?.daysPerWeek ?? 0;
  }

  onVolumeLevelChange(event: any): void {
    const level = event.detail.value;
    this.form.controls.volume_level.setValue(level);
    this.updateVolumeTargetsFromComputed();
  }

  private updateVolumeTargetsFromComputed(): void {
    const volumeTargetsCtrl = this.form.get('volume_targets');
    if (!volumeTargetsCtrl) return;

    const goals = this.form.value.goal_category as string[] | null ?? ['hypertrophy'];
    const split = this.form.value.split_type as string;
    const volumeLevel = (this.form.value.volume_level as 'low' | 'medium' | 'high') ?? 'medium';
    const difficulty = (this.form.value.difficulty as 'beginner' | 'intermediate' | 'expert') ?? 'intermediate';
    const focusMuscles = this.form.value.focus_muscles as string[] | null ?? undefined;

    const targets = computeVolumeTargets(
      goals[0] as any,
      split as any,
      volumeLevel,
      difficulty,
      undefined,
      focusMuscles
    );

    for (const muscle of this.volumeMuscleList) {
      const ctrl = volumeTargetsCtrl.get(muscle.key);
      if (ctrl) {
        ctrl.setValue(targets[muscle.key as keyof typeof targets] ?? 0, { emitEvent: false });
      }
    }
  }

  toggleAdvancedVolume(): void {
    this.showAdvancedVolume = !this.showAdvancedVolume;
  }

  getPrimaryGoal(): string {
    const goals = this.form.value.goal_category as string[] | null ?? [];
    return this.goalLabel(goals[0] ?? 'hypertrophy');
  }

  getComputedVolume(muscleKey: string): number {
    const goals = this.form.value.goal_category as string[] | null ?? ['hypertrophy'];
    const split = this.form.value.split_type as string;
    const volumeLevel = (this.form.value.volume_level as 'low' | 'medium' | 'high') ?? 'medium';
    const difficulty = (this.form.value.difficulty as 'beginner' | 'intermediate' | 'expert') ?? 'intermediate';
    const focusMuscles = this.form.value.focus_muscles as string[] | null ?? undefined;
    
    const targets = computeVolumeTargets(
      goals[0] as any,
      split as any,
      volumeLevel,
      this.form.value.difficulty as any,
      undefined,
      focusMuscles
    );
    return targets[muscleKey as keyof typeof targets] ?? 0;
  }

  showAdvancedVolume = true;

  getVolumeStatus(value: number): { status: 'low' | 'optimal' | 'high'; label: string; percent: number } {
    const percent = Math.min(100, Math.round((value / 25) * 100));
    if (value < 8) {
      return { status: 'low', label: 'Maintenance', percent };
    } else if (value <= 16) {
      return { status: 'optimal', label: 'Optimal Growth', percent };
    } else {
      return { status: 'high', label: 'High Volume', percent };
    }
  }

  get sbdTotal(): number {
    const b = Number(this.form.value.one_rep_max?.bench_press) || 0;
    const s = Number(this.form.value.one_rep_max?.squat) || 0;
    const d = Number(this.form.value.one_rep_max?.deadlift) || 0;
    return b + s + d;
  }

  get totalWeeklySets(): number {
    const vols = this.form.value.volume_targets;
    if (!vols) return 0;
    return Object.values(vols).reduce((acc: number, v) => acc + (Number(v) || 0), 0);
  }

  get equipmentTier(): string {
    const count = this.equipmentList.length;
    if (count >= 12) return 'Commercial Gym';
    if (count >= 5) return 'Home Gym';
    if (count >= 2) return 'Minimal Setup';
    return 'Bodyweight Only';
  }

  get hasOneRM(): boolean {
    const irm = this.form.value.one_rep_max as Record<string, string | null> | null;
    return irm ? Object.keys(irm).some(k => irm[k]) : false;
  }

  get volumeLevelLabel(): string {
    const v = this.form.value.volume_level ?? 'medium';
    return v.charAt(0).toUpperCase() + v.slice(1);
  }

  capitalize(v: string): string {
    if (!v) return '';
    return v.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  get excludedMovementsList(): string {
    const arr = this.form.value.excluded_movements as string[] | null;
    if (!arr?.length) return 'None';
    const labels = Array.from(new Set(arr.map((m) => getInjuryProfileLabel(m))));
    return labels.join(', ');
  }

  get focusMusclesList(): string {
    const arr = this.form.value.focus_muscles as string[] | null;
    return arr?.length ? arr.map((m) => this.capitalize(m)).join(', ') : 'None';
  }

  private buildGeneratorSettings(): GeneratorSettingsType {
    const f = this.form.value;
    const irmRaw = f.one_rep_max as Record<string, string> | null;
    const oneRepMax: Record<string, string | number> = {};
    for (const key of [
      'bench_press',
      'squat',
      'deadlift',
      'overhead_press',
      'barbell_row',
      'pull_up',
    ]) {
      const val = irmRaw?.[key];
      if (val !== '' && val !== undefined && val !== null) {
        oneRepMax[key] = isNaN(Number(val)) ? String(val) : Number(val);
      }
    }

    const volRaw = f.volume_targets as Record<string, number | null> | null;
    const volumeTargets: Record<string, number> = {};
    if (volRaw) {
      for (const key of Object.keys(volRaw)) {
        const val = volRaw[key];
        if (val !== null && val !== undefined) {
          volumeTargets[key] = val;
        }
      }
    }

    return {
      split_variant: f.split_variant ?? 'ppl-6',
      selected_days: f.selected_days ?? [],
      split_type: f.split_type ?? 'ppl',
      session_time_minutes: f.session_time_minutes ?? 60,
      one_rep_max: Object.keys(oneRepMax).length > 0 ? oneRepMax : undefined,
      equipment: f.equipment ?? ['bodyweight'],
      focus_muscles: f.focus_muscles ?? [],
      volume_level: f.volume_level ?? 'medium',
      volume_targets: volumeTargets,
      excluded_movements: normalizeInjuryExclusions(f.excluded_movements),
      has_partner: !!f.has_partner,
      difficulty: f.difficulty ?? 'intermediate',
      goal_category: (f.goal_category ?? ['hypertrophy']) as GeneratorSettingsType['goal_category'],
    };
  }

  canGenerate(): boolean {
    return this.form.valid;
  }

  get estimatedTotalExercises(): number {
    const daysPerWeek = this.getDaysPerWeek();
    const splitType = this.form.value.split_type as string;
    const difficulty = this.form.value.difficulty as string;

    const baseExercisesPerDay = difficulty === 'beginner' ? 3 : difficulty === 'intermediate' ? 4 : 5;
    return daysPerWeek * baseExercisesPerDay;
  }

  private getDaysPerWeek(): number {
    const splitType = this.form.value.split_type as string;
    const variantKey = this.form.value.split_variant as string;
    const variant = getSplitVariant(splitType as any, variantKey);
    return variant?.daysPerWeek ?? 4;
  }

  private deriveVariantFromDays(splitType: string, days: number): string {
    const config = getSplitConfig(splitType as any);
    const variant = config.variants.find(v => v.daysPerWeek === days);
    return variant?.key ?? config.variants[0].key;
  }

  private expandedCategories = new Set<string>([
    'My Equipment',
    'Essentials',
    'Common Additions',
    'Benches & Racks',
    'Plate-Loaded Machines',
    'Selectorized Machines',
    'Cable Attachments',
    'Cardio',
    'Specialty'
  ]);

  isCategoryExpanded(label: string): boolean {
    return this.expandedCategories.has(label);
  }

  toggleCategory(label: string): void {
    if (this.expandedCategories.has(label)) {
      this.expandedCategories.delete(label);
    } else {
      this.expandedCategories.add(label);
    }
    this.cdr.detectChanges();
  }

  formatEquipmentName(name: string): string {
    return name
      .split('-')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  hasProfileEquipment(): boolean {
    const equipment = this.form.get('equipment')?.value as string[] | null;
    return equipment !== null && equipment.length > 0;
  }

  getProfileEquipment(): string[] {
    const equipment = this.form.get('equipment')?.value as string[] | null;
    return equipment ?? ['bodyweight'];
  }

  async saveAsDraft() {
    if (this.form.invalid) {
      void this.toastService.error('Please fill in all required fields.');
      return;
    }

    this.saving = true;
    try {
      const formValue = this.form.value;
      const generatorSettings = this.buildGeneratorSettings();

      const programData: NewProgramData = {
        title: formValue.title ?? '',
        description: formValue.description ?? null,
        cover_color: '#6c5ce7',
        difficulty: formValue.difficulty ?? 'intermediate',
        goal_category: formValue.goal_category ?? [],
        is_public: !!formValue.is_public,
        generator_settings: generatorSettings,
        days: [],
      };

      let program: DbWorkoutProgram;

      if (this.isEditMode && this.programId) {
        program = await this.programService.updateProgram(this.programId, programData);
      } else {
        program = await this.programService.createProgram(programData);
      }

      await this.toastService.success(
        this.isEditMode ? 'Program updated!' : 'Program saved as draft!'
      );
      this.router.navigate(['/programs', program.id]);
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to save program.');
    } finally {
      this.saving = false;
    }
  }

  selectPromptSuggestion(suggestion: string): void {
    this.aiPromptText = suggestion;
    void this.applyAiPrompt(suggestion);
  }

  async applyAiPrompt(promptToUse?: string): Promise<void> {
    const prompt = (promptToUse ?? this.aiPromptText)?.trim();
    if (!prompt) {
      void this.toastService.error('Please enter a description for your workout routine.');
      return;
    }

    this.isAiParsing = true;
    this.cdr.markForCheck();

    try {
      const parsed = await this.aiService.parsePromptToProgram(prompt);
      if (!parsed) {
        return;
      }

      // 1. Ensure split_type is supported
      const validSplits: GeneratorSettings['split_type'][] = ['ppl', 'upper-lower', 'full-body', 'arnold', 'phul', 'bro'];
      const validSplit = (validSplits.includes(parsed.split_type)) ? parsed.split_type : 'ppl';

      // 2. Frequency, variant, and calendar days
      const daysCount = Math.max(1, Math.min(7, Number(parsed.days_per_week) || 4));
      const variantKey = this.deriveVariantFromDays(validSplit, daysCount);
      const distributedDays = getDistributedDays(daysCount);

      // 3. Resolve Equipment with strict Zero-Equipment / Bodyweight detection
      const lowerPrompt = prompt.toLowerCase();
      const isExplicitlyNoEquipment = [
        'no equipment',
        'dont have any equipment',
        "don't have any equipment",
        'dont have equipment',
        "don't have equipment",
        'zero equipment',
        'without equipment',
        'bodyweight only',
        'no weights',
        'no gear',
        'without weights',
      ].some(phrase => lowerPrompt.includes(phrase));

      let resolvedEquipment: string[] = ['bodyweight'];
      if (!isExplicitlyNoEquipment && Array.isArray(parsed.equipment) && parsed.equipment.length > 0) {
        resolvedEquipment = parsed.equipment;
      }

      // 4. Resolve Difficulty (support typos like 'begginer', 'easy to do')
      const isBeginnerPrompt = [
        'beginner',
        'begginer',
        'easy',
        'new to',
        'starter',
        'just starting',
      ].some(phrase => lowerPrompt.includes(phrase));
      const resolvedDifficulty = isBeginnerPrompt ? 'beginner' : (parsed.difficulty || 'intermediate');

      // 5. Resolve Focus Muscles
      let resolvedFocusMuscles = Array.isArray(parsed.focus_muscles) ? [...parsed.focus_muscles] : [];
      if (lowerPrompt.includes('upper body') && resolvedFocusMuscles.length === 0) {
        resolvedFocusMuscles = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];
      }

      // 6. Patch form values
      this.form.patchValue({
        title: parsed.title || this.form.value.title || 'AI Routine',
        split_type: validSplit,
        split_variant: variantKey,
        selected_days: distributedDays,
        difficulty: resolvedDifficulty,
        goal_category: Array.isArray(parsed.goal_category) && parsed.goal_category.length > 0
          ? parsed.goal_category
          : ['hypertrophy'],
        session_time_minutes: Number(parsed.session_time_minutes) || 45,
        equipment: resolvedEquipment,
        focus_muscles: resolvedFocusMuscles,
        volume_level: parsed.volume_level || 'medium',
      });

      // 7. Update muscle volume set recommendations
      this.updateVolumeTargetsFromComputed();
      this.cdr.markForCheck();

      if (parsed.summaryMessage) {
        void this.toastService.success(parsed.summaryMessage);
      }

      // 5. Generate routine and open modal preview
      await this.generateProgram();
    } catch (err: unknown) {
      console.error('[ProgramBuilder] AI Prompt error:', err);
      const msg = err instanceof Error ? err.message : 'Could not interpret routine prompt.';
      void this.toastService.error(msg);
    } finally {
      this.isAiParsing = false;
      this.cdr.markForCheck();
    }
  }

  async generateProgram() {
    if (!this.canGenerate()) {
      void this.toastService.error('Please fill in all required fields.');
      return;
    }

    const user = this.authService.user;
    if (!user) {
      await this.toastService.error('Please sign in to generate a program.');
      return;
    }

    this.generating = true;
    this.cdr.markForCheck();
    try {
      const settings = this.buildGeneratorSettings();
      this.generatedProgram = await this.generatorService.generate(settings, user.id);
      this.previewModalOpen = true;
      this.cdr.markForCheck();
    } catch (err) {
      console.error('[ProgramBuilder] Generation error:', err);
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to generate program.');
    } finally {
      this.generating = false;
      this.cdr.markForCheck();
    }
  }

  async regenerate() {
    if (!this.generatedProgram) return;

    const user = this.authService.user;
    if (!user) {
      await this.toastService.error('Please sign in to regenerate.');
      return;
    }

    this.generating = true;
    this.cdr.markForCheck();
    try {
      const settings = this.buildGeneratorSettings();
      const excludeIds = this.getUsedExerciseIds();
      this.generatedProgram = await this.generatorService.regenerate(settings, user.id, excludeIds);
      this.cdr.markForCheck();
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to regenerate program.');
    } finally {
      this.generating = false;
      this.cdr.markForCheck();
    }
  }

  private getUsedExerciseIds(): string[] {
    const ids = new Set<string>();
    for (const day of this.generatedProgram!.days) {
      for (const ex of day.exercises) {
        ids.add(ex.exercise.id);
      }
    }
    return Array.from(ids);
  }

  async saveGeneratedProgram() {
    if (!this.generatedProgram) return;

    const user = this.authService.user;
    if (!user) {
      await this.toastService.error('Please sign in to save the program.');
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const formValue = this.form.value;
      const generatorSettings = this.buildGeneratorSettings();

      const programData: NewProgramData = {
        title: this.generatedProgram.title || formValue.title || 'Custom Generated Program',
        description: this.generatedProgram.description || formValue.description || null,
        cover_color: '#6c5ce7',
        difficulty: (this.generatedProgram.generator_settings as any)?.difficulty || formValue.difficulty || 'intermediate',
        goal_category: formValue.goal_category ?? [],
        is_public: !!formValue.is_public,
        generator_settings: generatorSettings,
        days: this.generatedProgram.days.map((d) => ({ day_name: d.day_name })),
      };

      const program = await this.programService.createProgram(programData);
      await this.syncGeneratedProgramWithDb(program.id);

      // Reset state and close modal BEFORE navigating so the component
      // is not destroyed while saving=true is still bound to the template.
      this.saving = false;
      this.previewModalOpen = false;
      this.cdr.markForCheck();

      await this.toastService.success('Program created!');
      this.router.navigate(['/programs', program.id]);
    } catch (err) {
      await this.toastService.error(err instanceof Error ? err.message : 'Failed to save program.');
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  private async syncGeneratedProgramWithDb(programId: string) {
    if (!this.generatedProgram) return;

    const supabase = this.programService['supabaseService'].supabase;

    const { data: existingDays } = await supabase
      .from('workout_days')
      .select('id, day_name')
      .eq('program_id', programId)
      .order('day_order', { ascending: true });

    if (!existingDays || existingDays.length === 0) {
      throw new Error('No days found for program after creation');
    }

    const dayMap = new Map(existingDays.map((d) => [d.day_name, d.id]));

    // Build the full list of exercises to insert across all days in one batch
    const allExercises: {
      day_id: string;
      exercise_id: string;
      sets: number;
      reps: string;
      rest_seconds: number;
      notes: string | null;
      sort_order: number;
    }[] = [];

    for (const genDay of this.generatedProgram.days) {
      const dayId = dayMap.get(genDay.day_name);
      if (!dayId) {
        console.warn(`Day "${genDay.day_name}" not found in created program`);
        continue;
      }

      for (let j = 0; j < genDay.exercises.length; j++) {
        const genEx = genDay.exercises[j];
        allExercises.push({
          day_id: dayId,
          exercise_id: genEx.exercise.id,
          sets: Math.max(1, Math.round(genEx.sets)),
          reps: genEx.reps,
          rest_seconds: Math.max(15, Math.round(genEx.rest_seconds)),
          notes: genEx.notes ?? null,
          sort_order: j,
        });
      }
    }

    // Batch insert all exercises
    const BATCH_SIZE = 50;
    for (let i = 0; i < allExercises.length; i += BATCH_SIZE) {
      const batch = allExercises.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from('workout_exercises').insert(batch);
      if (error) {
        throw new Error(`Failed to insert exercises: ${error.message}`);
      }
    }
  }

  openInManualBuilder() {
    if (!this.generatedProgram) return;

    this.router.navigate(['/programs', 'manually'], {
      state: { generatedProgram: this.generatedProgram, formValue: this.form.value }
    });
  }

  onProgramUpdated(updated: GeneratedProgram) {
    this.generatedProgram = updated;
    this.cdr.markForCheck();
  }

  closePreview() {
    this.previewModalOpen = false;
    this.cdr.markForCheck();
  }

  navigateBack() {
    this.navCtrl.back();
  }
}
