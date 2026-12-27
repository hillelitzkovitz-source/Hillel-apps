package il.boilernode.app;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

public class ApkProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    private File fileFor(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name == null || name.contains("/") || name.contains("..")) name = "update.apk";
        String sharePath = uri.getPath() == null ? "" : uri.getPath();
        if (sharePath.startsWith("/share/")) return new File(new File(getContext().getCacheDir(), "share"), name);
        if (name.endsWith(".docx") || name.endsWith(".txt"))
            return new File(new File(getContext().getCacheDir(), "shared"), name);
        if (name.startsWith("rec-") || name.startsWith("imp-"))
            return new File(new File(getContext().getFilesDir(), "audio"), name);
        return new File(new File(getContext().getCacheDir(), "updates"), name);
    }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        if (mode != null && (mode.contains("w") || mode.contains("t"))) {
            File p = f.getParentFile(); if (p != null && !p.exists()) p.mkdirs();
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_WRITE
                    | ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE);
        }
        if (!f.exists()) throw new FileNotFoundException(uri.toString());
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n != null && n.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (n != null && n.endsWith(".txt")) return "text/plain";
        if (n != null && (n.endsWith(".m4a") || n.endsWith(".mp4"))) return "audio/mp4";
        if (n != null && n.endsWith(".mp3")) return "audio/mpeg";
        if (n != null && n.endsWith(".wav")) return "audio/wav";
        if (n != null && n.endsWith(".ogg")) return "audio/ogg";
        return "application/vnd.android.package-archive";
    }
    @Override public Cursor query(Uri uri, String[] p, String s, String[] a, String o) {
        File f = fileFor(uri);
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.exists() ? f.length() : 0});
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
