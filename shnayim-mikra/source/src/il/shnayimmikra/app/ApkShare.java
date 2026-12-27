package il.shnayimmikra.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.widget.Toast;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * One-tap share of the currently installed APK itself.
 * Copies ApplicationInfo.sourceDir into cache/shared-apk (no personal data:
 * the APK is the public install file) and shares that copy through
 * FileProvider with a temporary read grant. If anything fails, falls back
 * to sharing the official update-channel link as plain text.
 */
final class ApkShare {
    private static final String LABEL = "שניים מקרא";
    private static final String SLUG = "shnayim-mikra";
    private static final String AUTHORITY = "il.shnayimmikra.app.fileprovider";
    private static final String UPDATE_URL =
            "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/shnayim-mikra/version.json";

    private ApkShare() {}

    static void share(final Activity activity) {
        new Thread(() -> {
            try {
                final File copy = copyInstalledApk(activity);
                final String version = versionName(activity);
                final Uri uri = FileProvider.getUriForFile(activity, AUTHORITY, copy);
                activity.runOnUiThread(() -> {
                    try {
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("application/vnd.android.package-archive");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_SUBJECT, LABEL);
                        send.putExtra(Intent.EXTRA_TEXT, LABEL + " " + version);
                        send.setClipData(ClipData.newUri(
                                activity.getContentResolver(), LABEL, uri));
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(send, "שתף את האפליקציה");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        activity.startActivity(chooser);
                    } catch (Exception e) {
                        shareUpdateLink(activity);
                    }
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> shareUpdateLink(activity));
            }
        }).start();
    }

    private static File copyInstalledApk(Activity activity) throws Exception {
        ApplicationInfo info = activity.getApplicationInfo();
        // A split install cannot be shared as one file; use the link fallback.
        if (info.splitSourceDirs != null && info.splitSourceDirs.length > 0) {
            throw new IllegalStateException("split install");
        }
        File source = new File(info.sourceDir);
        if (!source.isFile() || source.length() == 0) {
            throw new IllegalStateException("installed APK not found");
        }
        File dir = new File(activity.getCacheDir(), "shared-apk");
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("no cache dir");
        File[] old = dir.listFiles();
        if (old != null) {
            for (File f : old) if (f.getName().endsWith(".apk")) f.delete();
        }
        String version = versionName(activity).replaceAll("[^A-Za-z0-9._-]", "_");
        File dest = new File(dir, SLUG + "-" + version + ".apk");
        try (InputStream in = new FileInputStream(source);
             OutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
        }
        if (dest.length() != source.length()) {
            dest.delete();
            throw new IllegalStateException("copy size mismatch");
        }
        return dest;
    }

    private static String versionName(Activity activity) {
        try {
            PackageInfo pi = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            if (pi.versionName != null && !pi.versionName.isEmpty()) return pi.versionName;
        } catch (Exception ignored) {}
        return "";
    }

    private static void shareUpdateLink(Activity activity) {
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_SUBJECT, LABEL);
            send.putExtra(Intent.EXTRA_TEXT, LABEL + "\n" + UPDATE_URL);
            activity.startActivity(Intent.createChooser(send, "שתף את האפליקציה"));
        } catch (Exception e) {
            Toast.makeText(activity, "השיתוף נכשל", Toast.LENGTH_SHORT).show();
        }
    }
}
