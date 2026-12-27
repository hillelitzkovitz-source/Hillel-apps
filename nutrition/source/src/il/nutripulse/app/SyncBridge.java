package il.nutripulse.app;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.ParcelUuid;
import android.webkit.JavascriptInterface;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Fitness/watch sync bridge: Health Connect, phone step sensor, BLE heart rate. */
public class SyncBridge {
    public static final int HC_REQ = 2001;
    public static final int ACTIVITY_REQ = 2002;
    public static final int BLE_REQ = 2003;

    private static final UUID HR_SERVICE = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    private static final UUID HR_CHAR = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private final Activity activity;
    private final MainActivity.JsCallback js;
    private HealthConnectSync hc;

    private SensorManager sensorManager;
    private SensorEventListener stepListener;

    private BluetoothLeScanner scanner;
    private ScanCallback scanCallback;
    private BluetoothGatt gatt;
    private int bleScanGen = 0;
    private final Set<String> seenDevices = new HashSet<>();

    public SyncBridge(Activity activity, MainActivity.JsCallback js) {
        this.activity = activity;
        this.js = js;
        if (Build.VERSION.SDK_INT >= 34) {
            try { hc = new HealthConnectSync(activity, js); } catch (Throwable ignored) { hc = null; }
        }
    }

    /* ---------- Health Connect ---------- */

    @JavascriptInterface
    public String healthStatus() {
        try {
            JSONObject o = hc != null ? hc.status() : new JSONObject()
                    .put("sdk", Build.VERSION.SDK_INT).put("available", false)
                    .put("granted", new org.json.JSONArray());
            o.put("stepSensor", stepSensorAvailable());
            o.put("ble", bleAvailable());
            return o.toString();
        } catch (Exception e) {
            return "{\"available\":false,\"sdk\":" + Build.VERSION.SDK_INT + ",\"granted\":[]}";
        }
    }

    @JavascriptInterface
    public void healthRequestPermissions() {
        if (hc == null) {
            js.call("onSyncError", "Health Connect של המערכת זמין מאנדרואיד 14 ומעלה. במכשיר זה אפשר לייבא קובץ או להשתמש בחיישן הצעדים.");
            return;
        }
        activity.runOnUiThread(() -> hc.requestPermissions(HC_REQ));
    }

    @JavascriptInterface
    public void healthSync(int days) {
        if (hc == null) {
            js.call("onSyncError", "Health Connect של המערכת זמין מאנדרואיד 14 ומעלה");
            return;
        }
        hc.sync(days);
    }

    @JavascriptInterface
    public void healthOpenSettings() {
        if (hc != null) activity.runOnUiThread(() -> hc.openSettings());
    }

    public void onPermissionResult(int reqCode, boolean granted) {
        if (reqCode == HC_REQ) js.callJson("onHealthPerms", healthStatus());
        if (reqCode == ACTIVITY_REQ) {
            if (granted) startStepSensorInternal();
            else js.call("onSyncError",
                    "בלי הרשאת פעילות אי אפשר לקרוא את חיישן הצעדים. אפשר להזין צעדים ידנית.");
        }
        if (reqCode == BLE_REQ) {
            if (granted) startBleScanInternal();
            else js.call("onSyncError",
                    "בלי הרשאת בלוטות׳ אי אפשר לחפש מכשירי דופק.");
        }
    }

    /* Step sensor: the hardware counter keeps counting while we are
     * unregistered, and JS computes the daily delta from the total, so
     * pause the listener with the app instead of waking it all day. */
    private boolean stepSensorWanted = false;
    public void onAppPause() { stopStepSensorInternal(); }
    public void onAppResume() { if (stepSensorWanted) startStepSensorInternal(); }

    /* ---------- Phone step counter ---------- */

    private boolean stepSensorAvailable() {
        try {
            SensorManager sm = (SensorManager) activity.getSystemService(Context.SENSOR_SERVICE);
            return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
        } catch (Exception e) { return false; }
    }

    @JavascriptInterface
    public void startStepSensor() {
        if (Build.VERSION.SDK_INT >= 29
                && activity.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION)
                        != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> activity.requestPermissions(
                    new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, ACTIVITY_REQ));
            return;
        }
        startStepSensorInternal();
    }

    private void startStepSensorInternal() {
        try {
            sensorManager = (SensorManager) activity.getSystemService(Context.SENSOR_SERVICE);
            Sensor sensor = sensorManager == null ? null
                    : sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            if (sensor == null) {
                js.call("onSyncError", "אין חיישן צעדים במכשיר זה");
                return;
            }
            stopStepSensorInternal();
            stepSensorWanted = true;
            stepListener = new SensorEventListener() {
                @Override
                public void onSensorChanged(SensorEvent event) {
                    long total = (long) event.values[0];
                    js.callJson("onPhoneSteps",
                            "{\"total\":" + total + ",\"ts\":" + System.currentTimeMillis() + "}");
                }
                @Override public void onAccuracyChanged(Sensor s, int accuracy) {}
            };
            // Batch delivery up to a minute: steps do not need realtime.
            sensorManager.registerListener(stepListener, sensor,
                    SensorManager.SENSOR_DELAY_NORMAL, 60_000_000);
        } catch (Exception e) {
            js.call("onSyncError", "שגיאת חיישן צעדים: " + e.getMessage());
        }
    }

    private void stopStepSensorInternal() {
        if (sensorManager != null && stepListener != null) {
            sensorManager.unregisterListener(stepListener);
            stepListener = null;
        }
    }

    @JavascriptInterface
    public void stopStepSensor() {
        stepSensorWanted = false;
        stopStepSensorInternal();
    }

    /* ---------- Bluetooth LE heart rate (0x180D) ---------- */

    private boolean bleAvailable() {
        try {
            BluetoothManager bm = (BluetoothManager) activity.getSystemService(Context.BLUETOOTH_SERVICE);
            return bm != null && bm.getAdapter() != null;
        } catch (Exception e) { return false; }
    }

    private boolean blePermsGranted() {
        if (Build.VERSION.SDK_INT < 31) {
            // Before Android 12, BLE scan results require location.
            return activity.checkSelfPermission(
                    Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return activity.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)
                        == PackageManager.PERMISSION_GRANTED
                && activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                        == PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void bleScan() {
        if (!blePermsGranted()) {
            activity.runOnUiThread(() -> activity.requestPermissions(
                    Build.VERSION.SDK_INT < 31
                            ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION}
                            : new String[]{Manifest.permission.BLUETOOTH_SCAN,
                                    Manifest.permission.BLUETOOTH_CONNECT},
                    BLE_REQ));
            return;
        }
        startBleScanInternal();
    }

    private void startBleScanInternal() {
        try {
            BluetoothManager bm = (BluetoothManager) activity.getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter adapter = bm == null ? null : bm.getAdapter();
            if (adapter == null || !adapter.isEnabled()) {
                js.call("onSyncError", "הבלוטות׳ כבוי — הדליקו אותו ונסו שוב");
                return;
            }
            scanner = adapter.getBluetoothLeScanner();
            if (scanner == null) {
                js.call("onSyncError", "סריקת Bluetooth LE לא זמינה במכשיר זה");
                return;
            }
            seenDevices.clear();
            stopBleScanInternal();
            scanCallback = new ScanCallback() {
                @Override
                public void onScanResult(int type, ScanResult result) {
                    BluetoothDevice d = result.getDevice();
                    String addr = d.getAddress();
                    if (!seenDevices.add(addr)) return;
                    String name = "";
                    try { name = d.getName() == null ? "" : d.getName(); } catch (SecurityException ignored) {}
                    try {
                        JSONObject o = new JSONObject();
                        o.put("name", name);
                        o.put("address", addr);
                        o.put("rssi", result.getRssi());
                        js.callJson("onBleDevice", o.toString());
                    } catch (Exception ignored) {}
                }
                @Override
                public void onScanFailed(int errorCode) {
                    js.call("onSyncError", "סריקת בלוטות׳ נכשלה (קוד " + errorCode + ")");
                }
            };
            List<ScanFilter> filters = new ArrayList<>();
            filters.add(new ScanFilter.Builder()
                    .setServiceUuid(new ParcelUuid(HR_SERVICE)).build());
            ScanSettings settings = new ScanSettings.Builder()
                    .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
            scanner.startScan(filters, settings, scanCallback);
            js.call("onBleScanStarted", "");
            final int gen = ++bleScanGen;
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
                    () -> { if (gen == bleScanGen) stopBleScanInternal(); }, 15000);
        } catch (SecurityException e) {
            js.call("onSyncError", "חסרה הרשאת בלוטות׳");
        } catch (Exception e) {
            js.call("onSyncError", "שגיאת בלוטות׳: " + e.getMessage());
        }
    }

    private void stopBleScanInternal() {
        try {
            if (scanner != null && scanCallback != null) scanner.stopScan(scanCallback);
        } catch (Exception ignored) {}
        scanCallback = null;
    }

    @JavascriptInterface
    public void bleStopScan() { stopBleScanInternal(); }

    @JavascriptInterface
    public void bleConnect(final String address) {
        activity.runOnUiThread(() -> {
            try {
                stopBleScanInternal();
                BluetoothManager bm = (BluetoothManager)
                        activity.getSystemService(Context.BLUETOOTH_SERVICE);
                BluetoothDevice device = bm.getAdapter().getRemoteDevice(address);
                if (gatt != null) { try { gatt.close(); } catch (Exception ignored) {} }
                gatt = device.connectGatt(activity, false, new BluetoothGattCallback() {
                    @Override
                    public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
                        if (newState == BluetoothProfile.STATE_CONNECTED) {
                            js.call("onBleConnected", address);
                            g.discoverServices();
                        } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                            js.call("onBleDisconnected", "");
                        }
                    }
                    @Override
                    public void onServicesDiscovered(BluetoothGatt g, int status) {
                        BluetoothGattService svc = g.getService(HR_SERVICE);
                        if (svc == null) {
                            js.call("onSyncError", "המכשיר לא משדר דופק תקני (0x180D)");
                            return;
                        }
                        BluetoothGattCharacteristic ch = svc.getCharacteristic(HR_CHAR);
                        if (ch == null) {
                            js.call("onSyncError", "לא נמצאה מדידת דופק במכשיר");
                            return;
                        }
                        g.setCharacteristicNotification(ch, true);
                        BluetoothGattDescriptor desc = ch.getDescriptor(CCCD);
                        if (desc != null) {
                            if (Build.VERSION.SDK_INT >= 33) {
                                g.writeDescriptor(desc,
                                        BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                            } else {
                                desc.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                                g.writeDescriptor(desc);
                            }
                        }
                    }
                    @Override
                    public void onCharacteristicChanged(BluetoothGatt g,
                            BluetoothGattCharacteristic ch, byte[] value) {
                        handleHr(value);
                    }
                    @Deprecated
                    @Override
                    public void onCharacteristicChanged(BluetoothGatt g,
                            BluetoothGattCharacteristic ch) {
                        handleHr(ch.getValue());
                    }
                });
            } catch (SecurityException e) {
                js.call("onSyncError", "חסרה הרשאת בלוטות׳");
            } catch (Exception e) {
                js.call("onSyncError", "שגיאת חיבור בלוטות׳: " + e.getMessage());
            }
        });
    }

    private void handleHr(byte[] v) {
        int bpm = parseHeartRate(v);
        if (bpm > 0) {
            js.callJson("onBleHr", "{\"bpm\":" + bpm
                    + ",\"ts\":" + System.currentTimeMillis() + "}");
        }
    }

    /** Standard BLE Heart Rate Measurement (0x2A37) parser. */
    public static int parseHeartRate(byte[] v) {
        if (v == null || v.length < 2) return -1;
        int flags = v[0] & 0xFF;
        if ((flags & 0x01) == 0) {
            return v[1] & 0xFF;
        }
        if (v.length < 3) return -1;
        return (v[1] & 0xFF) | ((v[2] & 0xFF) << 8);
    }

    @JavascriptInterface
    public void bleDisconnect() {
        try {
            if (gatt != null) { gatt.disconnect(); gatt.close(); gatt = null; }
        } catch (Exception ignored) {}
        js.call("onBleDisconnected", "");
    }

    public void destroy() {
        stepSensorWanted = false;
        bleScanGen++;
        stopStepSensorInternal();
        stopBleScanInternal();
        try { if (gatt != null) { gatt.close(); gatt = null; } } catch (Exception ignored) {}
    }
}
