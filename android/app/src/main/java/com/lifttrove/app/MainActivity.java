package com.lifttrove.app;

import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(KeepAwakePlugin.class);
    super.onCreate(savedInstanceState);
    if (this.getBridge() != null && this.getBridge().getWebView() != null) {
      this.getBridge().getWebView().setBackgroundColor(Color.parseColor("#191629"));
    }
  }
}
