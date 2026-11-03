import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { equipmentIcon } from '../../shared/equipment-icons';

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
    | null = null;

  firstName = '';
  lastName = '';
  units = 'kg';
  gender = '';
  equipment: string[] = ['bodyweight'];

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  resetSent = false;

  activeDropdown: 'units' | 'gender' | null = null;

  readonly unitOptions = [
    { value: 'kg', label: 'kg' },
    { value: 'lbs', label: 'lbs' },
  ];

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

  private avatarSub?: Subscription;
  private loaded = { first: '', last: '', units: 'kg', gender: '', equipment: ['bodyweight'] };

  private onDocClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.field-dropdown')) {
      return;
    }
    this.activeDropdown = null;
  };

  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    document.addEventListener('click', this.onDocClick);
    this.avatarSub = this.authService.avatarUrl$.subscribe((url) => {
      this.avatarUrl = url;
    });
    this.loadProfile();
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.onDocClick);
    this.avatarSub?.unsubscribe();
  }

  get user() {
    return this.authService.user;
  }

  get email() {
    return this.user?.email ?? '';
  }

  get displayName() {
    const meta = this.user?.user_metadata;
    const name = meta?.['full_name'] ?? meta?.['username'] ?? '';
    return typeof name === 'string' ? name : '';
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

  get profileDirty(): boolean {
    return (
      this.loaded.first !== this.firstName.trim() ||
      this.loaded.last !== this.lastName.trim() ||
      this.loaded.units !== this.units ||
      this.loaded.gender !== this.gender ||
      JSON.stringify(this.loaded.equipment.sort()) !== JSON.stringify(this.equipment.sort())
    );
  }

  loadProfile() {
    const meta = (this.user?.user_metadata ?? {}) as Record<string, unknown>;
    const fullName = String(meta?.['full_name'] ?? '');
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    const first = parts[0] ?? '';
    const last = parts.slice(1).join(' ');
    this.firstName = first;
    this.lastName = last;
    this.units = meta?.['units'] === 'lbs' ? 'lbs' : 'kg';
    this.gender =
      typeof meta?.['gender'] === 'string' ? (meta['gender'] as string) : '';
    this.equipment = (meta?.['equipment'] as string[]) ?? ['bodyweight'];
    this.loaded = { first, last, units: this.units, gender: this.gender, equipment: this.equipment };
  }

  toggleDropdown(name: 'units' | 'gender') {
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  selectUnits(value: string) {
    this.units = value;
    this.activeDropdown = null;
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

  async saveProfile() {
    if (this.busy) {
      return;
    }
    const first = this.firstName.trim();
    const last = this.lastName.trim();
    if (first.length < 2 || !/\p{L}/u.test(first)) {
      await this.toastService.error('Name must be at least 2 characters.');
      return;
    }
    if (last && (last.length < 2 || !/\p{L}/u.test(last))) {
      await this.toastService.error('Name must be at least 2 characters.');
      return;
    }

    this.busy = 'save';
    try {
      const fullName = last ? `${first} ${last}` : first;
      const { error } = await this.authService.updateProfile({
        full_name: fullName,
        units: this.units,
        gender: this.gender || null,
        equipment: this.equipment,
      });
      if (error) {
        await this.toastService.error(error.message);
        return;
      }
      this.loadProfile();
      await this.toastService.success('Profile updated.');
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