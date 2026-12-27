package il.nutripulse.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Health Connect permissions rationale (privacy explanation), Hebrew. */
public class PermissionsRationaleActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#090E11"));
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        box.setGravity(Gravity.RIGHT);

        TextView title = new TextView(this);
        title.setText("למה תזונה חכמה מבקשת גישה ל־Health Connect?");
        title.setTextColor(Color.parseColor("#E5EDF1"));
        title.setTextSize(20);
        title.setGravity(Gravity.RIGHT);
        box.addView(title);

        TextView body = new TextView(this);
        body.setText("\nהאפליקציה קוראת, רק באישורכם, צעדים, משקל, אימונים, דופק ושינה "
                + "מ־Health Connect — כדי להציג אותם ביומן התזונה ולחשב מאזן יומי.\n\n"
                + "הנתונים נשמרים מקומית במכשיר בלבד. אין חשבון, אין שרת, אין פרסומות, "
                + "והנתונים אינם נשלחים לאיש. אפשר לבטל את ההרשאה בכל רגע בהגדרות "
                + "Health Connect, ולמחוק את כל נתוני האפליקציה מהפרופיל.\n\n"
                + "אפליקציות כמו Samsung Health, Mi Fitness, Garmin ו־Fitbit יכולות "
                + "לשתף נתונים ל־Health Connect, וכך שעון גלקסי, שיאומי ואחרים מסונכרנים "
                + "לתזונה חכמה דרך מקור אחד.");
        body.setTextColor(Color.parseColor("#B9CBD6"));
        body.setTextSize(16);
        body.setGravity(Gravity.RIGHT);
        box.addView(body);

        scroll.addView(box);
        setContentView(scroll);
    }
}
