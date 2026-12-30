package in.myear.wear;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.*;
import android.media.*;
import android.os.*;
import android.view.*;
import android.widget.*;

public final class WatchActivity extends Activity implements SensorEventListener {
    private SensorManager sensors;
    private Sensor accelerometer;
    private Button sound, motion, sensitivity;
    private TextView level, status;
    private ScrollView scroll;
    private volatile Thread worker;
    private boolean checking;
    private volatile int threshold = -25;
    private Checks movement;

    private TextView text(String copy) {
        TextView label = new TextView(this);
        label.setText(copy);
        label.setTextSize(14);
        label.setGravity(Gravity.CENTER);
        label.setTextColor(Color.WHITE);
        return label;
    }

    private Button control(String copy, View.OnClickListener handler) {
        Button b = new Button(this);
        b.setText(copy);
        b.setTextSize(14);
        b.setAllCaps(false);
        b.setOnClickListener(handler);
        return b;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = getResources().getDisplayMetrics().widthPixels / 8;
        box.setPadding(pad, pad, pad, pad);
        scroll.addView(box);
        setContentView(scroll);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        status = text("MY-EAR");
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        box.addView(status);
        level = text("Mic off");
        box.addView(level);
        sound = control("Start sound alerts", v -> {
            if (worker != null) stopSound();
            else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                startSound();
            else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
        });
        box.addView(sound);
        sensitivity = control("Limit −25 dBFS", v -> {
            threshold = threshold == -25 ? -15 : threshold == -15 ? -35 : -25;
            sensitivity.setText("Limit " + threshold + " dBFS");
        });
        box.addView(sensitivity);
        box.addView(text("Tap limit to change it. −35 is most sensitive. Sound stays on this watch."));
        box.addView(text("Experimental impact check. Can miss falls or trigger during normal movement. No SOS."));
        motion = control("Start impact check", v -> {
            if (checking) stopMotion();
            else {
                movement = new Checks();
                checking = sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME);
                motion.setText(checking ? "Stop impact check" : "Sensor unavailable");
                updateScreen();
            }
        });
        if (accelerometer == null) {
            motion.setEnabled(false);
            motion.setText("No motion sensor");
        }
        box.addView(motion);
        box.addView(text("Monitoring keeps the screen on and stops when you leave. Uses extra battery."));
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(code, perms, grants);
        if (code == 1) {
            level.setText(grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED
                    ? "Ready. Tap Start." : "Allow mic access in Settings.");
        }
    }

    private void updateScreen() {
        scroll.setKeepScreenOn(worker != null || checking);
    }

    @SuppressLint("MissingPermission")
    private void startSound() {
        Thread task = new Thread(() -> {
            Thread owner = Thread.currentThread();
            AudioRecord recorder = null;
            try {
                int min = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT);
                if (min <= 0) throw new IllegalStateException();
                recorder = new AudioRecord(MediaRecorder.AudioSource.MIC, 16000,
                        AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(6400, min));
                short[] data = new short[1600];
                Checks audio = new Checks();
                recorder.startRecording();
                if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING)
                    throw new IllegalStateException();
                int i = 0;
                while (worker == owner) {
                    int n = recorder.read(data, 0, data.length);
                    if (n <= 0) throw new IllegalStateException();
                    double db = Checks.level(data, n);
                    boolean buzz = audio.loud(db, threshold, SystemClock.elapsedRealtime());
                    if (buzz || i++ % 4 == 0) runOnUiThread(() -> {
                        if (worker != owner) return;
                        level.setText((buzz ? "Loud! " : "Mic ") + Math.round(db) + " dBFS");
                        if (buzz) vibrate(350);
                    });
                }
            } catch (RuntimeException e) {
                runOnUiThread(() -> {
                    if (worker == owner) {
                        stopSound();
                        level.setText("Mic unavailable");
                    }
                });
            } finally {
                if (recorder != null) recorder.release();
            }
        }, "watch-level");
        worker = task;
        sound.setText("Stop sound alerts");
        level.setText("Starting mic");
        updateScreen();
        task.start();
    }

    private void vibrate(int ms) {
        Vibrator motor = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (motor != null && motor.hasVibrator())
            motor.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    private void stopSound() {
        worker = null;
        sound.setText("Start sound alerts");
        level.setText("Mic off");
        updateScreen();
    }

    private void stopMotion() {
        checking = false;
        sensors.unregisterListener(this);
        if (accelerometer != null) motion.setText("Start impact check");
        updateScreen();
    }

    @Override public void onSensorChanged(SensorEvent event) {
        if (!checking) return;
        float[] a = event.values;
        double g = Math.sqrt(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]) / SensorManager.GRAVITY_EARTH;
        if (movement.sample(g, event.timestamp / 1000000L)) {
            stopMotion();
            vibrate(900);
            status.setText("Impact · Are you OK? No SOS sent. Tap to dismiss.");
            scroll.scrollTo(0, 0);
            status.setOnClickListener(v -> {
                status.setText("MY-EAR");
                status.setOnClickListener(null);
            });
        }
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override protected void onPause() {
        stopSound();
        stopMotion();
        super.onPause();
    }
}
