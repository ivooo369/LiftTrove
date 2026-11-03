import { Injectable } from '@angular/core';
import { GeneratorSettings, PhaseType, PHASE_MODIFIERS } from '../models/generator.types';

@Injectable({ providedIn: 'root' })
export class PhasePlannerService {
  getPhaseForWeek(settings: GeneratorSettings, weekIndex: number): PhaseType {
    if (settings.phases === 'single') return 'build';

    switch (settings.phases) {
      case 'hypertrophy-strength':
        if (weekIndex < 4) return 'prep';
        if (weekIndex < 8) return 'build';
        if (weekIndex < 11) return 'peak';
        return 'deload';
      case 'strength-power':
        if (weekIndex < 4) return 'build';
        if (weekIndex < 8) return 'peak';
        if (weekIndex < 11) return 'build';
        return 'deload';
      case 'custom-12':
        if (weekIndex < 3) return 'prep';
        if (weekIndex < 7) return 'build';
        if (weekIndex < 10) return 'peak';
        return 'deload';
      default:
        return 'build';
    }
  }

  getPhaseModifiers(settings: GeneratorSettings, weekIndex: number): { volume: number; intensity: number } {
    const phase = this.getPhaseForWeek(settings, weekIndex);
    return PHASE_MODIFIERS[phase];
  }

  getAllPhases(settings: GeneratorSettings, totalWeeks: number): PhaseType[] {
    return Array.from({ length: totalWeeks }, (_, i) => this.getPhaseForWeek(settings, i));
  }
}