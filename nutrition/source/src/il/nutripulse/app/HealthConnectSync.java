package il.nutripulse.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.health.connect.HealthConnectManager;
import android.health.connect.HealthPermissions;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.health.connect.datatypes.WeightRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;

/** Platform Health Connect (Android 14+). Only instantiated when SDK >= 34. */
public class HealthConnectSync {
    public static final String[] PERMS = new String[]{
            HealthPermissions.READ_STEPS,
            HealthPermissions.READ_WEIGHT,
            HealthPermissions.READ_EXERCISE,
            HealthPermissions.READ_HEART_RATE,
            HealthPermissions.READ_SLEEP
    };

    private final Activity activity;
    private final MainActivity.JsCallback js;
    private final java.util.concurrent.ExecutorService executor =
            Executors.newSingleThreadExecutor();
    private boolean syncing = false;

    public HealthConnectSync(Activity activity, MainActivity.JsCallback js) {
        this.activity = activity;
        this.js = js;
    }

    public static boolean isAvailable() {
        return Build.VERSION.SDK_INT >= 34;
    }

    private HealthConnectManager manager() {
        return (HealthConnectManager) activity.getSystemService("healthconnect");
    }

    public JSONObject status() throws Exception {
        JSONObject o = new JSONObject();
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("available", isAvailable() && manager() != null);
        JSONArray granted = new JSONArray();
        if (isAvailable()) {
            for (String p : PERMS) {
                if (activity.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) {
                    granted.put(p.substring(p.lastIndexOf('.') + 1));
                }
            }
        }
        o.put("granted", granted);
        return o;
    }

    public void requestPermissions(int reqCode) {
        activity.requestPermissions(PERMS, reqCode);
    }

    public void openSettings() {
        try {
            Intent i = new Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS);
            i.putExtra(Intent.EXTRA_PACKAGE_NAME, activity.getPackageName());
            activity.startActivity(i);
        } catch (Exception e) {
            try {
                activity.startActivity(new Intent("android.health.connect.action.HEALTH_CONNECT_SETTINGS"));
            } catch (Exception ignored) {
                js.call("onSyncError", "לא ניתן לפתוח את הגדרות Health Connect במכשיר זה");
            }
        }
    }

    private interface Done<T> { void ok(List<T> records); void err(String msg); }

    private <T extends Record> void readAll(Class<T> cls, Instant from, Instant to,
                                            List<T> acc, long pageToken, Done<T> done) {
        try {
            ReadRecordsRequestUsingFilters.Builder<T> b =
                    new ReadRecordsRequestUsingFilters.Builder<>(cls)
                            .setTimeRangeFilter(new TimeInstantRangeFilter.Builder()
                                    .setStartTime(from).setEndTime(to).build())
                            .setPageSize(1000)
                            .setAscending(true);
            if (pageToken != 0) b.setPageToken(pageToken);
            manager().readRecords(b.build(), executor,
                    new OutcomeReceiver<android.health.connect.ReadRecordsResponse<T>,
                            android.health.connect.HealthConnectException>() {
                        @Override
                        public void onResult(android.health.connect.ReadRecordsResponse<T> r) {
                            acc.addAll(r.getRecords());
                            long next = r.getNextPageToken();
                            if (next != 0 && acc.size() < 20000) {
                                readAll(cls, from, to, acc, next, done);
                            } else {
                                done.ok(acc);
                            }
                        }
                        @Override
                        public void onError(android.health.connect.HealthConnectException e) {
                            done.err(String.valueOf(e.getMessage()));
                        }
                    });
        } catch (Exception e) {
            done.err(String.valueOf(e.getMessage()));
        }
    }

    private static String origin(Record r) {
        try {
            return r.getMetadata().getDataOrigin().getPackageName();
        } catch (Exception e) { return ""; }
    }
    private static String recId(Record r) {
        try { return r.getMetadata().getId(); } catch (Exception e) { return ""; }
    }

    /** Reads last {@code days} days and calls window.onHealthData(json). */
    public void sync(final int days) {
        if (syncing) {
            js.call("onSyncError", "סנכרון כבר מתבצע — המתינו לסיומו");
            return;
        }
        if (!isAvailable() || manager() == null) {
            js.call("onSyncError", "Health Connect של המערכת זמין מאנדרואיד 14 ומעלה");
            return;
        }
        syncing = true;
        final Instant to = Instant.now();
        final Instant from = to.minusSeconds((long) Math.max(1, days) * 86400L);
        final JSONObject out = new JSONObject();
        final List<String> errors = new ArrayList<>();
        this.pendingFrom = from; this.pendingTo = to; this.pendingOut = out; this.pendingErrors = errors;

        readAll(StepsRecord.class, from, to, new ArrayList<StepsRecord>(), 0, new Done<StepsRecord>() {
            public void ok(List<StepsRecord> recs) {
                try {
                    JSONArray a = new JSONArray();
                    for (StepsRecord r : recs) {
                        JSONObject o = new JSONObject();
                        o.put("start", r.getStartTime().toEpochMilli());
                        o.put("end", r.getEndTime().toEpochMilli());
                        o.put("count", r.getCount());
                        o.put("origin", origin(r));
                        o.put("id", recId(r));
                        a.put(o);
                    }
                    out.put("steps", a);
                } catch (Exception ignored) {}
                step2();
            }
            public void err(String m) { errors.add("steps:" + m); step2(); }
        });
    }

    private Instant pendingFrom, pendingTo;
    private JSONObject pendingOut;
    private List<String> pendingErrors;

    private void step2() {
        readAll(WeightRecord.class, pendingFrom, pendingTo, new ArrayList<WeightRecord>(), 0,
                new Done<WeightRecord>() {
            public void ok(List<WeightRecord> recs) {
                try {
                    JSONArray a = new JSONArray();
                    for (WeightRecord r : recs) {
                        JSONObject o = new JSONObject();
                        o.put("time", r.getTime().toEpochMilli());
                        o.put("kg", r.getWeight().getInGrams() / 1000.0);
                        o.put("origin", origin(r));
                        o.put("id", recId(r));
                        a.put(o);
                    }
                    pendingOut.put("weight", a);
                } catch (Exception ignored) {}
                step3();
            }
            public void err(String m) { pendingErrors.add("weight:" + m); step3(); }
        });
    }

    private void step3() {
        readAll(ExerciseSessionRecord.class, pendingFrom, pendingTo,
                new ArrayList<ExerciseSessionRecord>(), 0, new Done<ExerciseSessionRecord>() {
            public void ok(List<ExerciseSessionRecord> recs) {
                try {
                    JSONArray a = new JSONArray();
                    for (ExerciseSessionRecord r : recs) {
                        JSONObject o = new JSONObject();
                        o.put("start", r.getStartTime().toEpochMilli());
                        o.put("end", r.getEndTime().toEpochMilli());
                        o.put("type", r.getExerciseType());
                        o.put("title", r.getTitle() == null ? "" : r.getTitle().toString());
                        o.put("origin", origin(r));
                        o.put("id", recId(r));
                        a.put(o);
                    }
                    pendingOut.put("exercise", a);
                } catch (Exception ignored) {}
                step4();
            }
            public void err(String m) { pendingErrors.add("exercise:" + m); step4(); }
        });
    }

    private void step4() {
        readAll(HeartRateRecord.class, pendingFrom, pendingTo, new ArrayList<HeartRateRecord>(), 0,
                new Done<HeartRateRecord>() {
            public void ok(List<HeartRateRecord> recs) {
                try {
                    JSONArray a = new JSONArray();
                    for (HeartRateRecord r : recs) {
                        long sum = 0, mn = Long.MAX_VALUE, mx = 0; int n = 0;
                        for (HeartRateRecord.HeartRateSample s : r.getSamples()) {
                            long bpm = s.getBeatsPerMinute();
                            if (bpm <= 0) continue;
                            sum += bpm; n++;
                            if (bpm < mn) mn = bpm;
                            if (bpm > mx) mx = bpm;
                        }
                        if (n == 0) continue;
                        JSONObject o = new JSONObject();
                        o.put("start", r.getStartTime().toEpochMilli());
                        o.put("end", r.getEndTime().toEpochMilli());
                        o.put("avg", Math.round((double) sum / n));
                        o.put("min", mn);
                        o.put("max", mx);
                        o.put("samples", n);
                        o.put("origin", origin(r));
                        a.put(o);
                    }
                    pendingOut.put("heart", a);
                } catch (Exception ignored) {}
                step5();
            }
            public void err(String m) { pendingErrors.add("heart:" + m); step5(); }
        });
    }

    private void step5() {
        readAll(SleepSessionRecord.class, pendingFrom, pendingTo, new ArrayList<SleepSessionRecord>(), 0,
                new Done<SleepSessionRecord>() {
            public void ok(List<SleepSessionRecord> recs) {
                try {
                    JSONArray a = new JSONArray();
                    for (SleepSessionRecord r : recs) {
                        JSONObject o = new JSONObject();
                        o.put("start", r.getStartTime().toEpochMilli());
                        o.put("end", r.getEndTime().toEpochMilli());
                        o.put("origin", origin(r));
                        o.put("id", recId(r));
                        a.put(o);
                    }
                    pendingOut.put("sleep", a);
                } catch (Exception ignored) {}
                finish();
            }
            public void err(String m) { pendingErrors.add("sleep:" + m); finish(); }
        });
    }

    private void finish() {
        syncing = false;
        try {
            JSONArray errs = new JSONArray();
            for (String e : pendingErrors) errs.put(e);
            pendingOut.put("errors", errs);
            pendingOut.put("syncedAt", System.currentTimeMillis());
        } catch (Exception ignored) {}
        js.callJson("onHealthData", pendingOut.toString());
    }
}
