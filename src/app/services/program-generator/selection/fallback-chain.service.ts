import { Injectable } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import { FallbackChain } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class FallbackChainService {
  private chainsCache: Map<string, FallbackChain[]> | null = null;

  constructor(private supabaseService: SupabaseService) {}

  async getFallbackChains(): Promise<Map<string, FallbackChain[]>> {
    console.log('[FallbackChains] Fetching chains...');
    if (this.chainsCache) {
      return this.chainsCache;
    }

    const supabase = this.supabaseService.supabase;
    
    // Add timeout to prevent infinite loading
    const timeoutPromise = new Promise<any>((_, reject) => {
      setTimeout(() => reject(new Error('Fallback chains query timed out')), 10000);
    });

    const queryPromise = supabase
      .from('fallback_chains')
      .select('*')
      .order('from_tag, priority');

    let result;
    try {
      result = await Promise.race([queryPromise, timeoutPromise]);
    } catch (err) {
      console.error('[FallbackChains] Query timeout or error:', err);
      // Return empty map on timeout to allow generation to continue
      this.chainsCache = new Map();
      return this.chainsCache;
    }

    const { data, error } = result as any;

    if (error) {
      console.error('[FallbackChains] Error:', error);
      throw new Error(`Failed to load fallback chains: ${error.message}`);
    }

    const chainsMap = new Map<string, FallbackChain[]>();
    for (const chain of (data as FallbackChain[]) ?? []) {
      const existing = chainsMap.get(chain.from_tag) ?? [];
      existing.push(chain);
      chainsMap.set(chain.from_tag, existing);
    }

    console.log('[FallbackChains] Loaded:', chainsMap.size, 'chains');
    this.chainsCache = chainsMap;
    return chainsMap;
  }

  async getFallbackEquipment(primaryEquipment: string[]): Promise<string[]> {
    const chains = await this.getFallbackChains();
    const fallbackSet = new Set<string>();

    for (const equip of primaryEquipment) {
      const chain = chains.get(equip);
      if (chain) {
        for (const link of chain) {
          fallbackSet.add(link.to_tag);
        }
      }
    }

    // Bodyweight fallback (only if user has it available)
    if (!fallbackSet.has('bodyweight')) {
      fallbackSet.add('bodyweight');
    }

    return Array.from(fallbackSet);
  }

  getFallbackPriorityOrder(
    primaryEquipment: string[],
    targetEquipment: string
  ): string[] {
    const priorityOrder: string[] = [];
    
    // Add primary equipment first
    for (const equip of primaryEquipment) {
      if (!priorityOrder.includes(equip)) {
        priorityOrder.push(equip);
      }
    }
    
    // Add target equipment if not already included
    if (!priorityOrder.includes(targetEquipment)) {
      priorityOrder.push(targetEquipment);
    }
    
    return priorityOrder;
  }

  async findFirstAvailableCategory(
    category: string,
    preferredEquipment: string[],
    exercisePool: Map<string, any[]>
  ): Promise<{ equipment: string; exercises: any[] } | null> {
    const chains = await this.getFallbackChains();

    for (const preferred of preferredEquipment) {
      const chain = chains.get(preferred);
      if (!chain) continue;

      for (const link of chain) {
        const exercises = exercisePool.get(category)?.filter(
          (ex) => ex.exercise.equipment_tags?.includes(link.to_tag)
        );
        if (exercises && exercises.length > 0) {
          return { equipment: link.to_tag, exercises };
        }
      }

      const directExercises = exercisePool.get(category)?.filter(
        (ex) => ex.exercise.equipment_tags?.includes(preferred)
      );
      if (directExercises && directExercises.length > 0) {
        return { equipment: preferred, exercises: directExercises };
      }
    }

    return null;
  }

  clearCache(): void {
    this.chainsCache = null;
  }
}