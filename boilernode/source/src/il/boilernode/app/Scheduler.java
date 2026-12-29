package il.boilernode.app;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

// AlarmManager scheduling for automatic SMS sends + boiler auto-off timer.
// Exact when the user granted exact alarms; otherwise allow-while-idle.
public class Scheduler {
    static final int TIMER_CODE=777001;
    static boolean canExact(Context c){
        if(Build.VERSION.SDK_INT<31) return true;
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        return am!=null&&am.canScheduleExactAlarms();
    }
    private static PendingIntent pi(Context c,int code,String kind,String schedId){
        Intent i=new Intent(c,AlarmReceiver.class);
        i.setAction("il.boilernode.ALARM."+kind+"."+code);
        i.putExtra("kind",kind); if(schedId!=null) i.putExtra("schedId",schedId);
        return PendingIntent.getBroadcast(c,code,i,
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private static void setAlarm(Context c,long at,PendingIntent p){
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        if(am==null) return;
        if(canExact(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);
    }
    // Sunset (epoch ms), NOAA approximation, Petah Tikva area.
    static long sunsetMs(Calendar day){
        double lat=32.09, lon=34.89;
        int n=day.get(Calendar.DAY_OF_YEAR);
        double lngHour=lon/15.0;
        double t=n+((18.0-lngHour)/24.0);
        double m=(0.9856*t)-3.289;
        double l=m+(1.916*Math.sin(Math.toRadians(m)))+(0.020*Math.sin(Math.toRadians(2*m)))+282.634;
        l=((l%360)+360)%360;
        double ra=Math.toDegrees(Math.atan(0.91764*Math.tan(Math.toRadians(l))));
        ra=((ra%360)+360)%360; ra+=(Math.floor(l/90)*90-Math.floor(ra/90)*90); ra/=15.0;
        double sinDec=0.39782*Math.sin(Math.toRadians(l));
        double cosDec=Math.cos(Math.asin(sinDec));
        double cosH=(Math.cos(Math.toRadians(90.833))-(sinDec*Math.sin(Math.toRadians(lat))))
                   /(cosDec*Math.cos(Math.toRadians(lat)));
        if(cosH<-1||cosH>1) return 0;
        double h=Math.toDegrees(Math.acos(cosH))/15.0;
        double ut=h+ra-(0.06571*t)-6.622-lngHour;
        ut=((ut%24.0)+24.0)%24.0; // NOAA UT can be negative; normalize to 0..24
        Calendar cal=(Calendar)day.clone();
        cal.set(Calendar.HOUR_OF_DAY,0); cal.set(Calendar.MINUTE,0);
        cal.set(Calendar.SECOND,0); cal.set(Calendar.MILLISECOND,0);
        long tzOff=cal.getTimeZone().getOffset(cal.getTimeInMillis());
        return cal.getTimeInMillis()+(long)(ut*3600000.0)+tzOff;
    }
    // Motzei Shabbat: Saturday tzeit (sunset + ~42 min) + user offset.
    static long motzashMs(JSONObject s,long from){
        int off=s.optInt("offsetMin",0);
        for(int add=0;add<10;add++){
            Calendar cal=Calendar.getInstance();
            cal.setTimeInMillis(from); cal.add(Calendar.DAY_OF_YEAR,add);
            if(cal.get(Calendar.DAY_OF_WEEK)!=Calendar.SATURDAY) continue;
            long ss=sunsetMs(cal); if(ss==0) continue;
            long at=ss+(42L+off)*60000L;
            if(at>from+15000) return at;
        }
        return 0;
    }
    // Shabbat window (Petah Tikva area): Friday candle-lighting
    // (sunset-18min) until Saturday tzeit (sunset+42min).
    static boolean isShabbatAt(long at){
        Calendar cal=Calendar.getInstance(); cal.setTimeInMillis(at);
        int dow=cal.get(Calendar.DAY_OF_WEEK);
        if(dow==Calendar.FRIDAY){
            long ss=sunsetMs(cal); return ss!=0 && at>=ss-18L*60000L;
        }
        if(dow==Calendar.SATURDAY){
            long ss=sunsetMs(cal); return ss!=0 && at<ss+42L*60000L;
        }
        return false;
    }
    // ON/PING schedules never fire inside Shabbat when the guard is on
    // (default). OFF (safety) always fires. Motzash is after tzeit anyway.
    static boolean blockedByShabbat(Context c,JSONObject s,long at){
        if(!Store.getB(c,"shabbatGuard",true)) return false;
        String action=s.optString("action","on");
        if("off".equals(action)) return false;
        return isShabbatAt(at);
    }
    // Next occurrence (epoch ms) for a schedule, or 0. days: 0=Sunday..6=Saturday.
    static long nextOccurrence(Context c,JSONObject s,long from){
        try{
            if(!s.optBoolean("enabled",true)) return 0;
            long skipUntil=s.optLong("skipOnceUntil",0);
            long effFrom=Math.max(from,skipUntil);
            if("motzash".equals(s.optString("kind",""))){
                long at=motzashMs(s,effFrom);
                return at;
            }
            if("once".equals(s.optString("kind",""))){
                String date=s.optString("date",""), time=s.optString("time","19:30");
                if(date.length()<10) return 0;
                Calendar cal=Calendar.getInstance();
                cal.set(Integer.parseInt(date.substring(0,4)),
                        Integer.parseInt(date.substring(5,7))-1,
                        Integer.parseInt(date.substring(8,10)),
                        Integer.parseInt(time.substring(0,2)),
                        Integer.parseInt(time.substring(3,5)),0);
                cal.set(Calendar.MILLISECOND,0);
                long at=cal.getTimeInMillis();
                if(at<=effFrom+15000) return 0;
                if(blockedByShabbat(c,s,at)) return 0;
                return at;
            }
            String time=s.optString("time","19:30");
            int hh=Integer.parseInt(time.substring(0,2)), mm=Integer.parseInt(time.substring(3,5));
            JSONArray days=s.optJSONArray("days");
            if(days==null||days.length()==0) return 0;
            boolean[] want=new boolean[7];
            for(int i=0;i<days.length();i++){ int d=days.optInt(i,-1); if(d>=0&&d<7) want[d]=true; }
            for(int add=0;add<16;add++){
                Calendar cal=Calendar.getInstance();
                cal.setTimeInMillis(effFrom);
                cal.add(Calendar.DAY_OF_YEAR,add);
                cal.set(Calendar.HOUR_OF_DAY,hh); cal.set(Calendar.MINUTE,mm);
                cal.set(Calendar.SECOND,0); cal.set(Calendar.MILLISECOND,0);
                int dow=cal.get(Calendar.DAY_OF_WEEK)-1;
                if(want[dow]&&cal.getTimeInMillis()>effFrom+15000
                        &&!blockedByShabbat(c,s,cal.getTimeInMillis()))
                    return cal.getTimeInMillis();
            }
        }catch(Exception ignored){}
        return 0;
    }
    static synchronized void rescheduleAll(Context c){
        try{
            AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
            // Cancel previously armed schedule alarms.
            JSONArray old=new JSONArray(Store.get(c,"alarmCodes","[]"));
            for(int i=0;i<old.length();i++){
                int code=old.optInt(i);
                if(am!=null) am.cancel(pi(c,code,"sched",null));
            }
            boolean vacation=Store.getB(c,"vacation",false);
            long vacationUntil=Store.getL(c,"vacationUntil",0);
            long now=System.currentTimeMillis();
            // Vacation with a return date: arm the first occurrence after it,
            // so schedules resume by themselves. Open-ended vacation: none.
            boolean paused=vacation&&vacationUntil<=now;
            JSONArray arr=paused?new JSONArray():new JSONArray(Store.get(c,"schedules","[]"));
            JSONArray codes=new JSONArray();
            long from=(vacation&&vacationUntil>now)?vacationUntil:now;
            for(int i=0;i<arr.length();i++){
                JSONObject s=arr.getJSONObject(i);
                long at=nextOccurrence(c,s,from);
                if(at<=0) continue;
                int code=10000+(Math.abs(s.optString("id",""+i).hashCode())%80000);
                setAlarm(c,at,pi(c,code,"sched",s.optString("id")));
                codes.put(code);
            }
            Store.put(c,"alarmCodes",codes.toString());
            armTimer(c);
            WidgetProvider.updateAll(c);
        }catch(Exception ignored){}
    }
    static void armTimer(Context c){
        long end=Store.getL(c,"timerEnd",0);
        if(end<=System.currentTimeMillis()){
            if(end!=0) Store.p(c).edit().putLong("timerEnd",0).apply();
            return;
        }
        setAlarm(c,end,pi(c,TIMER_CODE,"timer",null));
    }
    static void cancelTimer(Context c){
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        if(am!=null) am.cancel(pi(c,TIMER_CODE,"timer",null));
    }
}
