import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController, AlertController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ProfileService } from '../../services/profile.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { AiService } from '../../services/ai.service';
import { AchievementsService } from '../../services/achievements.service';
import { BillingService } from '../../services/billing.service';
import {
  REPDB_EQUIPMENT_CATEGORIES,
  equipmentIcon,
  formatEquipmentName,
} from '../../shared/equipment-icons';
import { getEquipmentImageUrl } from '../../shared/asset-urls';
import { validateCleanText } from '../../shared/content-moderation';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: false,
})
export class ProfilePage implements OnInit, OnDestroy {
  avatarUrl = '';
  busy:
    | 'save'
    | 'avatar'
    | 'remove'
    | 'password'
    | 'reset'
    | 'signout'
    | 'delete'
    | null = null;

  firstName = '';
  lastName = '';
  username = '';
  emailInput = '';
  bio = '';
  units = 'kg';
  gender = '';
  birthDate = '';
  height: number | null = null;
  heightFeet: number | null = null;
  heightInches: number | null = null;
  weight: number | null = null;
  isDatePickerOpen = false;
  tempBirthDate = '';
  readonly maxBirthDate = new Date().toISOString().split('T')[0];
  equipment: string[] = [];
  subscriptionTier: string | null = null;
  avatarLocked = false;
  usernameLocked = false;
  strikeCount = 0;
  bannedUntil: string | null = null;

  get isSuspended(): boolean {
    return !!this.bannedUntil && new Date(this.bannedUntil).getTime() > Date.now();
  }

  get suspendedUntilLabel(): string {
    if (!this.bannedUntil) return '';
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(this.bannedUntil));
    } catch {
      return this.bannedUntil.slice(0, 10);
    }
  }

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  resetSent = false;

  activeDropdown: 'units' | 'gender' | null = null;
  activeTab: 'profile' | 'science' | 'equipment' | 'security' = 'profile';

  setTab(tab: 'profile' | 'science' | 'equipment' | 'security'): void {
    this.activeTab = tab;
  }

  get selectedEquipmentCount(): number {
    return this.equipment ? this.equipment.length : 0;
  }

  readonly unitOptions = [
    { value: 'kg', label: 'Metric (kg, cm)', hint: 'e.g. 75 kg, 175 cm' },
    { value: 'lbs', label: 'Imperial (lbs, ft/in)', hint: 'e.g. 165 lbs, 5\'9"' },
  ];

  get unitsDisplay(): string {
    return this.units === 'lbs' ? 'Imperial (lbs, ft/in)' : 'Metric (kg, cm)';
  }

  readonly genderOptions = [
    { value: 'male', label: 'Male' },
    { value: 'female', label: 'Female' },
    { value: 'other', label: 'Other' },
  ];

  readonly equipmentCategories = REPDB_EQUIPMENT_CATEGORIES;

  expandedCategories = new Set<string>(['My Equipment']);

  private avatarSub?: Subscription;
  private querySub?: Subscription;
  private skipNextEnterReload = false;
  private initialLoadPromise: Promise<void> | null = null;
  private loaded: {
    first: string;
    last: string;
    username: string;
    email: string;
    bio: string;
    units: string;
    gender: string;
    birthDate: string;
    height: number | null;
    weight: number | null;
    equipment: string[];
  } = {
    first: '',
    last: '',
    username: '',
    email: '',
    bio: '',
    units: 'kg',
    gender: '',
    birthDate: '',
    height: null,
    weight: null,
    equipment: ['bodyweight'],
  };

  private onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.field-dropdown')) {
      return;
    }
    this.activeDropdown = null;
  };

  constructor(
    private route: ActivatedRoute,
    private authService: AuthService,
    private profileService: ProfileService,
    private supabaseService: SupabaseService,
    private navCtrl: NavController,
    private alertCtrl: AlertController,
    private toastService: ToastService,
    public aiService: AiService,
    public achievementsService: AchievementsService,
    public billingService: BillingService
  ) {}

  async ngOnInit() {
    document.addEventListener('click', this.onDocClick);
    this.avatarSub = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
    });
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab');
      if (tab === 'profile' || tab === 'science' || tab === 'equipment' || tab === 'security') {
        this.activeTab = tab;
      }
    });
    this.initialLoadPromise = this.initOrRefreshProfile(true);
    await this.initialLoadPromise;
  }

  async ionViewWillEnter() {
    if (this.skipNextEnterReload) {
      this.skipNextEnterReload = false;
      if (this.initialLoadPromise) {
        await this.initialLoadPromise;
      }
      return;
    }
    await this.initOrRefreshProfile(false);
  }

  private async initOrRefreshProfile(fromInit: boolean): Promise<void> {
    if (fromInit) {
      this.skipNextEnterReload = true;
    }
    const handledAuthParams = await this.handleAuthUrlParams();
    if (!fromInit && !handledAuthParams && (this.busy !== null || this.profileDirty)) {
      return;
    }
    await this.loadProfile(handledAuthParams);
  }

  async handleAuthUrlParams(): Promise<boolean> {
    const search = window.location.search;
    const hash = window.location.hash;

    const params = new URLSearchParams(search);
    const code = this.route.snapshot.queryParamMap.get('code') || params.get('code');
    const tokenHash = this.route.snapshot.queryParamMap.get('token_hash') || params.get('token_hash');
    const type = this.route.snapshot.queryParamMap.get('type') || params.get('type');

    let handled = false;

    if (code) {
      try {
        const { error } = await this.supabaseService.supabase.auth.exchangeCodeForSession(code);
        if (!error) {
          handled = true;
        } else {
          console.warn('exchangeCodeForSession error:', error.message);
        }
      } catch (err) {
        console.warn('exchangeCodeForSession failed:', err);
      }
    } else if (tokenHash) {
      try {
        const otpType = (type as any) || 'email_change';
        const { error } = await this.supabaseService.supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });
        if (!error) {
          handled = true;
        } else {
          console.warn('verifyOtp error:', error.message);
        }
      } catch (err) {
        console.warn('verifyOtp failed:', err);
      }
    } else if (hash && (hash.includes('access_token') || hash.includes('type=email_change'))) {
      handled = true;
    }

    if (handled) {
      // Clean query params / hash from address bar without reloading
      window.history.replaceState({}, document.title, window.location.origin + window.location.pathname);
      await this.toastService.success('Email confirmation processed!');
    }
    return handled;
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.onDocClick);
    this.avatarSub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  get user() {
    return this.authService.user;
  }

  get email() {
    return this.user?.email ?? '';
  }

  get pendingEmail(): string | null {
    return this.authService.pendingEmail;
  }

  get displayName() {
    const meta = this.user?.user_metadata;
    const name = meta?.['full_name'] ?? meta?.['username'] ?? '';
    if (typeof name === 'string' && name.trim()) return name.trim();
    if (this.username) return this.username;
    return 'Lifter';
  }

  get isLoggedIn() {
    return !!this.authService.session;
  }

  // True when the account can sign in with email + password. Google-only users
  // have no password yet, so they get a "set password" flow without the
  // current-password requirement.
  get hasPassword(): boolean {
    return (this.user?.identities ?? []).some(
      (identity) => identity.provider === 'email'
    );
  }

  get memberSince(): string {
    const created = this.user?.created_at;
    if (!created) {
      return '';
    }
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(created));
    } catch {
      return '';
    }
  }

  get genderLabel(): string {
    return (
      this.genderOptions.find((o) => o.value === this.gender)?.label ??
      'Prefer not to say'
    );
  }

  // --- Evidence-Based Physiological & Metabolic Calculations ---

  get athleteAge(): number | null {
    if (!this.birthDate) return null;
    const birth = new Date(this.birthDate);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age >= 10 && age <= 120 ? age : null;
  }

  /** Weight standardized to kg for physiological equations */
  get weightKg(): number | null {
    const w = Number(this.weight);
    if (!w || w <= 0 || isNaN(w)) return null;
    return this.units === 'lbs' ? Math.round(w * 0.45359237 * 10) / 10 : Math.round(w * 10) / 10;
  }

  /** Height standardized to cm for physiological equations */
  get heightCm(): number | null {
    const h = Number(this.height);
    if (!h || h <= 0 || isNaN(h)) return null;
    return this.units === 'lbs' ? Math.round(h * 2.54 * 10) / 10 : Math.round(h * 10) / 10;
  }

  /**
   * Body Mass Index (BMI) = kg / m^2
   * WHO Standard classification with athletic consideration
   */
  get bmi(): { value: number; label: string; classTag: string } | null {
    const w = this.weightKg;
    const h = this.heightCm;
    if (!w || !h || h <= 0) return null;
    const heightM = h / 100;
    const bmiVal = Math.round((w / (heightM * heightM)) * 10) / 10;
    if (bmiVal < 10 || bmiVal > 80) return null;

    let label = 'Normal weight';
    let classTag = 'bmi-normal';
    if (bmiVal < 18.5) {
      label = 'Underweight';
      classTag = 'bmi-under';
    } else if (bmiVal < 25) {
      label = 'Normal weight';
      classTag = 'bmi-normal';
    } else if (bmiVal < 30) {
      label = 'Overweight / Muscular';
      classTag = 'bmi-over';
    } else {
      label = 'Obese';
      classTag = 'bmi-obese';
    }

    return { value: bmiVal, label, classTag };
  }

  /**
   * Basal Metabolic Rate (BMR) using the Mifflin-St Jeor Equation (1990)
   * Statistically demonstrated as the gold standard predictive resting metabolic formula.
   */
  get bmr(): number | null {
    const w = this.weightKg;
    const h = this.heightCm;
    const age = this.athleteAge;
    if (!w || !h || age === null) return null;

    let genderOffset = -78;
    if (this.gender === 'male') genderOffset = 5;
    else if (this.gender === 'female') genderOffset = -161;

    const bmrVal = Math.round(10 * w + 6.25 * h - 5 * age + genderOffset);
    return bmrVal > 500 && bmrVal < 5000 ? bmrVal : null;
  }

  /**
   * Total Daily Energy Expenditure (TDEE)
   * Moderate activity multiplier (1.55) standard for 3-5 resistance training sessions / week
   */
  get tdee(): { maintenance: number; surplus: number; deficit: number } | null {
    const bmr = this.bmr;
    if (!bmr) return null;
    const maintenance = Math.round(bmr * 1.55);
    return {
      maintenance,
      surplus: maintenance + 300,
      deficit: Math.max(1200, maintenance - 400),
    };
  }

  /**
   * Evidence-based daily protein target range (Morton et al. 2018 BJSM meta-analysis)
   * 1.6 to 2.2 g/kg bodyweight (0.73 to 1.0 g/lb)
   */
  get proteinTarget(): { minGrams: number; maxGrams: number; unitStr: string } | null {
    const w = this.weightKg;
    if (!w) return null;
    const minGrams = Math.round(w * 1.6);
    const maxGrams = Math.round(w * 2.2);
    return {
      minGrams,
      maxGrams,
      unitStr: this.units === 'lbs' ? '0.73 - 1.0 g/lb' : '1.6 - 2.2 g/kg',
    };
  }

  /**
   * ACSM Hydration Guideline (35 - 40 ml / kg bodyweight per day)
   */
  get hydrationTarget(): { liters: string; flOz: string } | null {
    const w = this.weightKg;
    if (!w) return null;
    const minL = Math.round((w * 35) / 100) / 10;
    const maxL = Math.round((w * 40) / 100) / 10;
    const minOz = Math.round(minL * 33.814);
    const maxOz = Math.round(maxL * 33.814);
    return {
      liters: `${minL} - ${maxL} L/day`,
      flOz: `${minOz} - ${maxOz} fl oz/day`,
    };
  }

  get hasAnyPhysioStats(): boolean {
    return !!(this.birthDate || (this.height && Number(this.height) > 0) || (this.weight && Number(this.weight) > 0));
  }

  get profileDirty(): boolean {
    return (
      this.loaded.first !== this.firstName.trim() ||
      this.loaded.last !== this.lastName.trim() ||
      this.loaded.username !== this.username.trim() ||
      this.loaded.email !== this.emailInput.trim() ||
      this.loaded.bio !== (this.bio || '').trim() ||
      this.loaded.units !== this.units ||
      this.loaded.gender !== this.gender ||
      this.loaded.birthDate !== (this.birthDate || '') ||
      this.loaded.height !== (this.height != null && !isNaN(Number(this.height)) ? Number(this.height) : null) ||
      this.loaded.weight !== (this.weight != null && !isNaN(Number(this.weight)) ? Number(this.weight) : null) ||
      JSON.stringify([...this.loaded.equipment].sort()) !== JSON.stringify([...this.equipment].sort())
    );
  }

  async loadProfile(forceSessionRefresh = false) {
    if (forceSessionRefresh || !this.authService.session) {
      await this.authService.refreshSession();
    }

    const meta = (this.user?.user_metadata ?? {}) as Record<string, unknown>;
    const fullName = String(meta?.['full_name'] ?? '');
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    const first = parts[0] ?? '';
    const last = parts.slice(1).join(' ');
    this.firstName = first;
    this.lastName = last;
    this.username = String(meta?.['username'] ?? '');
    this.bio = String(meta?.['bio'] ?? '');
    this.emailInput = this.email;
    this.units = meta?.['units'] === 'lbs' ? 'lbs' : 'kg';
    this.gender =
      typeof meta?.['gender'] === 'string' ? (meta['gender'] as string) : '';
    this.birthDate = typeof meta?.['birth_date'] === 'string' ? (meta['birth_date'] as string) : '';
    this.height = meta?.['height'] != null && !isNaN(Number(meta['height'])) ? Number(meta['height']) : null;
    this.weight = meta?.['weight'] != null && !isNaN(Number(meta['weight'])) ? Number(meta['weight']) : null;
    const savedEq = meta?.['equipment'];
    this.equipment = Array.isArray(savedEq)
      ? (savedEq as string[]).filter((e) => e !== 'bodyweight')
      : [];

    // Also load freshest profile from database
    const userId = this.user?.id;
    if (userId) {
      try {
        const [prof] = await Promise.all([
          this.profileService.getProfileById(userId),
          this.aiService.loadCredits(userId),
          this.achievementsService.refreshContextStats(),
          this.billingService.refreshSubscriptionState(),
        ]);
        if (prof) {
          this.username = prof.username ?? '';
          this.bio = prof.bio ?? '';
          if (prof.birth_date) this.birthDate = prof.birth_date;
          if (prof.height != null) this.height = Number(prof.height);
          if (prof.weight != null) this.weight = Number(prof.weight);
          this.subscriptionTier = prof.subscription_tier ?? null;
          this.avatarLocked = !!prof.avatar_locked;
          this.usernameLocked = !!prof.username_locked;
          this.strikeCount = Number(prof.strike_count ?? 0);
          this.bannedUntil = prof.banned_until ?? null;
          if (this.avatarLocked) {
            this.avatarUrl = '';
          }
        }
      } catch (err) {
        console.warn('Could not fetch DB profile:', err);
      }
    }

    // If user has no username set yet, provide a clean handle suggestion from email prefix
    let hasUnsavedSuggestion = false;
    if (!this.username && this.email && !this.usernameLocked) {
      const suggested = this.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (suggested && suggested.length >= 3) {
        this.username = suggested;
        hasUnsavedSuggestion = true;
      }
    }

    if (this.units === 'lbs' && this.height != null && this.height > 0) {
      this.heightFeet = Math.floor(this.height / 12);
      this.heightInches = Math.round(this.height % 12);
    } else {
      this.heightFeet = null;
      this.heightInches = null;
    }

    this.loaded = {
      first,
      last,
      username: hasUnsavedSuggestion ? '' : this.username,
      email: this.email,
      bio: this.bio,
      units: this.units,
      gender: this.gender,
      birthDate: this.birthDate,
      height: this.height,
      weight: this.weight,
      equipment: [...this.equipment],
    };
  }

  get formattedBirthDate(): string {
    if (!this.birthDate) return '';
    const raw = this.birthDate.split('T')[0];
    const parts = raw.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return this.birthDate;
  }

  get tempFormattedBirthDate(): string {
    if (!this.tempBirthDate) return 'Select a date';
    const raw = this.tempBirthDate.split('T')[0];
    const parts = raw.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
      const monthName = isNaN(dateObj.getTime())
        ? month
        : dateObj.toLocaleDateString('en-GB', { month: 'short' });
      return `${day} ${monthName} ${year} (${day}/${month}/${year})`;
    }
    return this.tempBirthDate;
  }

  openBirthDatePicker() {
    this.tempBirthDate = this.birthDate || '2000-01-01';
    this.isDatePickerOpen = true;
  }

  confirmBirthDate() {
    if (this.tempBirthDate) {
      this.birthDate = this.tempBirthDate.split('T')[0];
    }
    this.isDatePickerOpen = false;
  }

  clearBirthDate(event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.birthDate = '';
    this.tempBirthDate = '';
    this.isDatePickerOpen = false;
  }

  toggleDropdown(name: 'units' | 'gender') {
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  selectUnits(value: string) {
    if (this.units === value) {
      this.activeDropdown = null;
      return;
    }
    const oldUnit = this.units;
    this.units = value;
    this.activeDropdown = null;

    if (value === 'lbs' && oldUnit === 'kg') {
      if (this.weight && this.weight > 0) {
        this.weight = Math.round(this.weight * 2.20462 * 10) / 10;
      }
      if (this.height && this.height > 0) {
        const totalInches = Math.round(this.height / 2.54);
        this.height = totalInches;
        this.heightFeet = Math.floor(totalInches / 12);
        this.heightInches = totalInches % 12;
      }
    } else if (value === 'kg' && oldUnit === 'lbs') {
      if (this.weight && this.weight > 0) {
        this.weight = Math.round((this.weight / 2.20462) * 10) / 10;
      }
      if (this.height && this.height > 0) {
        this.height = Math.round(this.height * 2.54);
        this.heightFeet = null;
        this.heightInches = null;
      }
    }
  }

  onHeightImperialChange(field?: 'ft' | 'in', rawValue?: string | number | null) {
    if (field === 'ft') {
      this.heightFeet = rawValue === '' || rawValue == null ? null : Number(rawValue);
    } else if (field === 'in') {
      this.heightInches = rawValue === '' || rawValue == null ? null : Number(rawValue);
    }

    let ft = Math.max(0, Number(this.heightFeet) || 0);
    let inch = Math.max(0, Number(this.heightInches) || 0);

    // If athlete typed e.g. 5.9 into the feet input
    if (this.heightFeet != null && String(this.heightFeet).includes('.')) {
      const parts = String(this.heightFeet).split('.');
      ft = Math.max(0, Number(parts[0]) || 0);
      inch = Math.max(0, Number(parts[1]) || 0);
      this.heightFeet = ft;
    }

    if (inch > 11) {
      inch = 11;
      this.heightInches = 11;
    } else if (this.heightInches != null && Number(this.heightInches) < 0) {
      inch = 0;
      this.heightInches = 0;
    }

    if (ft > 0 || inch > 0) {
      this.height = (ft * 12) + inch;
    } else {
      this.height = null;
    }
  }

  selectGender(value: string) {
    this.gender = value;
    this.activeDropdown = null;
  }

  isCategoryExpanded(label: string): boolean {
    return this.expandedCategories.has(label);
  }

  toggleCategory(label: string): void {
    if (this.expandedCategories.has(label)) {
      this.expandedCategories.delete(label);
    } else {
      this.expandedCategories.add(label);
    }
  }

  isEquipmentSelected(item: string): boolean {
    return this.equipment.includes(item);
  }

  onEquipmentToggle(item: string): void {
    if (this.equipment.includes(item)) {
      this.equipment = this.equipment.filter(i => i !== item);
    } else {
      this.equipment = [...this.equipment, item];
    }
  }

  get allEquipmentItems(): string[] {
    return this.equipmentCategories.reduce<string[]>((acc, c) => acc.concat(c.items), []);
  }

  areAllEquipmentSelected(): boolean {
    const all = this.allEquipmentItems;
    return all.length > 0 && all.every((item) => this.equipment.includes(item));
  }

  toggleAllEquipment(): void {
    this.equipment = this.areAllEquipmentSelected() ? [] : [...this.allEquipmentItems];
  }

  formatEquipmentName(name: string): string {
    return formatEquipmentName(name);
  }

  viewPublicProfile() {
    const id = this.user?.id;
    if (id) {
      this.navCtrl.navigateForward(['/profile', id]);
    }
  }

  async saveProfile() {
    if (this.busy) {
      return;
    }
    const first = this.firstName.trim();
    const last = this.lastName.trim();
    if (first.length < 2 || !/\p{L}/u.test(first)) {
      await this.toastService.error('First name must be at least 2 characters.');
      return;
    }
    if (last && (last.length < 2 || !/\p{L}/u.test(last))) {
      await this.toastService.error('Last name must be at least 2 characters.');
      return;
    }

    const nameModErr = validateCleanText(last ? `${first} ${last}` : first, {
      fieldLabel: 'Name',
      maxLength: 80,
      blockLinks: true,
    });
    if (nameModErr) {
      await this.toastService.error(nameModErr);
      return;
    }

    const cleanUsername = this.username.trim();
    if (cleanUsername) {
      if (cleanUsername.length < 3) {
        await this.toastService.error('Username must be at least 3 characters.');
        return;
      }
      if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
        await this.toastService.error('Username can only contain letters, numbers, and underscores.');
        return;
      }
      const userModErr = validateCleanText(cleanUsername, {
        fieldLabel: 'Username',
        maxLength: 30,
        blockLinks: true,
        isUsername: true,
      });
      if (userModErr) {
        await this.toastService.error(userModErr);
        return;
      }
    }

    const bioModErr = validateCleanText((this.bio || '').trim(), {
      fieldLabel: 'Bio',
      maxLength: 500,
    });
    if (bioModErr) {
      await this.toastService.error(bioModErr);
      return;
    }

    const cleanEmail = this.emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      await this.toastService.error('Please enter a valid email address.');
      return;
    }

    this.busy = 'save';
    try {
      let emailNotice = '';
      if (cleanEmail !== this.loaded.email.toLowerCase()) {
        const { data: emailData, error: emailErr } = await this.authService.updateEmail(cleanEmail);
        if (emailErr) {
          await this.toastService.error(emailErr.message);
          return;
        }
        if (emailData?.user?.new_email) {
          emailNotice = ` Confirmation link sent to ${cleanEmail}. Please check both your new and current email inboxes to confirm.`;
        } else {
          emailNotice = ' Email updated.';
        }
      }

      const fullName = last ? `${first} ${last}` : first;
      const { error } = await this.profileService.updateProfile({
        full_name: fullName,
        ...(this.usernameLocked ? {} : { username: cleanUsername }),
        bio: (this.bio || '').trim(),
        units: this.units,
        gender: this.gender || undefined,
        birth_date: this.birthDate ? this.birthDate : null,
        height: this.height != null && !isNaN(Number(this.height)) ? Number(this.height) : null,
        weight: this.weight != null && !isNaN(Number(this.weight)) ? Number(this.weight) : null,
        equipment: this.equipment,
      });

      if (error) {
        await this.toastService.error(error.message);
        return;
      }

      await this.loadProfile();
      await this.toastService.success('Profile and account updated.' + emailNotice);
    } finally {
      this.busy = null;
    }
  }

  async checkEmailStatus() {
    if (this.busy) return;
    this.busy = 'save';
    try {
      await this.authService.refreshSession();
      await this.loadProfile();
      if (!this.pendingEmail) {
        await this.toastService.success(`Email is confirmed and active: ${this.email}`);
      } else {
        await this.toastService.info(
          `Confirmation still pending for ${this.pendingEmail}. If your account requires double confirmation, check both ${this.email} and ${this.pendingEmail}.`
        );
      }
    } finally {
      this.busy = null;
    }
  }

  async cancelPendingEmail() {
    if (this.busy || !this.pendingEmail) return;
    const alert = await this.alertCtrl.create({
      header: 'Cancel Email Change?',
      message: `Cancel the pending request to change your email to "${this.pendingEmail}"? Your email will stay "${this.email}".`,
      cssClass: 'custom-alert',
      buttons: [
        { text: 'Keep Pending', role: 'cancel' },
        {
          text: 'Yes, Cancel Change',
          role: 'destructive',
          cssClass: 'alert-danger',
          handler: async () => {
            this.busy = 'save';
            try {
              const { error } = await this.authService.cancelEmailChange();
              if (error) {
                await this.toastService.error(error.message);
              } else {
                await this.toastService.success('Email change request cancelled.');
                await this.loadProfile();
              }
            } finally {
              this.busy = null;
            }
          },
        },
      ],
    });
    await alert.present();
  }

  async confirmDeleteAccount() {
    if (this.busy) return;

    let extraWarning = '';
    const currentTier = this.billingService.effectiveTier();
    if (currentTier === 'lifetime') {
      extraWarning = ' Your Lifetime Pro access will also be permanently lost.';
    } else if (currentTier === 'pro') {
      if (this.billingService.activeProvider() === 'paddle') {
        extraWarning = ' Your active Web Pro subscription will also be canceled immediately.';
      } else if (
        this.billingService.activeProvider() === 'revenuecat' &&
        !this.billingService.subscription()?.cancel_at_period_end
      ) {
        extraWarning =
          ' If your Pro plan is billed through Google Play, make sure to cancel it in Google Play as well so you are not billed again.';
      }
    }

    const alert = await this.alertCtrl.create({
      header: 'Delete Account Permanently?',
      subHeader: 'Warning: This cannot be undone',
      message:
        `Your profile, published workout programs, and all associated community data will be permanently deleted.${extraWarning}`,
      cssClass: 'custom-alert',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'Delete My Account',
          cssClass: 'alert-danger',
          handler: () => {
            void this.doDeleteAccount();
          },
        },
      ],
    });

    await alert.present();
  }

  get isProOrLifetime(): boolean {
    const t =
      this.billingService.effectiveTier() !== 'free'
        ? this.billingService.effectiveTier()
        : this.subscriptionTier ?? this.aiService.subscriptionTier();
    return t === 'pro' || t === 'lifetime';
  }

  get subscriptionPlanLabel(): string {
    const tier = this.billingService.effectiveTier();
    if (tier === 'lifetime') return 'Lifetime Pro';
    const sub = this.billingService.subscription();
    if (tier === 'pro') {
      return sub?.plan_key === 'annual' ? 'Annual Pro' : 'Monthly Pro';
    }
    return 'Free Athlete';
  }

  get subscriptionSourceLabel(): string {
    const sub = this.billingService.subscription();
    if (!sub || this.billingService.effectiveTier() === 'free') return '';
    if (sub.provider === 'paddle') return 'Web (Paddle)';
    return 'Android (Google Play)';
  }

  get subscriptionPeriodDate(): string {
    const iso = this.billingService.subscription()?.current_period_end;
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  }

  async confirmCancelSubscription() {
    const alert = await this.alertCtrl.create({
      header: 'Cancel Pro Subscription?',
      message: this.subscriptionPeriodDate
        ? `Your Pro access stays active until ${this.subscriptionPeriodDate}. You won't be billed again after that date.`
        : 'Your Pro access stays active until the end of your current billing period.',
      cssClass: 'custom-alert',
      buttons: [
        { text: 'Keep Pro', role: 'cancel' },
        {
          text: 'Cancel at Period End',
          cssClass: 'alert-danger',
          handler: () => {
            void this.billingService.cancelPaddleSubscription();
          },
        },
      ],
    });
    await alert.present();
  }

  async doDeleteAccount() {
    this.busy = 'delete';
    try {
      await this.profileService.deleteAccount();
      await this.toastService.success('Your account has been deleted.');
      this.navCtrl.navigateRoot('/auth/sign-in');
    } catch (err: any) {
      await this.toastService.error(err?.message || 'Failed to delete account.');
    } finally {
      this.busy = null;
    }
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      await this.toastService.error('Please choose an image file.');
      return;
    }
    const processed = await this.processImage(file);
    if (!processed) {
      await this.toastService.error('This image could not be read.');
      return;
    }

    this.busy = 'avatar';
    try {
      const upload = new File([processed.blob], 'avatar.jpg', {
        type: processed.blob.type,
      });
      const { url, error } = await this.authService.uploadAvatar(upload);
      if (error) {
        await this.toastService.error(error.message);
        return;
      }
      if (!url) {
        return;
      }
      const { error: setError } = await this.authService.setAvatarUrl(url);
      if (setError) {
        await this.toastService.error(setError.message);
        return;
      }
      await this.toastService.success('Profile photo updated.');
    } finally {
      this.busy = null;
    }
  }

  async removeAvatar() {
    if (this.busy || !this.avatarUrl) {
      return;
    }
    this.busy = 'remove';
    try {
      const { error } = await this.authService.removeAvatar();
      if (error) {
        await this.toastService.error(error.message);
        return;
      }
      await this.toastService.success('Profile photo removed.');
    } finally {
      this.busy = null;
    }
  }

  async changePassword() {
    if (this.busy) {
      return;
    }
    const password = this.newPassword;
    if (password.length < 8) {
      await this.toastService.error('Password must be at least 8 characters.');
      return;
    }
    if (password !== this.confirmPassword) {
      await this.toastService.error('Passwords do not match.');
      return;
    }
    if (this.hasPassword && !this.currentPassword) {
      await this.toastService.error('Enter your current password.');
      return;
    }

    this.busy = 'password';
    try {
      if (this.hasPassword) {
        const { error: verifyError } =
          await this.authService.verifyCurrentPassword(this.currentPassword);
        if (verifyError) {
          await this.toastService.error('Current password is incorrect.');
          return;
        }
      }
      const { error } = await this.authService.updatePassword(password);
      if (error) {
        await this.toastService.error(error.message);
        return;
      }
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
      await this.toastService.success('Password updated.');
    } finally {
      this.busy = null;
    }
  }

  async sendResetLink() {
    if (this.busy) {
      return;
    }
    this.busy = 'reset';
    try {
      const { error } = await this.authService.resetPassword(this.email);
      if (error) {
        await this.toastService.error(
          'Something went wrong sending the link. Please try again in a few minutes.'
        );
        return;
      }
      this.resetSent = true;
      await this.toastService.success(
        'Password reset link sent. Check your inbox.'
      );
    } finally {
      this.busy = null;
    }
  }

  async logout() {
    if (this.busy) {
      return;
    }
    this.busy = 'signout';
    try {
      await this.authService.signOut();
      this.navCtrl.navigateRoot('/auth/sign-in');
    } finally {
      this.busy = null;
    }
  }

  // Downscales the chosen image before uploading.
  private async processImage(
    file: File
  ): Promise<{ dataUrl: string; blob: Blob } | null> {
    try {
      const source = await this.readAsDataUrl(file);
      const img = await this.loadImage(source);
      const scale = Math.min(1, 512 / Math.max(img.width, img.height));
      if (scale === 1 && file.type === 'image/jpeg') {
        const blob = await this.blobFromFile(file);
        return { dataUrl: source, blob };
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return null;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const blob = this.blobFromDataUrl(dataUrl);
      return { dataUrl, blob };
    } catch {
      return null;
    }
  }

  private readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load image'));
      img.src = src;
    });
  }

  private async blobFromFile(file: File): Promise<Blob> {
    return new Blob([await file.arrayBuffer()], { type: file.type });
  }

  private blobFromDataUrl(dataUrl: string): Blob {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl);
    const binary = atob(match?.[2] ?? '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: match?.[1] ?? 'image/jpeg' });
  }
}