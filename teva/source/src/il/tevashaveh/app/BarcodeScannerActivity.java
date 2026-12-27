package il.tevashaveh.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Paint;
import android.graphics.RectF;
import android.hardware.Camera;
import android.net.Uri;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Native barcode scanner: legacy Camera API + SurfaceView preview + ZXing core.
 * Deliberately independent of the WebView (no getUserMedia / BarcodeDetector),
 * which black-screens or never scans on some Xiaomi/MIUI WebViews.
 * Result: RESULT_OK with extra "barcode", or RESULT_CANCELED with extra
 * "error" in {denied, permanent, busy, unsupported} (absent = user cancelled).
 */
@SuppressWarnings("deprecation")
public class BarcodeScannerActivity extends Activity implements SurfaceHolder.Callback {
    public static final String EXTRA_BARCODE = "barcode";
    public static final String EXTRA_ERROR = "error";
    private static final int CAMERA_PERM_REQ = 2001;

    private SurfaceView surfaceView;
    private TextView statusText;
    private LinearLayout errorPanel;
    private TextView errorText;
    private Button torchBtn;

    private Camera camera;
    private int cameraId = -1;
    private int sensorOrientation = 90;
    private int displayOrientation = 90;
    private int previewWidth = 0;
    private int previewHeight = 0;
    private boolean previewRunning = false;
    private boolean decoding = false;
    private boolean finished = false;
    private boolean torchOn = false;
    private boolean surfaceReady = false;

    private final MultiFormatReader reader = new MultiFormatReader();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        Map<DecodeHintType, Object> hints = new EnumMap<DecodeHintType, Object>(DecodeHintType.class);
        List<BarcodeFormat> formats = new ArrayList<BarcodeFormat>();
        formats.add(BarcodeFormat.EAN_13);
        formats.add(BarcodeFormat.EAN_8);
        formats.add(BarcodeFormat.UPC_A);
        formats.add(BarcodeFormat.UPC_E);
        formats.add(BarcodeFormat.CODE_128);
        formats.add(BarcodeFormat.QR_CODE);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, formats);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        reader.setHints(hints);

        buildUi();

        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            showError("denied",
                    "אין הרשאה למצלמה.\nכדי לסרוק ברקוד צריך לאפשר גישה למצלמה — אפשר לאשר עכשיו, או לפתוח את הגדרות האפליקציה. תמיד אפשר גם להקליד את הברקוד ידנית.");
        }
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0B1410);

        surfaceView = new SurfaceView(this);
        surfaceView.getHolder().addCallback(this);
        root.addView(surfaceView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        surfaceView.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { tapToFocus(); }
        });

        root.addView(new FramingOverlay(this), new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        statusText = new TextView(this);
        statusText.setText("פותח מצלמה…");
        statusText.setTextColor(Color.WHITE);
        statusText.setTextSize(17);
        statusText.setGravity(Gravity.CENTER);
        statusText.setPadding(dp(16), dp(18), dp(16), dp(10));
        statusText.setBackgroundColor(0xAA0B1410);
        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        topLp.gravity = Gravity.TOP;
        root.addView(statusText, topLp);

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER);
        bottom.setPadding(dp(12), dp(10), dp(12), dp(18));
        bottom.setBackgroundColor(0xAA0B1410);
        torchBtn = makeButton("🔦 פנס");
        torchBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { toggleTorch(); }
        });
        Button cancelBtn = makeButton("ביטול");
        cancelBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { cancelWith(null); }
        });
        bottom.addView(torchBtn);
        bottom.addView(cancelBtn);
        FrameLayout.LayoutParams botLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        botLp.gravity = Gravity.BOTTOM;
        root.addView(bottom, botLp);

        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(dp(24), dp(24), dp(24), dp(24));
        errorPanel.setBackgroundColor(0xF20B1410);
        errorPanel.setVisibility(View.GONE);
        errorText = new TextView(this);
        errorText.setTextColor(Color.WHITE);
        errorText.setTextSize(17);
        errorText.setGravity(Gravity.CENTER);
        errorPanel.addView(errorText);
        Button retryBtn = makeButton("נסה שוב");
        retryBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                errorPanel.setVisibility(View.GONE);
                if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERM_REQ);
                } else {
                    startCamera();
                }
            }
        });
        Button settingsBtn = makeButton("פתח הגדרות");
        settingsBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openAppSettings(); }
        });
        Button closeBtn = makeButton("סגור והקלד ידנית");
        closeBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { cancelWith(lastError); }
        });
        errorPanel.addView(retryBtn);
        errorPanel.addView(settingsBtn);
        errorPanel.addView(closeBtn);
        root.addView(errorPanel, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
    }

    private String lastError = null;

    private Button makeButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(16);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(6), dp(6), dp(6), dp(6));
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    // ---------- camera lifecycle ----------

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        surfaceReady = true;
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            startCamera();
        }
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
        if (camera != null && !previewRunning) startPreview();
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        surfaceReady = false;
        stopCamera();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (surfaceReady && camera == null
                && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                && errorPanel.getVisibility() != View.VISIBLE) {
            startCamera();
        }
    }

    @Override
    protected void onPause() {
        stopCamera();
        super.onPause();
    }

    private synchronized void startCamera() {
        if (camera != null || finished) return;
        statusText.setText("פותח מצלמה…");
        cameraId = findBackCamera();
        if (cameraId < 0) {
            showError("unsupported",
                    "לא נמצאה מצלמה אחורית במכשיר הזה.\nאפשר להקליד את הברקוד ידנית או לבחור תמונה של ברקוד מהגלריה.");
            return;
        }
        try {
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(cameraId, info);
            sensorOrientation = info.orientation;
            camera = Camera.open(cameraId);
        } catch (Exception e) {
            camera = null;
            showError("busy",
                    "לא ניתן לפתוח את המצלמה כרגע.\nייתכן שאפליקציה אחרת משתמשת בה, או שההרשאה חסומה בהגדרות (במכשירי Xiaomi לפעמים צריך לאשר גם בהגדרות ← אפליקציות ← קנייה אורגנית ← הרשאות). סגור אפליקציות מצלמה אחרות ונסה שוב — או הקלד את הברקוד ידנית.");
            return;
        }
        try {
            configureCamera();
            startPreview();
            statusText.setText("כוון את הברקוד לתוך המסגרת\nאפשר לגעת במסך למיקוד");
        } catch (Exception e) {
            stopCamera();
            showError("busy",
                    "המצלמה נפתחה אבל התצוגה לא התחילה.\nנסה שוב, ואם זה חוזר — הפעל מחדש את האפליקציה או הקלד את הברקוד ידנית.");
        }
    }

    private int findBackCamera() {
        int count = Camera.getNumberOfCameras();
        for (int i = 0; i < count; i++) {
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(i, info);
            if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) return i;
        }
        return count > 0 ? 0 : -1;
    }

    private void configureCamera() throws Exception {
        Camera.Parameters params = camera.getParameters();
        Camera.Size size = choosePreviewSize(params.getSupportedPreviewSizes());
        previewWidth = size.width;
        previewHeight = size.height;
        params.setPreviewSize(previewWidth, previewHeight);
        params.setPreviewFormat(ImageFormat.NV21);
        List<String> focusModes = params.getSupportedFocusModes();
        if (focusModes != null) {
            if (focusModes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            } else if (focusModes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO)) {
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO);
            } else if (focusModes.contains(Camera.Parameters.FOCUS_MODE_AUTO)) {
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_AUTO);
            }
        }
        camera.setParameters(params);

        int rotation = getWindowManager().getDefaultDisplay().getRotation();
        int degrees = 0;
        if (rotation == Surface.ROTATION_90) degrees = 90;
        else if (rotation == Surface.ROTATION_180) degrees = 180;
        else if (rotation == Surface.ROTATION_270) degrees = 270;
        displayOrientation = (sensorOrientation - degrees + 360) % 360;
        camera.setDisplayOrientation(displayOrientation);
    }

    private Camera.Size choosePreviewSize(List<Camera.Size> sizes) {
        Camera.Size best = null;
        int bestScore = Integer.MAX_VALUE;
        for (Camera.Size s : sizes) {
            // Prefer ~1280x720: sharp enough for EAN, fast enough to decode.
            int score = Math.abs(s.width - 1280) + Math.abs(s.height - 720);
            if (s.width < 640) score += 10000;
            if (score < bestScore) { bestScore = score; best = s; }
        }
        return best;
    }

    private void startPreview() {
        if (camera == null || previewRunning) return;
        try {
            camera.setPreviewDisplay(surfaceView.getHolder());
            int bufferSize = previewWidth * previewHeight * 3 / 2;
            camera.addCallbackBuffer(new byte[bufferSize]);
            camera.addCallbackBuffer(new byte[bufferSize]);
            camera.setPreviewCallbackWithBuffer(new Camera.PreviewCallback() {
                @Override public void onPreviewFrame(byte[] data, Camera cam) {
                    onFrame(data, cam);
                }
            });
            camera.startPreview();
            previewRunning = true;
        } catch (Exception e) {
            stopCamera();
            showError("busy",
                    "לא ניתן להציג את תצוגת המצלמה.\nנסה שוב, או הקלד את הברקוד ידנית.");
        }
    }

    private synchronized void stopCamera() {
        previewRunning = false;
        torchOn = false;
        if (torchBtn != null) torchBtn.setText("🔦 פנס");
        if (camera != null) {
            try { camera.setPreviewCallbackWithBuffer(null); } catch (Exception ignored) {}
            try { camera.stopPreview(); } catch (Exception ignored) {}
            try { camera.release(); } catch (Exception ignored) {}
            camera = null;
        }
    }

    private void tapToFocus() {
        if (camera == null || !previewRunning) return;
        try {
            String mode = camera.getParameters().getFocusMode();
            if (Camera.Parameters.FOCUS_MODE_AUTO.equals(mode)
                    || Camera.Parameters.FOCUS_MODE_MACRO.equals(mode)) {
                camera.autoFocus(new Camera.AutoFocusCallback() {
                    @Override public void onAutoFocus(boolean success, Camera cam) {}
                });
            }
        } catch (Exception ignored) {}
    }

    private void toggleTorch() {
        if (camera == null) {
            Toast.makeText(this, "המצלמה עוד לא פתוחה", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            Camera.Parameters params = camera.getParameters();
            List<String> flashModes = params.getSupportedFlashModes();
            if (flashModes == null || !flashModes.contains(Camera.Parameters.FLASH_MODE_TORCH)) {
                Toast.makeText(this, "אין פנס במצלמה הזו", Toast.LENGTH_SHORT).show();
                return;
            }
            torchOn = !torchOn;
            params.setFlashMode(torchOn
                    ? Camera.Parameters.FLASH_MODE_TORCH
                    : Camera.Parameters.FLASH_MODE_OFF);
            camera.setParameters(params);
            torchBtn.setText(torchOn ? "🔦 כבה פנס" : "🔦 פנס");
        } catch (Exception e) {
            Toast.makeText(this, "לא ניתן להפעיל את הפנס", Toast.LENGTH_SHORT).show();
        }
    }

    // ---------- decoding ----------

    private void onFrame(final byte[] data, final Camera cam) {
        if (finished || data == null) {
            requeue(data, cam);
            return;
        }
        synchronized (this) {
            if (decoding) {
                requeue(data, cam);
                return;
            }
            decoding = true;
        }
        final int w = previewWidth;
        final int h = previewHeight;
        final int rotation = displayOrientation;
        new Thread(new Runnable() {
            @Override public void run() {
                String code = null;
                try {
                    code = decodeFrame(data, w, h, rotation);
                } catch (Exception ignored) {
                } finally {
                    synchronized (BarcodeScannerActivity.this) { decoding = false; }
                    requeue(data, cam);
                }
                if (code != null && !code.isEmpty()) {
                    final String found = code;
                    runOnUiThread(new Runnable() {
                        @Override public void run() { onBarcodeFound(found); }
                    });
                }
            }
        }).start();
    }

    private void requeue(byte[] data, Camera cam) {
        try {
            if (data != null && cam != null && camera == cam && previewRunning) {
                cam.addCallbackBuffer(data);
            }
        } catch (Exception ignored) {}
    }

    /**
     * Rotate the NV21 Y plane so the barcode is upright in portrait, then
     * decode the central band (roughly the framing overlay) with ZXing.
     */
    private String decodeFrame(byte[] data, int w, int h, int rotation) {
        byte[] yuv = data;
        int width = w;
        int height = h;
        if (rotation == 90 || rotation == 270) {
            byte[] rotated = new byte[w * h];
            for (int y = 0; y < h; y++) {
                for (int x = 0; x < w; x++) {
                    if (rotation == 90) {
                        rotated[x * h + (h - 1 - y)] = data[y * w + x];
                    } else {
                        rotated[(w - 1 - x) * h + y] = data[y * w + x];
                    }
                }
            }
            yuv = rotated;
            width = h;
            height = w;
        } else if (rotation == 180) {
            byte[] rotated = new byte[w * h];
            for (int i = 0; i < w * h; i++) rotated[i] = data[w * h - 1 - i];
            yuv = rotated;
        }
        int left = (int) (width * 0.04);
        int top = (int) (height * 0.22);
        int cropW = (int) (width * 0.92);
        int cropH = (int) (height * 0.56);
        PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(
                yuv, width, height, left, top, cropW, cropH, false);
        BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(source));
        try {
            Result result = reader.decodeWithState(bitmap);
            return result != null ? result.getText() : null;
        } catch (Exception e) {
            return null;
        } finally {
            reader.reset();
        }
    }

    private void onBarcodeFound(String code) {
        if (finished) return;
        finished = true;
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null) v.vibrate(VibrationEffect.createOneShot(120, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) {}
        stopCamera();
        Intent data = new Intent();
        data.putExtra(EXTRA_BARCODE, code);
        setResult(RESULT_OK, data);
        finish();
    }

    // ---------- errors / permission ----------

    private void showError(final String kind, final String message) {
        lastError = kind;
        runOnUiThread(new Runnable() {
            @Override public void run() {
                statusText.setText("סריקת ברקוד");
                errorText.setText(message);
                errorPanel.setVisibility(View.VISIBLE);
                errorPanel.bringToFront();
            }
        });
    }

    private void cancelWith(String error) {
        if (finished) return;
        finished = true;
        stopCamera();
        Intent data = new Intent();
        if (error != null) data.putExtra(EXTRA_ERROR, error);
        setResult(RESULT_CANCELED, data);
        finish();
    }

    private void openAppSettings() {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception ignored) {}
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != CAMERA_PERM_REQ) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            errorPanel.setVisibility(View.GONE);
            if (surfaceReady) startCamera();
        } else {
            boolean permanent = !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA);
            showError(permanent ? "permanent" : "denied",
                    permanent
                            ? "הרשאת המצלמה חסומה לאפליקציה.\nאפשר לאפשר אותה בהגדרות ← אפליקציות ← קנייה אורגנית ← הרשאות ← מצלמה (ב־Xiaomi לפעמים זה תחת ״הרשאות אחרות״). בינתיים אפשר להקליד את הברקוד ידנית."
                            : "בלי הרשאת מצלמה אי אפשר לסרוק.\nאפשר לנסות שוב ולאשר, לפתוח את ההגדרות, או להקליד את הברקוד ידנית.");
        }
    }

    @Override
    public void onBackPressed() {
        cancelWith(null);
    }

    /** Dimmed surround + framing rectangle with corner marks. */
    private class FramingOverlay extends View {
        private final Paint dim = new Paint();
        private final Paint frame = new Paint();
        private final Paint line = new Paint();

        FramingOverlay(Context context) {
            super(context);
            dim.setColor(0x66000000);
            frame.setColor(0xFFD4AF37);
            frame.setStyle(Paint.Style.STROKE);
            frame.setStrokeWidth(dp(3));
            line.setColor(0xCC106E48);
            line.setStrokeWidth(dp(2));
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            int w = getWidth();
            int h = getHeight();
            RectF rect = new RectF(w * 0.08f, h * 0.32f, w * 0.92f, h * 0.58f);
            canvas.drawRect(0, 0, w, rect.top, dim);
            canvas.drawRect(0, rect.bottom, w, h, dim);
            canvas.drawRect(0, rect.top, rect.left, rect.bottom, dim);
            canvas.drawRect(rect.right, rect.top, w, rect.bottom, dim);
            float c = dp(28);
            // corners
            canvas.drawLine(rect.left, rect.top + c, rect.left, rect.top, frame);
            canvas.drawLine(rect.left, rect.top, rect.left + c, rect.top, frame);
            canvas.drawLine(rect.right - c, rect.top, rect.right, rect.top, frame);
            canvas.drawLine(rect.right, rect.top, rect.right, rect.top + c, frame);
            canvas.drawLine(rect.left, rect.bottom - c, rect.left, rect.bottom, frame);
            canvas.drawLine(rect.left, rect.bottom, rect.left + c, rect.bottom, frame);
            canvas.drawLine(rect.right - c, rect.bottom, rect.right, rect.bottom, frame);
            canvas.drawLine(rect.right, rect.bottom - c, rect.right, rect.bottom, frame);
            float midY = (rect.top + rect.bottom) / 2f;
            canvas.drawLine(rect.left + dp(10), midY, rect.right - dp(10), midY, line);
        }
    }
}
