package cn.toside.music.mobile.audiofx;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.audiofx.AudioEffect;
import android.media.audiofx.BassBoost;
import android.media.audiofx.DynamicsProcessing;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.audiofx.Virtualizer;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;

import com.guichaguri.trackplayer.service.MusicManager;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 音效引擎。
 *
 * 只挂载到当前播放器的音频会话（sessionId > 0），绝不使用全局输出会话 0。
 * 所有效果操作都在独立的 HandlerThread 上串行执行，配置会持久化到
 * SharedPreferences，进程/服务重启后会自动恢复。
 */
public final class AudioEffectEngine {
  private static final String TAG = "LxAudioEffect";
  private static final String PREF_NAME = "audio_effect";
  private static final String PREF_KEY = "config";

  public static final int BAND_COUNT = 10;
  /** 10 段均衡器的频段中心频率（Hz） */
  public static final float[] BAND_CUTOFFS = {
    31.25f, 62.5f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f,
  };

  public static final String EQ_MODE_NONE = "none";
  public static final String EQ_MODE_DYNAMICS = "dynamics";
  public static final String EQ_MODE_EQUALIZER = "equalizer";

  public interface StatusListener {
    void onStatus(Status status);
  }

  public static final class Status {
    public int sessionId = 0;
    public boolean attached = false;
    public String eqMode = EQ_MODE_NONE;
    public int bandCount = 0;
    public String error = null;
    public boolean dynamicsSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P;
    public boolean equalizerSupported = true;
    public boolean bassSupported = true;
    public boolean virtualizerSupported = true;
    public boolean loudnessSupported = true;

    Status copy() {
      Status status = new Status();
      status.sessionId = sessionId;
      status.attached = attached;
      status.eqMode = eqMode;
      status.bandCount = bandCount;
      status.error = error;
      status.dynamicsSupported = dynamicsSupported;
      status.equalizerSupported = equalizerSupported;
      status.bassSupported = bassSupported;
      status.virtualizerSupported = virtualizerSupported;
      status.loudnessSupported = loudnessSupported;
      return status;
    }
  }

  public static final class Config {
    public boolean enabled = false;
    public boolean eqEnabled = true;
    public float[] bands = new float[BAND_COUNT];
    public float preampDb = 0f;
    public boolean bassEnabled = false;
    public int bassStrength = 500;
    public boolean virtualizerEnabled = false;
    public int virtualizerStrength = 500;
    public boolean loudnessEnabled = false;
    public int loudnessGainMb = 300;
    public boolean limiterEnabled = true;

    JSONObject toJson() {
      JSONObject json = new JSONObject();
      try {
        json.put("enabled", enabled);
        json.put("eqEnabled", eqEnabled);
        JSONArray array = new JSONArray();
        for (float band : bands) array.put(band);
        json.put("bands", array);
        json.put("preampDb", preampDb);
        json.put("bassEnabled", bassEnabled);
        json.put("bassStrength", bassStrength);
        json.put("virtualizerEnabled", virtualizerEnabled);
        json.put("virtualizerStrength", virtualizerStrength);
        json.put("loudnessEnabled", loudnessEnabled);
        json.put("loudnessGainMb", loudnessGainMb);
        json.put("limiterEnabled", limiterEnabled);
      } catch (Throwable e) {
        Log.w(TAG, "serialize config failed", e);
      }
      return json;
    }

    static Config fromJson(JSONObject json) {
      Config config = new Config();
      config.enabled = json.optBoolean("enabled", false);
      config.eqEnabled = json.optBoolean("eqEnabled", true);
      JSONArray array = json.optJSONArray("bands");
      for (int i = 0; i < BAND_COUNT; i++) {
        config.bands[i] = array == null ? 0f : (float) array.optDouble(i, 0f);
      }
      config.preampDb = (float) json.optDouble("preampDb", 0f);
      config.bassEnabled = json.optBoolean("bassEnabled", false);
      config.bassStrength = json.optInt("bassStrength", 500);
      config.virtualizerEnabled = json.optBoolean("virtualizerEnabled", false);
      config.virtualizerStrength = json.optInt("virtualizerStrength", 500);
      config.loudnessEnabled = json.optBoolean("loudnessEnabled", false);
      config.loudnessGainMb = json.optInt("loudnessGainMb", 300);
      config.limiterEnabled = json.optBoolean("limiterEnabled", true);
      return config;
    }
  }

  private static volatile AudioEffectEngine instance;

  public static AudioEffectEngine getInstance(Context context) {
    AudioEffectEngine result = instance;
    if (result == null) {
      synchronized (AudioEffectEngine.class) {
        result = instance;
        if (result == null) {
          result = new AudioEffectEngine(context);
          instance = result;
        }
      }
    }
    return result;
  }

  public static boolean isDynamicsSupported() {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P;
  }

  private final Context context;
  private final HandlerThread workerThread;
  private final Handler handler;

  private volatile Config config;
  private volatile Status status = new Status();
  private volatile StatusListener statusListener;

  private int sessionId = 0;
  private int attachedSessionId = 0;
  private boolean attached = false;

  private DynamicsProcessing dynamics;
  private Equalizer equalizer;
  private BassBoost bassBoost;
  private Virtualizer virtualizer;
  private LoudnessEnhancer loudness;

  private final MusicManager.AudioSessionBus.Listener sessionListener;

  private AudioEffectEngine(Context context) {
    this.context = context.getApplicationContext();
    this.config = loadConfig();

    workerThread = new HandlerThread("LxAudioEffect");
    workerThread.start();
    handler = new Handler(workerThread.getLooper());

    sessionListener = id -> handler.post(() -> handleSessionChanged(id));
    MusicManager.AudioSessionBus.addListener(sessionListener);
  }

  public void setStatusListener(StatusListener listener) {
    this.statusListener = listener;
    if (listener != null) {
      handler.post(() -> {
        StatusListener current = this.statusListener;
        if (current != null) current.onStatus(status.copy());
      });
    }
  }

  public Status getStatus() {
    return status.copy();
  }

  public void setConfig(Config next) {
    config = next;
    saveConfig(next);
    handler.post(this::apply);
  }

  /** 仅释放音效，不修改持久化配置，下次会话建立时仍会恢复。 */
  public void release() {
    handler.post(() -> {
      releaseEffects();
      status.attached = false;
      status.eqMode = EQ_MODE_NONE;
      status.bandCount = 0;
      emitStatus();
    });
  }

  private void handleSessionChanged(int id) {
    if (sessionId == id) return;
    sessionId = id;
    apply();
  }

  private void apply() {
    status.sessionId = sessionId;

    if (!config.enabled || sessionId <= 0) {
      releaseEffects();
      status.attached = false;
      status.eqMode = EQ_MODE_NONE;
      status.bandCount = 0;
      status.error = null;
      emitStatus();
      return;
    }

    try {
      ensureAttached();
    } catch (Throwable e) {
      Log.e(TAG, "attach audio effects failed", e);
      status.attached = false;
      status.error = describe(e);
      releaseEffects();
      emitStatus();
      return;
    }

    applyParameters();
    status.attached = true;
    emitStatus();
  }

  private void ensureAttached() {
    if (attached && attachedSessionId == sessionId) return;

    releaseEffects();
    attachedSessionId = sessionId;
    attached = true;

    if (isDynamicsSupported()) {
      try {
        dynamics = createDynamics(sessionId);
        status.eqMode = EQ_MODE_DYNAMICS;
        status.bandCount = BAND_COUNT;
        status.dynamicsSupported = true;
      } catch (Throwable e) {
        Log.w(TAG, "DynamicsProcessing unavailable: " + describe(e));
        dynamics = null;
        status.dynamicsSupported = false;
      }
    }

    if (dynamics == null) {
      equalizer = new Equalizer(0, sessionId);
      equalizer.setEnabled(false);
      status.eqMode = EQ_MODE_EQUALIZER;
      status.bandCount = equalizer.getNumberOfBands();
      status.equalizerSupported = true;
    }
  }

  private static DynamicsProcessing createDynamics(int sid) {
    DynamicsProcessing.Config config = new DynamicsProcessing.Config.Builder(
      DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
      2,
      true, BAND_COUNT,
      false, 0,
      false, 0,
      true
    ).build();
    return new DynamicsProcessing(0, sid, config);
  }

  private void applyParameters() {
    String error = null;
    float preamp = config.eqEnabled ? clamp(config.preampDb, -15f, 15f) : 0f;

    if (dynamics != null) {
      try {
        dynamics.setInputGainAllChannelsTo(preamp);
        for (int i = 0; i < BAND_COUNT; i++) {
          float gain = config.eqEnabled ? clamp(config.bands[i], -15f, 15f) : 0f;
          dynamics.setPreEqBandAllChannelsTo(i, new DynamicsProcessing.EqBand(true, BAND_CUTOFFS[i], gain));
        }
        dynamics.setLimiterAllChannelsTo(new DynamicsProcessing.Limiter(
          true, config.limiterEnabled, 0, 5f, 50f, 4f, -1f, 0f));
        dynamics.setEnabled(true);
      } catch (Throwable e) {
        Log.e(TAG, "apply DynamicsProcessing failed", e);
        error = describe(e);
      }
    } else if (equalizer != null) {
      try {
        applyEqualizer(preamp);
        equalizer.setEnabled(true);
      } catch (Throwable e) {
        Log.e(TAG, "apply Equalizer failed", e);
        error = describe(e);
      }
    }

    error = updateBassBoost(error);
    error = updateVirtualizer(error);
    error = updateLoudness(error);
    status.error = error;
  }

  private void applyEqualizer(float preampDb) {
    short[] range = equalizer.getBandLevelRange();
    short minLevel = range[0];
    short maxLevel = range[1];
    short bandCount = equalizer.getNumberOfBands();

    for (short band = 0; band < bandCount; band++) {
      float centerHz = equalizer.getCenterFreq(band) / 1000f;
      float gain = config.eqEnabled ? interpolateGain(centerHz) + preampDb : 0f;
      float minDb = minLevel / 100f;
      float maxDb = maxLevel / 100f;
      gain = clamp(gain, minDb, maxDb);
      equalizer.setBandLevel(band, (short) Math.round(gain * 100f));
    }
  }

  private float interpolateGain(float frequencyHz) {
    if (frequencyHz <= BAND_CUTOFFS[0]) return config.bands[0];
    if (frequencyHz >= BAND_CUTOFFS[BAND_COUNT - 1]) return config.bands[BAND_COUNT - 1];

    int index = 0;
    while (index < BAND_COUNT - 2 && BAND_CUTOFFS[index + 1] < frequencyHz) index++;

    float low = BAND_CUTOFFS[index];
    float high = BAND_CUTOFFS[index + 1];
    float ratio = (float) (Math.log(frequencyHz / low) / Math.log(high / low));
    return config.bands[index] + (config.bands[index + 1] - config.bands[index]) * ratio;
  }

  private String updateBassBoost(String error) {
    boolean use = config.enabled && config.bassEnabled;
    try {
      if (use && bassBoost == null) bassBoost = new BassBoost(0, sessionId);
      if (bassBoost != null) {
        if (use) {
          bassBoost.setStrength((short) clamp(config.bassStrength, 0, 1000));
          bassBoost.setEnabled(true);
        } else {
          bassBoost.setEnabled(false);
        }
      }
      return error;
    } catch (Throwable e) {
      Log.w(TAG, "BassBoost failed: " + describe(e));
      releaseEffect(bassBoost);
      bassBoost = null;
      status.bassSupported = false;
      return error != null ? error : describe(e);
    }
  }

  private String updateVirtualizer(String error) {
    boolean use = config.enabled && config.virtualizerEnabled;
    try {
      if (use && virtualizer == null) virtualizer = new Virtualizer(0, sessionId);
      if (virtualizer != null) {
        if (use) {
          virtualizer.setStrength((short) clamp(config.virtualizerStrength, 0, 1000));
          virtualizer.setEnabled(true);
        } else {
          virtualizer.setEnabled(false);
        }
      }
      return error;
    } catch (Throwable e) {
      Log.w(TAG, "Virtualizer failed: " + describe(e));
      releaseEffect(virtualizer);
      virtualizer = null;
      status.virtualizerSupported = false;
      return error != null ? error : describe(e);
    }
  }

  private String updateLoudness(String error) {
    boolean use = config.enabled && config.loudnessEnabled;
    try {
      if (use && loudness == null) loudness = new LoudnessEnhancer(sessionId);
      if (loudness != null) {
        if (use) {
          loudness.setTargetGain((int) clamp(config.loudnessGainMb, 0, 1500));
          loudness.setEnabled(true);
        } else {
          loudness.setEnabled(false);
        }
      }
      return error;
    } catch (Throwable e) {
      Log.w(TAG, "LoudnessEnhancer failed: " + describe(e));
      releaseEffect(loudness);
      loudness = null;
      status.loudnessSupported = false;
      return error != null ? error : describe(e);
    }
  }

  private void releaseEffects() {
    attached = false;
    attachedSessionId = 0;

    releaseEffect(dynamics);
    dynamics = null;
    releaseEffect(equalizer);
    equalizer = null;
    releaseEffect(bassBoost);
    bassBoost = null;
    releaseEffect(virtualizer);
    virtualizer = null;
    releaseEffect(loudness);
    loudness = null;
  }

  private static void releaseEffect(AudioEffect effect) {
    if (effect == null) return;
    try {
      effect.setEnabled(false);
    } catch (Throwable ignored) {
    }
    try {
      effect.release();
    } catch (Throwable ignored) {
    }
  }

  private void emitStatus() {
    StatusListener listener = statusListener;
    if (listener != null) listener.onStatus(status.copy());
  }

  private Config loadConfig() {
    try {
      String json = prefs().getString(PREF_KEY, null);
      if (json != null) return Config.fromJson(new JSONObject(json));
    } catch (Throwable e) {
      Log.w(TAG, "load audio effect config failed", e);
    }
    return new Config();
  }

  private void saveConfig(Config value) {
    try {
      prefs().edit().putString(PREF_KEY, value.toJson().toString()).apply();
    } catch (Throwable e) {
      Log.w(TAG, "save audio effect config failed", e);
    }
  }

  private SharedPreferences prefs() {
    return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
  }

  private static float clamp(float value, float min, float max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  private static int clamp(int value, int min, int max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  private static String describe(Throwable e) {
    String message = e.getMessage();
    return message != null && !message.isEmpty() ? message : e.getClass().getSimpleName();
  }
}
