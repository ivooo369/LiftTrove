import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
@Component({
  selector: 'app-sign-up',
  templateUrl: './sign-up.page.html',
  styleUrls: ['./sign-up.page.scss'],
  standalone: false,
})
export class SignUpPage implements OnInit, OnDestroy {
  email = '';
  username = '';
  password = '';
  confirmPassword = '';
  firstName = '';
  lastName = '';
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
  equipment: string[] = ['bodyweight'];
  verifyNotice = '';
  accountExists = false;
  showPassword = false;
  showConfirmPassword = false;
  busy: 'signup' | 'google' | null = null;
  activeDropdown: 'units' | 'gender' | null = null;
  avatarPreview = '';
  private avatarImage?: { dataUrl: string; blob: Blob };

  readonly unitOptions = [
    { value: 'kg', label: 'Metric (kg, cm)', hint: 'e.g. 75 kg, 175 cm' },
    { value: 'lbs', label: 'Imperial (lbs, ft/in)', hint: 'e.g. 165 lbs, 5\'9"' },
  ];

  readonly steps = [
    { title: 'Account', desc: 'Credentials & details' },
    { title: 'Stats', desc: 'Athlete profile' },
    { title: 'Equipment', desc: 'Available gear' },
  ];
  currentStep = 0;

  readonly genderOptions = [
    { value: 'male', label: 'Male' },
    { value: 'female', label: 'Female' },
    { value: 'other', label: 'Other' },
  ];

  readonly equipmentCategories = [
    {
      label: 'Essentials',
      items: ['bodyweight', 'barbell', 'dumbbell', 'flat-bench', 'pull-up-bar'],
      primary: true,
    },
    {
      label: 'Common Additions',
      items: ['incline-bench', 'kettlebells', 'bands', 'cable', 'dip-station', 'plates', 'e-z-bar'],
      primary: true,
    },
    {
      label: 'Benches & Racks',
      items: ['decline-bench', 'preacher-bench', 'parallel-bars', 'rings', 'suspension-trx', 'landmine'],
    },
    {
      label: 'Plate-Loaded Machines',
      items: ['smith-machine', 'leverage-machine', 'leg-press', 'hack-squat'],
    },
    {
      label: 'Selectorized Machines',
      items: [
        'chest-press', 'leg-curl', 'leg-extension', 'shoulder-press',
        'seated-row', 'pec-fly', 'calf-machine', 'ab-machine',
        'back-extension', 'reverse-hyper', 'thigh-abductor', 'thigh-adductor',
        'bicep-curl-machine', 'triceps-extension-machine', 'dip-machine', 'glute-ham-raise'
      ],
    },
    {
      label: 'Cable Attachments',
      items: ['rope'],
    },
    {
      label: 'Cardio',
      items: ['treadmill', 'stationary-bike', 'rowing-machine', 'elliptical', 'stairmaster'],
    },
    {
      label: 'Specialty',
      items: ['sled', 'battle-ropes', 'chains', 'medicine-ball', 'stability-ball', 'foam-roll'],
    },
  ];

  expandedCategories = new Set<string>(['Essentials', 'Common Additions']);
private onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.field-dropdown')) {
      return;
    }
    this.activeDropdown = null;
  };

  constructor(
    private authService: AuthService,
    private supabaseService: SupabaseService,
    private navCtrl: NavController,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    document.addEventListener('click', this.onDocClick);
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.onDocClick);
  }

  toggleDropdown(name: 'units' | 'gender') {
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  get unitsDisplay(): string {
    return this.units === 'lbs' ? 'Imperial (lbs, ft/in)' : 'Metric (kg, cm)';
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

  onHeightImperialChange() {
    let ft = Number(this.heightFeet);
    let inch = Number(this.heightInches);

    // If athlete typed e.g. 5.9 into the feet input
    if (this.heightFeet != null && String(this.heightFeet).includes('.')) {
      const parts = String(this.heightFeet).split('.');
      ft = Number(parts[0]) || 0;
      inch = Number(parts[1]) || 0;
      this.heightFeet = ft;
      this.heightInches = inch;
    }

    if (ft > 0 || inch > 0) {
      this.height = (ft * 12) + (inch || 0);
    } else {
      this.height = null;
    }
  }

  selectGender(value: string) {
    this.gender = value;
    this.activeDropdown = null;
  }

  get genderLabel(): string {
    return (
      this.genderOptions.find((o) => o.value === this.gender)?.label ??
      'Prefer not to say'
    );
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
    if (item === 'bodyweight') return;
    if (this.equipment.includes(item)) {
      this.equipment = this.equipment.filter(i => i !== item);
    } else {
      this.equipment = [...this.equipment, item];
    }
  }

  formatEquipmentName(name: string): string {
    return name
      .split('-')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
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
    this.avatarImage = processed;
    this.avatarPreview = processed.dataUrl;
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

  clearAvatar() {
    this.avatarImage = undefined;
    this.avatarPreview = '';
  }

  get stepProgress(): string {
    return `${(this.currentStep / (this.steps.length - 1)) * 100}%`;
  }

  isStepCompleted(index: number): boolean {
    if (index === 0) {
      return (
        this.firstName.trim().length >= 2 &&
        /\p{L}/u.test(this.firstName.trim()) &&
        this.lastName.trim().length >= 2 &&
        /\p{L}/u.test(this.lastName.trim()) &&
        this.username.trim().length >= 3 &&
        this.email.trim().length > 0 &&
        this.password.length >= 8 &&
        this.password === this.confirmPassword
      );
    }
    if (index === 1) {
      return !!(this.height || this.weight || this.birthDate);
    }
    return false;
  }

  async validateStep0(): Promise<boolean> {
    const first = this.firstName.trim();
    const last = this.lastName.trim();

    if (first.length < 2) {
      await this.toastService.error('First name must be at least 2 characters.');
      return false;
    }
    if (!/\p{L}/u.test(first)) {
      await this.toastService.error('First name must contain a letter.');
      return false;
    }
    if (last.length < 2) {
      await this.toastService.error('Last name must be at least 2 characters.');
      return false;
    }
    if (!/\p{L}/u.test(last)) {
      await this.toastService.error('Last name must contain a letter.');
      return false;
    }

    const cleanUsername = this.username.trim().toLowerCase().replace(/^@/, '');
    if (!cleanUsername) {
      await this.toastService.error('Username is required.');
      return false;
    }
    if (cleanUsername.length < 3) {
      await this.toastService.error('Username must be at least 3 characters.');
      return false;
    }
    if (cleanUsername.length > 30) {
      await this.toastService.error('Username cannot exceed 30 characters.');
      return false;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      await this.toastService.error('Username can only contain letters, numbers, and underscores.');
      return false;
    }

    const cleanEmail = this.email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      await this.toastService.error('Please enter a valid email address.');
      return false;
    }

    if (this.password.length < 8) {
      await this.toastService.error('Password must be at least 8 characters.');
      return false;
    }

    if (this.password !== this.confirmPassword) {
      await this.toastService.error('Passwords do not match.');
      return false;
    }

    try {
      const { data: existingUser } = await this.supabaseService.supabase
        .from('profiles')
        .select('id')
        .eq('username', cleanUsername)
        .maybeSingle();

      if (existingUser) {
        await this.toastService.error(`Username @${cleanUsername} is already taken. Please choose another.`);
        return false;
      }
    } catch (err) {
      console.warn('Could not check username uniqueness:', err);
    }

    return true;
  }

  async nextStep(): Promise<void> {
    if (this.currentStep < this.steps.length - 1) {
      this.currentStep++;
      return;
    }
    await this.signUp();
  }

  prevStep(): void {
    if (this.currentStep > 0) {
      this.currentStep--;
    }
  }

  goToStep(index: number): void {
    if (index >= 0 && index < this.steps.length) {
      this.currentStep = index;
    }
  }

  async signUp() {
    if (this.busy) {
      return;
    }
    const valid = await this.validateStep0();
    if (!valid) {
      this.currentStep = 0;
      return;
    }

    const first = this.firstName.trim();
    const last = this.lastName.trim();
    const cleanUsername = this.username.trim().toLowerCase().replace(/^@/, '');
    const fullName = `${first} ${last}`;

    this.busy = 'signup';
    try {
      const { data, error, accountExists } =
        await this.authService.signUp(
          this.email,
          this.password,
          fullName,
          this.units,
          this.gender,
          this.equipment,
          cleanUsername,
          {
            birthDate: this.birthDate ? this.birthDate : null,
            height: this.height != null && !isNaN(Number(this.height)) ? Number(this.height) : null,
            weight: this.weight != null && !isNaN(Number(this.weight)) ? Number(this.weight) : null,
          }
        );

      // The email already owns an account (registered before or signed in via
      // Google). We cannot tell which from the client, so show a neutral
      // panel with Go to Sign In / Continue with Google.
      if (accountExists) {
        this.accountExists = true;
        return;
      }

      if (error) {
        await this.toastService.error(error.message);
        return;
      }

      // If email confirmation is enabled, the session is null until the
      // email is verified, so do not auto-login - keep the avatar for later.
      if (!data?.session) {
        if (this.avatarImage) {
          this.authService.savePendingAvatar(this.avatarImage.dataUrl);
        }
        this.verifyNotice = this.email;
        return;
      }

      await this.uploadSelectedAvatar();
      await this.toastService.success('Account created! Welcome to LiftTrove.');
      this.navCtrl.navigateRoot('/tabs/discovery');
    } finally {
      this.busy = null;
    }
  }

  private async uploadSelectedAvatar() {
    if (!this.avatarImage) {
      return;
    }
    const file = new File([this.avatarImage.blob], 'avatar.jpg', {
      type: this.avatarImage.blob.type,
    });
    const { url, error } = await this.authService.uploadAvatar(file);
    if (!error && url) {
      await this.authService.setAvatarUrl(url);
    }
  }

  // Downscales the chosen image so the pending avatar and upload stay small.
  private async processImage(file: File): Promise<{ dataUrl: string; blob: Blob } | null> {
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

  async signInWithGoogle() {
    if (this.busy) {
      return;
    }
    this.busy = 'google';
    try {
      const { error } = await this.authService.signInWithGoogle();
      if (error) {
        await this.toastService.error(error.message);
      }
    } finally {
      this.busy = null;
    }
  }

  backToForm() {
    this.accountExists = false;
    this.currentStep = 0;
  }
}