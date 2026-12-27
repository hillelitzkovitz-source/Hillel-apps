package il.lotto.app;
import android.app.*;
import android.content.*;
import android.os.Build;
public class DrawReminderReceiver extends BroadcastReceiver {
  public void onReceive(Context c, Intent i){
    NotificationManager nm=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
    if(Build.VERSION.SDK_INT>=26) nm.createNotificationChannel(new NotificationChannel("draw","תזכורת הגרלה",NotificationManager.IMPORTANCE_DEFAULT));
    Intent open=new Intent(c,MainActivity.class); open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent pi=PendingIntent.getActivity(c,99,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,"draw"):new Notification.Builder(c);
    b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("הגרלת לוטו הערב").setContentText("בדוק את הטפסים שלך, ושחק באחריות ובתקציב שקבעת.").setContentIntent(pi).setAutoCancel(true);
    nm.notify(99,b.build());
  }
}
