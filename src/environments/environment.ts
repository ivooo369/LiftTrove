export const environment = {
  production: false,
  supabaseUrl: 'https://dusbwvueyoccvifpahyy.supabase.co',
  supabaseKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR1c2J3dnVleW9jY3ZpZnBhaHl5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU0Mjc2MjMsImV4cCI6MjEwMTAwMzYyM30.UWx7raOtcwejag1Xd7dzNTIpiXpyL3W1zxYYZmS5gmA',
  billing: {
    paddleEnvironment: 'sandbox' as 'sandbox' | 'production',
    // Public client-side Paddle token (safe for frontend once generated in Paddle -> Developer Tools -> Authentication)
    paddleClientToken: 'test_9d0f37963bacce3af2aab19b195',
    // Public RevenueCat SDK keys (Android Test Store key for dev/testing)
    revenueCatAndroidApiKey: 'test_WNKirJLNYqUZHrgKXKVtmnWtwfh',
    revenueCatIosApiKey: '',
    revenueCatEntitlementId: 'lifttrove_pro',
  },
  admob: {
    // Official Google AdMob & H5 Games Ads test IDs for development/testing
    androidAppId: 'ca-app-pub-3940256099942544~3347511713',
    androidRewardedAdId: 'ca-app-pub-3940256099942544/5224354917',
    webAdSenseClient: 'ca-pub-3940256099942544',
    isTesting: true,
  },
};
