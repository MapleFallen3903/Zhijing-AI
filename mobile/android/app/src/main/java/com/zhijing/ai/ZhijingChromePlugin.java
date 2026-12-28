package com.zhijing.ai;

import android.graphics.Color;
import android.view.Window;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ZhijingChrome")
public class ZhijingChromePlugin extends Plugin {
    private JSObject insetsPayload() {
        Window window = getActivity().getWindow();
        float density = getContext().getResources().getDisplayMetrics().density;
        int topPx = 0;
        int bottomPx = 0;
        WindowInsetsCompat wi = ViewCompat.getRootWindowInsets(window.getDecorView());
        if (wi != null) {
            Insets bars = wi.getInsets(WindowInsetsCompat.Type.systemBars());
            topPx = bars.top;
            bottomPx = bars.bottom;
        }
        if (topPx == 0) {
            int statusRes = getContext().getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (statusRes > 0) topPx = getContext().getResources().getDimensionPixelSize(statusRes);
        }
        JSObject ret = new JSObject();
        ret.put("top", Math.round(topPx / density));
        ret.put("bottom", Math.round(bottomPx / density));
        return ret;
    }

    @PluginMethod
    public void getInsets(PluginCall call) {
        getActivity().runOnUiThread(() -> call.resolve(insetsPayload()));
    }

    @PluginMethod
    public void setStyle(PluginCall call) {
        final boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowCompat.setDecorFitsSystemWindows(window, false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            WindowInsetsControllerCompat insets = new WindowInsetsControllerCompat(window, window.getDecorView());
            insets.setAppearanceLightStatusBars(!dark);
            insets.setAppearanceLightNavigationBars(!dark);
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.setBackgroundColor(Color.parseColor(dark ? "#08090a" : "#fbfbfc"));
                webView.setPadding(0, 0, 0, 0);
            }
            call.resolve(insetsPayload());
        });
    }
}
