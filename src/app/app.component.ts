import { Component, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import {
  ActionSheetController,
  AlertController,
  IonRouterOutlet,
  ModalController,
  NavController,
  PopoverController,
} from '@ionic/angular';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';
import { registerCustomEquipmentIcons } from './shared/equipment-icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit, OnDestroy {
  @ViewChild(IonRouterOutlet) private routerOutlet?: IonRouterOutlet;
  private appUrlListener: PluginListenerHandle | null = null;
  private backButtonListener: PluginListenerHandle | null = null;

  constructor(
    private authService: AuthService,
    private navCtrl: NavController,
    private router: Router,
    private toast: ToastService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private popoverCtrl: PopoverController,
    private actionSheetCtrl: ActionSheetController,
    private ngZone: NgZone
  ) {
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    void this.authService.refreshSession();
    if (Capacitor.isNativePlatform()) {
      void this.registerNativeDeepLinkListener();
      void this.registerHardwareBackButton();
    }
  }

  ngOnDestroy() {
    void this.appUrlListener?.remove();
    this.appUrlListener = null;
    void this.backButtonListener?.remove();
    this.backButtonListener = null;
  }

  private async registerHardwareBackButton(): Promise<void> {
    this.backButtonListener = await App.addListener('backButton', () => {
      void this.ngZone.run(() => this.handleHardwareBack());
    });
  }

  private async handleHardwareBack(): Promise<void> {
    // 1. Dismiss open overlays (action sheets, alerts, popovers, modals) before navigating
    const topActionSheet = await this.actionSheetCtrl.getTop();
    if (topActionSheet) {
      await topActionSheet.dismiss(undefined, 'cancel');
      return;
    }
    const topAlert = await this.alertCtrl.getTop();
    if (topAlert) {
      await topAlert.dismiss(undefined, 'cancel');
      return;
    }
    const topPopover = await this.popoverCtrl.getTop();
    if (topPopover) {
      await topPopover.dismiss(undefined, 'backdrop');
      return;
    }
    const topModal = await this.modalCtrl.getTop();
    if (topModal) {
      await topModal.dismiss(undefined, 'cancel');
      return;
    }

    // 2. Navigate backward if router stack has history
    const currentPath = (this.router.url || '').split('?')[0];
    const rootRoutes = new Set([
      '',
      '/',
      '/home',
      '/tabs/discovery',
      '/tabs/exercises',
      '/tabs/my-programs',
      '/tabs/profile',
    ]);

    if (this.routerOutlet?.canGoBack()) {
      this.navCtrl.back();
      return;
    }

    if (!rootRoutes.has(currentPath)) {
      if (window.history.length > 1) {
        this.navCtrl.back();
      } else {
        await this.navCtrl.navigateRoot('/tabs/discovery');
      }
      return;
    }

    // 3. On root tabs/home: minimize cleanly instead of killing active state
    await App.minimizeApp();
  }

  private async registerNativeDeepLinkListener(): Promise<void> {
    this.appUrlListener = await App.addListener('appUrlOpen', ({ url }) => {
      void this.ngZone.run(() => this.handleIncomingUrl(url));
    });

    const launch = await App.getLaunchUrl().catch(() => null);
    if (launch?.url) {
      await this.ngZone.run(() => this.handleIncomingUrl(launch.url));
    }
  }

  private async handleIncomingUrl(url: string): Promise<void> {
    const result = await this.authService.handleNativeOAuthCallback(url);
    if (!result.handled) {
      return;
    }
    if (result.error) {
      await this.toast.error(result.error);
      return;
    }
    if (result.route) {
      await this.router.navigate([result.route], {
        queryParams: result.queryParams,
        replaceUrl: true,
      });
      return;
    }
    const pendingReturn = this.authService.consumePendingOAuthReturnUrl();
    const currentUrl = this.router.url || '';
    if (pendingReturn) {
      await this.navCtrl.navigateRoot(pendingReturn);
    } else if (
      currentUrl.startsWith('/auth/') ||
      currentUrl === '/home' ||
      currentUrl === '/' ||
      currentUrl === ''
    ) {
      await this.navCtrl.navigateRoot('/tabs/discovery');
    }
  }
}
