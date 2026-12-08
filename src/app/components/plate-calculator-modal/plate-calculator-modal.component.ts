import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnInit,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import type { PlateCount, BarOption } from '../../models/interfaces';
export type { PlateCount, BarOption } from '../../models/interfaces';


@Component({
  selector: 'app-plate-calculator-modal',
  templateUrl: './plate-calculator-modal.component.html',
  styleUrls: ['./plate-calculator-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
})
export class PlateCalculatorModalComponent implements OnInit {
  @Input() initialWeight = 60;
  @Input() unit: 'kg' | 'lbs' = 'kg';

  readonly targetWeight = signal<number>(60);
  readonly weightInputText = signal<string>('60');
  readonly selectedUnit = signal<'kg' | 'lbs'>('kg');
  readonly selectedBar = signal<number>(20); // current bar weight in active unit

  readonly barOptions: BarOption[] = [
    { label: 'Olympic Bar (Standard)', weightKg: 20, weightLbs: 45 },
    { label: "Women's / Technique Bar", weightKg: 15, weightLbs: 35 },
    { label: 'EZ Curl / Short Bar', weightKg: 10, weightLbs: 25 },
    { label: 'Smith Machine Bar', weightKg: 7, weightLbs: 15 },
  ];

  // Standard plate denominations
  private readonly kgPlatesConfig = [
    { weight: 25, color: '#EF4444', textColor: '#FFFFFF', heightPercent: 100 },
    { weight: 20, color: '#3B82F6', textColor: '#FFFFFF', heightPercent: 96 },
    { weight: 15, color: '#EAB308', textColor: '#1E1E2E', heightPercent: 88 },
    { weight: 10, color: '#10B981', textColor: '#FFFFFF', heightPercent: 78 },
    { weight: 5, color: '#E2E8F0', textColor: '#1E293B', heightPercent: 64 },
    { weight: 2.5, color: '#475569', textColor: '#FFFFFF', heightPercent: 54 },
    { weight: 1.25, color: '#E5B13A', textColor: '#1E1E2E', heightPercent: 44 },
  ];

  private readonly lbsPlatesConfig = [
    { weight: 45, color: '#3B82F6', textColor: '#FFFFFF', heightPercent: 100 },
    { weight: 35, color: '#EAB308', textColor: '#1E1E2E', heightPercent: 90 },
    { weight: 25, color: '#10B981', textColor: '#FFFFFF', heightPercent: 80 },
    { weight: 10, color: '#94A3B8', textColor: '#1E293B', heightPercent: 66 },
    { weight: 5, color: '#475569', textColor: '#FFFFFF', heightPercent: 54 },
    { weight: 2.5, color: '#E5B13A', textColor: '#1E1E2E', heightPercent: 44 },
  ];

  readonly calculation = computed(() => {
    const total = Math.max(0, this.targetWeight());
    const bar = this.selectedBar();
    const isKg = this.selectedUnit() === 'kg';
    const config = isKg ? this.kgPlatesConfig : this.lbsPlatesConfig;

    if (total <= bar) {
      return {
        weightPerSide: 0,
        platesPerSide: [] as PlateCount[],
        flatPlateList: [] as { weight: number; color: string; textColor: string; heightPercent: number }[],
        remainder: 0,
        actualTotal: bar,
      };
    }

    const loadNeeded = total - bar;
    let perSideNeeded = loadNeeded / 2;
    const platesPerSide: PlateCount[] = [];
    const flatPlateList: { weight: number; color: string; textColor: string; heightPercent: number }[] = [];

    let remaining = perSideNeeded;

    for (const plate of config) {
      if (remaining >= plate.weight) {
        const count = Math.floor(remaining / plate.weight);
        if (count > 0) {
          platesPerSide.push({
            weight: plate.weight,
            count,
            color: plate.color,
            textColor: plate.textColor,
            heightPercent: plate.heightPercent,
          });

          for (let i = 0; i < count; i++) {
            flatPlateList.push({
              weight: plate.weight,
              color: plate.color,
              textColor: plate.textColor,
              heightPercent: plate.heightPercent,
            });
          }

          remaining = Math.round((remaining - count * plate.weight) * 1000) / 1000;
        }
      }
    }

    const loadedWeightPerSide = perSideNeeded - remaining;
    const actualTotal = Math.round((bar + loadedWeightPerSide * 2) * 100) / 100;

    return {
      weightPerSide: loadedWeightPerSide,
      platesPerSide,
      flatPlateList,
      remainder: Math.round(remaining * 2 * 100) / 100,
      actualTotal,
    };
  });

  constructor(private modalCtrl: ModalController) {}

  ngOnInit(): void {
    this.selectedUnit.set(this.unit || 'kg');
    const defaultBar = this.unit === 'lbs' ? 45 : 20;
    this.selectedBar.set(defaultBar);

    const startWeight = this.initialWeight > 0 ? this.initialWeight : (this.unit === 'lbs' ? 135 : 60);
    this.targetWeight.set(startWeight);
    this.weightInputText.set(String(startWeight));
  }

  setUnit(newUnit: 'kg' | 'lbs'): void {
    if (this.selectedUnit() === newUnit) return;
    const current = this.targetWeight();

    if (newUnit === 'lbs') {
      // Convert kg to lbs
      this.selectedUnit.set('lbs');
      this.selectedBar.set(45);
      const next = Math.round(current * 2.20462 / 5) * 5 || 135;
      this.targetWeight.set(next);
      this.weightInputText.set(String(next));
    } else {
      // Convert lbs to kg
      this.selectedUnit.set('kg');
      this.selectedBar.set(20);
      const next = Math.round((current / 2.20462) / 2.5) * 2.5 || 60;
      this.targetWeight.set(next);
      this.weightInputText.set(String(next));
    }
  }

  setBar(barWeight: number): void {
    this.selectedBar.set(barWeight);
  }

  adjustWeight(delta: number): void {
    const current = this.targetWeight();
    const updated = Math.round(Math.max(this.selectedBar(), current + delta) * 100) / 100;
    this.targetWeight.set(updated);
    this.weightInputText.set(String(updated));
  }

  onWeightInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value;
    if (raw.trim() === '') {
      this.weightInputText.set('');
      this.targetWeight.set(0);
      return;
    }
    const val = parseFloat(raw);
    if (!isNaN(val) && val >= 0) {
      this.weightInputText.set(raw);
      this.targetWeight.set(val);
    } else {
      input.value = this.weightInputText();
    }
  }

  applyAndClose(): void {
    void this.modalCtrl.dismiss({
      appliedWeight: this.calculation().actualTotal,
      unit: this.selectedUnit(),
    });
  }

  dismiss(): void {
    void this.modalCtrl.dismiss();
  }
}
