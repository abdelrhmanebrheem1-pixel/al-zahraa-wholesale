package com.alzahraa.wholesale;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.content.Intent;
import android.net.Uri;

public class MainActivity extends Activity {
    private static final String STORE_HOST = "al-zahraa-wholesale.mafiareal6.workers.dev";
    private static final String PRIVACY_HOST = "al-zahraa-privacy-policy.mafiareal6.workers.dev";
    private static final String STORE_URL = "https://" + STORE_HOST + "/";
    private static final String PRIVACY_URL = "https://" + PRIVACY_HOST + "/";
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if ("https".equals(uri.getScheme()) &&
                    (STORE_HOST.equals(host) || PRIVACY_HOST.equals(host))) {
                    return false;
                }
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(
                    "(function(){if(document.getElementById('zahraa-privacy-link'))return;" +
                    "var a=document.createElement('a');a.id='zahraa-privacy-link';" +
                    "a.href='" + PRIVACY_URL + "';a.textContent='سياسة الخصوصية';" +
                    "a.style.cssText='position:fixed;bottom:8px;left:10px;z-index:2147483647;" +
                    "padding:7px 11px;border-radius:8px;background:#fff;color:#6b3f8c;" +
                    "font:12px Arial,sans-serif;text-decoration:none;box-shadow:0 2px 10px #0003';" +
                    "document.body.appendChild(a);})();", null);
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        webView.loadUrl(STORE_URL);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
