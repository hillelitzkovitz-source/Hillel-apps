package il.boilernode.app;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class WidgetProvider extends AppWidgetProvider {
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
            mgr.updateAppWidget(id,v);
        }
    }
}
