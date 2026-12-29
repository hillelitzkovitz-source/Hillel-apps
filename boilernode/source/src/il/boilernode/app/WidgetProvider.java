package il.boilernode.app;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class WidgetProvider extends AppWidgetProvider {
    static void updateAll(Context c){
        try{
            AppWidgetManager mgr=AppWidgetManager.getInstance(c);
            int[] ids=mgr.getAppWidgetIds(new android.content.ComponentName(c,WidgetProvider.class));
            if(ids.length>0) new WidgetProvider().onUpdate(c,mgr,ids);
        }catch(Exception ignored){}
    }
    static String statusText(Context c){
        long end=Store.getL(c,"timerEnd",0), now=System.currentTimeMillis();
        if(end>now){
            long mins=Math.max(1,(end-now+59999)/60000);
            return "נשלחה הדלקה · כיבוי אוטומטי בעוד "+mins+" דק׳";
        }
        if(Store.getB(c,"vacation",false)) return "מצב חופשה — התזמונים מושהים";
        try{
            org.json.JSONArray arr=new org.json.JSONArray(Store.get(c,"schedules","[]"));
            long best=0; String label="";
            for(int i=0;i<arr.length();i++){
                org.json.JSONObject sch=arr.getJSONObject(i);
                long at=Scheduler.nextOccurrence(c,sch,now);
                if(at>0&&(best==0||at<best)){best=at;label=sch.optString("label","תזמון");}
            }
            if(best>0){
                java.text.SimpleDateFormat f=new java.text.SimpleDateFormat("EEE HH:mm",new java.util.Locale("he","IL"));
                return "הבא: "+label+" · "+f.format(new java.util.Date(best));
            }
        }catch(Exception ignored){}
        return "אין תזמון קרוב";
    }
    @Override public void onUpdate(Context c,AppWidgetManager mgr,int[] ids){
        for(int id:ids){
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget_boiler);
            String[] actions={"on","off","ping"};
            int[] btns={R.id.w_on,R.id.w_off,R.id.w_ping};
            for(int k=0;k<3;k++){
                Intent i=new Intent(c,ActionReceiver.class);
                i.setAction("il.boilernode.WIDGET."+actions[k]);
                i.putExtra("action",actions[k]); i.putExtra("source","ווידג׳ט");
                PendingIntent pi=PendingIntent.getBroadcast(c,8800+k,i,
                    PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                v.setOnClickPendingIntent(btns[k],pi);
            }
            Intent open=new Intent(c,MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            v.setOnClickPendingIntent(R.id.w_title,PendingIntent.getActivity(c,8810,open,
                PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            try{ v.setTextViewText(R.id.w_status,statusText(c)); }catch(Exception ignored){}
            mgr.updateAppWidget(id,v);
        }
    }
}
