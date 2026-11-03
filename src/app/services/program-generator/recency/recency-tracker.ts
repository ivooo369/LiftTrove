import { Injectable } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import { RecencyData } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class RecencyTracker {
  private readonly MAX_RECENCY_ITEMS = 60;
  private readonly MAX_GENERATIONS = 3;

  constructor(private supabaseService: SupabaseService) {}

  async getRecency(userId: string): Promise<string[]> {
    const supabase = this.supabaseService.supabase;
    const { data, error } = await supabase
      .from('profiles')
      .select('generator_recency')
      .eq('id', userId)
      .single();

    if (error) {
      const pgError = error as { code?: string; message?: string };
      if (pgError.code === 'PGRST204' || pgError.code === 'PGRST116' || pgError.message?.includes('column') || pgError.message?.includes('generator_recency')) {
        return [];
      }
      return [];
    }

    if (!data?.generator_recency) {
      return [];
    }

    return (data.generator_recency as string[]) ?? [];
  }

  async updateRecency(userId: string, exerciseIds: string[]): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const current = await this.getRecency(userId);

    const newIds = exerciseIds.filter((id) => !current.includes(id));
    const updated = [...newIds, ...current].slice(0, this.MAX_RECENCY_ITEMS);

    const { error } = await supabase
      .from('profiles')
      .update({ generator_recency: updated })
      .eq('id', userId);

    if (error) {
      const pgError = error as { code?: string; message?: string };
      if (pgError.code === 'PGRST204' || pgError.message?.includes('column') || pgError.message?.includes('generator_recency')) {
        return;
      }
      throw new Error(`Failed to update recency: ${error.message}`);
    }
  }

  async clearRecency(userId: string): Promise<void> {
    const supabase = this.supabaseService.supabase;
    const { error } = await supabase
      .from('profiles')
      .update({ generator_recency: [] })
      .eq('id', userId);

    if (error) {
      const pgError = error as { code?: string; message?: string };
      if (pgError.code === 'PGRST204' || pgError.message?.includes('column') || pgError.message?.includes('generator_recency')) {
        return;
      }
      throw new Error(`Failed to clear recency: ${error.message}`);
    }
  }
}