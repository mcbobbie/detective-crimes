package com.deductivecrimes.casebook;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "casebook.local";
    private static final int EXPORT = 73;
    private static final int IMPORT = 74;
    private static final int MAX_BACKUP = 8_000_000;
    private WebView web;
    private String pendingExport;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (getPackageName().endsWith(".preview")) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(24,51,61));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Backup(), "CasebookAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return response(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !bundled(request.getUrl());
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private static boolean bundled(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
            (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private WebResourceResponse response(Uri uri) {
        if (!bundled(uri)) return missing(403, "Forbidden");
        String path = uri.getPath();
        if (path == null || path.contains("..") || path.contains("\\")) return missing(404, "Not Found");
        if ("/".equals(path)) path = "/index.html";
        String mime = "application/octet-stream";
        if (path.endsWith(".html")) mime = "text/html";
        if (path.endsWith(".mjs") || path.endsWith(".js")) mime = "text/javascript";
        if (path.endsWith(".css")) mime = "text/css";
        if (path.endsWith(".svg")) mime = "image/svg+xml";
        if (path.endsWith(".png")) mime = "image/png";
        if (path.endsWith(".json")) mime = "application/json";
        if (path.endsWith(".woff2")) mime = "font/woff2";
        if (path.endsWith(".webmanifest")) mime = "application/manifest+json";
        try {
            return new WebResourceResponse(mime,
                mime.startsWith("text/") || mime.contains("json") ? "UTF-8" : null,
                200, "OK", Collections.singletonMap("Cache-Control", "no-store"),
                getAssets().open("site" + path));
        } catch (IOException e) {
            return missing(404, "Not Found");
        }
    }

    private static WebResourceResponse missing(int code, String message) {
        return new WebResourceResponse("text/plain","UTF-8",code,message,
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }

    private final class Backup {
        @JavascriptInterface
        public void exportBackup(String data) {
            if (data == null || data.length() > MAX_BACKUP) return;
            runOnUiThread(() -> {
                pendingExport = data;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,"deductive-crimes-backup.json");
                startActivityForResult(intent,EXPORT);
            });
        }

        @JavascriptInterface
        public void pickBackup() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
                startActivityForResult(intent,IMPORT);
            });
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent intent) {
        super.onActivityResult(code,result,intent);
        String buffered = pendingExport;
        if (code == EXPORT) pendingExport = null;
        if (result != RESULT_OK || intent == null || intent.getData() == null) return;
        Uri uri = intent.getData();
        new Thread(() -> {
            try {
                if (code == EXPORT && buffered != null) {
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException("Storage unavailable");
                        out.write(buffered.getBytes(StandardCharsets.UTF_8));
                    }
                    runOnUiThread(() -> Toast.makeText(this,"Backup exported",Toast.LENGTH_SHORT).show());
                } else if (code == IMPORT) {
                    try (InputStream in = getContentResolver().openInputStream(uri);
                         ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                        if (in == null) throw new IOException("Storage unavailable");
                        byte[] buffer = new byte[8192];
                        int size;
                        while ((size = in.read(buffer)) != -1) {
                            if (out.size() + size > MAX_BACKUP) throw new IOException("Backup is too large");
                            out.write(buffer,0,size);
                        }
                        String json = new String(out.toByteArray(),StandardCharsets.UTF_8);
                        runOnUiThread(() -> web.evaluateJavascript("window.receiveCasebookBackup(" + JSONObject.quote(json) + ")",null));
                    }
                }
            } catch (IOException | SecurityException e) {
                runOnUiThread(() -> Toast.makeText(this,"Could not access the backup file",Toast.LENGTH_LONG).show());
            }
        },"CasebookBackup").start();
    }

    @Override
    public void onPause() {
        web.evaluateJavascript("window.dispatchEvent(new Event('pagehide'))",null);
        web.onPause();
        super.onPause();
    }

    @Override
    public void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');" +
            "if(!d)return false;const c=d.querySelector('[data-action=cancel-generation]');" +
            "if(c)c.click();else d.close();return true})()",
            handled -> { if (!"true".equals(handled)) finish(); });
    }
}
