package il.kashrutbayit.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.provider.MediaStore;
import android.provider.Settings;
import android.content.ClipData;
import java.io.ByteArrayOutputStream;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONObject;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.InvertedLuminanceSource;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {
    private WebView webView;
    private String sharedText = null;
    private String sharedSubject = null;
    private TextToSpeech tts = null;
    private boolean pageLoaded = false;
    private ValueCallback<Uri[]> fileCallback;
    private static final int FILE_REQ = 1001;
    private static final int CAMERA_REQ = 1002;
    private static final int SCAN_REQ = 1004;
    private static final int PHOTO_REQ = 1006;
    private File pendingPhotoFile;

    public class Bridge {
        /** Share this app's current installation file (no personal data). */
        @JavascriptInterface
        public boolean shareApk() {
            new Thread(() -> {
                try {
                    String version = "";
                    try {
                        version = getPackageManager()
                                .getPackageInfo(getPackageName(), 0).versionName;
                    } catch (Exception ignored) {}
                    java.io.File src = new java.io.File(getApplicationInfo().sourceDir);
                    java.io.File dir = new java.io.File(getCacheDir(), "shared");
                    if (!dir.exists()) dir.mkdirs();
                    String name = "Hotam" + (version == null || version.isEmpty()
                            ? "" : "-" + version) + ".apk";
                    java.io.File dst = new java.io.File(dir, name);
                    try (java.io.FileInputStream in = new java.io.FileInputStream(src);
                         java.io.FileOutputStream out = new java.io.FileOutputStream(dst)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    Uri uri = Uri.parse("content://il.kashrutbayit.app.shareprovider/shared/" + name);
                    runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("application/vnd.android.package-archive");
                            i.putExtra(Intent.EXTRA_STREAM, uri);
                            i.putExtra(Intent.EXTRA_SUBJECT, "חותם");
                            i.putExtra(Intent.EXTRA_TEXT,
                                    "חותם — קובץ התקנה. פתחו והתקינו.");
                            i.setClipData(android.content.ClipData.newRawUri("חותם", uri));
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                        } catch (Exception e) {
                            shareApkFallback();
                        }
                    });
                } catch (Exception e) {
                    runOnUiThread(this::shareApkFallback);
                }
            }).start();
            return true;
        }

        private void shareApkFallback() {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, "חותם");
                i.putExtra(Intent.EXTRA_TEXT, "חותם — קישור עדכון רשמי: https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/kashrut/version.json");
                startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "השיתוף נכשל", Toast.LENGTH_SHORT).show();
            }
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public void notify(String title, String body) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                String channel = "timers";
                if (Build.VERSION.SDK_INT >= 26) {
                    nm.createNotificationChannel(new NotificationChannel(channel, "טיימרים", NotificationManager.IMPORTANCE_HIGH));
                }
                Notification n = new Notification.Builder(MainActivity.this, channel)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title).setContentText(body)
                        .setAutoCancel(true).build();
                nm.notify((int) (System.currentTimeMillis() % 100000), n);
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public String getClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip()) {
                    ClipData cd = cm.getPrimaryClip();
                    if (cd != null && cd.getItemCount() > 0) {
                        CharSequence t = cd.getItemAt(0).coerceToText(MainActivity.this);
                        return t != null ? t.toString() : "";
                    }
                }
            } catch (Exception ignored) {}
            return "";
        }
        @JavascriptInterface
        public String getSharedText() {
            String t = sharedText; sharedText = null;
            return t != null ? t : "";
        }
        @JavascriptInterface
        public String getSharedSubject() {
            String t = sharedSubject; sharedSubject = null;
            return t != null ? t : "";
        }
        @JavascriptInterface
        public void speak(final String text) {
            runOnUiThread(() -> {
                try {
                    if (tts == null) {
                        tts = new TextToSpeech(MainActivity.this, status -> {
                            if (status == TextToSpeech.SUCCESS && tts != null) {
                                tts.setLanguage(new Locale("he", "IL"));
                                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "step");
                            }
                        });
                    } else {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "step");
                    }
                } catch (Exception ignored) {}
            });
        }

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
                File f = apkFile(name);
                FileOutputStream out = new FileOutputStream(f, false);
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
        public String saveApkBase64(String name, String base64) {
            String r = beginApk(name);
            if (!"ok".equals(r)) return r;
            return appendApkChunk(name, base64);
        }
        @JavascriptInterface
        public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                if (!f.exists() || f.length() == 0) return "error:missing";
                final Uri uri = Uri.parse("content://il.kashrutbayit.app.apkprovider/" + f.getName());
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

        @JavascriptInterface
        public boolean hasNativeScanner() { return true; }

        /** Native ZXing scanner (no WebView getUserMedia/BarcodeDetector). */
        @JavascriptInterface
        public void startBarcodeScan() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    launchScanner();
                    return;
                }
                // Hebrew rationale first, then the system permission dialog.
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("סריקת ברקוד")
                        .setMessage("כדי לסרוק ברקוד של מוצר, חותם צריכה גישה למצלמה. התמונה לא נשמרת ולא נשלחת לשום מקום — הזיהוי נעשה במכשיר עצמו. תמיד אפשר גם להקליד את הברקוד ידנית.")
                        .setPositiveButton("המשך", (d, w) -> {
                            getSharedPreferences("scan", MODE_PRIVATE).edit()
                                    .putBoolean("cameraAsked", true).apply();
                            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQ);
                        })
                        .setNegativeButton("ביטול", (d, w) -> deliverScanError("cancelled"))
                        .setOnCancelListener(d -> deliverScanError("cancelled"))
                        .show();
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception ignored) {}
                }
            });
        }

        /** Decode a barcode from a photo/gallery image (data URL or raw base64). Returns "" if none. */
        @JavascriptInterface
        public String decodeBarcodeImage(String base64) {
            try {
                if (base64 == null || base64.isEmpty()) return "";
                String b64 = base64;
                int comma = b64.indexOf(',');
                if (b64.startsWith("data:") && comma >= 0) b64 = b64.substring(comma + 1);
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bmp == null) return "";
                int maxDim = 1600;
                if (Math.max(bmp.getWidth(), bmp.getHeight()) > maxDim) {
                    float sc = (float) maxDim / Math.max(bmp.getWidth(), bmp.getHeight());
                    bmp = Bitmap.createScaledBitmap(bmp,
                            Math.max(1, Math.round(bmp.getWidth() * sc)),
                            Math.max(1, Math.round(bmp.getHeight() * sc)), true);
                }
                Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
                List<BarcodeFormat> formats = new ArrayList<>();
                formats.add(BarcodeFormat.EAN_13);
                formats.add(BarcodeFormat.EAN_8);
                formats.add(BarcodeFormat.UPC_A);
                formats.add(BarcodeFormat.UPC_E);
                formats.add(BarcodeFormat.CODE_128);
                formats.add(BarcodeFormat.QR_CODE);
                hints.put(DecodeHintType.POSSIBLE_FORMATS, formats);
                hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
                MultiFormatReader reader = new MultiFormatReader();
                reader.setHints(hints);
                Bitmap current = bmp;
                for (int rot = 0; rot < 4; rot++) {
                    String code = decodeBitmap(reader, current);
                    if (code != null && !code.isEmpty()) return code;
                    Matrix m = new Matrix();
                    m.postRotate(90);
                    current = Bitmap.createBitmap(current, 0, 0,
                            current.getWidth(), current.getHeight(), m, true);
                }
                return "";
            } catch (Exception e) {
                return "";
            }
        }

        private String decodeBitmap(MultiFormatReader reader, Bitmap bmp) {
            int w = bmp.getWidth(), h = bmp.getHeight();
            int[] pixels = new int[w * h];
            bmp.getPixels(pixels, 0, w, 0, 0, w, h);
            LuminanceSource source = new RGBLuminanceSource(w, h, pixels);
            for (int attempt = 0; attempt < 2; attempt++) {
                try {
                    LuminanceSource src = attempt == 0 ? source : new InvertedLuminanceSource(source);
                    Result r = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(src)));
                    if (r != null && r.getText() != null && !r.getText().isEmpty()) return r.getText();
                } catch (Exception ignored) {
                } finally {
                    reader.reset();
                }
            }
            return null;
        }


        /** Schedule a background timer notification (AlarmManager). */
        @JavascriptInterface
        public boolean scheduleTimerNotification(String key, String body, long delayMs) {
            try {
                android.app.AlarmManager am = (android.app.AlarmManager)
                        getSystemService(Context.ALARM_SERVICE);
                if (am == null) return false;
                Intent i = new Intent(MainActivity.this, TimerReceiver.class);
                i.putExtra("title", "חותם");
                i.putExtra("body", body);
                PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this,
                        key == null ? 0 : key.hashCode(), i,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                long at = System.currentTimeMillis() + Math.max(0, delayMs);
                if (Build.VERSION.SDK_INT >= 31 && am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, at, pi);
                } else {
                    am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, at, pi);
                }
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface
        public void cancelTimerNotification(String key) {
            try {
                android.app.AlarmManager am = (android.app.AlarmManager)
                        getSystemService(Context.ALARM_SERVICE);
                if (am == null) return;
                Intent i = new Intent(MainActivity.this, TimerReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this,
                        key == null ? 0 : key.hashCode(), i,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.cancel(pi);
            } catch (Exception ignored) {}
        }
        /** Ask for notification permission only when a timer actually starts. */
        @JavascriptInterface
        public void requestNotifyPermission() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33
                            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                                    != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1003);
                    }
                } catch (Exception ignored) {}
            });
        }
        /** Save a text file (backup/skill export) to the Downloads folder. */
        @JavascriptInterface
        public String saveTextFile(String name, String content) {
            try {
                String safe = (name == null || name.isEmpty()) ? "backup.json"
                        : name.replaceAll("[^A-Za-z0-9._-]", "_");
                byte[] bytes = content == null ? new byte[0]
                        : content.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/json");
                    cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,
                            android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "error";
                    try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return "error";
                        out.write(bytes);
                    }
                    return "ok";
                }
                File dir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return "error";
                if (!dir.exists()) dir.mkdirs();
                try (FileOutputStream out = new FileOutputStream(new File(dir, safe))) {
                    out.write(bytes);
                }
                return "ok";
            } catch (Exception e) { return "error"; }
        }
        /** Open an external URL (WhatsApp share etc.) outside the WebView. */
        @JavascriptInterface
        public boolean openExternal(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }
        /** Print the current page (window.print does nothing in a WebView). */
        @JavascriptInterface
        public void printPage() {
            runOnUiThread(() -> {
                try {
                    android.print.PrintManager pm = (android.print.PrintManager)
                            getSystemService(Context.PRINT_SERVICE);
                    if (pm != null && webView != null) {
                        pm.print("חותם", webView.createPrintDocumentAdapter("חותם"), null);
                    }
                } catch (Exception ignored) {}
            });
        }

        /** Native camera-intent photo (the file chooser capture attr is ignored
            by the WebView, so camera buttons must go through here). */
        @JavascriptInterface
        public void takePhotoNative() {
            runOnUiThread(() -> startNativePhoto());
        }
        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0B1410);
        setContentView(webView);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverSharedText();
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))
                        && !url.contains("openfoodfacts.org")
                        && !url.contains("generativelanguage.googleapis.com")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        return true;
                    } catch (Exception ignored) { return false; }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                // Barcode scanning is native now; the WebView never needs the camera.
                runOnUiThread(() -> {
                    boolean wantsCamera = false;
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
                    }
                    if (wantsCamera
                            && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                        request.deny();
                        Toast.makeText(MainActivity.this,
                                "לסריקה השתמש בכפתור ״סרוק ברקוד״, או הקלד ידנית",
                                Toast.LENGTH_LONG).show();
                    } else {
                        request.grant(request.getResources());
                    }
                });
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                java.util.List<String> mimes = new java.util.ArrayList<>();
                if (types != null) for (String t : types) {
                    if (t != null && t.contains("/")) mimes.add(t.trim());
                }
                if (mimes.size() == 1) intent.setType(mimes.get(0));
                else {
                    intent.setType("*/*");
                    if (!mimes.isEmpty())
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                }
                try {
                    startActivityForResult(Intent.createChooser(intent, "בחירה מהגלריה"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לבחירת תמונה", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
        captureShareIntent(getIntent());
        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl("file:///android_asset/index.html");
    }

    private void captureShareIntent(Intent intent) {
        try {
            if (intent != null && Intent.ACTION_SEND.equals(intent.getAction())
                    && "text/plain".equals(intent.getType())) {
                sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
                sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            }
        } catch (Exception ignored) {}
    }
    private void deliverSharedText() {
        if (webView != null && pageLoaded && sharedText != null && !sharedText.isEmpty()) {
            webView.evaluateJavascript(
                "if(window.onSharedText)window.onSharedText();", null);
        }
    }
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureShareIntent(intent);
        deliverSharedText();
    }

    private void jsCall(String fn, String arg) {
        if (webView == null) return;
        webView.evaluateJavascript(
            "if(window." + fn + ")window." + fn + "(" + JSONObject.quote(arg != null ? arg : "") + ");", null);
    }

    private void startNativePhoto() {
        try {
            File dir = new File(getCacheDir(), "photos");
            if (!dir.exists()) dir.mkdirs();
            pendingPhotoFile = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
            Uri uri = Uri.parse("content://il.kashrutbayit.app.apkprovider/" + pendingPhotoFile.getName());
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newUri(getContentResolver(), "photo", uri));
            if (i.resolveActivity(getPackageManager()) == null) {
                jsCall("onNativePhotoError", "unsupported");
                return;
            }
            startActivityForResult(i, PHOTO_REQ);
        } catch (Exception e) {
            jsCall("onNativePhotoError", "unsupported");
        }
    }

    private void deliverNativePhoto() {
        new Thread(() -> {
            try {
                if (pendingPhotoFile == null || !pendingPhotoFile.exists() || pendingPhotoFile.length() == 0)
                    throw new Exception("empty");
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeFile(pendingPhotoFile.getAbsolutePath(), bounds);
                int sample = 1;
                while (Math.max(bounds.outWidth, bounds.outHeight) / sample > 1600) sample *= 2;
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = sample;
                Bitmap bmp = BitmapFactory.decodeFile(pendingPhotoFile.getAbsolutePath(), opts);
                if (bmp == null) throw new Exception("decode");
                int max = Math.max(bmp.getWidth(), bmp.getHeight());
                if (max > 1000) {
                    float scale = 1000f / max;
                    bmp = Bitmap.createScaledBitmap(bmp,
                            Math.round(bmp.getWidth() * scale), Math.round(bmp.getHeight() * scale), true);
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 82, out);
                String dataUrl = "data:image/jpeg;base64,"
                        + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                runOnUiThread(() -> jsCall("onNativePhoto", dataUrl));
            } catch (Exception e) {
                runOnUiThread(() -> jsCall("onNativePhotoError", "failed"));
            }
        }).start();
    }

    private void launchScanner() {
        try {
            startActivityForResult(new Intent(this, BarcodeScannerActivity.class), SCAN_REQ);
        } catch (Exception e) {
            deliverScanError("unsupported");
        }
    }

    private void deliverScanError(String kind) {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if(window.onNativeBarcodeError)window.onNativeBarcodeError("
                            + JSONObject.quote(kind) + ");", null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != CAMERA_REQ) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            launchScanner();
        } else {
            boolean askedBefore = getSharedPreferences("scan", MODE_PRIVATE)
                    .getBoolean("cameraAsked", false);
            boolean permanent = askedBefore
                    && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA);
            deliverScanError(permanent ? "permanent" : "denied");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SCAN_REQ) {
            String code = (data != null) ? data.getStringExtra(BarcodeScannerActivity.EXTRA_BARCODE) : null;
            if (resultCode == RESULT_OK && code != null && !code.isEmpty()) {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "if(window.onNativeBarcode)window.onNativeBarcode("
                                    + JSONObject.quote(code) + ");", null);
                }
            } else {
                String err = (data != null) ? data.getStringExtra(BarcodeScannerActivity.EXTRA_ERROR) : null;
                deliverScanError(err != null ? err : "cancelled");
            }
            return;
        }
        if (requestCode == PHOTO_REQ) {
            if (resultCode == RESULT_OK) deliverNativePhoto();
            else jsCall("onNativePhotoError", "cancelled");
            return;
        }
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) result = new Uri[]{data.getData()};
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null || !pageLoaded) {
            super.onBackPressed();
            return;
        }
        // Let the web app consume Back (modal -> sub-screen -> tab -> home);
        // exit only when it reports it is already at the root screen.
        webView.evaluateJavascript("window.appBack&&appBack()", value -> {
            if (!"true".equals(value) && !isFinishing()) {
                super.onBackPressed();
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Let JS re-check for updates if the last check was over an hour ago.
        if (webView != null) {
            webView.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception ignored) {} tts = null; }
        if (webView != null) { webView.destroy(); webView = null; }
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
