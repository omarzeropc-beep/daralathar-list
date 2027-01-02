package com.daralathar.list;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import java.util.ArrayList;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int VOICE = 1, FILE = 2;
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private WebView web;
    private FrameLayout root;
    private ValueCallback<Uri[]> picking;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        setContentView(root);
        // أندرويد 15 بيرسم تحت شريط الحالة ولوحة المفاتيح
        root.setOnApplyWindowInsetsListener((View v, WindowInsets in) -> {
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(),
                in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return assets.shouldInterceptRequest(r.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true; // التطبيق صفحة واحدة، مفيش خروج لمواقع تانية
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = cb;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), FILE);
                } catch (ActivityNotFoundException e) {
                    picking = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        web.loadUrl(HOME);
        Updater.check(this, false);
    }

    private class Bridge {
        @JavascriptInterface
        public void voice() {
            runOnUiThread(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG")
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, "قول اسم الكتاب");
                try {
                    startActivityForResult(i, VOICE);
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "البحث الصوتي محتاج تطبيق جوجل", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public boolean bioAvailable() {
            return Bio.available(MainActivity.this);
        }

        @JavascriptInterface
        public String bioUser() {
            return Bio.user(MainActivity.this);
        }

        @JavascriptInterface
        public void bioClear() {
            Bio.clear(MainActivity.this);
        }

        @JavascriptInterface
        public void bioSave(String id, String password) {
            runOnUiThread(() -> Bio.save(MainActivity.this, id, password,
                saved -> web.evaluateJavascript("onBioSaved(" + (saved != null) + ")", null)));
        }

        @JavascriptInterface
        public void bioLogin() {
            runOnUiThread(() -> Bio.open(MainActivity.this, password -> web.evaluateJavascript(
                "onBio(" + (password == null ? "null" : JSONObject.quote(password)) + ")", null)));
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void bars(String hex) {
            runOnUiThread(() -> {
                int color = android.graphics.Color.parseColor(hex);
                root.setBackgroundColor(color);
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
            });
        }

        // هوية الموبايل واسمه، عشان المدير يحدد مدة كل موبايل
        @JavascriptInterface
        public String device() {
            String id = android.provider.Settings.Secure.getString(getContentResolver(),
                android.provider.Settings.Secure.ANDROID_ID);
            String model = android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL;
            String name = android.provider.Settings.Global.getString(getContentResolver(), "device_name");
            try {
                return new JSONObject().put("id", "a" + id).put("model", model)
                    .put("name", name == null || name.trim().isEmpty() ? model : name).toString();
            } catch (org.json.JSONException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void update() {
            runOnUiThread(() -> Updater.check(MainActivity.this, true));
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == VOICE && result == RESULT_OK && data != null) {
            ArrayList<String> said = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (said != null && !said.isEmpty()) {
                web.evaluateJavascript("onVoice(" + JSONObject.quote(said.get(0)) + ")", null);
            }
        } else if (request == FILE && picking != null) {
            picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picking = null;
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("onBack()", used -> {
            // زرار الرجوع يصغّر التطبيق بدل ما يقفله، عشان يرجع على طول
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }
}
