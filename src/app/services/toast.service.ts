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
      icon,
      position: 'bottom',
      cssClass: `modern-toast modern-toast--${type}`,
    });

    this.enableShadowTextSelection(toast);
    await toast.present();
    this.enableShadowTextSelection(toast);
    requestAnimationFrame(() => this.enableShadowTextSelection(toast));

    if (resolvedDuration > 0) {
      this.attachPausableDismiss(toast, resolvedDuration);
    }
  }

  private attachPausableDismiss(toast: HTMLIonToastElement, durationMs: number): void {
    let remainingMs = durationMs;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let startedAt = 0;
    let isHovered = false;
    let isPointerDown = false;

    const hasActiveToastSelection = (): boolean => {
      const root = toast.shadowRoot as (ShadowRoot & { getSelection?: () => Selection | null }) | null;
      const shadowSel = root?.getSelection?.()?.toString();
      if (shadowSel && shadowSel.length > 0) return true;
      const winSel = window.getSelection?.();
      if (!winSel || winSel.toString().length === 0) return false;
      const anchor = winSel.anchorNode;
      return Boolean(anchor && (toast.contains(anchor) || root?.contains(anchor)));
    };

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
        if (startedAt > 0) {
          remainingMs = Math.max(0, remainingMs - (Date.now() - startedAt));
          startedAt = 0;
        }
      }
    };

    const scheduleTimer = () => {
      if (timerId !== null || isHovered || isPointerDown || hasActiveToastSelection()) {
        return;
      }
      const waitMs = Math.max(remainingMs, 1500);
      startedAt = Date.now();
      timerId = setTimeout(() => {
        timerId = null;
        if (hasActiveToastSelection() || isHovered || isPointerDown) {
          remainingMs = 1500;
          scheduleTimer();
          return;
        }
        void toast.dismiss();
      }, waitMs);
    };

    const onMouseEnter = () => {
      isHovered = true;
      clearTimer();
    };
    const onMouseLeave = () => {
      isHovered = false;
      scheduleTimer();
    };
    const onPointerDown = () => {
      isPointerDown = true;
      clearTimer();
    };
    const onPointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      scheduleTimer();
    };
    const onSelectionChange = () => {
      if (hasActiveToastSelection()) {
        clearTimer();
      } else {
        scheduleTimer();
      }
    };

    const hoverTarget = (toast.shadowRoot?.querySelector('.toast-wrapper') as HTMLElement | null) ?? toast;

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearTimer();
      hoverTarget.removeEventListener('mouseenter', onMouseEnter);
      hoverTarget.removeEventListener('mouseleave', onMouseLeave);
      toast.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('selectionchange', onSelectionChange);
    };

    hoverTarget.addEventListener('mouseenter', onMouseEnter);
    hoverTarget.addEventListener('mouseleave', onMouseLeave);
    toast.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('selectionchange', onSelectionChange);

    if (!toast.isConnected) {
      cleanup();
      return;
    }

    scheduleTimer();

    void toast.onDidDismiss().then(cleanup);
  }

  private enableShadowTextSelection(toast: HTMLIonToastElement): void {
    const root = toast.shadowRoot;
    if (!root || root.querySelector('style[data-selectable-toast]')) return;
    const style = document.createElement('style');
    style.setAttribute('data-selectable-toast', 'true');
    style.textContent = `
      :host,
      .toast-wrapper,
      .toast-container,
      .toast-content,
      .toast-header,
      .toast-message,
      .toast-message * {
        user-select: text !important;
        -webkit-user-select: text !important;
        cursor: text !important;
        -webkit-touch-callout: default !important;
      }
      .toast-icon,
      ion-icon,
      button,
      .toast-button {
        user-select: none !important;
        -webkit-user-select: none !important;
      }
      ::selection {
        background: rgba(229, 177, 58, 0.45) !important;
        color: #ffffff !important;
      }
      ::-moz-selection {
        background: rgba(229, 177, 58, 0.45) !important;
        color: #ffffff !important;
      }
    `;
    root.appendChild(style);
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
