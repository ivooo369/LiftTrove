import { Injectable } from '@angular/core';
import {
  GeneratorSettings,
  PhaseType,
  PHASE_MODIFIERS,
  PeriodizationModel,
  DeloadCadence,
} from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class PhasePlannerService {
  getPhaseForWeek(settings: GeneratorSettings, weekIndex: number): PhaseType {
    const duration = settings.duration_weeks ?? 1;
    if (duration <= 1 && (!settings.phases || settings.phases === 'single')) {
      return 'build';
    }

    const totalWeeks = duration > 1 ? duration : 12;
    const weekNum = weekIndex + 1;
    const deload: DeloadCadence = settings.deload_cadence ?? 'every_4';

    if (deload === 'every_4' && totalWeeks >= 4 && weekNum % 4 === 0) {
      return 'deload';
    }
    if (deload === 'final_week' && totalWeeks >= 4 && weekNum === totalWeeks) {
      return 'deload';
    }

    const model: PeriodizationModel = settings.periodization_model ?? this.inferModelFromPhases(settings.phases);
    const progress = totalWeeks > 1 ? weekIndex / (totalWeeks - 1) : 0.5;

    switch (model) {
      case 'undulating': {
        const posInWave = weekIndex % 4;
        if (posInWave === 0) return 'prep';
        if (posInWave === 1) return 'build';
        return 'peak';
      }
      case 'block': {
        if (totalWeeks <= 4) {
          return weekIndex === 0 ? 'prep' : weekIndex < 3 ? 'build' : 'peak';
        }
        const blockIdx = Math.floor(weekIndex / 4);
        if (totalWeeks === 8) {
          return blockIdx === 0 ? (weekIndex === 0 ? 'prep' : 'build') : 'peak';
        }
        if (blockIdx === 0) return 'prep';
        if (blockIdx === 1) return 'build';
        return 'peak';
      }
      case 'linear':
      default: {
        if (progress < 0.28) return 'prep';
        if (progress < 0.72) return 'build';
        return 'peak';
      }
    }
  }

  getBlockNumber(weekIndex: number): number {
    return Math.floor(weekIndex / 4) + 1;
  }

  getBlockLabel(blockNumber: number, phase: PhaseType): string {
    const labels: Record<PhaseType, string> = {
      prep: 'Accumulation / Prep',
      build: 'Hypertrophy & Volume Build',
      peak: 'Intensification & Peak',
      deload: 'Recovery & Deload',
    };
    return `Block ${blockNumber}: ${labels[phase]}`;
  }

  getPhaseModifiers(settings: GeneratorSettings, weekIndex: number): { volume: number; intensity: number } {
    const phase = this.getPhaseForWeek(settings, weekIndex);
    return PHASE_MODIFIERS[phase];
  }

  getAllPhases(settings: GeneratorSettings, totalWeeks: number): PhaseType[] {
    return Array.from({ length: totalWeeks }, (_, i) => this.getPhaseForWeek(settings, i));
  }

  private inferModelFromPhases(phases?: GeneratorSettings['phases']): PeriodizationModel {
    if (phases === 'strength-power' || phases === 'hypertrophy-strength') return 'block';
    return 'linear';
  }
}