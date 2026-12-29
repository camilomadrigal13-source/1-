package com.camilomadrigal.unoporciento;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int EXPORT = 1, IMPORT = 2;
    // Direcciones fijas: la app solo lee el número de versión y abre la descarga oficial.
    private static final String REPO = "https://github.com/camilomadrigal13-source/1-/raw/main/";
    private WebView web;
    private String pendingImport;
    private boolean loaded;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF12302B);
        web = new WebView(this);
        root.addView(web);
        setContentView(root);
        // Android 15 dibuja de borde a borde: se respetan las barras del sistema y el teclado.
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsConfirm(WebView v, String url, String msg, JsResult r) {
                new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                        .setPositiveButton("Sí", (d, w) -> r.confirm())
                        .setNegativeButton("No", (d, w) -> r.cancel())
                        .setOnCancelListener(d -> r.cancel()).show();
                return true;
            }
        });
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { loaded = true; deliverImport(); }
        });
        Reminders.scheduleAll(this);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onResume() {
        super.onResume();
        web.evaluateJavascript("window.onResumeApp&&onResumeApp()", null);
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getBooleanExtra("today", false)) web.evaluateJavascript("window.openToday&&openToday()", null);
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.goBack?goBack():false", r -> { if (!"true".equals(r)) finish(); });
    }

    class Bridge {
        @JavascriptInterface public String load() {
            return getSharedPreferences("data", MODE_PRIVATE).getString("json", "");
        }
        @JavascriptInterface public void save(String json) {
            getSharedPreferences("data", MODE_PRIVATE).edit().putString("json", json).apply();
            Reminders.scheduleAll(MainActivity.this);
        }
        @JavascriptInterface public void askNotifications() {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 0));
        }
        @JavascriptInterface public boolean notificationsEnabled() {
            return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        }
        @JavascriptInterface public void notificationSettings() {
            startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
        }
        @JavascriptInterface public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return ""; }
        }
        @JavascriptInterface public void checkUpdate(boolean manual) {
            new Thread(() -> lookForUpdate(manual)).start();
        }
        @JavascriptInterface public void openUpdate() {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(REPO + "Uno-por-ciento.apk"))); }
            catch (Exception e) { runOnUiThread(() -> Toast.makeText(MainActivity.this, "No hay navegador para descargar", Toast.LENGTH_LONG).show()); }
        }
        @JavascriptInterface public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(i, "Compartir"));
        }
        @JavascriptInterface public void exportData(String json) {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, "uno-por-ciento-respaldo.json"), EXPORT);
        }
        @JavascriptInterface public void importData() {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*"), IMPORT);
        }
    }

    private void lookForUpdate(boolean manual) {
        String found = "", error = "";
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(REPO + "version.json").openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) throw new java.io.IOException("respuesta " + c.getResponseCode());
            byte[] buf = new byte[2048];
            int n = 0, r;
            try (InputStream in = c.getInputStream()) {
                while (n < buf.length && (r = in.read(buf, n, buf.length - n)) > 0) n += r;
            }
            JSONObject o = new JSONObject(new String(buf, 0, n, StandardCharsets.UTF_8));
            long mine = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            if (o.getInt("code") > mine) found = o.getString("name");
        } catch (Exception e) {
            error = "No pude revisar. Verifica tu internet.";
        } finally {
            if (c != null) c.disconnect();
        }
        String js = "window.onUpdate&&onUpdate(" + JSONObject.quote(found) + "," + JSONObject.quote(error) + "," + manual + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    private void deliverImport() {
        if (!loaded || pendingImport == null) return;
        web.evaluateJavascript("onImport(" + JSONObject.quote(pendingImport) + ")", null);
        pendingImport = null;
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (res != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (req == EXPORT) {
                // Se lee lo guardado: sigue disponible aunque Android haya cerrado la app.
                String json = getSharedPreferences("data", MODE_PRIVATE).getString("json", "");
                if (json.isEmpty()) throw new java.io.IOException("no hay datos para respaldar");
                try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
                    o.write(json.getBytes(StandardCharsets.UTF_8));
                }
                Toast.makeText(this, "Respaldo guardado", Toast.LENGTH_SHORT).show();
            } else if (req == IMPORT) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    byte[] buf = new byte[8192];
                    for (int n; (n = in.read(buf)) > 0; ) {
                        bytes.write(buf, 0, n);
                        if (bytes.size() > 5_000_000) throw new java.io.IOException("archivo demasiado grande");
                    }
                }
                pendingImport = bytes.toString("UTF-8");
                deliverImport();
            }
        } catch (Exception e) {
            Toast.makeText(this, "No se pudo completar: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
