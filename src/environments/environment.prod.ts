export const environment = {
  production: true,
  supabaseUrl: 'https://dusbwvueyoccvifpahyy.supabase.co',
  supabaseKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR1c2J3dnVleW9jY3ZpZnBhaHl5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU0Mjc2MjMsImV4cCI6MjEwMTAwMzYyM30.UWx7raOtcwejag1Xd7dzNTIpiXpyL3W1zxYYZmS5gmA',
  billing: {
    paddleEnvironment: 'production' as 'sandbox' | 'production',
    // Set live client-side tokens before releasing production web/Play Store builds
    paddleClientToken: '',
    revenueCatAndroidApiKey: '',
    revenueCatIosApiKey: '',
    revenueCatEntitlementId: 'lifttrove_pro',
  },
  admob: {
    // Set live AdMob / AdSense H5 Ads IDs before production release
    androidAppId: '',
    androidRewardedAdId: '',
    webAdSenseClient: '',
    isTesting: false,
  },
};
