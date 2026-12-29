package il.shnayimmikra.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Home-screen widget: this week's parsha and reading progress.
 *  Reads the same weekly_progress prefs the in-app bridge writes;
 *  no network, no extra permissions, tap opens the app. */
public class ProgressWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) updateOne(context, manager, id);
    }

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
                new ComponentName(context, ProgressWidgetProvider.class));
        for (int id : ids) updateOne(context, manager, id);
    }

    private static void updateOne(Context context, AppWidgetManager manager, int id) {
        SharedPreferences prefs =
                context.getSharedPreferences("weekly_progress", Context.MODE_PRIVATE);
        String parsha = prefs.getString("parsha", "");
        int pct = prefs.getInt("pct", 0);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_progress);
        views.setTextViewText(R.id.widget_parsha,
                parsha.isEmpty() ? "שניים מקרא" : "פרשת " + parsha);
        views.setTextViewText(R.id.widget_pct, pct + "% הושלם");
        views.setProgressBar(R.id.widget_bar, 100, pct, false);
        Intent open = new Intent(context, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        manager.updateAppWidget(id, views);
    }
}
