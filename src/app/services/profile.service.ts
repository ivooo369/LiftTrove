import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { DbProfile, DbProfileWithStats } from '../models/database.types';

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  private get supabase() {
    return this.supabaseService.supabase;
  }

  private buildFallbackProfile(userId: string, isOwner: boolean): DbProfile {
    return {
      id: userId,
      username: isOwner
        ? (this.authService.user?.user_metadata?.['username'] as string) || null
        : null,
      full_name: isOwner
        ? (this.authService.user?.user_metadata?.['full_name'] as string) || null
        : null,
      avatar_url: isOwner ? this.authService.avatarUrl$.value || null : null,
      bio: null,
      units: isOwner ? (this.authService.user?.user_metadata?.['units'] as string) || 'kg' : 'kg',
      gender: null,
      birth_date: isOwner
        ? (this.authService.user?.user_metadata?.['birth_date'] as string) || null
        : null,
      height: isOwner
        ? (this.authService.user?.user_metadata?.['height'] as number) ?? null
        : null,
      weight: isOwner
        ? (this.authService.user?.user_metadata?.['weight'] as number) ?? null
        : null,
      equipment: ['bodyweight'],
    };
  }

  /**
   * Fetch basic profile fields for settings/editor screens without follower or program counts.
   */
  async getProfileById(userId: string): Promise<DbProfile | null> {
    if (!userId) return null;
    const isOwner = this.authService.user?.id === userId;
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.warn('Error fetching profile:', error.message);
    }

    return (data as DbProfile | null) || this.buildFallbackProfile(userId, isOwner);
  }

  /**
   * Fetch full public profile with stats, clone counts, follower counts, and follow status.
   */
  async getProfileWithStats(userId: string): Promise<DbProfileWithStats | null> {
    if (!userId) return null;

    const currentUserId = this.authService.user?.id;
    const isOwner = currentUserId === userId;

    let programQuery = this.supabase
      .from('workout_programs')
      .select('id, clone_count, is_public')
      .eq('author_id', userId);

    if (!isOwner) {
      programQuery = programQuery.eq('is_public', true);
    }

    const [profileRes, programsRes, followersRes, followingRes, followRecordRes] = await Promise.all([
      this.supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle(),
      programQuery,
      this.supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', userId),
      this.supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_id', userId),
      currentUserId && !isOwner
        ? this.supabase
            .from('follows')
            .select('follower_id')
            .eq('follower_id', currentUserId)
            .eq('following_id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (profileRes.error) {
      console.warn('Error fetching profile:', profileRes.error.message);
    }

    const resolvedProfile: DbProfile =
      (profileRes.data as DbProfile | null) || this.buildFallbackProfile(userId, isOwner);

    const programs = programsRes.data || [];
    const totalClones = programs.reduce(
      (sum, p) => sum + (Number(p.clone_count) || 0),
      0
    );

    return {
      ...resolvedProfile,
      followers_count: followersRes.count || 0,
      following_count: followingRes.count || 0,
      programs_count: programs.length,
      total_clone_count: totalClones,
      is_following: !!followRecordRes.data,
    };
  }

  /**
   * Update the user's profile in both public.profiles and auth user_metadata.
   */
  async updateProfile(updates: {
    username?: string;
    full_name?: string;
    bio?: string;
    units?: string;
    gender?: string;
    birth_date?: string | null;
    height?: number | null;
    weight?: number | null;
    equipment?: string[];
    avatar_url?: string | null;
  }): Promise<{ error: Error | null }> {
    const user = this.authService.user;
    if (!user) {
      return { error: new Error('You must be signed in to update your profile.') };
    }

    try {
      // 1. If username changed, ensure it's not taken by another user
      if (updates.username) {
        const cleanUsername = updates.username.trim().toLowerCase();
        const escapedUsername = cleanUsername.replace(/[\\%_]/g, '\\$&');
        const { data: existingUser } = await this.supabase
          .from('profiles')
          .select('id')
          .ilike('username', escapedUsername)
          .neq('id', user.id)
          .maybeSingle();

        if (existingUser) {
          return { error: new Error(`The username "@${cleanUsername}" is already taken.`) };
        }
      }

      // 2. Update public.profiles
      const profilePayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.username !== undefined) profilePayload['username'] = updates.username.trim() || null;
      if (updates.full_name !== undefined) profilePayload['full_name'] = updates.full_name.trim() || null;
      if (updates.bio !== undefined) profilePayload['bio'] = updates.bio.trim() || null;
      if (updates.units !== undefined) profilePayload['units'] = updates.units;
      if (updates.gender !== undefined) profilePayload['gender'] = updates.gender;
      if (updates.birth_date !== undefined) profilePayload['birth_date'] = updates.birth_date || null;
      if (updates.height !== undefined) profilePayload['height'] = updates.height;
      if (updates.weight !== undefined) profilePayload['weight'] = updates.weight;
      if (updates.equipment !== undefined) profilePayload['equipment'] = updates.equipment;
      if (updates.avatar_url !== undefined) profilePayload['avatar_url'] = updates.avatar_url;

      const { error: profileError } = await this.supabase
        .from('profiles')
        .upsert({ id: user.id, ...profilePayload });

      if (profileError) {
        return { error: new Error(profileError.message || 'Failed to update profile.') };
      }

      // 3. Update auth user metadata so session & AuthService remain completely synced
      const metaPayload: Record<string, any> = {};
      if (updates.full_name !== undefined) metaPayload['full_name'] = updates.full_name.trim();
      if (updates.username !== undefined) metaPayload['username'] = updates.username.trim();
      if (updates.bio !== undefined) metaPayload['bio'] = updates.bio.trim();
      if (updates.units !== undefined) metaPayload['units'] = updates.units;
      if (updates.gender !== undefined) metaPayload['gender'] = updates.gender;
      if (updates.birth_date !== undefined) metaPayload['birth_date'] = updates.birth_date || null;
      if (updates.height !== undefined) metaPayload['height'] = updates.height;
      if (updates.weight !== undefined) metaPayload['weight'] = updates.weight;
      if (updates.equipment !== undefined) metaPayload['equipment'] = updates.equipment;
      if (updates.avatar_url !== undefined) metaPayload['avatar_url'] = updates.avatar_url;

      await this.authService.updateProfile(metaPayload);

      return { error: null };
    } catch (err: any) {
      return { error: err instanceof Error ? err : new Error(String(err)) };
    }
  }

  /**
   * Follow a user
   */
  async followUser(targetUserId: string): Promise<void> {
    const currentUserId = this.authService.user?.id;
    if (!currentUserId) {
      throw new Error('You must be signed in to follow an athlete.');
    }
    if (currentUserId === targetUserId) {
      throw new Error('You cannot follow yourself.');
    }

    const { error } = await this.supabase
      .from('follows')
      .insert({
        follower_id: currentUserId,
        following_id: targetUserId,
      });

    if (error && !error.message?.includes('duplicate key')) {
      throw new Error(error.message);
    }
  }

  /**
   * Unfollow a user
   */
  async unfollowUser(targetUserId: string): Promise<void> {
    const currentUserId = this.authService.user?.id;
    if (!currentUserId) {
      throw new Error('You must be signed in.');
    }

    const { error } = await this.supabase
      .from('follows')
      .delete()
      .eq('follower_id', currentUserId)
      .eq('following_id', targetUserId);

    if (error) {
      throw new Error(error.message);
    }
  }

  /**
   * Get list of followers for a user
   */
  async getFollowers(userId: string): Promise<DbProfile[]> {
    const { data, error } = await this.supabase
      .from('follows')
      .select('follower:profiles!follows_follower_id_fkey(*)')
      .eq('following_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      // Fallback without foreign key name if alias differs
      const { data: rawData } = await this.supabase
        .from('follows')
        .select('follower_id')
        .eq('following_id', userId);

      if (!rawData || rawData.length === 0) return [];
      const ids = rawData.map((r: any) => r.follower_id);
      const { data: profiles } = await this.supabase
        .from('profiles')
        .select('*')
        .in('id', ids);

      return (profiles as DbProfile[]) || [];
    }

    return (data || []).map((row: any) => row.follower).filter(Boolean);
  }

  /**
   * Get list of users followed by a user
   */
  async getFollowing(userId: string): Promise<DbProfile[]> {
    const { data, error } = await this.supabase
      .from('follows')
      .select('following:profiles!follows_following_id_fkey(*)')
      .eq('follower_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      const { data: rawData } = await this.supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', userId);

      if (!rawData || rawData.length === 0) return [];
      const ids = rawData.map((r: any) => r.following_id);
      const { data: profiles } = await this.supabase
        .from('profiles')
        .select('*')
        .in('id', ids);

      return (profiles as DbProfile[]) || [];
    }

    return (data || []).map((row: any) => row.following).filter(Boolean);
  }

  /**
   * Get IDs of users followed by current user (for feed filtering)
   */
  async getFollowingUserIds(userId?: string): Promise<string[]> {
    const target = userId || this.authService.user?.id;
    if (!target) return [];

    const { data } = await this.supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', target);

    return (data || []).map((r: any) => r.following_id);
  }

  /**
   * Permanently delete user account and all profile data
   */
  async deleteAccount(): Promise<void> {
    const user = this.authService.user;
    if (!user) {
      throw new Error('Not authenticated.');
    }

    // 1. Attempt RPC call
    const { error: rpcError } = await this.supabase.rpc('delete_user_account');

    if (rpcError) {
      console.warn('RPC delete_user_account failed, attempting cascade delete:', rpcError.message);
      // Fallback: Delete profile directly (RLS delete)
      await this.supabase.from('profiles').delete().eq('id', user.id);
      await this.supabase.from('workout_programs').delete().eq('author_id', user.id);
    }

    // 2. Sign out and clear local session
    await this.authService.signOut();
  }
}
