package ir.tehranyab.router;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;

/**
 * تهران‌یاب — offline WebView wrapper around the single-file router app.
 * All data (stations, timetables, map) is embedded in the HTML inside assets/,
 * so the app runs with no internet. Network is used only opportunistically
 * for the optional "⏱ live ETA" button.
 *
 * Security notes (audit-driven hardening):
 *  - App content is served through androidx.webkit WebViewAssetLoader over
 *    https://appassets.androidplatform.net — no file:// origin, so the
 *    legacy AllowFileAccessFromFileURLs / AllowUniversalAccessFromFileURLs
 *    switches (which let a local file page XHR any origin) stay OFF.
 *  - Only two navigation targets are allowed: the asset origin itself and
 *    http(s) links deliberately sent to the system browser.
 */
public class MainActivity extends Activity {

    private static final int REQ_LOCATION = 1001;
    private WebView web;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        web.setBackgroundColor(0xFF0B1220);
        setContentView(web);

        final androidx.webkit.WebViewAssetLoader assetLoader =
                new androidx.webkit.WebViewAssetLoader.Builder()
                        .addPathHandler("/android_asset/", new
                                androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this))
                        .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage: settings + history
        // Audit fix: file-origin access removed — asset loader serves the app
        // from an https:// origin, so live-ETA fetches need no universal file
        // access and the page can no longer read local files via XHR.
        s.setAllowFileAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setGeolocationEnabled(true);
        s.setSupportZoom(false);
        s.setDisplayZoomControls(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                // app content stays in the WebView; external http(s) links
                // (e.g. Snapp/Tapsi deep-links) go to the system browser.
                if (url.startsWith("https://appassets.androidplatform.net")) return false;
                if (url.startsWith("http")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) { }
                    return true;
                }
                // anything else (file:, intent:, javascript:...) — never load it
                return true;
            }
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest req) {
                return assetLoader.shouldInterceptRequest(req.getUrl());
            }
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                // Live-ETA fetch failures must never take the app down — it is offline-first.
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin,
                    GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                } else {
                    // Audit fix: keep the pending callback so the grant (or
                    // denial) is answered immediately — a dangling callback
                    // left the JS geolocation promise pending forever.
                    pendingGeoCallback = callback;
                    pendingGeoOrigin = origin;
                    requestPermissions(new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
                }
            }
            @Override
            public boolean onJsAlert(WebView v, String url, String msg, final JsResult r) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(msg)
                        .setPositiveButton("باشه", (DialogInterface.OnClickListener) (d, w) -> r.confirm())
                        .setOnCancelListener(d -> r.cancel())
                        .show();
                return true;
            }
            @Override
            public boolean onJsConfirm(WebView v, String url, String msg, final JsResult r) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(msg)
                        .setPositiveButton("بله", (DialogInterface.OnClickListener) (d, w) -> r.confirm())
                        .setNegativeButton("نه", (DialogInterface.OnClickListener) (d, w) -> r.cancel())
                        .setOnCancelListener(d -> r.cancel())
                        .show();
                return true;
            }
        });

        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        web.loadUrl("https://appassets.androidplatform.net/assets/android_asset/index.html");

        if (!hasLocationPermission()) {
            requestPermissions(new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
        }
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_LOCATION && pendingGeoCallback != null) {
            boolean granted = results.length > 0
                    && results[0] == PackageManager.PERMISSION_GRANTED;
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
