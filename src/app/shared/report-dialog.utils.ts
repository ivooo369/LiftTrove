import { ModalController } from '@ionic/angular';
import { ReportModalComponent } from '../components/report-modal/report-modal.component';
import { ReportCategory } from './content-moderation';

export interface ReportDialogResult {
  category: ReportCategory;
  reason: string;
}

/**
 * Opens the LiftTrove-themed report modal for public programs or athlete profiles.
 */
export async function promptReportSubmission(
  modalCtrl: ModalController,
  targetLabel: string
): Promise<ReportDialogResult | null> {
  const modal = await modalCtrl.create({
    component: ReportModalComponent,
    componentProps: { targetLabel },
    cssClass: 'report-modal',
  });

  await modal.present();
  const { data, role } = await modal.onWillDismiss<ReportDialogResult>();
  if (role === 'confirm' && data) {
    return data;
  }
  return null;
}
