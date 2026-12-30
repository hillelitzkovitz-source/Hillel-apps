package il.nigun.app;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.widget.RemoteViews;

// Home-screen widgets: mini player, new today, live radio. All functional:
// play/pause and radio station switching run through PlaybackService even
// when the app is closed; new-today refresh runs the daily RSS job.
public class Widgets {
    public static volatile Bitmap artBitmap = null;
    public static volatile Bitmap newArtBitmap = null;

    private static PendingIntent servicePi(Context ctx, String action, int code) {
        Intent i = new Intent(ctx, PlaybackService.class); i.setAction(action);
        return PendingIntent.getService(ctx, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static PendingIntent openPi(Context ctx, String action, int code) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.putExtra("widgetAction", action);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static PendingIntent refreshPi(Context ctx) {
        Intent i = new Intent(ctx, DailyUpdateJobService.class);
        i.setAction(DailyUpdateJobService.ACT_REFRESH_NOW);
        return PendingIntent.getService(ctx, 77, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static void refreshAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        updatePlayer(ctx, m, m.getAppWidgetIds(new ComponentName(ctx, PlayerWidget.class)));
        updateNew(ctx, m, m.getAppWidgetIds(new ComponentName(ctx, NewWidget.class)));
        updateRadio(ctx, m, m.getAppWidgetIds(new ComponentName(ctx, RadioWidget.class)));
    }

    static void updatePlayer(Context ctx, AppWidgetManager m, int[] ids) {
        SharedPreferences p = ctx.getSharedPreferences("widget", Context.MODE_PRIVATE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_player);
            String title = p.getString("title", "");
            v.setTextViewText(R.id.title, title.isEmpty() ? "שיר חדש" : title);
            v.setTextViewText(R.id.artist, p.getString("artist", "מוזיקה חרדית"));
            v.setTextViewText(R.id.play, p.getBoolean("playing", false) ? "⏸" : "▶");
            if (artBitmap != null) v.setImageViewBitmap(R.id.art, artBitmap);
            v.setOnClickPendingIntent(R.id.root, openPi(ctx, "open", 10));
            v.setOnClickPendingIntent(R.id.play, servicePi(ctx, PlaybackService.ACT_TOGGLE, 11));
            v.setOnClickPendingIntent(R.id.next, openPi(ctx, "next", 12));
            v.setOnClickPendingIntent(R.id.prev, openPi(ctx, "prev", 13));
            m.updateAppWidget(id, v);
        }
    }

    static void updateNew(Context ctx, AppWidgetManager m, int[] ids) {
        SharedPreferences p = ctx.getSharedPreferences("widget", Context.MODE_PRIVATE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_new);
            int count = p.getInt("newCount", 0);
            v.setTextViewText(R.id.kicker, count > 0 ? "✦ חדשים היום · " + count : "✦ חדשים היום");
            String title = p.getString("newTitle", "");
            v.setTextViewText(R.id.title, title.isEmpty() ? "בודק סינגלים חדשים…" : title);
            v.setTextViewText(R.id.artist, p.getString("newArtist", ""));
            if (newArtBitmap != null) v.setImageViewBitmap(R.id.art, newArtBitmap);
            v.setOnClickPendingIntent(R.id.root, openPi(ctx, "new", 20));
            v.setOnClickPendingIntent(R.id.refresh, refreshPi(ctx));
            m.updateAppWidget(id, v);
        }
    }

    static void updateRadio(Context ctx, AppWidgetManager m, int[] ids) {
        SharedPreferences p = ctx.getSharedPreferences("widget", Context.MODE_PRIVATE);
        boolean radioPlaying = p.getBoolean("playing", false) && "radio".equals(p.getString("kind", ""));
        String station = radioPlaying ? p.getString("title", "רדיו חי") : "רדיו חי";
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_radio);
            v.setTextViewText(R.id.title, station);
            v.setTextViewText(R.id.artist, radioPlaying ? "מנגן עכשיו" : "מוזיקה חרדית בשידור חי");
            v.setTextViewText(R.id.play, radioPlaying ? "⏸" : "▶");
            v.setOnClickPendingIntent(R.id.root, openPi(ctx, "radio", 30));
            v.setOnClickPendingIntent(R.id.play, servicePi(ctx,
                    radioPlaying ? PlaybackService.ACT_TOGGLE : PlaybackService.ACT_NEXT_RADIO, 31));
            v.setOnClickPendingIntent(R.id.next, servicePi(ctx, PlaybackService.ACT_NEXT_RADIO, 32));
            m.updateAppWidget(id, v);
        }
    }

    public static class PlayerWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updatePlayer(c, m, ids); }
    }
    public static class NewWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            updateNew(c, m, ids);
            DailyUpdateJobService.refreshNow(c);
        }
    }
    public static class RadioWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updateRadio(c, m, ids); }
    }
}
