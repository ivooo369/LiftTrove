import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { ExerciseCatalogService } from '../../services/exercise-catalog.service';
import { getEquipmentImageUrl } from '../../shared/asset-urls';
import { equipmentIcon, formatEquipmentName, getAuxiliaryEquipment } from '../../shared/equipment-icons';

@Component({
  selector: 'app-equipment-category-grid',
  templateUrl: './equipment-category-grid.component.html',
  styleUrls: ['./equipment-category-grid.component.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquipmentCategoryGridComponent implements OnInit {
  private static countsCache: Record<string, number> | null = null;
  private static countsPromise: Promise<Record<string, number>> | null = null;

  @Input({ required: true }) label!: string;
  @Input({ required: true }) items: readonly string[] = [];
  @Input() expanded = false;
  @Input() primary = false;
  @Input() highlighted = false;
  @Input() selectedItems: readonly string[] = [];
  @Input() alwaysAvailable = false;

  @Output() headerToggle = new EventEmitter<void>();
  @Output() itemToggle = new EventEmitter<string>();

  equipmentCounts: Record<string, number> = EquipmentCategoryGridComponent.countsCache ?? {};

  constructor(
    private catalogService: ExerciseCatalogService,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit(): Promise<void> {
    if (EquipmentCategoryGridComponent.countsCache) {
      this.equipmentCounts = EquipmentCategoryGridComponent.countsCache;
      return;
    }
    if (!EquipmentCategoryGridComponent.countsPromise) {
      EquipmentCategoryGridComponent.countsPromise = this.computeCounts().catch((err) => {
        EquipmentCategoryGridComponent.countsPromise = null;
        console.warn('[EquipmentCategoryGrid] Failed to load counts:', err);
        return {};
      });
    }
    this.equipmentCounts = await EquipmentCategoryGridComponent.countsPromise;
    this.cdr.markForCheck();
  }

  private async computeCounts(): Promise<Record<string, number>> {
    const exercises = await this.catalogService.getAll();
    const counts: Record<string, number> = {};
    for (const ex of exercises) {
      const eq = ex.equipment || 'bodyweight';
      counts[eq] = (counts[eq] || 0) + 1;
      // Count exercises where a flat bench is required as secondary apparatus (excluding incline/decline/preacher)
      if (eq !== 'flat_bench' && getAuxiliaryEquipment(ex) === 'Flat Bench') {
        counts['flat_bench'] = (counts['flat_bench'] || 0) + 1;
      }
    }
    EquipmentCategoryGridComponent.countsCache = counts;
    return counts;
  }

  getCount(item: string): number {
    return this.equipmentCounts[item] ?? 0;
  }

  get sortedItems(): readonly string[] {
    return [...this.items].sort((a, b) => {
      const diff = this.getCount(b) - this.getCount(a);
      return diff !== 0 ? diff : this.formatName(a).localeCompare(this.formatName(b));
    });
  }

  isSelected(item: string): boolean {
    if (item === 'bodyweight' || this.alwaysAvailable) return true;
    return this.selectedItems.includes(item);
  }

  isDisabled(item: string): boolean {
    return item === 'bodyweight' || this.alwaysAvailable;
  }

  onItemClick(item: string): void {
    if (this.isDisabled(item)) return;
    this.itemToggle.emit(item);
  }

  getEquipmentImg(item: string): string | null {
    return getEquipmentImageUrl(item);
  }

  getEquipmentIcon(item: string): string {
    return equipmentIcon(item);
  }

  formatName(item: string): string {
    return formatEquipmentName(item);
  }
}
