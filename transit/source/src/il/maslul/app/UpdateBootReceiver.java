package il.maslul.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
public class UpdateBootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())
                || "android.intent.action.QUICKBOOT_POWERON".equals(intent.getAction())) {
            UpdateCheckJobService.scheduleOnceAfterBoot(ctx);
            ReminderReceiver.rescheduleAll(ctx);
            
        }
    }
}
