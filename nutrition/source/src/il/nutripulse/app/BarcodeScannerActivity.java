package il.nutripulse.app;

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
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.zxing.MultiFormatReader;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native barcode scanner (legacy Camera API + ZXing core).
 *
 * Replaces the WebView getUserMedia + BarcodeDetector path, which shows a
 * black screen / never scans on Xiaomi MIUI/HyperOS WebView builds.
 * Result: RESULT_OK with extra "code", or RESULT_CANCELED with extra
 * "error" in {cancelled, permission, camera_busy, unsupported}.
 * Every failure state shows a Hebrew message with retry / settings /
 * cancel actions — never a bare black screen.
 */
@SuppressWarnings("deprecation")
public class BarcodeScannerActivity extends Activity implements SurfaceHolder.Callback {

    public static final String EXTRA_CODE = "code";
    public static final String EXTRA_ERROR = "error";

    private SurfaceView surfaceView;
    private TextView statusView;
    private Button torchButton;
    private LinearLayout errorPanel;
    private TextView errorText;

    private Camera camera;
    private int cameraId = -1;
    private int displayOrientation = 90;
    private boolean surfaceReady = false;
    private boolean previewing = false;
    private boolean torchOn = false;
    private boolean finished = false;

    private final AtomicBoolean decoding = new AtomicBoolean(false);
    private int decodeAttempts = 0;
    private ExecutorService decodeExecutor;
    private MultiFormatReader reader;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable refocusRunnable;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        reader = new MultiFormatReader();
        reader.setHints(BarcodeDecoderUtil.hints());
        decodeExecutor = Executors.newSingleThreadExecutor();
        buildUi();

        if (checkSelfPermission(Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            showError("permission",
                    "אין הרשאת מצלמה.\nכדי לסרוק ברקוד צריך לאשר מצלמה לתזונה חכמה בהגדרות, "
                            + "או להזין את הברקוד ידנית.");
        }
    }

    // ------------------------------------------------------------------ UI

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        surfaceView = new SurfaceView(this);
        surfaceView.getHolder().addCallback(this);
        surfaceView.setOnClickListener(v -> tapFocus());
        root.addView(surfaceView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        View overlay = new FramingOverlay(this);
        overlay.setClickable(false);
        root.addView(overlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        statusView = new TextView(this);
        statusView.setText("כוונו את הברקוד לתוך המסגרת");
        statusView.setTextColor(Color.WHITE);
        statusView.setTextSize(18);
        statusView.setGravity(Gravity.CENTER);
        statusView.setPadding(dp(16), dp(18), dp(16), dp(10));
        statusView.setBackgroundColor(0x66000000);
        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        root.addView(statusView, topLp);

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER);
        bottom.setPadding(dp(16), dp(12), dp(16), dp(20));
        bottom.setBackgroundColor(0x66000000);
        bottom.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        torchButton = makeButton("🔦 פנס");
        torchButton.setOnClickListener(v -> toggleTorch());
        Button cancelButton = makeButton("ביטול");
        cancelButton.setOnClickListener(v -> finishWithError("cancelled"));
        bottom.addView(torchButton, weightedLp());
        bottom.addView(cancelButton, weightedLp());
        FrameLayout.LayoutParams bottomLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        root.addView(bottom, bottomLp);

        // Error panel (hidden until something goes wrong) — replaces any
        // black-screen state with a clear Hebrew explanation + actions.
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(dp(24), dp(24), dp(24), dp(24));
        errorPanel.setBackgroundColor(0xF20B1220);
        errorPanel.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        errorPanel.setVisibility(View.GONE);

        TextView title = new TextView(this);
        title.setText("📷 הסריקה לא זמינה כרגע");
        title.setTextColor(Color.WHITE);
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        errorPanel.addView(title);

        errorText = new TextView(this);
        errorText.setTextColor(0xFFCBD5E1);
        errorText.setTextSize(16);
        errorText.setGravity(Gravity.CENTER);
        errorText.setPadding(0, dp(12), 0, dp(20));
        errorPanel.addView(errorText);

        Button retryButton = makeButton("נסו שוב");
        retryButton.setOnClickListener(v -> {
            errorPanel.setVisibility(View.GONE);
            if (checkSelfPermission(Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                finishWithError("permission");
            } else {
                startCamera();
            }
        });
        Button settingsButton = makeButton("פתיחת הגדרות האפליקציה");
        settingsButton.setOnClickListener(v -> openAppSettings());
        Button manualButton = makeButton("הזנה ידנית / ביטול");
        manualButton.setOnClickListener(v -> finishWithError(pendingError));
        errorPanel.addView(retryButton, fullLp());
        errorPanel.addView(settingsButton, fullLp());
        errorPanel.addView(manualButton, fullLp());
        root.addView(errorPanel, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
    }

    private Button makeButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(16);
        b.setAllCaps(false);
        return b;
    }

    private LinearLayout.LayoutParams weightedLp() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        lp.setMargins(dp(6), 0, dp(6), 0);
        return lp;
    }

    private LinearLayout.LayoutParams fullLp() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(6), 0, dp(6));
        return lp;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    /** Dimmed surround + bright framing rectangle + corner accents. */
    private class FramingOverlay extends View {
        private final Paint dim = new Paint();
        private final Paint frame = new Paint();
        private final Paint line = new Paint();

        FramingOverlay(Context ctx) {
            super(ctx);
            dim.setColor(0x99000000);
            frame.setColor(0xFF2DD4BF);
            frame.setStyle(Paint.Style.STROKE);
            frame.setStrokeWidth(dp(3));
            line.setColor(0xCC2DD4BF);
            line.setStrokeWidth(dp(2));
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            int w = getWidth(), h = getHeight();
            float fw = w * 0.84f;
            float fh = Math.min(h * 0.34f, fw * 0.55f);
            float left = (w - fw) / 2f;
            float top = (h - fh) / 2f;
            RectF rect = new RectF(left, top, left + fw, top + fh);
            canvas.drawRect(0, 0, w, rect.top, dim);
            canvas.drawRect(0, rect.bottom, w, h, dim);
            canvas.drawRect(0, rect.top, rect.left, rect.bottom, dim);
            canvas.drawRect(rect.right, rect.top, w, rect.bottom, dim);
            canvas.drawRoundRect(rect, dp(18), dp(18), frame);
            canvas.drawLine(rect.left + dp(14), h / 2f, rect.right - dp(14), h / 2f, line);
        }
    }

    // -------------------------------------------------------------- camera

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        surfaceReady = true;
        startCamera();
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
        if (camera != null && previewing) {
            // Orientation/size changes: restart preview with fresh params.
            stopPreviewOnly();
            configureAndStartPreview();
        } else {
            startCamera();
        }
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        surfaceReady = false;
        releaseCamera();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (surfaceReady && camera == null
                && errorPanel.getVisibility() != View.VISIBLE) {
            startCamera();
        }
    }

    @Override
    protected void onPause() {
        releaseCamera();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        finished = true;
        releaseCamera();
        if (decodeExecutor != null) decodeExecutor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        finishWithError("cancelled");
    }

    private void startCamera() {
        if (finished || !surfaceReady || camera != null) return;
        if (checkSelfPermission(Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            showError("permission",
                    "אין הרשאת מצלמה.\nכדי לסרוק ברקוד צריך לאשר מצלמה לתזונה חכמה בהגדרות, "
                            + "או להזין את הברקוד ידנית.");
            return;
        }
        cameraId = findBackCamera();
        if (cameraId < 0) {
            showError("unsupported",
                    "לא נמצאה מצלמה אחורית במכשיר.\nאפשר להזין את הברקוד ידנית או לבחור תמונת ברקוד מהגלריה.");
            return;
        }
        try {
            camera = Camera.open(cameraId);
        } catch (Exception e) {
            camera = null;
            showError("camera_busy",
                    "המצלמה תפוסה או חסומה כרגע (אולי אפליקציה אחרת משתמשת בה, "
                            + "או שהמערכת חוסמת אותה).\nסגרו אפליקציות מצלמה אחרות ונסו שוב, "
                            + "או הזינו את הברקוד ידנית.");
            return;
        }
        configureAndStartPreview();
    }

    private int findBackCamera() {
        int count = Camera.getNumberOfCameras();
        Camera.CameraInfo info = new Camera.CameraInfo();
        for (int i = 0; i < count; i++) {
            Camera.getCameraInfo(i, info);
            if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) return i;
        }
        return count > 0 ? 0 : -1;
    }

    private void configureAndStartPreview() {
        if (camera == null || !surfaceReady) return;
        try {
            displayOrientation = computeDisplayOrientation();
            camera.setDisplayOrientation(displayOrientation);

            Camera.Parameters params = camera.getParameters();
            Camera.Size preview = choosePreviewSize(params);
            if (preview != null) params.setPreviewSize(preview.width, preview.height);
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
            try {
                camera.setParameters(params);
            } catch (Exception ignored) {
                // Some Xiaomi builds reject a parameter combo; fall back to
                // defaults rather than failing the whole scanner.
                try { camera.setParameters(camera.getParameters()); } catch (Exception ignored2) {}
            }

            // Fresh parameters reset the flash: keep UI state truthful.
            torchOn = false;
            torchButton.setText("🔦 פנס");
            updateTorchAvailability();
            camera.setPreviewDisplay(surfaceView.getHolder());
            camera.setPreviewCallbackWithBuffer(previewCallback);
            addCallbackBuffers();
            camera.startPreview();
            previewing = true;
            statusView.setText("כוונו את הברקוד לתוך המסגרת");
            scheduleRefocus();
        } catch (Exception e) {
            releaseCamera();
            showError("camera_busy",
                    "לא הצלחנו להפעיל את המצלמה.\nנסו שוב בעוד רגע, בדקו שאין אפליקציית מצלמה פתוחה, "
                            + "או הזינו את הברקוד ידנית.");
        }
    }

    private Camera.Size choosePreviewSize(Camera.Parameters params) {
        List<Camera.Size> sizes = params.getSupportedPreviewSizes();
        if (sizes == null || sizes.isEmpty()) return null;
        Camera.Size best = null;
        int bestScore = Integer.MAX_VALUE;
        for (Camera.Size s : sizes) {
            // Prefer ~1280x720: sharp enough for EAN, fast enough to decode.
            int score = Math.abs(s.width - 1280) + Math.abs(s.height - 720);
            if (s.width < 640) score += 10000;
            if (score < bestScore) {
                bestScore = score;
                best = s;
            }
        }
        return best;
    }

    private int computeDisplayOrientation() {
        Camera.CameraInfo info = new Camera.CameraInfo();
        Camera.getCameraInfo(cameraId, info);
        int rotation = getWindowManager().getDefaultDisplay().getRotation();
        int degrees;
        switch (rotation) {
            case Surface.ROTATION_90: degrees = 90; break;
            case Surface.ROTATION_180: degrees = 180; break;
            case Surface.ROTATION_270: degrees = 270; break;
            default: degrees = 0; break;
        }
        int result;
        if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) {
            result = (info.orientation + degrees) % 360;
            result = (360 - result) % 360;
        } else {
            result = (info.orientation - degrees + 360) % 360;
        }
        return result;
    }

    private void addCallbackBuffers() {
        try {
            Camera.Size size = camera.getParameters().getPreviewSize();
            int bufferSize = size.width * size.height * 3 / 2;
            for (int i = 0; i < 3; i++) {
                camera.addCallbackBuffer(new byte[bufferSize]);
            }
        } catch (Exception ignored) {}
    }

    private final Camera.PreviewCallback previewCallback = new Camera.PreviewCallback() {
        @Override
        public void onPreviewFrame(final byte[] data, Camera cam) {
            if (data == null || finished) return;
            if (!decoding.compareAndSet(false, true)) {
                returnBuffer(data);
                return;
            }
            final int width, height;
            try {
                Camera.Size size = cam.getParameters().getPreviewSize();
                width = size.width;
                height = size.height;
            } catch (Exception e) {
                decoding.set(false);
                returnBuffer(data);
                return;
            }
            final int rotate = displayOrientation;
            try {
                decodeExecutor.execute(() -> {
                    String code = null;
                    try {
                        code = BarcodeDecoderUtil.decodeNv21(reader, data, width, height, rotate);
                        if (code == null && (rotate == 90 || rotate == 270)
                                && (++decodeAttempts % 4 == 0)) {
                            // Opposite rotation as a safety net for odd sensors.
                            code = BarcodeDecoderUtil.decodeNv21(
                                    reader, data, width, height, rotate == 90 ? 270 : 90);
                        }
                    } catch (Exception ignored) {}
                    decoding.set(false);
                    returnBuffer(data);
                    if (code != null && !code.isEmpty()) {
                        final String found = code;
                        mainHandler.post(() -> onBarcodeFound(found));
                    }
                });
            } catch (Exception e) {
                decoding.set(false);
                returnBuffer(data);
            }
        }
    };

    private void returnBuffer(byte[] data) {
        Camera c = camera;
        if (c != null && previewing && !finished) {
            try { c.addCallbackBuffer(data); } catch (Exception ignored) {}
        }
    }

    private void onBarcodeFound(String code) {
        if (finished) return;
        finished = true;
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null) v.vibrate(120);
        } catch (Exception ignored) {}
        Intent result = new Intent();
        result.putExtra(EXTRA_CODE, code);
        setResult(RESULT_OK, result);
        releaseCamera();
        finish();
    }

    private void tapFocus() {
        if (camera == null || !previewing) return;
        try {
            Camera.Parameters params = camera.getParameters();
            List<String> modes = params.getSupportedFocusModes();
            if (modes != null && modes.contains(Camera.Parameters.FOCUS_MODE_AUTO)) {
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_AUTO);
                camera.setParameters(params);
            }
            camera.autoFocus((success, cam) -> {
                // Restore continuous focus after the tap-focus shot.
                try {
                    Camera.Parameters p2 = cam.getParameters();
                    List<String> m2 = p2.getSupportedFocusModes();
                    if (m2 != null && m2.contains(
                            Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                        p2.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
                        cam.setParameters(p2);
                    }
                } catch (Exception ignored) {}
            });
        } catch (Exception ignored) {}
    }

    private void scheduleRefocus() {
        cancelRefocus();
        refocusRunnable = new Runnable() {
            @Override
            public void run() {
                if (finished || camera == null || !previewing) return;
                try {
                    String mode = camera.getParameters().getFocusMode();
                    if (Camera.Parameters.FOCUS_MODE_AUTO.equals(mode)) {
                        camera.autoFocus((success, cam) -> {});
                    }
                } catch (Exception ignored) {}
                mainHandler.postDelayed(this, 2500);
            }
        };
        mainHandler.postDelayed(refocusRunnable, 2500);
    }

    private void cancelRefocus() {
        if (refocusRunnable != null) {
            mainHandler.removeCallbacks(refocusRunnable);
            refocusRunnable = null;
        }
    }

    private void updateTorchAvailability() {
        boolean supported = false;
        try {
            List<String> modes = camera.getParameters().getSupportedFlashModes();
            supported = modes != null
                    && modes.contains(Camera.Parameters.FLASH_MODE_TORCH);
        } catch (Exception ignored) {}
        torchButton.setEnabled(supported);
        torchButton.setAlpha(supported ? 1f : 0.45f);
        if (!supported) torchButton.setText("🔦 פנס לא זמין");
    }

    private void toggleTorch() {
        if (camera == null) return;
        try {
            Camera.Parameters params = camera.getParameters();
            List<String> modes = params.getSupportedFlashModes();
            if (modes == null || !modes.contains(Camera.Parameters.FLASH_MODE_TORCH)) return;
            torchOn = !torchOn;
            params.setFlashMode(torchOn
                    ? Camera.Parameters.FLASH_MODE_TORCH
                    : Camera.Parameters.FLASH_MODE_OFF);
            camera.setParameters(params);
            torchButton.setText(torchOn ? "🔦 כיבוי פנס" : "🔦 פנס");
        } catch (Exception ignored) {
            torchOn = false;
        }
    }

    private void stopPreviewOnly() {
        cancelRefocus();
        previewing = false;
        if (camera != null) {
            try { camera.setPreviewCallbackWithBuffer(null); } catch (Exception ignored) {}
            try { camera.stopPreview(); } catch (Exception ignored) {}
        }
    }

    private void releaseCamera() {
        cancelRefocus();
        previewing = false;
        torchOn = false;
        if (camera != null) {
            try { camera.setPreviewCallbackWithBuffer(null); } catch (Exception ignored) {}
            try { camera.stopPreview(); } catch (Exception ignored) {}
            try { camera.release(); } catch (Exception ignored) {}
            camera = null;
        }
    }

    // --------------------------------------------------------------- errors

    private String pendingError = "cancelled";

    private void showError(String kind, String hebrewMessage) {
        pendingError = kind;
        mainHandler.post(() -> {
            if (isFinishing()) return;
            errorText.setText(hebrewMessage);
            errorPanel.setVisibility(View.VISIBLE);
            errorPanel.bringToFront();
            statusView.setText("הסריקה לא זמינה — ראו הסבר למטה");
        });
    }

    private void openAppSettings() {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception ignored) {}
    }

    private void finishWithError(String kind) {
        if (finished) return;
        finished = true;
        Intent result = new Intent();
        result.putExtra(EXTRA_ERROR, kind);
        setResult(RESULT_CANCELED, result);
        releaseCamera();
        finish();
    }
}
