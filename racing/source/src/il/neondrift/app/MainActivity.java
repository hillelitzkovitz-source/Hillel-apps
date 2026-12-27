package il.neondrift.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import android.view.Surface;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * מעטפת אנדרואיד למשחק. כוללת גשר חיישן מקומי (מד־תאוצה) להיגוי בהטיה —
 * אמין בהרבה מאירועי DeviceOrientation בתוך WebView, ולא דורש הרשאות.
 * ה־JS שואל את AndroidTilt.getTiltDegrees() בכל פריים ומקבל את זווית
 * ההטיה לרוחב המסך (חיובי = הטיה שמאלה מנקודת מבט השחקן).
 * גרסה 3: הסימן הוכח הפוך במכשיר אמיתי בגרסה 2 ותוקן כאן במקור —
 * הטיית הטלפון ימינה (כמו הגה) נותנת ערך שלילי = פנייה ימינה,
 * והטיה שמאלה נותנת ערך חיובי = פנייה שמאלה, בשני כיווני הלנדסקייפ.
 */
public class MainActivity extends Activity implements SensorEventListener {
    private WebView webView;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private volatile float tiltDegrees = 0f;
    private volatile int displayRotation = 0;
    private volatile boolean hasSensor = false;
    private final float[] gravity = new float[3];
    private boolean gravityInit = false;

    public class ShareBridge {
        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(intent, "שיתוף"));
            });
        }

        /** שתף APK: מעתיק את קובץ ההתקנה הנוכחי (sourceDir) ל-cache ומשתף
         *  דרך ה-provider עם הרשאת קריאה זמנית. בלי נתוני משתמש.
         *  בכשל — משתף את קישור העדכון הרשמי. */
        @JavascriptInterface
        public void shareApk() {
            new Thread(() -> {
                try {
                    String version = "";
                    try { version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) {}
                    java.io.File src = new java.io.File(getApplicationInfo().sourceDir);
                    java.io.File dir = new java.io.File(getCacheDir(), "share");
                    if (!dir.exists()) dir.mkdirs();
                    String name = "racing-game" + (version == null || version.isEmpty() ? "" : "-" + version) + ".apk";
                    java.io.File dst = new java.io.File(dir, name);
                    java.io.File tmp = new java.io.File(dir, name + ".tmp");
                    try (java.io.InputStream in = new java.io.FileInputStream(src);
                         java.io.OutputStream out = new java.io.FileOutputStream(tmp)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    if (tmp.length() != src.length() || tmp.length() == 0) throw new java.io.IOException("copy mismatch");
                    if (dst.exists()) dst.delete();
                    if (!tmp.renameTo(dst)) throw new java.io.IOException("rename failed");
                    final Uri uri = Uri.parse("content://il.neondrift.app.apkprovider/share/" + dst.getName());
                    final String label = "מהירות שיא" + (version == null || version.isEmpty() ? "" : " " + version);
                    runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("application/vnd.android.package-archive");
                            i.putExtra(Intent.EXTRA_STREAM, uri);
                            i.putExtra(Intent.EXTRA_SUBJECT, label);
                            i.putExtra(Intent.EXTRA_TEXT, label);
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            i.setClipData(android.content.ClipData.newUri(getContentResolver(), label, uri));
                            startActivity(Intent.createChooser(i, "שתף APK"));
                        } catch (Exception e) { shareApkFallback(); }
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> shareApkFallback());
                }
            }).start();
        }
        private void shareApkFallback() {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, "מהירות שיא\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/racing/version.json");
                startActivity(Intent.createChooser(i, "שתף APK"));
            } catch (Exception ignored) {}
        }
    }

    public class TiltBridge {
        @JavascriptInterface
        public boolean hasSensor() { return hasSensor; }

        @JavascriptInterface
        public float getTiltDegrees() { return tiltDegrees; }

        /** סיבוב התצוגה במעלות (0/90/180/270) — לאבחון במסך בדיקת ההטיה. */
        @JavascriptInterface
        public int getRotationDegrees() { return displayRotation; }
    }


    /** גשר עדכונים מ־GitHub — אותו מנגנון מוכח של שף־בית, מותאם לקובץ גדול (~5MB):
        ה־JS מוריד base64, מאמת SHA-256, ושולח לכאן בחלקים לשמירה ב־cache
        ופתיחת מתקין החבילות דרך ApkProvider. */
    public class UpdateBridge {
        private File apkFile(String name) {
            String safe = (name == null || name.isEmpty()) ? "update.apk" : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safe.endsWith(".apk")) safe += ".apk";
            File dir = new File(getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, safe);
        }
        @JavascriptInterface
        public boolean canInstallApks() {
            try {
                if (Build.VERSION.SDK_INT >= 26) return getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {}
            return true;
        }
        @JavascriptInterface
        public void openInstallSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); } catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface
        public String beginApk(String name) {
            try {
                FileOutputStream out = new FileOutputStream(apkFile(name), false);
                out.close();
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String appendApkChunk(String name, String base64Chunk) {
            try {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                FileOutputStream out = new FileOutputStream(apkFile(name), true);
                out.write(bytes);
                out.close();
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                if (!f.exists() || f.length() == 0) return "error:missing";
                final Uri uri = Uri.parse("content://il.neondrift.app.apkprovider/" + f.getName());
                runOnUiThread(() -> {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(uri, "application/vnd.android.package-archive");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "לא ניתן לפתוח את ההתקנה", Toast.LENGTH_LONG).show();
                    }
                });
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            hasSensor = accelerometer != null;
        }

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF05060F);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new ShareBridge(), "AndroidShare");
        webView.addJavascriptInterface(new TiltBridge(), "AndroidTilt");
        webView.addJavascriptInterface(new UpdateBridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        return true;
                    } catch (Exception ignored) {
                        // לא טוענים דף חיצוני בתוך ה־WebView (גשרי JS חשופים)
                        return true;
                    }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/index.html");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript(
                    "window.__onAppResume&&window.__onAppResume()", null);
        }
        if (sensorManager != null && accelerometer != null) {
            sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME);
        }
        hideSystemUi();
    }

    @Override
    protected void onPause() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
        if (webView != null) webView.onPause(); // עוצר טיימרים/אודיו ברקע
        super.onPause();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        // מסנן מעביר־נמוכים כדי לבודד כבידה מרעידות/תאוצות יד
        final float alpha = 0.82f;
        if (!gravityInit) {
            System.arraycopy(event.values, 0, gravity, 0, 3);
            gravityInit = true;
        } else {
            for (int i = 0; i < 3; i++) {
                gravity[i] = alpha * gravity[i] + (1 - alpha) * event.values[i];
            }
        }
        // רכיב הכבידה לאורך ציר "ימין המסך" לפי סיבוב התצוגה הנוכחי.
        // צירי החיישן קבועים למכשיר (x=ימין טבעי, y=מעלה טבעי).
        int rotation = getWindowManager().getDefaultDisplay().getRotation();
        displayRotation = rotation * 90;
        float lateral;
        switch (rotation) {
            case Surface.ROTATION_90:  lateral = -gravity[1]; break;
            case Surface.ROTATION_270: lateral =  gravity[1]; break;
            case Surface.ROTATION_180: lateral = -gravity[0]; break;
            default:                   lateral =  gravity[0]; break;
        }
        // תיקון גרסה 3: בגרסה 2 הסימן כאן היה הפוך במכשיר אמיתי —
        // הטיה ימינה פנתה שמאלה. מד־התאוצה מודד תאוצה עצמית (במנוחה
        // הערך מצביע מעלה, הפוך מכיוון הכבידה), ולכן הסימן הנכון הוא
        // +lateral: הטיה שמאלה => חיובי (פנייה שמאלה), הטיה ימינה =>
        // שלילי (פנייה ימינה). המיפוי לפי rotation שומר על נכונות
        // גם כשהטלפון מסובב לצד השני (90 מול 270).
        double ratio = Math.max(-1.0, Math.min(1.0, lateral / 9.81));
        tiltDegrees = (float) Math.toDegrees(Math.asin(ratio));
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) { }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // ה־JS מחליט: במרוץ פותח השהיה/אישור יציאה, במסכי תפריט/מוסך/הגדרות
        // חוזר למסך הקודם/הראשי, ורק בתפריט הראשי (שורש) מחזיר false —
        // ואז, ורק אז, יוצאים מהאפליקציה. true = האירוע נצרך.
        webView.evaluateJavascript(
            "(function(){try{return !!(window.appBack&&window.appBack());}catch(e){return false;}})()",
            value -> {
                if (!"true".equals(value) && !isFinishing() && !isDestroyed()) {
                    MainActivity.super.onBackPressed();
                }
            });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // Gentle one-time Hebrew explanation before the Android 13+ notification permission.
    private void maybeAskUpdateNotifications() {
        try {
            if (android.os.Build.VERSION.SDK_INT < 33) return;
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
            android.content.SharedPreferences p = getSharedPreferences("update_notify", MODE_PRIVATE);
            if (p.getBoolean("asked", false)) return;
            p.edit().putBoolean("asked", true).apply();
            new android.app.AlertDialog.Builder(this)
                .setTitle("להודיע כשיש עדכון?")
                .setMessage("האפליקציה יכולה לבדוק פעם בכמה שעות, בלי לזלול סוללה, ולהציג התראה בשורת המשימות כשיצא עדכון חדש. אפשר לכבות בכל זמן בהגדרות ההתראות של האפליקציה.")
                .setPositiveButton("אפשר התראות", (d, w) -> requestPermissions(
                    new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 9911))
                .setNegativeButton("לא עכשיו", null)
                .show();
        } catch (Exception ignored) {}
    }
}
