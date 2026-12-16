import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  ElementRef,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RoutineImporterService, ImportRoutineResult, MatchedDayResult, MatchedExerciseResult } from '../../services/routine-importer.service';
import { AiService } from '../../services/ai.service';
import { ToastService } from '../../services/toast.service';
import { AuthService } from '../../services/auth.service';
import {
  buildWeeklySlots,
  buildDetailedSchedule,
  cleanDayName,
  WeekDaySlot,
  DetailedScheduleItem,
} from '../../shared/schedule-planner.utils';

@Component({
  selector: 'app-routine-import-modal',
  templateUrl: './routine-import-modal.component.html',
  styleUrls: ['./routine-import-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
})
export class RoutineImportModalComponent implements OnDestroy {
  @Input() isOpen = false;

  @Output() onDismiss = new EventEmitter<void>();
  @Output() onImportComplete = new EventEmitter<ImportRoutineResult>();
  @Output() onOpenManualBuilder = new EventEmitter<ImportRoutineResult>();
  @Output() onPreviewProgram = new EventEmitter<ImportRoutineResult>();

  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  private routineImporter = inject(RoutineImporterService);
  readonly aiService = inject(AiService);
  private toastService = inject(ToastService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  activeTab: 'text' | 'image' = 'text';
  rawText = '';
  imageBase64: string | null = null;
  imageFileName: string | null = null;
  imageFileSize: string | null = null;
  imageMimeType = 'image/jpeg';

  isDragging = false;
  isProcessing = false;
  processingStep = '';

  importResult: ImportRoutineResult | null = null;
  private stepTimer1?: ReturnType<typeof setTimeout>;
  private stepTimer2?: ReturnType<typeof setTimeout>;
  private extractionRequestId = 0;

  selectTab(tab: 'text' | 'image') {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  clearText() {
    this.rawText = '';
    this.cdr.markForCheck();
  }

  triggerFileInput() {
    this.fileInputRef?.nativeElement.click();
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.handleFile(input.files[0]);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
    this.cdr.markForCheck();
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    this.cdr.markForCheck();
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    if (event.dataTransfer?.files && event.dataTransfer.files[0]) {
      this.handleFile(event.dataTransfer.files[0]);
    }
  }

  private handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      void this.toastService.error('Please upload an image file (PNG, JPG, WebP).');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      void this.toastService.error('Image is too large (max 15MB).');
      return;
    }

    this.imageFileName = file.name;

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        // High-clarity downscaling to max 1400px (standard OCR sweet spot)
        // Reduces 8MB down to ~200KB so upload is instant and AI answers in 2-3s
        const maxDim = 1400;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          this.imageBase64 = compressed;
          this.imageMimeType = 'image/jpeg';
          const sizeKb = Math.round((compressed.length * 3) / 4 / 1024);
          this.imageFileSize = `${sizeKb} KB (Optimized)`;
        } else {
          this.imageBase64 = rawDataUrl;
          this.imageMimeType = file.type || 'image/jpeg';
          this.imageFileSize = `${(file.size / 1024).toFixed(0)} KB`;
        }

        this.activeTab = 'image';
        this.cdr.markForCheck();
      };
      img.onerror = () => {
        this.imageBase64 = rawDataUrl;
        this.imageMimeType = file.type || 'image/jpeg';
        this.imageFileSize = `${(file.size / 1024).toFixed(0)} KB`;
        this.activeTab = 'image';
        this.cdr.markForCheck();
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }

  removeImage() {
    this.imageBase64 = null;
    this.imageFileName = null;
    this.imageFileSize = null;
    if (this.fileInputRef?.nativeElement) {
      this.fileInputRef.nativeElement.value = '';
    }
    this.cdr.markForCheck();
  }

  async startExtraction() {
    if (!this.authService.user) {
      await this.toastService.info('Please sign in to import routines with AI Coach.');
      return;
    }

    const isTextTab = this.activeTab === 'text';
    const isImageTab = this.activeTab === 'image';

    if (isTextTab && !this.rawText.trim()) {
      await this.toastService.error('Please paste workout notes to import.');
      return;
    }

    if (isImageTab && !this.imageBase64) {
      await this.toastService.error('Please upload a workout screenshot to import.');
      return;
    }

    const requestId = ++this.extractionRequestId;
    this.isProcessing = true;
    this.processingStep = isImageTab
      ? 'Analyzing workout screenshot with AI Vision...'
      : 'Analyzing workout structure with AI...';
    this.cdr.markForCheck();

    this.clearStepTimers();
    try {
      this.stepTimer1 = setTimeout(() => {
        if (requestId !== this.extractionRequestId) return;
        this.processingStep = 'Matching exercises to LiftTrove exercise database...';
        this.cdr.markForCheck();
      }, 3500);

      this.stepTimer2 = setTimeout(() => {
        if (requestId !== this.extractionRequestId) return;
        this.processingStep = 'Balancing sets, reps, and volume distribution...';
        this.cdr.markForCheck();
      }, 7000);

      const result = await this.routineImporter.importRoutine({
        rawText: isTextTab ? this.rawText.trim() : undefined,
        imageBase64: isImageTab ? (this.imageBase64 || undefined) : undefined,
        mimeType: isImageTab ? this.imageMimeType : undefined,
      });

      if (requestId !== this.extractionRequestId) return;

      if (!result) {
        if (!this.aiService.lastInvokeError()) {
          await this.toastService.error('Could not extract exercises from that routine.');
        }
        return;
      }

      this.importResult = result;
      this.onImportComplete.emit(result);
      await this.toastService.success(`Successfully imported "${result.generatedProgram.title}"!`);
    } catch (err: unknown) {
      if (requestId !== this.extractionRequestId) return;
      const message = err instanceof Error ? err.message : 'Error extracting routine';
      await this.toastService.error(message);
    } finally {
      this.clearStepTimers();
      if (requestId === this.extractionRequestId) {
        this.isProcessing = false;
        this.processingStep = '';
        this.cdr.markForCheck();
      }
    }
  }

  private clearStepTimers(): void {
    if (this.stepTimer1) {
      clearTimeout(this.stepTimer1);
      this.stepTimer1 = undefined;
    }
    if (this.stepTimer2) {
      clearTimeout(this.stepTimer2);
      this.stepTimer2 = undefined;
    }
  }

  ngOnDestroy(): void {
    this.extractionRequestId++;
    this.clearStepTimers();
  }

  openInManual() {
    if (!this.importResult) return;
    this.onOpenManualBuilder.emit(this.importResult);
    this.dismiss();
  }

  previewRoutine() {
    if (!this.importResult) return;
    this.onPreviewProgram.emit(this.importResult);
    this.dismiss();
  }

  resetImport() {
    this.extractionRequestId++;
    this.clearStepTimers();
    this.isProcessing = false;
    this.processingStep = '';
    this.importResult = null;
    this.cdr.markForCheck();
  }

  dismiss() {
    this.extractionRequestId++;
    this.clearStepTimers();
    this.isProcessing = false;
    this.processingStep = '';
    this.importResult = null;
    this.rawText = '';
    this.imageBase64 = null;
    this.imageFileName = null;
    this.imageFileSize = null;
    this.activeTab = 'text';
    this.isDragging = false;
    this.onDismiss.emit();
    this.cdr.markForCheck();
  }

  getTotalExercisesCount(): number {
    if (!this.importResult) return 0;
    return this.importResult.matchedDays.reduce((acc, d) => acc + d.exercises.length, 0);
  }

  getExactMatchPercent(): number {
    if (!this.importResult) return 100;
    const total = this.getTotalExercisesCount();
    if (total === 0) return 100;
    const exact = this.importResult.matchedDays.reduce(
      (acc, d) => acc + d.exercises.filter((e) => e.isExactMatch).length,
      0
    );
    return Math.round((exact / total) * 100);
  }

  getWeekSlots(): WeekDaySlot<MatchedDayResult>[] {
    if (!this.importResult?.matchedDays) return [];
    const pref = this.importResult.generatedProgram.generator_settings?.selected_days;
    return buildWeeklySlots(this.importResult.matchedDays, (d) => d.day_name, pref);
  }

  getDetailedSchedule(): DetailedScheduleItem<MatchedDayResult>[] {
    if (!this.importResult?.matchedDays) return [];
    const pref = this.importResult.generatedProgram.generator_settings?.selected_days;
    return buildDetailedSchedule(this.importResult.matchedDays, (d) => d.day_name, pref);
  }

  getWeeklyWorkoutCount(): number {
    return this.getWeekSlots().filter((s) => s.isWorkout).length;
  }

  cleanDayName(name: string): string {
    return cleanDayName(name);
  }

  getExerciseName(ex: MatchedExerciseResult): string {
    return ex?.matchedExercise?.name_en || ex?.extracted?.name || '';
  }

  trackByScheduleItem(index: number, item: DetailedScheduleItem<MatchedDayResult>): string {
    if (item.type === 'workout' && item.day) {
      return `workout-${item.workoutDayIndex}-${item.day.day_name}`;
    }
    return `rest-${item.weekdayShort}`;
  }
}
