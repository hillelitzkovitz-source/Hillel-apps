package il.boilernode.app;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class Store {
    static SharedPreferences p(Context c){ return c.getSharedPreferences("boiler", Context.MODE_PRIVATE); }
    static String get(Context c,String k,String d){ return p(c).getString(k,d); }
    static boolean getB(Context c,String k,boolean d){ return p(c).getBoolean(k,d); }
    static int getI(Context c,String k,int d){ return p(c).getInt(k,d); }
    static long getL(Context c,String k,long d){ return p(c).getLong(k,d); }
    static void put(Context c,String k,String v){ p(c).edit().putString(k,v).apply(); }

    static String trigger(Context c,String action){
        if("on".equals(action)) return get(c,"trigOn","BOILER_ON");
        if("off".equals(action)) return get(c,"trigOff","BOILER_OFF");
        if("ping".equals(action)) return get(c,"trigPing","BOILER_PING");
        if("ack".equals(action)) return get(c,"trigAck","BOILER_OK");
        return action;
    }
    static String actionHe(String a){
        if("on".equals(a)) return "הדלקה";
        if("off".equals(a)) return "כיבוי";
        if("ping".equals(a)) return "בדיקת זמינות";
        if("ack".equals(a)) return "אישור";
        return a;
    }
    static String digits(String s){ return s==null?"":s.replaceAll("[^0-9]",""); }
    static boolean sameNumber(String a,String b){
        String x=digits(a), y=digits(b);
        if(x.isEmpty()||y.isEmpty()) return false;
        int n=Math.min(9,Math.min(x.length(),y.length()));
        return x.substring(x.length()-n).equals(y.substring(y.length()-n));
    }
    static synchronized long addHistory(Context c,String action,String source,String status,String detail){
        long id=System.currentTimeMillis()*10+(long)(Math.random()*10);
        try{
            JSONArray arr=new JSONArray(get(c,"history","[]"));
            JSONObject o=new JSONObject();
            o.put("id",id); o.put("t",System.currentTimeMillis());
            o.put("action",action); o.put("source",source);
            o.put("status",status); o.put("detail",detail==null?"":detail);
            JSONArray out=new JSONArray(); out.put(o);
            for(int i=0;i<arr.length()&&i<199;i++) out.put(arr.get(i));
            put(c,"history",out.toString());
        }catch(Exception ignored){}
        return id;
    }
    static synchronized void updateHistory(Context c,long id,String status){
        try{
            JSONArray arr=new JSONArray(get(c,"history","[]"));
            for(int i=0;i<arr.length();i++){
                JSONObject o=arr.getJSONObject(i);
                if(o.optLong("id")==id){ o.put("status",status); break; }
            }
            put(c,"history",arr.toString());
        }catch(Exception ignored){}
    }
    static void notify(Context c,int id,String title,String text){
        try{
            NotificationManager nm=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
            if(nm==null||!nm.areNotificationsEnabled()) return;
            nm.createNotificationChannel(new NotificationChannel("boiler_events","אירועי דוד",NotificationManager.IMPORTANCE_DEFAULT));
            Intent open=new Intent(c,MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap=PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification n=new Notification.Builder(c,"boiler_events")
                .setSmallIcon(c.getApplicationInfo().icon)
                .setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(tap).setAutoCancel(true).build();
            nm.notify(id,n);
        }catch(Exception ignored){}
    }
    static void quickNotification(Context c){
        try{
            NotificationManager nm=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
            if(nm==null) return;
            nm.createNotificationChannel(new NotificationChannel("boiler_quick","פעולות מהירות לדוד",NotificationManager.IMPORTANCE_LOW));
            Intent open=new Intent(c,MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap=PendingIntent.getActivity(c,5550,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b=new Notification.Builder(c,"boiler_quick")
                .setSmallIcon(c.getApplicationInfo().icon)
                .setContentTitle("BoilerNode · דוד")
                .setContentText("הדלקה, כיבוי ובדיקה — בלי לפתוח את האפליקציה")
                .setContentIntent(tap).setOngoing(true).setShowWhen(false);
            String[][] acts={{"on","הדלק"},{"off","כבה"},{"ping","בדוק"}};
            for(int i=0;i<acts.length;i++){
                Intent a=new Intent(c,ActionReceiver.class);
                a.setAction("il.boilernode.QUICK"); a.putExtra("action",acts[i][0]); a.putExtra("source","התראה מהירה");
                PendingIntent pi=PendingIntent.getBroadcast(c,5560+i,a,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                b.addAction(new Notification.Action.Builder(null,acts[i][1],pi).build());
            }
            nm.notify(5550,b.build());
        }catch(Exception ignored){}
    }
}
