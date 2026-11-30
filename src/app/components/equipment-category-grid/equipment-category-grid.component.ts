import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { getEquipmentImageUrl } from '../../shared/asset-urls';
import { equipmentIcon, formatEquipmentName } from '../../shared/equipment-icons';

@Component({
  selector: 'app-equipment-category-grid',
  templateUrl: './equipment-category-grid.component.html',
  styleUrls: ['./equipment-category-grid.component.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquipmentCategoryGridComponent {
  @Input({ required: true }) label!: string;
  @Input({ required: true }) items: readonly string[] = [];
  @Input() expanded = false;
  @Input() primary = false;
  @Input() highlighted = false;
  @Input() selectedItems: readonly string[] = [];
  @Input() alwaysAvailable = false;

  @Output() headerToggle = new EventEmitter<void>();
  @Output() itemToggle = new EventEmitter<string>();

  isSelected(item: string): boolean {
    if (item === 'bodyweight') return true;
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
