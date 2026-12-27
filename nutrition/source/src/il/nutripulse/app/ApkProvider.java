package il.nutripulse.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Serves the downloaded update APK from the app cache dir to the package installer. */
public class ApkProvider extends ContentProvider {
    @Override
    public boolean onCreate() { return true; }

    private File fileFor(Uri uri) {
        // content://.../updates/<apk> | /shared/<file> | /photos/<jpg>
        // (single segment kept for compatibility = updates)
        java.util.List<String> seg = uri.getPathSegments();
        String dir = "updates";
        String name = uri.getLastPathSegment();
        if (seg.size() >= 2 && (seg.get(0).equals("updates")
                || seg.get(0).equals("shared") || seg.get(0).equals("photos"))) {
            dir = seg.get(0);
            name = seg.get(seg.size() - 1);
        }
        if (name == null || name.contains("/") || name.contains("..")
                || name.isEmpty()) {
            name = "update.apk";
        }
        File d = new File(getContext().getCacheDir(), dir);
        if (!d.exists()) d.mkdirs();
        return new File(d, name);
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        boolean write = mode != null && mode.contains("w");
        if (!f.exists()) {
            if (!write) throw new FileNotFoundException(uri.toString());
            try { f.createNewFile(); } catch (Exception e) {
                throw new FileNotFoundException(uri.toString());
            }
        }
        int m = ParcelFileDescriptor.MODE_READ_ONLY;
        if (mode != null && mode.contains("rw")) m = ParcelFileDescriptor.MODE_READ_WRITE;
        else if (write) m = ParcelFileDescriptor.MODE_WRITE_ONLY
                | ParcelFileDescriptor.MODE_TRUNCATE;
        return ParcelFileDescriptor.open(f, m);
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null && name.endsWith(".apk")) {
            return "application/vnd.android.package-archive";
        }
        if (name != null && (name.endsWith(".jpg") || name.endsWith(".jpeg"))) {
            return "image/jpeg";
        }
        if (name != null && name.endsWith(".json")) return "application/json";
        if (name != null && name.endsWith(".csv")) return "text/csv";
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        File f = fileFor(uri);
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.exists() ? f.length() : 0});
        return c;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
