import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';

export type ToastType = 'success' | 'error' | 'info';

@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private toastCtrl: ToastController) {}

  private async show(type: ToastType, message: string, duration = 3000) {
    const icon =
      type === 'success'
        ? 'checkmark-circle'
        : type === 'error'
          ? 'alert-circle'
          : 'information-circle';

    const toast = await this.toastCtrl.create({
      message,
      duration,
      icon,
      position: 'bottom',
      cssClass: `modern-toast modern-toast--${type}`,
    });
    await toast.present();
  }

  success(message: string, duration = 3000) {
    return this.show('success', message, duration);
  }

  error(message: string, duration = 3000) {
    return this.show('error', message, duration);
  }

  info(message: string, duration = 3000) {
    return this.show('info', message, duration);
  }
}
