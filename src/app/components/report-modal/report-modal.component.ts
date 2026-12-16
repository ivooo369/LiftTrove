import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import { REPORT_REASON_OPTIONS, ReportCategory } from '../../shared/content-moderation';

@Component({
  selector: 'app-report-modal',
  templateUrl: './report-modal.component.html',
  styleUrls: ['./report-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportModalComponent {
  @Input() targetLabel: string = 'Content';

  readonly reasonOptions = REPORT_REASON_OPTIONS;
  selectedCategory: ReportCategory = 'inappropriate';
  reasonText = '';
  readonly errorMessage = signal<string | null>(null);

  constructor(private modalCtrl: ModalController) {}

  selectCategory(cat: ReportCategory): void {
    this.selectedCategory = cat;
    this.errorMessage.set(null);
  }

  onReasonChange(): void {
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }
  }

  confirm(): void {
    const cleaned = this.reasonText.trim();
    if (this.selectedCategory === 'other' && cleaned.length < 3) {
      this.errorMessage.set('Please enter at least 3 characters when choosing "Other".');
      return;
    }
    if (cleaned.length > 500) {
      this.errorMessage.set('Details cannot exceed 500 characters.');
      return;
    }
    this.modalCtrl.dismiss(
      { category: this.selectedCategory, reason: cleaned },
      'confirm'
    );
  }

  dismiss(): void {
    this.modalCtrl.dismiss(null, 'cancel');
  }
}
