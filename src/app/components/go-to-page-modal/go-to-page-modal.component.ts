import {
  Component,
  Input,
  OnInit,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  ElementRef,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';

@Component({
  selector: 'app-go-to-page-modal',
  templateUrl: './go-to-page-modal.component.html',
  styleUrls: ['./go-to-page-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoToPageModalComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() totalPages: number = 1;
  @Input() currentPage: number = 1;
  @Input() suggestedPage?: number;

  @ViewChild('pageInput') pageInputRef?: ElementRef<HTMLInputElement>;

  selectedPage: number = 1;
  midPage: number = 1;
  errorMessage = signal<string | null>(null);
  private focusTimer?: ReturnType<typeof setTimeout>;

  constructor(private modalCtrl: ModalController) {}

  ngOnInit() {
    this.midPage = Math.max(1, Math.round(this.totalPages / 2));
    if (this.suggestedPage && this.suggestedPage >= 1 && this.suggestedPage <= this.totalPages) {
      this.selectedPage = this.suggestedPage;
    } else {
      this.selectedPage = this.currentPage;
    }
  }

  ngAfterViewInit() {
    this.focusTimer = setTimeout(() => {
      if (this.pageInputRef?.nativeElement) {
        this.pageInputRef.nativeElement.focus();
        this.pageInputRef.nativeElement.select();
      }
    }, 150);
  }

  ngOnDestroy() {
    if (this.focusTimer) {
      clearTimeout(this.focusTimer);
      this.focusTimer = undefined;
    }
  }

  stepUp() {
    if (this.selectedPage < this.totalPages) {
      this.selectedPage++;
      this.errorMessage.set(null);
    }
  }

  stepDown() {
    if (this.selectedPage > 1) {
      this.selectedPage--;
      this.errorMessage.set(null);
    }
  }

  setQuickPage(page: number) {
    this.selectedPage = page;
    this.errorMessage.set(null);
    if (this.pageInputRef?.nativeElement) {
      this.pageInputRef.nativeElement.focus();
    }
  }

  confirm() {
    const pageNum = Number(this.selectedPage);
    if (isNaN(pageNum) || !Number.isInteger(pageNum) || pageNum < 1 || pageNum > this.totalPages) {
      this.errorMessage.set(`Please enter a valid page number between 1 and ${this.totalPages}`);
      return;
    }
    this.modalCtrl.dismiss({ page: pageNum }, 'confirm');
  }

  dismiss() {
    this.modalCtrl.dismiss(null, 'cancel');
  }
}
