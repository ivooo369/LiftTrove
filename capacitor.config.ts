import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

const liveUrl = process.env['CAP_SERVER_URL']?.trim();

const config: CapacitorConfig = {
  appId: 'com.lifttrove.app',
  appName: 'LiftTrove',
  webDir: 'www',
  backgroundColor: '#191629',
  android: {
    backgroundColor: '#191629',
  },
  plugins: {
    Keyboard: {
      resize: KeyboardResize.Body,
      scrollAssist: true,
    },
  },
  ...(liveUrl ? { server: { url: liveUrl, cleartext: true } } : {}),
};

export default config;
