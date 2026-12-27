package il.adina.app;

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
        String name = uri.getLastPathSegment();
        if (name == null || name.contains("/") || name.contains("..")) name = "update.apk";
        String sharePath = uri.getPath() == null ? "" : uri.getPath();
        if (sharePath.startsWith("/share/")) return new File(new File(getContext().getCacheDir(), "share"), name);
        if (name.endsWith(".mp4") || name.endsWith(".m4a"))
            return new File(new File(getContext().getFilesDir(), "performances"), name);
        String dir = name.endsWith(".jpg") ? "photos" : "updates";
        return new File(new File(getContext().getCacheDir(), dir), name);
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        if (mode != null && (mode.contains("w") || mode.contains("t"))) {
            File parent = f.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_WRITE
                    | ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE);
        }
        if (!f.exists()) throw new FileNotFoundException(uri.toString());
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null && name.endsWith(".jpg")) return "image/jpeg";
        if (name != null && name.endsWith(".mp4")) return "video/mp4";
        if (name != null && name.endsWith(".m4a")) return "audio/mp4";
        return "application/vnd.android.package-archive";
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
