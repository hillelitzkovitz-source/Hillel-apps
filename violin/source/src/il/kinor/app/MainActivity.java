package il.kinor.app;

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
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.view.View;
import android.widget.FrameLayout;
import java.io.InputStream;
import android.widget.Toast;
import android.provider.MediaStore;
import android.provider.Settings;
import android.content.ClipData;
import java.io.ByteArrayOutputStream;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONObject;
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
    private File pendingVideoFile;
    private android.media.MediaRecorder recorder;
    private volatile boolean analysisRunning=false;
    private Thread analysisThread;
    private File analysisFile;
    private final java.util.List<double[]> analysisFrames=new java.util.ArrayList<>();
    private final java.util.List<Short> analysisPcm=new java.util.ArrayList<>();
    private File pendingAudioFile;
    private static final int VIDEO_REQ = 1007;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private boolean migrating = false;
    private String migratedData = null;
    private static final String APP_ORIGIN = "https://app.kinor.local";

    public class Bridge {
        // Real installed versionCode, so the update check can never drift from the manifest.
        @JavascriptInterface public int versionCode() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) { return 0; }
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
                    String name = "kinor-app" + (version == null || version.isEmpty() ? "" : "-" + version) + ".apk";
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
                    final Uri uri = Uri.parse("content://il.kinor.app.apkprovider/share/" + dst.getName());
                    final String label = "לירה של חנה" + (version == null || version.isEmpty() ? "" : " " + version);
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
                i.putExtra(Intent.EXTRA_TEXT, "לירה של חנה\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/violin/version.json");
                startActivity(Intent.createChooser(i, "שתף APK"));
            } catch (Exception ignored) {}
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
                final Uri uri = Uri.parse("content://il.kinor.app.apkprovider/" + f.getName());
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

        /** Schedule a background timer notification (AlarmManager). */
        @JavascriptInterface
        public boolean scheduleTimerNotification(String key, String body, long delayMs) {
            try {
                android.app.AlarmManager am = (android.app.AlarmManager)
                        getSystemService(Context.ALARM_SERVICE);
                if (am == null) return false;
                Intent i = new Intent(MainActivity.this, TimerReceiver.class);
                i.putExtra("title", "קשת");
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
        /** Daily repeating reminder at hour:minute (inexact, battery friendly). */
        @JavascriptInterface
        public boolean scheduleDailyReminder(String key, String title, String body, int hour, int minute) {
            try {
                android.app.AlarmManager am = (android.app.AlarmManager)
                        getSystemService(Context.ALARM_SERVICE);
                if (am == null) return false;
                Intent i = new Intent(MainActivity.this, TimerReceiver.class);
                i.putExtra("title", title); i.putExtra("body", body);
                PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this,
                        key == null ? 0 : key.hashCode(), i,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                java.util.Calendar c = java.util.Calendar.getInstance();
                c.set(java.util.Calendar.HOUR_OF_DAY, hour);
                c.set(java.util.Calendar.MINUTE, minute);
                c.set(java.util.Calendar.SECOND, 0);
                if (c.getTimeInMillis() <= System.currentTimeMillis())
                    c.add(java.util.Calendar.DAY_OF_YEAR, 1);
                am.setRepeating(android.app.AlarmManager.RTC_WAKEUP, c.getTimeInMillis(),
                        android.app.AlarmManager.INTERVAL_DAY, pi);
                return true;
            } catch (Exception e) { return false; }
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
                        pm.print("מינואטה", webView.createPrintDocumentAdapter("קשת"), null);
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

        @JavascriptInterface public void recordVideoNative(){ runOnUiThread(()->startNativeVideo()); }
        @JavascriptInterface public String listPerformances(){
            try{ File dir=new File(getFilesDir(),"performances"); if(!dir.exists())dir.mkdirs();
            File[] fs=dir.listFiles(); org.json.JSONArray a=new org.json.JSONArray();
            if(fs!=null){ java.util.Arrays.sort(fs,(x,y)->Long.compare(y.lastModified(),x.lastModified()));
              for(File f:fs){ org.json.JSONObject o=new org.json.JSONObject(); o.put("name",f.getName()); o.put("size",f.length()); o.put("time",f.lastModified()); o.put("type",f.getName().endsWith(".mp4")?"video":"audio"); a.put(o);} }
            return a.toString(); }catch(Exception e){ return "[]"; }
        }
        @JavascriptInterface public boolean sharePerformance(String name,String phone,String text){
            try{ File f=new File(new File(getFilesDir(),"performances"),name); if(!f.exists())return false;
            Uri uri=Uri.parse("content://il.kinor.app.apkprovider/"+f.getName());
            Intent i=new Intent(Intent.ACTION_SEND);
            i.setType(name.endsWith(".mp4")?"video/mp4":"audio/mp4");
            i.putExtra(Intent.EXTRA_STREAM,uri); i.putExtra(Intent.EXTRA_TEXT,text==null?"":text);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newUri(getContentResolver(),"performance",uri));
            String digits=phone==null?"":phone.replaceAll("[^0-9]","");
            if(digits.startsWith("0"))digits="972"+digits.substring(1);
            try{ i.setPackage("com.whatsapp"); if(!digits.isEmpty())i.putExtra("jid",digits+"@s.whatsapp.net");
              i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); return true;
            }catch(Exception e){ i.setPackage(null); i.removeExtra("jid");
              Intent c=Intent.createChooser(i,"שליחה"); c.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(c); return true; }
            }catch(Exception e){ return false; }
        }
        @JavascriptInterface public boolean playPerformance(String name){
            try{ File f=new File(new File(getFilesDir(),"performances"),name); if(!f.exists())return false;
            Uri uri=Uri.parse("content://il.kinor.app.apkprovider/"+f.getName());
            Intent i=new Intent(Intent.ACTION_VIEW); i.setDataAndType(uri,name.endsWith(".mp4")?"video/mp4":"audio/mp4");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); return true;
            }catch(Exception e){ return false; }
        }
        @JavascriptInterface public boolean deletePerformance(String name){
            try{ return new File(new File(getFilesDir(),"performances"),name).delete(); }catch(Exception e){ return false; }
        }
        @JavascriptInterface public String startAudioRecording(){
            try{ if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
              runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},1008)); return "permission"; }
            File dir=new File(getFilesDir(),"performances"); if(!dir.exists())dir.mkdirs();
            pendingAudioFile=new File(dir,"audio-"+System.currentTimeMillis()+".m4a");
            recorder=new android.media.MediaRecorder(); recorder.setAudioSource(android.media.MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC);
            recorder.setOutputFile(pendingAudioFile.getAbsolutePath()); recorder.prepare(); recorder.start(); return "ok";
            }catch(Exception e){ return "error"; }
        }
        @JavascriptInterface public String stopAudioRecording(){
            try{ if(recorder!=null){ recorder.stop(); recorder.release(); recorder=null; }
            return pendingAudioFile!=null?pendingAudioFile.getName():""; }catch(Exception e){ return ""; }
        }

        @JavascriptInterface public void fetchText(final String url, final String id){
            new Thread(()->{
                String body=""; boolean ok=false;
                try{
                    java.net.URL u=new java.net.URL(url); String h=u.getHost();
                    if(!("imslp.org".equals(h)||"www.mutopiaproject.org".equals(h)||"mutopiaproject.org".equals(h))) throw new Exception("host");
                    java.net.HttpURLConnection c=(java.net.HttpURLConnection)u.openConnection();
                    c.setConnectTimeout(15000); c.setReadTimeout(20000);
                    c.setRequestProperty("User-Agent","MinuetaApp/1.1 (family violin practice)");
                    java.io.InputStream in=c.getInputStream(); ByteArrayOutputStream out=new ByteArrayOutputStream();
                    byte[] buf=new byte[8192]; int n,total=0;
                    while((n=in.read(buf))>0){ total+=n; if(total>500000)break; out.write(buf,0,n); }
                    body=new String(out.toByteArray(),"UTF-8"); ok=c.getResponseCode()<400;
                }catch(Exception e){ body=String.valueOf(e); }
                final String b=body; final boolean o=ok;
                runOnUiThread(()->{ if(webView!=null) webView.evaluateJavascript(
                    "if(window.__fetchCb)window.__fetchCb("+JSONObject.quote(id)+","+(o?"true":"false")+","+JSONObject.quote(b)+");",null); });
            }).start();
        }
        @JavascriptInterface public String startAnalysisRecording(){
            try{
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
                    runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},1008)); return "permission"; }
                if(analysisRunning) return "ok";
                File dir=new File(getFilesDir(),"performances"); if(!dir.exists())dir.mkdirs();
                analysisFile=new File(dir,"analysis-"+System.currentTimeMillis()+".wav");
                synchronized(analysisFrames){ analysisFrames.clear(); }
                synchronized(analysisPcm){ analysisPcm.clear(); }
                analysisRunning=true;
                analysisThread=new Thread(()->{
                    final int sr=44100;
                    int minBuf=android.media.AudioRecord.getMinBufferSize(sr,
                        android.media.AudioFormat.CHANNEL_IN_MONO,android.media.AudioFormat.ENCODING_PCM_16BIT);
                    android.media.AudioRecord rec=new android.media.AudioRecord(
                        android.media.MediaRecorder.AudioSource.MIC,sr,
                        android.media.AudioFormat.CHANNEL_IN_MONO,android.media.AudioFormat.ENCODING_PCM_16BIT,
                        Math.max(minBuf,8192));
                    short[] buf=new short[2048]; long samples=0;
                    try{
                        rec.startRecording();
                        while(analysisRunning){
                            int n=rec.read(buf,0,buf.length); if(n<=0)continue;
                            synchronized(analysisPcm){ for(int i=0;i<n;i++)analysisPcm.add(buf[i]); }
                            double rms=0; for(int i=0;i<n;i++){double v=buf[i]/32768.0;rms+=v*v;}
                            rms=Math.sqrt(rms/n);
                            double freq=0;
                            if(rms>0.012){
                                int minLag=sr/1200,maxLag=Math.min(n-1,sr/140);
                                double best=-1; int bestLag=-1;
                                for(int lag=minLag;lag<=maxLag;lag++){
                                    double corr=0,norm=0;
                                    for(int i=0;i+lag<n;i++){double a=buf[i]/32768.0,b=buf[i+lag]/32768.0;corr+=a*b;norm+=a*a;}
                                    double score=norm>0?corr/norm:0;
                                    if(score>best){best=score;bestLag=lag;}
                                }
                                if(best>0.55&&bestLag>0)freq=(double)sr/bestLag;
                            }
                            double t=(double)samples/sr; samples+=n;
                            synchronized(analysisFrames){ analysisFrames.add(new double[]{t,freq,rms}); }
                        }
                    }catch(Exception ignored){}
                    try{rec.stop();}catch(Exception ignored){} rec.release();
                });
                analysisThread.start(); return "ok";
            }catch(Exception e){ analysisRunning=false; return "error"; }
        }
        @JavascriptInterface public String stopAnalysisRecording(){
            try{
                analysisRunning=false;
                if(analysisThread!=null)analysisThread.join(3000);
                // write WAV
                synchronized(analysisPcm){
                    int dataLen=analysisPcm.size()*2;
                    FileOutputStream fos=new FileOutputStream(analysisFile);
                    java.io.DataOutputStream d=new java.io.DataOutputStream(fos);
                    d.writeBytes("RIFF"); d.writeInt(Integer.reverseBytes(36+dataLen));
                    d.writeBytes("WAVEfmt "); d.writeInt(Integer.reverseBytes(16));
                    d.writeShort(Short.reverseBytes((short)1)); d.writeShort(Short.reverseBytes((short)1));
                    d.writeInt(Integer.reverseBytes(44100)); d.writeInt(Integer.reverseBytes(88200));
                    d.writeShort(Short.reverseBytes((short)2)); d.writeShort(Short.reverseBytes((short)16));
                    d.writeBytes("data"); d.writeInt(Integer.reverseBytes(dataLen));
                    for(short v:analysisPcm)d.writeShort(Short.reverseBytes(v));
                    d.close();
                }
                org.json.JSONObject o=new org.json.JSONObject();
                o.put("file",analysisFile.getName());
                org.json.JSONArray a=new org.json.JSONArray();
                double dur=0;
                synchronized(analysisFrames){
                    for(double[] f:analysisFrames){ org.json.JSONArray fr=new org.json.JSONArray();
                        fr.put(Math.round(f[0]*100)/100.0); fr.put(Math.round(f[1]*10)/10.0);
                        fr.put(Math.round(f[2]*1000)/1000.0); a.put(fr); dur=f[0]; }
                }
                o.put("frames",a); o.put("durationSec",Math.round((dur+0.05)*10)/10.0);
                return o.toString();
            }catch(Exception e){ return ""; }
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
        webView.setBackgroundColor(0xFFFFFAF3);
        setContentView(webView);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri uri = request.getUrl();
                    if (uri != null && "app.kinor.local".equals(uri.getHost())) {
                        String path = uri.getPath();
                        if (path == null || "/".equals(path)) path = "/index.html";
                        String asset = path.startsWith("/") ? path.substring(1) : path;
                        String mime = asset.endsWith(".html") ? "text/html"
                                : asset.endsWith(".js") ? "application/javascript"
                                : asset.endsWith(".css") ? "text/css" : "application/octet-stream";
                        InputStream in = getAssets().open(asset);
                        java.util.Map<String, String> headers = new java.util.HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, in);
                    }
                } catch (Exception ignored) {}
                return null;
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                if (migrating && url != null && url.startsWith("file:")) {
                    migrating = false;
                    view.evaluateJavascript(
                        "localStorage.getItem('hiyuch')", value -> {
                            migratedData = value;
                            view.loadUrl(APP_ORIGIN + "/index.html");
                        });
                    return;
                }
                if (migratedData != null && url != null && url.startsWith(APP_ORIGIN)) {
                    String data = migratedData; migratedData = null;
                    getSharedPreferences("smile", MODE_PRIVATE).edit()
                            .putBoolean("origin_migrated", true).apply();
                    if (data != null && !"null".equals(data)) {
                        view.evaluateJavascript(
                            "if(!localStorage.getItem('hiyuch')){localStorage.setItem('hiyuch',"
                            + data + ");location.reload();}", null);
                    }
                }
                deliverSharedText();
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))
                        && !url.contains("app.kinor.local")
                        && !url.contains("youtube-nocookie.com")
                        && !url.contains("youtube.com")
                        && !url.contains("googlevideo.com")
                        && !url.contains("ytimg.com")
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
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view; customViewCallback = callback;
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.addView(customView, new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT));
                webView.setVisibility(View.GONE);
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            }
            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.removeView(customView);
                customView = null;
                webView.setVisibility(View.VISIBLE);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                if (customViewCallback != null) customViewCallback.onCustomViewHidden();
                customViewCallback = null;
            }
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
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(APP_ORIGIN + "/index.html");
        }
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
            Uri uri = Uri.parse("content://il.kinor.app.apkprovider/" + pendingPhotoFile.getName());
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

    private void startNativeVideo(){
        try{ File dir=new File(getFilesDir(),"performances"); if(!dir.exists())dir.mkdirs();
        pendingVideoFile=new File(dir,"video-"+System.currentTimeMillis()+".mp4");
        Uri uri=Uri.parse("content://il.kinor.app.apkprovider/"+pendingVideoFile.getName());
        Intent i=new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        i.putExtra(MediaStore.EXTRA_OUTPUT,uri); i.putExtra(MediaStore.EXTRA_VIDEO_QUALITY,1);
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newUri(getContentResolver(),"video",uri));
        if(i.resolveActivity(getPackageManager())==null){ jsCall("onNativeVideoError","unsupported"); return; }
        startActivityForResult(i,VIDEO_REQ);
        }catch(Exception e){ jsCall("onNativeVideoError","unsupported"); }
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

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == VIDEO_REQ) {
            if (resultCode == RESULT_OK && pendingVideoFile != null && pendingVideoFile.exists() && pendingVideoFile.length()>0)
                jsCall("onNativeVideo", pendingVideoFile.getName());
            else jsCall("onNativeVideoError","cancelled");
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
        if (customView != null && webView != null) {
            // Exit fullscreen video first.
            FrameLayout decor = (FrameLayout) getWindow().getDecorView();
            decor.removeView(customView);
            customView = null;
            webView.setVisibility(View.VISIBLE);
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            if (customViewCallback != null) customViewCallback.onCustomViewHidden();
            customViewCallback = null;
            return;
        }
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
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }
    @Override
    protected void onResume() {
        if (webView != null) webView.onResume();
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
