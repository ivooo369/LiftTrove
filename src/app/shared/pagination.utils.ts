import { ModalController } from '@ionic/angular';
import { GoToPageModalComponent } from '../components/go-to-page-modal/go-to-page-modal.component';

export type PaginationItem =
  | { type: 'page'; page: number; key: string }
  | { type: 'ellipsis'; position: 'left' | 'right'; suggestedPage: number; key: string };

/**
 * Generates an array of page numbers and ellipsis markers.
 * Starts with 1 2 3 ... total instead of 5 items.
 */
export function generatePagination(
  current: number,
  total: number
): PaginationItem[] {
  if (total <= 1) return [];

  // If total pages is 4 or fewer, show all pages directly
  if (total <= 4) {
    const items: PaginationItem[] = [];
    for (let i = 1; i <= total; i++) {
      items.push({ type: 'page', page: i, key: `p-${i}` });
    }
    return items;
  }

  const items: PaginationItem[] = [];

  // When near the start (current in 1..3): 1, 2, 3, '...', total
  if (current <= 3) {
    for (let i = 1; i <= 3; i++) {
      items.push({ type: 'page', page: i, key: `p-${i}` });
    }
    const rightSuggested = Math.min(total, Math.round((3 + total) / 2));
    items.push({
      type: 'ellipsis',
      position: 'right',
      suggestedPage: rightSuggested,
      key: 'ellipsis-right',
    });
    items.push({ type: 'page', page: total, key: `p-${total}` });
  }
  // When near the end (current in total-2..total): 1, '...', total-2, total-1, total
  else if (current >= total - 2) {
    items.push({ type: 'page', page: 1, key: 'p-1' });
    const leftSuggested = Math.max(1, Math.round((1 + (total - 2)) / 2));
    items.push({
      type: 'ellipsis',
      position: 'left',
      suggestedPage: leftSuggested,
      key: 'ellipsis-left',
    });
    for (let i = total - 2; i <= total; i++) {
      items.push({ type: 'page', page: i, key: `p-${i}` });
    }
  }
  // When in the middle: 1, '...', current-1, current, current+1, '...', total
  else {
    items.push({ type: 'page', page: 1, key: 'p-1' });
    const leftSuggested = Math.max(1, Math.round((1 + (current - 1)) / 2));
    items.push({
      type: 'ellipsis',
      position: 'left',
      suggestedPage: leftSuggested,
      key: 'ellipsis-left',
    });
    for (let i = current - 1; i <= current + 1; i++) {
      items.push({ type: 'page', page: i, key: `p-${i}` });
    }
    const rightSuggested = Math.min(total, Math.round((current + 1 + total) / 2));
    items.push({
      type: 'ellipsis',
      position: 'right',
      suggestedPage: rightSuggested,
      key: 'ellipsis-right',
    });
    items.push({ type: 'page', page: total, key: `p-${total}` });
  }

  return items;
}

/**
 * Prompts the user to jump to a specific page using the custom themed GoToPage modal.
 */
export async function promptGoToPage(
  modalCtrl: ModalController,
  totalPages: number,
  currentPage: number,
  suggestedPage: number | undefined,
  onSelect: (page: number) => void
): Promise<void> {
  const modal = await modalCtrl.create({
    component: GoToPageModalComponent,
    componentProps: {
      totalPages,
      currentPage,
      suggestedPage,
    },
    cssClass: 'go-to-page-modal',
    backdropDismiss: true,
  });

  await modal.present();

  const { data, role } = await modal.onWillDismiss();
  if (role === 'confirm' && data && typeof data.page === 'number') {
    onSelect(data.page);
  }
}
