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
        String number=normalize(destOverride!=null?destOverride:Store.get(c,"number",""));
        String text=Store.trigger(c,action);
        if(number==null||Store.digits(number).length()<7){
            Store.addHistory(c,action,source,"לא נשלח","לא הוגדר מספר");
            Store.notify(c,6001,"מקלחת חמה — לא נשלח","לא הוגדר מספר טלפון. פתח את האפליקציה והגדר מספר.");
            return "err:no-number";
        }
        if(!hasSendPerm(c)){
            Store.addHistory(c,action,source,"לא נשלח","חסרה הרשאת SMS");
            Store.notify(c,6002,"מקלחת חמה — לא נשלח","חסרה הרשאת שליחת SMS. פתח את האפליקציה ואשר אותה.");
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
            int subId=android.telephony.SubscriptionManager.getDefaultSmsSubscriptionId();
            if(android.os.Build.VERSION.SDK_INT>=31){
                sm=c.getSystemService(SmsManager.class);
                if(sm!=null&&subId!=android.telephony.SubscriptionManager.INVALID_SUBSCRIPTION_ID)
                    sm=sm.createForSubscriptionId(subId);
            } else if(subId!=android.telephony.SubscriptionManager.INVALID_SUBSCRIPTION_ID){
                sm=SmsManager.getSmsManagerForSubscriptionId(subId);
            } else {
                sm=SmsManager.getDefault();
            }
            if(sm==null) throw new IllegalStateException("אין שירות SMS במכשיר (אין SIM פעיל?)");
            sm.sendTextMessage(number,null,text,sentPi,delPi);
            // Safety cap: any ON arms an automatic OFF (unless a shorter timer runs).
            if("on".equals(action)){
                long prevStart=Store.getL(c,"onStart",0);
                if(prevStart==0||System.currentTimeMillis()-prevStart>12L*3600000)
                    Store.p(c).edit().putLong("onStart",System.currentTimeMillis()).apply();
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
                Store.p(c).edit().putLong("timerEnd",0).putLong("onStart",0).apply();
                Scheduler.cancelTimer(c);
            }
            return "ok:"+id;
        }catch(SecurityException e){
            Store.updateHistory(c,id,"נכשל: הרשאת SMS חסומה");
            return "err:no-permission";
        }catch(Exception e){
            String m=e.getMessage()==null?e.getClass().getSimpleName():e.getMessage();
            Store.updateHistory(c,id,"נכשל: "+m);
            return "err:"+m;
        }
    }
    static String normalize(String n){
        if(n==null) return "";
        String t=n.trim().replaceAll("[\\s\\-()]+","");
        if(t.startsWith("00972")) t="+"+t.substring(2);
        else if(t.startsWith("972")&&t.length()>=12) t="+"+t;
        return t;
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
            case 6: return "נכשל: אין כיסוי רשת";
            case 7: return "נכשל: ה־SIM לא מוכן";
            case 8: return "נכשל: שגיאת SIM";
            case 9: return "נכשל: חסימת חיוג קבוע (FDN)";
            case 10: return "נכשל: שירות SMS לא זמין בחבילה";
            default: return "נכשל בשליחה (קוד "+code+") — בדוק קליטה, SIM ויתרת SMS";
        }
    }
}
