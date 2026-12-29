package il.boilernode.app;
import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN="https://app.boilernode.local";
    private PowerManager.WakeLock wakeLock;

    private void js(String code){ runOnUiThread(()->{ if(web!=null) web.evaluateJavascript(code,null); }); }
    private String q(String s){ return JSONObject.quote(s==null?"":s); }
    private boolean perm(String p){ return checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED; }

    public class Bridge {
        @JavascriptInterface public String getState(){
            try{
                JSONObject o=new JSONObject();
                o.put("sendSms",perm(Manifest.permission.SEND_SMS));
                o.put("sendAsked",Store.getB(MainActivity.this,"sendAsked",false));
                o.put("sendRationale",shouldShowRequestPermissionRationale(Manifest.permission.SEND_SMS));
                try{
                    android.telephony.TelephonyManager tm=(android.telephony.TelephonyManager)getSystemService(TELEPHONY_SERVICE);
                    o.put("simState",tm==null?-1:tm.getSimState());
                    o.put("operator",tm==null?"":tm.getNetworkOperatorName());
                    o.put("defaultSub",android.telephony.SubscriptionManager.getDefaultSmsSubscriptionId());
                }catch(Exception ignored){}
                o.put("notify",Build.VERSION.SDK_INT<33||perm(Manifest.permission.POST_NOTIFICATIONS));
                o.put("exactAlarm",Scheduler.canExact(MainActivity.this));
                PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
                o.put("batteryFree",pm!=null&&pm.isIgnoringBatteryOptimizations(getPackageName()));
                PackageInfo pi=getPackageManager().getPackageInfo(getPackageName(),0);
                o.put("versionCode",Build.VERSION.SDK_INT>=28?pi.getLongVersionCode():pi.versionCode);
                o.put("versionName",pi.versionName);
                o.put("wakeOn",wakeLock!=null&&wakeLock.isHeld());
                o.put("wakeStart",Store.getL(MainActivity.this,"wakeStart",0));
                o.put("timerEnd",Store.getL(MainActivity.this,"timerEnd",0));
                o.put("timerLabel",Store.get(MainActivity.this,"timerLabel",""));
                o.put("timerStart",Store.getL(MainActivity.this,"timerStart",0));
                o.put("onStart",Store.getL(MainActivity.this,"onStart",0));
                o.put("vacation",Store.getB(MainActivity.this,"vacation",false));
                o.put("canInstall",Build.VERSION.SDK_INT<26||getPackageManager().canRequestPackageInstalls());
                return o.toString();
            }catch(Exception e){ return "{}"; }
        }
        @JavascriptInterface public void requestPerm(String name){
            runOnUiThread(()->{
                String p=null; int code=0;
                if("send".equals(name)){ p=Manifest.permission.SEND_SMS; code=31; }
                else if("notify".equals(name)){ p=Manifest.permission.POST_NOTIFICATIONS; code=33; }
                if(p!=null&&!perm(p)){
                    if("send".equals(name)) Store.p(MainActivity.this).edit().putBoolean("sendAsked",true).apply();
                    requestPermissions(new String[]{p},code);
                }
                else js("window.__perm&&__perm("+q(name)+",true)");
            });
        }
        @JavascriptInterface public void setConfig(String json){
            try{
                JSONObject o=new JSONObject(json);
                android.content.SharedPreferences.Editor e=Store.p(MainActivity.this).edit();
                String[] keys={"number","trigOn","trigOff","trigPing","trigAck","mode","timerLabel"};
                for(String k:keys) if(o.has(k)) e.putString(k,o.optString(k));
                if(o.has("autoReply")) e.putBoolean("autoReply",o.optBoolean("autoReply"));
                if(o.has("quickNotify")) e.putBoolean("quickNotify",o.optBoolean("quickNotify"));
                if(o.has("maxOnMin")) e.putInt("maxOnMin",o.optInt("maxOnMin",120));
                if(o.has("vacation")) e.putBoolean("vacation",o.optBoolean("vacation"));
                if(o.has("vacationUntil")) e.putLong("vacationUntil",o.optLong("vacationUntil",0));
                if(o.has("shabbatGuard")) e.putBoolean("shabbatGuard",o.optBoolean("shabbatGuard",true));
                e.apply();
                Scheduler.rescheduleAll(MainActivity.this);
            }catch(Exception ignored){}
        }
        @JavascriptInterface public String setSchedules(String json){
            Store.put(MainActivity.this,"schedules",json);
            Scheduler.rescheduleAll(MainActivity.this);
            return Scheduler.canExact(MainActivity.this)?"exact":"inexact";
        }
        @JavascriptInterface public String sendAction(String action,String source){
            return SmsEngine.send(MainActivity.this,action,source);
        }
        @JavascriptInterface public String startTimer(int minutes){
            long end=System.currentTimeMillis()+minutes*60000L;
            Store.p(MainActivity.this).edit().putLong("timerEnd",end)
                .putLong("timerStart",System.currentTimeMillis())
                .putString("timerLabel","טיימר "+minutes+" דק׳").apply();
            Scheduler.armTimer(MainActivity.this);
            return SmsEngine.send(MainActivity.this,"on","טיימר "+minutes+" דק׳");
        }
        @JavascriptInterface public String cancelTimer(boolean sendOff){
            Store.p(MainActivity.this).edit().putLong("timerEnd",0).putLong("onStart",0).apply();
            Scheduler.cancelTimer(MainActivity.this);
            if(sendOff) return SmsEngine.send(MainActivity.this,"off","ביטול טיימר");
            Store.addHistory(MainActivity.this,"off","טיימר","הטיימר בוטל","בלי שליחת כיבוי");
            return "ok:0";
        }
        // Extend running timer; never beyond safety cap from first ON.
        @JavascriptInterface public String extendTimer(int minutes){
            long now=System.currentTimeMillis();
            long end=Store.getL(MainActivity.this,"timerEnd",0);
            long onStart=Store.getL(MainActivity.this,"onStart",0);
            int maxOn=Store.getI(MainActivity.this,"maxOnMin",120);
            if(end<=now) end=now;
            if(onStart==0) onStart=now;
            long cap=maxOn>0?onStart+maxOn*60000L:Long.MAX_VALUE;
            long next=Math.min(end+minutes*60000L,cap);
            if(next<=Store.getL(MainActivity.this,"timerEnd",0)) return "err:cap";
            Store.p(MainActivity.this).edit().putLong("timerEnd",next)
                .putLong("onStart",onStart)
                .putString("timerLabel","הוארך ב־"+minutes+" דק׳").apply();
            Scheduler.armTimer(MainActivity.this);
            Store.addHistory(MainActivity.this,"on","הארכה","הטיימר הוארך ב־"+minutes+" דק׳","");
            return "ok:"+next;
        }
        @JavascriptInterface public String getHistory(){ return Store.get(MainActivity.this,"history","[]"); }
        @JavascriptInterface public void clearHistory(){ Store.put(MainActivity.this,"history","[]"); }
        @JavascriptInterface public boolean wakeLock(boolean on){
            try{
                if(on){
                    if(wakeLock==null){
                        PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
                        wakeLock=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"boilernode:router");
                        wakeLock.setReferenceCounted(false);
                    }
                    wakeLock.acquire(24L*60*60*1000);
                    Store.p(MainActivity.this).edit().putLong("wakeStart",System.currentTimeMillis()).apply();
                } else {
                    if(wakeLock!=null&&wakeLock.isHeld()) wakeLock.release();
                    Store.p(MainActivity.this).edit().putLong("wakeStart",0).apply();
                }
                return wakeLock!=null&&wakeLock.isHeld();
            }catch(Exception e){ return false; }
        }
        @JavascriptInterface public void dim(boolean on){
            runOnUiThread(()->{
                WindowManager.LayoutParams lp=getWindow().getAttributes();
                lp.screenBrightness=on?0.01f:WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                getWindow().setAttributes(lp);
                if(on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
        @JavascriptInterface public void openSettings(String kind){
            runOnUiThread(()->{
                try{
                    Intent i=null;
                    if("hotspot".equals(kind)){
                        i=new Intent("android.settings.TETHER_SETTINGS");
                        if(getPackageManager().resolveActivity(i,0)==null)
                            i=new Intent(Settings.ACTION_WIRELESS_SETTINGS);
                    } else if("routines".equals(kind)){
                        i=getPackageManager().getLaunchIntentForPackage("com.samsung.android.app.routines");
                        if(i==null){
                            i=new Intent();
                            i.setComponent(new ComponentName("com.samsung.android.app.routines",
                                "com.samsung.android.app.routines.ui.RoutinesMainActivity"));
                            if(getPackageManager().resolveActivity(i,0)==null)
                                i=new Intent(Settings.ACTION_SETTINGS);
                        }
                    } else if("battery".equals(kind)){
                        i=new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:"+getPackageName()));
                    } else if("exact".equals(kind)){
                        if(Build.VERSION.SDK_INT>=31)
                            i=new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                Uri.parse("package:"+getPackageName()));
                    } else if("install".equals(kind)){
                        i=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:"+getPackageName()));
                    } else if("app".equals(kind)){
                        i=new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:"+getPackageName()));
                    } else {
                        i=new Intent(Settings.ACTION_SETTINGS);
                    }
                    if(i!=null) startActivity(i);
                }catch(Exception e){
                    try{ startActivity(new Intent(Settings.ACTION_SETTINGS)); }catch(Exception ignored){}
                }
            });
        }
        @JavascriptInterface public void quickNotification(){
            Store.p(MainActivity.this).edit().putBoolean("quickNotify",true).apply();
            Store.quickNotification(MainActivity.this);
        }
        @JavascriptInterface public boolean requestPinWidget(){
            try{
                if(Build.VERSION.SDK_INT<26) return false;
                android.appwidget.AppWidgetManager mgr=
                    (android.appwidget.AppWidgetManager)getSystemService(APPWIDGET_SERVICE);
                if(mgr==null||!mgr.isRequestPinAppWidgetSupported()) return false;
                return mgr.requestPinAppWidget(
                    new ComponentName(MainActivity.this,WidgetProvider.class),null,null);
            }catch(Exception e){ return false; }
        }
        @JavascriptInterface public void dial(String number){
            try{ startActivity(new Intent(Intent.ACTION_DIAL,Uri.parse("tel:"+number))); }
            catch(Exception ignored){}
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
                    String name = "boilernode-app" + (version == null || version.isEmpty() ? "" : "-" + version) + ".apk";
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
                    final Uri uri = Uri.parse("content://il.boilernode.app.apkprovider/share/" + dst.getName());
                    final String label = "מקלחת חמה" + (version == null || version.isEmpty() ? "" : " " + version);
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
                i.putExtra(Intent.EXTRA_TEXT, "מקלחת חמה\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/boilernode/version.json");
                startActivity(Intent.createChooser(i, "שתף APK"));
            } catch (Exception ignored) {}
        }

        @JavascriptInterface public void shareText(String text){
            try{
                Intent i=new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT,text);
                startActivity(Intent.createChooser(i,"שיתוף"));
            }catch(Exception ignored){}
        }
        @JavascriptInterface public void copyText(String text){
            ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
            if(cm!=null) cm.setPrimaryClip(ClipData.newPlainText("מקלחת חמה",text));
        }
        // ---- in-app update install ----
        private File apkFile(String name){
            File dir=new File(getCacheDir(),"updates"); dir.mkdirs();
            String safe=(name==null?"update.apk":name).replaceAll("[^A-Za-z0-9._-]","_");
            return new File(dir,safe);
        }
        @JavascriptInterface public String beginApk(String name){
            try{ File f=apkFile(name); if(f.exists()) f.delete(); f.createNewFile(); return "ok"; }
            catch(Exception e){ return "err:"+e.getMessage(); }
        }
        @JavascriptInterface public String appendApkChunk(String name,String b64){
            try(FileOutputStream o=new FileOutputStream(apkFile(name),true)){
                o.write(Base64.decode(b64,Base64.DEFAULT)); return "ok";
            }catch(Exception e){ return "err:"+e.getMessage(); }
        }
        @JavascriptInterface public String installSavedApk(String name){
            try{
                Uri uri=Uri.parse("content://il.boilernode.app.apkprovider/"+apkFile(name).getName());
                Intent i=new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri,"application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i); return "ok";
            }catch(Exception e){ return "err:"+e.getMessage(); }
        }
        @JavascriptInterface public boolean canInstall(){
            return Build.VERSION.SDK_INT<26||getPackageManager().canRequestPackageInstalls();
        }
        @JavascriptInterface public void openInstallSettings(){ openSettings("install"); }
    }

    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] res){
        super.onRequestPermissionsResult(code,perms,res);
        boolean ok=res.length>0&&res[0]==PackageManager.PERMISSION_GRANTED;
        String name=code==31?"send":code==33?"notify":"";
        if(!name.isEmpty()) js("window.__perm&&__perm("+q(name)+","+ok+")");
    }

    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        Scheduler.rescheduleAll(this);
        web=new WebView(this);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.addJavascriptInterface(new Bridge(),"AndroidBridge");
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(!"app.boilernode.local".equals(uri.getHost())) return null;
                String path=uri.getPath(); if(path==null||path.equals("/")) path="/index.html";
                String asset=path.substring(1);
                try{
                    InputStream in=getAssets().open(asset);
                    String mime=asset.endsWith(".html")?"text/html"
                        :asset.endsWith(".js")?"text/javascript"
                        :asset.endsWith(".css")?"text/css":"application/octet-stream";
                    return new WebResourceResponse(mime,"UTF-8",in);
                }catch(Exception e){
                    return new WebResourceResponse("text/plain","UTF-8",
                        new ByteArrayInputStream("not found".getBytes()));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith(ORIGIN)) return false;
                try{ startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url))); }catch(Exception ignored){}
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN+"/index.html");
    }
    @Override protected void onResume(){
        super.onResume();
        if(web!=null) web.evaluateJavascript("window.__onAppResume&&window.__onAppResume()",null);
    }
    @Override public void onBackPressed(){
        if(web!=null){
            web.evaluateJavascript("(window.__handleBack?window.__handleBack():false)",value->{
                if(!"true".equals(value)) finish();
            });
        } else finish();
    }
}
