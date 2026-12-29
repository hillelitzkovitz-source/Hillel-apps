package il.shamayim.app;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

// Battery-light widget refresh: JobScheduler periodic ~3 hours inside a
// 1-hour flex window, only with network and battery-not-low, coalesced by
// the OS with other jobs. No wake lock, no foreground service, no polling.
// A one-off job runs soon after the user changes the widget cities or adds
// the widget, so the first fill is not delayed by the periodic window.
public class WidgetUpdateJobService extends JobService {
    static final int JOB_PERIODIC = 991101;
    static final int JOB_ONCE = 991102;
    private Thread worker;

    public static void schedule(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            if (js.getPendingJob(JOB_PERIODIC) != null) return; // never reset the clock
            ComponentName comp = new ComponentName(ctx, WidgetUpdateJobService.class);
            JobInfo.Builder b = new JobInfo.Builder(JOB_PERIODIC, comp)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setPersisted(true);
            if (Build.VERSION.SDK_INT >= 24) b.setPeriodic(3L*60*60*1000, 1L*60*60*1000);
            else b.setPeriodic(3L*60*60*1000);
            js.schedule(b.build());
        } catch (Exception ignored) {}
    }

    public static void scheduleOnce(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            schedule(ctx);
            ComponentName comp = new ComponentName(ctx, WidgetUpdateJobService.class);
            js.schedule(new JobInfo.Builder(JOB_ONCE, comp)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setMinimumLatency(0)
                    .setOverrideDeadline(10L*60*1000)
                    .build());
        } catch (Exception ignored) {}
    }

    @Override public boolean onStartJob(final JobParameters params) {
        worker = new Thread(() -> {
            try { WeatherWidgetProvider.updateAll(getApplicationContext()); WeatherAlerts.check(getApplicationContext()); }
            catch (Exception ignored) {}
            jobFinished(params, false);
        });
        worker.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return false;
    }
}
