import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';

export const FREE_ACTIVE_PROGRAM_LIMIT = 3;

export function isFreeProgramLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /FREE_PROGRAM_LIMIT_REACHED|limited to 3 active|up to 3 active/i.test(msg);
}

/**
 * Show a contextual Pro-upgrade / slot-management dialog when a Free user hits
 * the 3-active-program cap (while keeping existing >3 libraries untouched).
 */
export async function promptFreeProgramLimit(
  alertCtrl: AlertController,
  router: Router,
  context: 'create' | 'clone' | 'unarchive' = 'create'
): Promise<void> {
  const verb =
    context === 'clone'
      ? 'clone or save another'
      : context === 'unarchive'
        ? 'restore another'
        : 'create another';

  const alert = await alertCtrl.create({
    header: '3 Active Program Limit Reached',
    message: `Free accounts can keep up to ${FREE_ACTIVE_PROGRAM_LIMIT} active workout programs. Upgrade to Pro for unlimited programs, or archive/delete an older program in My Programs to ${verb} routine.`,
    cssClass: 'custom-alert',
    buttons: [
      {
        text: 'Upgrade to Pro',
        handler: () => {
          void router.navigate(['/pricing']);
        },
      },
      {
        text: 'Manage My Programs',
        handler: () => {
          void router.navigate(['/tabs/my-programs']);
        },
      },
      {
        text: 'Cancel',
        role: 'cancel',
      },
    ],
  });
  await alert.present();
}
