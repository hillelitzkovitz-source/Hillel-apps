package il.boilernode.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

// One file, several small receivers (declared individually in the manifest).
class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        String kind=i.getStringExtra("kind");
        if("timer".equals(kind)){
            String label=Store.get(c,"timerLabel","טיימר");
            Store.p(c).edit().putLong("timerEnd",0).putLong("onStart",0).apply();
            String r=SmsEngine.send(c,"off",label);
            Store.notify(c,6100,"מקלחת חמה · "+label,
                r.startsWith("ok")?"נשלחה פקודת כיבוי אוטומטית.":"כיבוי אוטומטי לא נשלח — בדוק הרשאת SMS ומספר.");
        } else {
            long vacUntil=Store.getL(c,"vacationUntil",0);
            if(Store.getB(c,"vacation",false)&&vacUntil<=System.currentTimeMillis()){
                Scheduler.rescheduleAll(c); return;
            }
            String id=i.getStringExtra("schedId");
            try{
                JSONArray arr=new JSONArray(Store.get(c,"schedules","[]"));
                for(int k=0;k<arr.length();k++){
                    JSONObject s=arr.getJSONObject(k);
                    if(s.optString("id").equals(id)&&s.optBoolean("enabled",true)){
                        String action=s.optString("action","on");
                        String label=s.optString("label","תזמון");
                        String r=SmsEngine.send(c,action,"תזמון · "+label);
                        // Per-schedule duration: auto-off sooner than the cap.
                        int dur=s.optInt("durationMin",0);
                        if(r.startsWith("ok")&&"on".equals(action)&&dur>0){
                            int maxOn=Store.getI(c,"maxOnMin",120);
                            int eff=maxOn>0?Math.min(dur,maxOn):dur;
                            Store.p(c).edit()
                                .putLong("timerEnd",System.currentTimeMillis()+eff*60000L)
                                .putLong("timerStart",System.currentTimeMillis())
                                .putString("timerLabel","תזמון · "+label+" · "+eff+" דק׳").apply();
                            Scheduler.armTimer(c);
                        }
                        Store.notify(c,6101,"מקלחת חמה · "+label,
                            r.startsWith("ok")?("נשלחה פקודת "+Store.actionHe(action)+" אוטומטית.")
                                              :"הפקודה לא נשלחה — בדוק הרשאת SMS ומספר.");
                        break;
                    }
                }
            }catch(Exception ignored){}
        }
        Scheduler.rescheduleAll(c);
    }
}

class ActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        String action=i.getStringExtra("action");
        String source=i.getStringExtra("source");
        if(action==null) return;
        String r=SmsEngine.send(c,action,source==null?"פעולה מהירה":source);
        if(r.startsWith("ok")){
            Store.notify(c,6200,"מקלחת חמה","נשלחה פקודת "+Store.actionHe(action)+".");
        } else {
            Intent open=new Intent(c,MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            c.startActivity(open);
        }
    }
}

class SmsStatusReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        long id=i.getLongExtra("id",0);
        boolean delivered="il.boilernode.SMS_DELIVERED".equals(i.getAction());
        String status=SmsEngine.resultHe(getResultCode(),delivered);
        if(id!=0) Store.updateHistory(c,id,status);
        if(!delivered&&getResultCode()!=android.app.Activity.RESULT_OK){
            Store.notify(c,6300,"מקלחת חמה — שליחה נכשלה",status);
        }
    }
}

class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        Scheduler.rescheduleAll(c);
        UpdateCheckJobService.scheduleOnceAfterBoot(c);
        if(Store.getB(c,"quickNotify",false)) Store.quickNotification(c);
    }
}
