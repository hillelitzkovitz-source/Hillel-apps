package il.nutripulse.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Shared native barcode decoding (ZXing core, Apache License 2.0).
 * Used by the live camera scanner and by photo/gallery decoding, so the
 * app never depends on WebView getUserMedia / BarcodeDetector support
 * (unreliable on Xiaomi MIUI/HyperOS WebView builds).
 */
final class BarcodeDecoderUtil {

    private BarcodeDecoderUtil() {}

    static Map<DecodeHintType, Object> hints() {
        List<BarcodeFormat> formats = new ArrayList<>();
        formats.add(BarcodeFormat.EAN_13);
        formats.add(BarcodeFormat.EAN_8);
        formats.add(BarcodeFormat.UPC_A);
        formats.add(BarcodeFormat.UPC_E);
        formats.add(BarcodeFormat.CODE_128);
        formats.add(BarcodeFormat.QR_CODE);
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, formats);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.ALSO_INVERTED, Boolean.TRUE);
        return hints;
    }

    /** Decode one NV21 preview frame. Returns the code text or null. */
    static String decodeNv21(MultiFormatReader reader, byte[] data, int width, int height,
                             int rotateDegrees) {
        try {
            byte[] yuv = data;
            int w = width, h = height;
            if (rotateDegrees == 90 || rotateDegrees == 270) {
                yuv = rotateYPlane(data, width, height, rotateDegrees == 90);
                w = height;
                h = width;
            }
            LuminanceSource source =
                    new PlanarYUVLuminanceSource(yuv, w, h, 0, 0, w, h, false);
            BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(source));
            Result result = reader.decodeWithState(bitmap);
            return result == null ? null : result.getText();
        } catch (Exception e) {
            return null;
        } finally {
            try { reader.reset(); } catch (Exception ignored) {}
        }
    }

    /** Rotate only the Y (luminance) plane of an NV21 frame by +/-90 degrees. */
    static byte[] rotateYPlane(byte[] data, int width, int height, boolean clockwise) {
        byte[] out = new byte[width * height];
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                byte v = data[y * width + x];
                if (clockwise) {
                    out[x * height + (height - 1 - y)] = v;
                } else {
                    out[(width - 1 - x) * height + y] = v;
                }
            }
        }
        return out;
    }

    /**
     * Decode a barcode from a base64-encoded image (JPEG/PNG from JS,
     * already downscaled there). Tries the image as-is and rotated 90
     * degrees. Returns the code text, "" when nothing was found, or
     * "error:<message>" for an unreadable image.
     */
    static String decodeBase64Image(String base64) {
        if (base64 == null || base64.isEmpty()) return "error:empty";
        String b64 = base64;
        int comma = b64.indexOf(',');
        if (b64.startsWith("data:") && comma >= 0) b64 = b64.substring(comma + 1);
        Bitmap bmp = null;
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return "error:unreadable";
            int sample = 1;
            while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 1200) {
                sample *= 2;
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
            if (bmp == null) return "error:unreadable";
            String code = decodeBitmap(bmp);
            if (code != null) return code;
            // Retry rotated: gallery photos are often sideways.
            Bitmap rotated = rotateBitmap90(bmp);
            if (rotated != null && rotated != bmp) {
                try {
                    code = decodeBitmap(rotated);
                    if (code != null) return code;
                } finally {
                    rotated.recycle();
                }
            }
            return "";
        } catch (Exception e) {
            return "error:" + (e.getMessage() == null ? "decode" : e.getMessage());
        } finally {
            if (bmp != null) bmp.recycle();
        }
    }

    private static String decodeBitmap(Bitmap bmp) {
        int w = bmp.getWidth(), h = bmp.getHeight();
        if (w <= 0 || h <= 0) return null;
        int[] pixels = new int[w * h];
        bmp.getPixels(pixels, 0, w, 0, 0, w, h);
        MultiFormatReader reader = new MultiFormatReader();
        reader.setHints(hints());
        try {
            LuminanceSource source = new RGBLuminanceSource(w, h, pixels);
            Result result = reader.decodeWithState(
                    new BinaryBitmap(new HybridBinarizer(source)));
            return result == null ? null : result.getText();
        } catch (Exception e) {
            return null;
        } finally {
            try { reader.reset(); } catch (Exception ignored) {}
        }
    }

    private static Bitmap rotateBitmap90(Bitmap bmp) {
        try {
            android.graphics.Matrix m = new android.graphics.Matrix();
            m.postRotate(90);
            return Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
        } catch (Exception e) {
            return null;
        }
    }
}
