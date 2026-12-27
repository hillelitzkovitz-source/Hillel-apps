package il.boilernode.app;
import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.telephony.SmsManager;

// Real SMS sending from inside the app (SEND_SMS, only after the user's
// explicit in-app consent). The Samsung routine on the A06 is what actually
// toggles the hotspot; this only delivers the trigger word by SMS.
public class SmsEngine {
    static boolean hasSendPerm(Context c){
        return c.checkSelfPermission(Manifest.permission.SEND_SMS)==PackageManager.PERMISSION_GRANTED;
    }
    // Returns "ok:<historyId>" or "err:<reason>".
    static String send(Context c,String action,String source){ return sendTo(c,action,source,null); }
    static String sendTo(Context c,String action,String source,String destOverride){
        String number=destOverride!=null?destOverride:Store.get(c,"number","");
        String text=Store.trigger(c,action);
        if(number==null||Store.digits(number).length()<7){
            Store.addHistory(c,action,source,"לא נשלח","לא הוגדר מספר");
            Store.notify(c,6001,"BoilerNode — לא נשלח","לא הוגדר מספר טלפון. פתח את האפליקציה והגדר מספר.");
            return "err:no-number";
        }
        if(!hasSendPerm(c)){
            Store.addHistory(c,action,source,"לא נשלח","חסרה הרשאת SMS");
            Store.notify(c,6002,"BoilerNode — לא נשלח","חסרה הרשאת שליחת SMS. פתח את האפליקציה ואשר אותה.");
            return "err:no-permission";
        }
        long id=Store.addHistory(c,action,source,"שולח…",text);
        try{
            Intent sent=new Intent(c,SmsStatusReceiver.class);
            sent.setAction("il.boilernode.SMS_SENT"); sent.putExtra("id",id);
            sent.putExtra("action",action); sent.putExtra("source",source);
            int code=(int)(id%100000)+200000;
            PendingIntent sentPi=PendingIntent.getBroadcast(c,code,sent,
                PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Intent del=new Intent(c,SmsStatusReceiver.class);
            del.setAction("il.boilernode.SMS_DELIVERED"); del.putExtra("id",id);
            del.putExtra("action",action); del.putExtra("source",source);
            PendingIntent delPi=PendingIntent.getBroadcast(c,code+100000,del,
                PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            SmsManager sm;
            if(android.os.Build.VERSION.SDK_INT>=31)
                sm=c.getSystemService(SmsManager.class);
            else
                sm=SmsManager.getDefault();
            sm.sendTextMessage(number,null,text,sentPi,delPi);
            // Safety cap: any ON arms an automatic OFF (unless a shorter timer runs).
            if("on".equals(action)){
                int maxOn=Store.getI(c,"maxOnMin",120);
                if(maxOn>0){
                    long cap=System.currentTimeMillis()+maxOn*60000L;
                    long cur=Store.getL(c,"timerEnd",0);
                    if(cur==0||cur>cap){
                        Store.p(c).edit().putLong("timerEnd",cap)
                            .putString("timerLabel","כיבוי בטיחות אוטומטי").apply();
                        Scheduler.armTimer(c);
                    }
                }
            }
            if("off".equals(action)){
                Store.p(c).edit().putLong("timerEnd",0).apply();
                Scheduler.cancelTimer(c);
            }
            return "ok:"+id;
        }catch(Exception e){
            Store.updateHistory(c,id,"נכשל: "+e.getMessage());
            return "err:"+e.getMessage();
        }
    }
    static String resultHe(int code,boolean delivered){
        if(delivered) return code==Activity.RESULT_OK?"נמסר למכשיר ✓":"נשלח (אין אישור מסירה)";
        switch(code){
            case Activity.RESULT_OK: return "נשלח ✓";
            case SmsManager.RESULT_ERROR_NO_SERVICE: return "נכשל: אין קליטה";
            case SmsManager.RESULT_ERROR_RADIO_OFF: return "נכשל: מצב טיסה / רדיו כבוי";
            case SmsManager.RESULT_ERROR_NULL_PDU: return "נכשל: שגיאת רשת";
            case SmsManager.RESULT_ERROR_GENERIC_FAILURE: return "נכשל: שגיאה כללית (בדוק יתרה/חבילה)";
            case SmsManager.RESULT_ERROR_LIMIT_EXCEEDED: return "נכשל: חרג ממגבלת SMS";
            default: return "נכשל (קוד "+code+")";
        }
    }
}
