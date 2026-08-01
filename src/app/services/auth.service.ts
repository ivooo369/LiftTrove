import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  AuthChangeEvent,
  AuthError,
  AuthSession,
  Session,
  User,
} from '@supabase/supabase-js';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private _session: AuthSession | null = null;
  private _user: User | null = null;

  constructor(private supabaseService: SupabaseService) {
    this.supabaseService.supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        this._session = session;
        this._user = session?.user ?? null;
      }
    );
  }

  get session() {
    return this._session;
  }

  get user() {
    return this._user;
  }

  async signUp(email: string, password: string, username: string) {
    const supabase = this.supabaseService.supabase;

    // Username uniqueness — check the profiles table first
    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    if (existing) {
      return {
        data: null,
        error: { message: 'User with this username already exists' } as AuthError,
      };
    }

    // Create the auth user
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username },
      },
    });

    if (error) {
      // Supabase returns "User already registered" for duplicate emails
      if (/already registered/i.test(error.message)) {
        return {
          data,
          error: { ...error, message: 'User with this email already exists' },
        };
      }
      return { data, error };
    }

    // Then insert into profiles table
    if (data?.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        username,
      });
      if (profileError) {
        return {
          data,
          error: { ...profileError, message: 'User with this username already exists' },
        };
      }
    }

    return { data, error };
  }

  async signIn(email: string, password: string) {
    const { data, error } =
      await this.supabaseService.supabase.auth.signInWithPassword({
        email,
        password,
      });
    return { data, error };
  }

  async signOut() {
    const { error } = await this.supabaseService.supabase.auth.signOut();
    return { error };
  }
}
