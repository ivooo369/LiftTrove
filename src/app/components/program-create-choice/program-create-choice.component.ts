import { Component, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SharedModule } from '../../shared.module';
import { AuthService } from '../../services/auth.service';
import { ProgramService } from '../../services/program.service';
import { ToastService } from '../../services/toast.service';
import { RoutineImportModalComponent } from '../routine-import-modal/routine-import-modal.component';
import { ProgramPreviewModalComponent } from '../program-preview-modal/program-preview-modal.component';
import { ImportRoutineResult } from '../../services/routine-importer.service';
import { GeneratedProgram } from '../../services/program-generator/models/generator.types';

@Component({
  selector: 'app-program-create-choice',
  templateUrl: './program-create-choice.component.html',
  styleUrls: ['./program-create-choice.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    CommonModule,
    IonicModule,
    FormsModule,
    SharedModule,
    RoutineImportModalComponent,
    ProgramPreviewModalComponent,
  ],
})
export class ProgramCreateChoiceComponent {
  private navigating = false;
  aiPrompt = '';

  importModalOpen = false;
  previewModalOpen = false;
  previewProgram: GeneratedProgram | null = null;
  saving = false;

  constructor(
    private router: Router,
    private authService: AuthService,
    private programService: ProgramService,
    private toastService: ToastService,
    private cdr: ChangeDetectorRef
  ) {}

  openImportModal(event?: MouseEvent) {
    event?.preventDefault();
    this.importModalOpen = true;
    this.cdr.markForCheck();
  }

  closeImportModal() {
    this.importModalOpen = false;
    this.cdr.markForCheck();
  }

  onImportCompleted(result: ImportRoutineResult) {
    this.previewProgram = result.generatedProgram;
    this.cdr.markForCheck();
  }

  async openManualWithImport(result: ImportRoutineResult) {
    this.importModalOpen = false;
    this.cdr.markForCheck();
    await this.router.navigate(['/programs', 'manually'], {
      state: { generatedProgram: result.generatedProgram },
    });
  }

  openPreviewWithImport(result: ImportRoutineResult) {
    this.importModalOpen = false;
    this.previewProgram = result.generatedProgram;
    this.previewModalOpen = true;
    this.cdr.markForCheck();
  }

  closePreview() {
    this.previewModalOpen = false;
    this.cdr.markForCheck();
  }

  onProgramUpdated(updated: GeneratedProgram) {
    this.previewProgram = updated;
    this.cdr.markForCheck();
  }

  async saveImportedProgram() {
    if (!this.previewProgram || this.saving) return;

    if (!this.authService.user) {
      await this.toastService.info('Please sign in to save your imported routine.');
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();

    try {
      const created = await this.programService.saveGeneratedProgram(this.previewProgram, true);
      this.saving = false;
      this.previewModalOpen = false;
      this.cdr.markForCheck();

      await this.toastService.success(`Program "${created.title}" saved successfully!`);
      await this.router.navigate(['/programs', created.id]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save program.';
      await this.toastService.error(msg);
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  setAiSuggestion(text: string) {
    this.aiPrompt = text;
  }

  async submitAiPrompt(event?: Event) {
    event?.preventDefault();
    const trimmed = this.aiPrompt.trim();
    if (!trimmed || this.navigating) return;
    this.navigating = true;
    try {
      const target = event?.target as HTMLElement;
      target?.blur?.();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      document.body.focus();
      await new Promise((r) => setTimeout(r, 50));
      await this.authService.refreshSession();
      await this.router.navigate(['/programs', 'generator', 'new'], {
        queryParams: { prompt: trimmed },
      });
    } finally {
      this.navigating = false;
    }
  }

  async goToGenerator(event?: MouseEvent) {
    event?.preventDefault();
    if (this.navigating) return;
    this.navigating = true;
    try {
      const target = event?.target as HTMLElement;
      target?.blur?.();
      document.activeElement instanceof HTMLElement && document.activeElement.blur();
      document.body.focus();
      await new Promise(r => setTimeout(r, 50));
      await this.authService.refreshSession();
      await this.router.navigate(['/programs', 'generator', 'new']);
    } finally {
      this.navigating = false;
    }
  }

  async goToManual(event?: MouseEvent) {
    event?.preventDefault();
    if (this.navigating) return;
    this.navigating = true;
    try {
      const target = event?.target as HTMLElement;
      target?.blur?.();
      document.activeElement instanceof HTMLElement && document.activeElement.blur();
      document.body.focus();
      await new Promise(r => setTimeout(r, 50));
      await this.authService.refreshSession();
      await this.router.navigate(['/programs', 'manually']);
    } finally {
      this.navigating = false;
    }
  }
}
