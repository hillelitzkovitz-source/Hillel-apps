package il.shnayimmikra.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;

/**
 * Minimal FileProvider for sharing this app's own APK copy.
 * Serves only files under cache/shared-apk (declared in res/xml/file_paths.xml),
 * read-only, and only to a receiver holding a temporary URI grant.
 * The provider itself is not exported.
 */
public class FileProvider extends ContentProvider {
    private static final String DIR_NAME = "shared-apk";
    private static final String PATH_NAME = "shared_apk";

    public static Uri getUriForFile(Context context, String authority, File file) throws IOException {
        File dir = new File(context.getCacheDir(), DIR_NAME).getCanonicalFile();
        File f = file.getCanonicalFile();
        if (!f.getPath().startsWith(dir.getPath() + File.separator)) {
            throw new IllegalArgumentException("File is outside the shared APK directory");
        }
        return new Uri.Builder().scheme("content").authority(authority)
                .appendPath(PATH_NAME).appendPath(f.getName()).build();
    }

    @Override public boolean onCreate() { return true; }

    private File fileFor(Uri uri) throws FileNotFoundException {
        Context ctx = getContext();
        if (ctx == null) throw new FileNotFoundException(uri.toString());
        List<String> seg = uri.getPathSegments();
        if (seg.size() != 2 || !PATH_NAME.equals(seg.get(0))) {
            throw new FileNotFoundException(uri.toString());
        }
        String name = seg.get(1);
        if (name == null || name.isEmpty() || name.contains("/") || name.contains("..")
                || !name.endsWith(".apk")) {
            throw new FileNotFoundException(uri.toString());
        }
        try {
            File dir = new File(ctx.getCacheDir(), DIR_NAME).getCanonicalFile();
            File f = new File(dir, name).getCanonicalFile();
            if (!f.getPath().startsWith(dir.getPath() + File.separator) || !f.isFile()) {
                throw new FileNotFoundException(uri.toString());
            }
            return f;
        } catch (IOException e) {
            throw new FileNotFoundException(uri.toString());
        }
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (mode != null && (mode.contains("w") || mode.contains("t") || mode.contains("a"))) {
            throw new FileNotFoundException("Read-only");
        }
        return ParcelFileDescriptor.open(fileFor(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) {
        return "application/vnd.android.package-archive";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        MatrixCursor c = new MatrixCursor(
                new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try {
            File f = fileFor(uri);
            c.addRow(new Object[]{f.getName(), f.length()});
        } catch (FileNotFoundException ignored) {}
        return c;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
