package il.boilernode.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.telephony.SmsMessage;

// Optional (RECEIVE_SMS, only after explicit in-app consent):
//  - remote mode: detects the BOILER_OK acknowledgement from the A06.
//  - router mode: detects incoming commands for the history, and — only if the
//    user enabled it — auto-replies BOILER_OK to a PING from the configured
//    remote number. It never toggles the hotspot itself; Samsung Routines do.
public class SmsReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        try{
            Bundle b=i.getExtras(); if(b==null) return;
            Object[] pdus=(Object[])b.get("pdus"); if(pdus==null) return;
            String format=b.getString("format");
            StringBuilder body=new StringBuilder(); String from="";
            for(Object p:pdus){
                SmsMessage m=format!=null?SmsMessage.createFromPdu((byte[])p,format)
                                         :SmsMessage.createFromPdu((byte[])p);
                if(m==null) continue;
                if(m.getOriginatingAddress()!=null) from=m.getOriginatingAddress();
                if(m.getMessageBody()!=null) body.append(m.getMessageBody());
            }
            String text=body.toString().trim();
            if(text.isEmpty()) return;
            String mode=Store.get(c,"mode","remote");
            String configured=Store.get(c,"number","");
            boolean fromKnown=Store.sameNumber(from,configured);
            String ack=Store.trigger(c,"ack"), ping=Store.trigger(c,"ping");
            String on=Store.trigger(c,"on"), off=Store.trigger(c,"off");
            if(text.contains(ack)&&!"router".equals(mode)){
                if(configured.isEmpty()||fromKnown){
                    Store.addHistory(c,"ack","התקבל מהנתב","אישור התקבל ✓","ה־A06 חי ועונה");
                    Store.notify(c,6400,"BoilerNode · אישור התקבל ✓","הנתב בבית חי ועונה.");
                }
                return;
            }
            if("router".equals(mode)){
                if(text.contains(ping)){
                    Store.addHistory(c,"ping","התקבל","התקבלה בדיקת זמינות",from);
                    if(Store.getB(c,"autoReply",false)&&fromKnown){
                        SmsEngine.sendTo(c,"ack","מענה אוטומטי",from);
                    } else if(Store.getB(c,"autoReply",false)&&!fromKnown){
                        Store.addHistory(c,"ack","מענה אוטומטי","לא נשלח","השולח אינו המספר שהוגדר");
                    }
                } else if(text.contains(on)){
                    Store.addHistory(c,"on","התקבל","התקבלה פקודת הדלקה","שגרת Samsung מדליקה את הנקודה החמה");
                    Store.notify(c,6401,"BoilerNode · נתב","התקבלה פקודת הדלקה — שגרת Samsung מבצעת.");
                } else if(text.contains(off)){
                    Store.addHistory(c,"off","התקבל","התקבלה פקודת כיבוי","שגרת Samsung מכבה את הנקודה החמה");
                    Store.notify(c,6402,"BoilerNode · נתב","התקבלה פקודת כיבוי — שגרת Samsung מבצעת.");
                }
            }
        }catch(Exception ignored){}
    }
}
