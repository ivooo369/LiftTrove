import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { BehaviorSubject, ReplaySubject } from 'rxjs';
import { SupabaseService } from './supabase.service';
import type { SignUpResult } from '../models/types';
import {
  AuthChangeEvent,
  AuthSession,
  OAuthResponse,
  Session,
  User,
} from '@supabase/supabase-js';

export const NATIVE_OAUTH_REDIRECT_URL = 'com.lifttrove.app://auth/callback';
const OAUTH_RETURN_URL_KEY = 'lifttrove_oauth_return_url';

const PENDING_AVATAR_KEY = 'lifttrove_pending_avatar';
const AVATAR_CACHE_PREFIX = 'lifttrove_avatar_cache_';
const AVATAR_BUCKET_MARKER = '/storage/v1/object/public/avatars/';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private _session: AuthSession | null = null;
  private _user: User | null = null;
  private _recoveryPending = false;
  private _recovery$ = new ReplaySubject<void>(1);
  private avatarEnsurePromise: Promise<void> | null = null;
  // Effective avatar to display. Kept separate from user_metadata so the app
  // never briefly shows an OAuth provider's picture when the user has their
  // own upload (Google overwrites avatar_url while resolving the OAuth link).
  private _avatarUrl$ = new BehaviorSubject<string>('');
  readonly currentUserId = signal<string | null>(null);

  constructor(private supabaseService: SupabaseService) {
    this.supabaseService.supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        this._session = session;
        this._user = session?.user ?? null;
        this.currentUserId.set(this._user?.id ?? null);
        if (event === 'PASSWORD_RECOVERY') {
          this._recoveryPending = true;
          this._recovery$.next();
        }
        const raw = session?.user?.user_metadata?.['avatar_url'] ?? '';
        // Only trust an avatar that already points at our own bucket. An OAuth
        // provider picture (Google) may have temporarily replaced the real one
        // during the sign-in link. Show a previously resolved avatar from the
        // local cache immediately so repeat Google logins render instantly,
        // otherwise hide it until ensureCustomAvatar resolves.
        if (raw && raw.includes(AVATAR_BUCKET_MARKER)) {
          this._avatarUrl$.next(raw);
        } else if (session?.user) {
          this._avatarUrl$.next(this.cachedAvatar(session.user.id));
        } else {
          this._avatarUrl$.next('');
        }
        if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && session?.user) {
          void this.ensureCustomAvatar();
        }
      }
    );
  }

  get avatarUrl$() {
    return this._avatarUrl$;
  }

  get recovery$() {
    return this._recovery$;
  }

  get recoveryPending() {
    return this._recoveryPending;
  }

  acknowledgeRecovery() {
    this._recoveryPending = false;
  }

  get session() {
    return this._session;
  }

  get pendingEmail(): string | null {
    return (this._user as any)?.new_email ?? null;
  }

  get user() {
    return this._user;
  }

  private refreshPromise: Promise<Session | null> | null = null;

  async refreshSession(): Promise<Session | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }
    this.refreshPromise = this.doRefreshSession().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async doRefreshSession(): Promise<Session | null> {
    const supabase = this.supabaseService.supabase;

    // First try refreshSession to refresh tokens and fetch updated claims/email
    try {
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
      if (!refreshError && refreshed.session) {
        this._session = refreshed.session;
        this._user = refreshed.session.user;
        this.currentUserId.set(this._user?.id ?? null);
        return refreshed.session;
      }
    } catch (err) {
      console.warn('refreshSession attempt failed:', err);
    }

    let data: { session: Session | null } = { session: null };
    try {
      const res = await supabase.auth.getSession();
      if (res.error) {
        console.warn('getSession error', res.error.message);
      }
      data = res.data;
    } catch (err) {
      console.warn('getSession attempt failed:', err);
    }
    if (data.session) {
      this._session = data.session;
      // Always query server directly to get freshest user record (email, new_email, metadata)
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (userData?.user) {
          this._user = userData.user;
        } else {
          this._user = data.session.user;
        }
      } catch {
        this._user = data.session.user;
      }
    } else {
      this._session = null;
      this._user = null;
    }
    this.currentUserId.set(this._user?.id ?? null);
    return this._session;
  }

  private lastHandledOAuthUrl: string | null = null;

  async signInWithGoogle(returnUrl?: string): Promise<OAuthResponse> {
    const safeReturnUrl =
      returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '';
    try {
      if (safeReturnUrl) {
        localStorage.setItem(OAUTH_RETURN_URL_KEY, safeReturnUrl);
      } else {
        localStorage.removeItem(OAUTH_RETURN_URL_KEY);
      }
    } catch {
      // Ignore storage errors
    }

    if (Capacitor.isNativePlatform()) {
      const res = await this.supabaseService.supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: NATIVE_OAUTH_REDIRECT_URL,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (!res.error && res.data?.url) {
        await Browser.open({ url: res.data.url });
      }
      return res;
    }

    return this.supabaseService.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: safeReturnUrl ? `${window.location.origin}${safeReturnUrl}` : window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    });
  }

  consumePendingOAuthReturnUrl(): string | null {
    try {
      const val = localStorage.getItem(OAUTH_RETURN_URL_KEY) || '';
      localStorage.removeItem(OAUTH_RETURN_URL_KEY);
      return val.startsWith('/') && !val.startsWith('//') ? val : null;
    } catch {
      return null;
    }
  }

  private getAuthRedirectUrl(path: '/auth/email-confirmed' | '/auth/reset-password' | '/tabs/profile'): string {
    if (Capacitor.isNativePlatform()) {
      if (path === '/tabs/profile') return 'com.lifttrove.app://auth/profile';
      if (path === '/auth/reset-password') return 'com.lifttrove.app://auth/reset-password';
      return 'com.lifttrove.app://auth/email-confirmed';
    }
    return `${window.location.origin}${path}`;
  }

  async handleNativeOAuthCallback(url: string): Promise<{
    handled: boolean;
    error: string | null;
    route?: string;
    queryParams?: Record<string, string>;
  }> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { handled: false, error: null };
    }

    const isAuthCallback =
      url.startsWith(NATIVE_OAUTH_REDIRECT_URL) ||
      (parsed.protocol === 'com.lifttrove.app:' && parsed.host === 'auth');
    if (!isAuthCallback) {
      return { handled: false, error: null };
    }

    await Browser.close().catch(() => {});

    if (this.lastHandledOAuthUrl === url) {
      return { handled: true, error: null };
    }
    this.lastHandledOAuthUrl = url;

    const hashRaw = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
    const hashParams = new URLSearchParams(hashRaw);
    const errDesc =
      parsed.searchParams.get('error_description') ||
      parsed.searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error');
    if (errDesc) {
      return { handled: true, error: errDesc };
    }

    let targetRoute: string | undefined;
    if (parsed.pathname === '/email-confirmed') {
      targetRoute = '/auth/email-confirmed';
    } else if (parsed.pathname === '/reset-password') {
      targetRoute = '/auth/reset-password';
    } else if (parsed.pathname === '/profile') {
      targetRoute = '/tabs/profile';
    }

    const tokenHash = parsed.searchParams.get('token_hash') || hashParams.get('token_hash');
    const otpType = parsed.searchParams.get('type') || hashParams.get('type');
    const code = parsed.searchParams.get('code');
    if (code) {
      const { error } = await this.supabaseService.supabase.auth.exchangeCodeForSession(code);
      if (error) {
        this.lastHandledOAuthUrl = null;
        return { handled: true, error: error.message, route: targetRoute };
      }
      await this.refreshSession();
      if (targetRoute === '/auth/reset-password' || otpType === 'recovery') {
        this._recoveryPending = true;
        this._recovery$.next();
      }
      return { handled: true, error: null, route: targetRoute };
    }

    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');
    if (accessToken && refreshToken) {
      const { error } = await this.supabaseService.supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        this.lastHandledOAuthUrl = null;
        return { handled: true, error: error.message, route: targetRoute };
      }
      await this.refreshSession();
      if (targetRoute === '/auth/reset-password' || otpType === 'recovery') {
        this._recoveryPending = true;
        this._recovery$.next();
      }
      return { handled: true, error: null, route: targetRoute };
    }

    if (tokenHash) {
      const resolvedRoute =
        targetRoute ||
        (otpType === 'recovery'
          ? '/auth/reset-password'
          : otpType === 'email_change'
            ? '/tabs/profile'
            : '/auth/email-confirmed');
      const queryParams: Record<string, string> = { token_hash: tokenHash };
      if (otpType) {
        queryParams['type'] = otpType;
      }
      return { handled: true, error: null, route: resolvedRoute, queryParams };
    }

    if (targetRoute) {
      return { handled: true, error: null, route: targetRoute };
    }

    this.lastHandledOAuthUrl = null;
    return { handled: true, error: 'Google sign-in did not return an authorization code.' };
  }

  async signUp(
    email: string,
    password: string,
    fullName: string,
    units = 'kg',
    gender: string | null = null,
    equipment: string[] = ['bodyweight'],
    username?: string,
    extraStats?: {
      birthDate?: string | null;
      height?: number | null;
      weight?: number | null;
    }
  ): Promise<SignUpResult> {
    const supabase = this.supabaseService.supabase;

    // Create the auth user
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          username: username || null,
          units,
          gender: gender || null,
          equipment,
          birth_date: extraStats?.birthDate || null,
          height: extraStats?.height ?? null,
          weight: extraStats?.weight ?? null,
        },
        emailRedirectTo: this.getAuthRedirectUrl('/auth/email-confirmed'),
      },
    });

    if (error) {
      // Supabase throttles verification emails per hour - surface a
      // friendly message instead of the raw "Email rate limit exceeded"
      if (/rate limit/i.test(error.message)) {
        return {
          data,
          error: {
            message:
              'Too many verification emails sent to this address. Please wait a few minutes and try again.',
          },
        };
      }

      // A confirmed account (email/password or Google-only) already owns this
      // address. Supabase deliberately does not reveal which, so route the
      // page to a neutral account-exists panel instead of a raw error.
      if (/already registered/i.test(error.message)) {
        return {
          data,
          error: { message: 'An account with this email already exists' },
          accountExists: true,
        };
      }
      return { data, error };
    }

    // No session means email confirmation is pending. Distinguish a genuine
    // new signup (an email is actually on its way) from an obfuscated
    // duplicate: GoTrue returns a faux user with NO identities when the email
    // already owns a confirmed account, so no verification email is sent.
    if (!data?.session) {
      const hasEmailIdentity = (data.user?.identities ?? []).some(
        (identity) => identity.provider === 'email'
      );
      if (hasEmailIdentity) {
        return { data, error };
      }
      return {
        data,
        error: { message: 'An account with this email already exists' },
        accountExists: true,
      };
    }

    return { data, error };
  }

  // Completes an email confirmation from a token-hash link. Unlike the PKCE
  // redirect flow (which needs a code_verifier stored only in the browser where
  // signup happened), verifyOtp returns the session directly in the response,
  // so the confirmation succeeds.
  async verifyEmailTokenHash(tokenHash: string) {
    return this.supabaseService.supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'email',
    });
  }

  async verifyEmailChangeOtp(tokenHash: string) {
    const res = await this.supabaseService.supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'email_change',
    });
    await this.refreshSession();
    return res;
  }

  async cancelEmailChange() {
    const currentEmail = this._user?.email;
    if (!currentEmail) {
      return { data: { user: null }, error: { message: 'No current email found' } as any };
    }
    const res = await this.supabaseService.supabase.auth.updateUser({ email: currentEmail });
    await this.refreshSession();
    return res;
  }

  async signIn(email: string, password: string) {
    const { data, error } =
      await this.supabaseService.supabase.auth.signInWithPassword({
        email,
        password,
      });
    return { data, error };
  }

  // Sends a password-recovery email. Works for BOTH email/password accounts
  // and Google-only accounts (their email is already verified by Google), so
  // a Google user can set a password this way and then sign in with
  // email + password as well - the two identities live on the same account.
  async resetPassword(email: string) {
    return this.supabaseService.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: this.getAuthRedirectUrl('/auth/reset-password'),
    });
  }

  async updatePassword(password: string) {
    return this.supabaseService.supabase.auth.updateUser({ password });
  }

  async updateEmail(email: string) {
    return this.supabaseService.supabase.auth.updateUser(
      { email },
      { emailRedirectTo: this.getAuthRedirectUrl('/tabs/profile') }
    );
  }

  // Verifies the user's current password before allowing a password change.
  // GoTrue has no "check password" API, so re-sign-in is the standard way.
  async verifyCurrentPassword(password: string) {
    const email = this._user?.email;
    if (!email) {
      return {
        data: null,
        error: { message: 'Could not verify your account.' },
      };
    }
    return this.supabaseService.supabase.auth.signInWithPassword({
      email,
      password,
    });
  }

  // Completes a password-recovery from a token-hash link. Returns the recovery
  // session directly (no PKCE code_verifier). The
  // SDK also emits a PASSWORD_RECOVERY event, which ResetPasswordPage listens to.
  async verifyRecoveryTokenHash(tokenHash: string) {
    return this.supabaseService.supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });
  }

  async signOut() {
    const { error } = await this.supabaseService.supabase.auth.signOut();
    return { error };
  }

  uploadAvatar(file: File): Promise<{ url: string; error: { message: string } | null }> {
    return this.doUploadAvatar(file);
  }

  async setAvatarUrl(url: string) {
    const uid = this._user?.id;
    if (uid && url) {
      const { error: profileError } = await this.supabaseService.supabase
        .from('profiles')
        .update({ avatar_url: url })
        .eq('id', uid);
      if (profileError) {
        return { data: { user: null }, error: profileError };
      }
    }

    const result = await this.supabaseService.supabase.auth.updateUser({
      data: { avatar_url: url },
    });
    if (!result.error && uid) {
      if (url) {
        this.cacheAvatar(uid, url);
      } else {
        this.clearCachedAvatar(uid);
        try {
          await this.supabaseService.supabase
            .from('profiles')
            .update({ avatar_url: null })
            .eq('id', uid);
        } catch {
          // Best-effort profile sync
        }
      }
    }
    return result;
  }

  async updateProfile(data: Record<string, unknown>) {
    const { error } = await this.supabaseService.supabase.auth.updateUser({
      data,
    });
    return { error };
  }

  async getProfile(): Promise<{ equipment: string[] } | null> {
    const user = this._user;
    if (!user) return null;

    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('profiles')
      .select('equipment')
      .eq('id', user.id)
      .single();

    if (error || !data) {
      return { equipment: ['bodyweight'] };
    }

    const items = Array.isArray(data.equipment) && data.equipment.length > 0
      ? (data.equipment as string[])
      : ['bodyweight'];
    return { equipment: items };
  }

  // Deletes the user's uploaded photos from the bucket and clears the avatar
  // metadata + local cache so the fallback icon shows again.
  async removeAvatar(): Promise<{ error: { message: string } | null }> {
    const supabase = this.supabaseService.supabase;
    const user = this._user;
    if (!user) {
      return {
        error: { message: 'You must be signed in to manage your photo.' },
      };
    }
    try {
      const ownPaths = Array.from(
        new Set(
          [
            user.user_metadata?.['avatar_url'],
            this._avatarUrl$.value,
            this.cachedAvatar(user.id),
          ]
            .map((u) => this.extractBucketPath(u))
            .filter((p): p is string => Boolean(p))
        )
      );
      if (ownPaths.length > 0) {
        await supabase.storage.from('avatars').remove(ownPaths);
      }
    } catch {
      // Storage cleanup is best-effort - the metadata is cleared below anyway.
    }
    const { error: updateError } = await this.setAvatarUrl('');
    if (updateError) {
      return { error: { message: updateError.message } };
    }
    this.clearCachedAvatar(user.id);
    this._avatarUrl$.next('');
    try {
      await this.supabaseService.supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', user.id);
    } catch {
      // Best-effort profile sync
    }
    return { error: null };
  }

  savePendingAvatar(dataUrl: string) {
    localStorage.setItem(PENDING_AVATAR_KEY, dataUrl);
  }

  clearPendingAvatar() {
    localStorage.removeItem(PENDING_AVATAR_KEY);
  }

  getPendingAvatar(): string | null {
    return localStorage.getItem(PENDING_AVATAR_KEY);
  }

  // Uploads the avatar a user picked during sign-up when email confirmation
  // delayed the session (no user existed yet at submit time).
  async processPendingAvatar(): Promise<void> {
    const dataUrl = this.getPendingAvatar();
    if (!dataUrl || !this._user) {
      return;
    }
    const blob = this.dataUrlToBlob(dataUrl);
    if (!blob) {
      this.clearPendingAvatar();
      return;
    }
    const file = new File([blob], 'avatar.jpg', { type: blob.type });
    const { url, error } = await this.doUploadAvatar(file);
    if (error || !url) {
      return;
    }
    const { error: updateError } = await this.setAvatarUrl(url);
    if (!updateError) {
      this.clearPendingAvatar();
    }
  }

  // The avatar the user uploaded themselves always wins over a provider
  // picture: OAuth sign-in (Google) rewrites user_metadata.avatar_url with the
  // provider's photo, but the upload still lives in the avatars bucket under
  // <user_id>_<timestamp>.<ext>. Restore the URL of the most recent upload.
  async ensureCustomAvatar(): Promise<void> {
    const user = this._user;
    if (!user) {
      return;
    }
    if (this.avatarEnsurePromise) {
      return this.avatarEnsurePromise;
    }
    this.avatarEnsurePromise = this.doEnsureCustomAvatar(user).finally(() => {
      this.avatarEnsurePromise = null;
    });
    return this.avatarEnsurePromise;
  }

  private async doEnsureCustomAvatar(user: User): Promise<void> {
    const metaUrl = (user.user_metadata?.['avatar_url'] as string | undefined) ?? '';

    try {
      const { data, error } = await this.supabaseService.supabase
        .from('profiles')
        .select('avatar_url, avatar_locked')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data) {
        const isLocked = Boolean((data as any).avatar_locked);
        const profileUrl = ((data as any).avatar_url as string | null) ?? '';

        if (isLocked) {
          this.clearCachedAvatar(user.id);
          if (this._user?.id === user.id) {
            this._avatarUrl$.next('');
          }
          if (metaUrl) {
            void this.supabaseService.supabase.auth
              .updateUser({ data: { avatar_url: '' } })
              .catch(() => {});
          }
          return;
        }

        if (profileUrl.includes(AVATAR_BUCKET_MARKER)) {
          await this.restoreCustomAvatarUrl(profileUrl, user);
          return;
        }

        if (!profileUrl && metaUrl.includes(AVATAR_BUCKET_MARKER)) {
          // Custom avatar was cleared by moderation; prevent client metadata/cache from re-applying it.
          this.clearCachedAvatar(user.id);
          if (this._user?.id === user.id) {
            this._avatarUrl$.next('');
          }
          void this.supabaseService.supabase.auth
            .updateUser({ data: { avatar_url: '' } })
            .catch(() => {});
          return;
        }
      }
    } catch {
      // Non-fatal: fall back to metadata/cache below.
    }

    if (metaUrl.includes(AVATAR_BUCKET_MARKER)) {
      this.publishAvatar(metaUrl, user);
      return;
    }

    const cached = this.cachedAvatar(user.id);
    if (cached.includes(AVATAR_BUCKET_MARKER)) {
      await this.restoreCustomAvatarUrl(cached, user);
      return;
    }

    this.publishAvatar(metaUrl, user);
  }

  private async restoreCustomAvatarUrl(url: string, user: User): Promise<void> {
    const current = user.user_metadata?.['avatar_url'] ?? '';
    if (current !== url) {
      const { error: updateError } = await this.setAvatarUrl(url);
      if (!updateError) {
        this._user = {
          ...user,
          user_metadata: { ...(user.user_metadata ?? {}), avatar_url: url },
        };
      }
    }
    this.publishAvatar(url, user);
  }

  private publishAvatar(url: string, forUser: User) {
    if (this._user?.id !== forUser.id) {
      return;
    }
    this._avatarUrl$.next(url);
    if (url) {
      this.cacheAvatar(forUser.id, url);
      void Promise.resolve(
        this.supabaseService.supabase
          .from('profiles')
          .update({ avatar_url: url })
          .eq('id', forUser.id)
      ).catch(() => {});
    }
  }

  private cachedAvatar(userId: string): string {
    try {
      return localStorage.getItem(AVATAR_CACHE_PREFIX + userId) ?? '';
    } catch {
      return '';
    }
  }

  private cacheAvatar(userId: string, url: string) {
    try {
      localStorage.setItem(AVATAR_CACHE_PREFIX + userId, url);
    } catch {
      // Non-fatal: cache is only a rendering optimization.
    }
  }

  private clearCachedAvatar(userId: string) {
    try {
      localStorage.removeItem(AVATAR_CACHE_PREFIX + userId);
    } catch {
      // Non-fatal: cache is only a rendering optimization.
    }
  }

  private extractBucketPath(url: string | null | undefined): string | null {
    if (!url) return null;
    const idx = url.indexOf(AVATAR_BUCKET_MARKER);
    if (idx === -1) return null;
    const raw = url.slice(idx + AVATAR_BUCKET_MARKER.length).split('?')[0];
    return raw ? decodeURIComponent(raw) : null;
  }

  private async compressAvatar(file: File): Promise<File> {
    if (typeof document === 'undefined' || !file.type.startsWith('image/')) {
      return file;
    }
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      }).finally(() => URL.revokeObjectURL(objectUrl));

      const maxDim = 256;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || maxDim, img.naturalHeight || maxDim));
      const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.82);
      });
      if (!blob || blob.size === 0 || blob.size >= file.size) {
        return file;
      }
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      return new File([blob], `avatar.${ext}`, { type: blob.type });
    } catch {
      return file;
    }
  }

  private async doUploadAvatar(
    file: File
  ): Promise<{ url: string; error: { message: string } | null }> {
    const supabase = this.supabaseService.supabase;
    const user = this._user;
    if (!user) {
      return {
        url: '',
        error: { message: 'You must be signed in to upload a photo.' },
      };
    }

    const oldPaths = Array.from(
      new Set(
        [
          user.user_metadata?.['avatar_url'],
          this._avatarUrl$.value,
          this.cachedAvatar(user.id),
        ]
          .map((u) => this.extractBucketPath(u))
          .filter((p): p is string => Boolean(p))
      )
    );

    const processed = await this.compressAvatar(file);
    const ext = this.extensionFor(processed);
    const path = `avatars/${user.id}_${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, processed, { contentType: processed.type, upsert: false });
    if (error) {
      return { url: '', error: { message: error.message } };
    }

    if (oldPaths.length > 0) {
      void supabase.storage.from('avatars').remove(oldPaths).catch(() => {});
    }

    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    return { url, error: null };
  }

  private extensionFor(file: File): string {
    const byType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const fromType = byType[file.type];
    if (fromType) {
      return fromType;
    }
    const match = /\.([a-z0-9]+)$/i.exec(file.name);
    return match ? match[1].toLowerCase() : 'jpg';
  }

  private dataUrlToBlob(dataUrl: string): Blob | null {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      return null;
    }
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: match[1] });
  }
}