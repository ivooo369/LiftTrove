import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';
import type { ToastType } from '../models/types';
export type { ToastType } from '../models/types';


@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private toastCtrl: ToastController) {}

  private async show(type: ToastType, message: string, duration?: number) {
    const icon =
      type === 'success'
        ? 'checkmark-circle'
        : type === 'error'
          ? 'alert-circle'
          : 'information-circle';

    const resolvedDuration = duration ?? (type === 'error' ? 8000 : 4000);

    const toast = await this.toastCtrl.create({
      message,
      duration: resolvedDuration,
      icon,
      position: 'bottom',
      cssClass: `modern-toast modern-toast--${type}`,
    });
    await toast.present();
  }

  success(message: string, duration?: number) {
    return this.show('success', message, duration);
  }

  error(message: string, duration?: number) {
    return this.show('error', message, duration);
  }

  info(message: string, duration?: number) {
    return this.show('info', message, duration);
  }
}
