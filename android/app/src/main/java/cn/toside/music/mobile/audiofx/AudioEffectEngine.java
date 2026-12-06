package cn.toside.music.mobile.audiofx;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.audiofx.AudioEffect;
import android.media.audiofx.BassBoost;
import android.media.audiofx.DynamicsProcessing;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.audiofx.PresetReverb;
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
 * <p>只挂当前播放器的音频会话（sessionId > 0），不动全局输出会话 0。
 * 所有效果操作都在独立 HandlerThread 上串行执行，配置持久化到 SharedPreferences。
 *
 * <p>这里有几条不能改的约束，都是踩过坑之后定下来的：
 * <ul>
 *   <li>DynamicsProcessing 必须在构造时带真实频点：先用默认 0Hz 建出来再改 band，
 *       部分 ROM 不会重算滤波器系数，等效于 0Hz 截止，直接把声音滤没。</li>
 *   <li>效果链容量有限，辅助效果全开会把主 EQ 挤掉，所以限额创建。</li>
 *   <li>任何一步失败都要立刻关闭并释放，宁可没效果也不能静音。</li>
 * </ul>
 */
public final class AudioEffectEngine {
  private static final String TAG = "LxAudioEffect";
  private static final String PREF_NAME = "audio_effect";
  private static final String PREF_KEY = "config";

  /** 系统效果器优先级，太低会被其它音效应用抢走控制权 */
  private static final int PRIORITY = 1000;
  /**
   * 辅助效果数量上限。效果链总容量由 HAL 决定，4 个已经是普通机型的临界值，
   * 再多会把主 EQ 挤掉，所以宁可拒绝第 5 个也不放开来建。
   */
  private static final int MAX_AUX_EFFECTS = 4;
  /** 会话刚建立时 AudioTrack 还没稳定，立刻挂效果容易失败 */
  private static final long SESSION_APPLY_DELAY = 250L;

  public static final int BAND_COUNT = 10;
  /** 10 段均衡器的频段中心频率（Hz） */
  public static final float[] BAND_CUTOFFS = {
    31.25f, 62.5f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f,
  };
  /** 底层频段数候选，从细到粗依次尝试 */
  private static final int[] BAND_CANDIDATES = {31, 15, 10, 5};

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
    public String warning = null;
    public boolean controlLost = false;
    public boolean dynamicsSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P;
    public boolean equalizerSupported = true;
    public boolean bassSupported = true;
    public boolean virtualizerSupported = true;
    public boolean loudnessSupported = true;
    public boolean reverbSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.GINGERBREAD;

    Status copy() {
      Status status = new Status();
      status.sessionId = sessionId;
      status.attached = attached;
      status.eqMode = eqMode;
      status.bandCount = bandCount;
      status.error = error;
      status.warning = warning;
      status.controlLost = controlLost;
      status.dynamicsSupported = dynamicsSupported;
      status.equalizerSupported = equalizerSupported;
      status.bassSupported = bassSupported;
      status.virtualizerSupported = virtualizerSupported;
      status.loudnessSupported = loudnessSupported;
      status.reverbSupported = reverbSupported;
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
    public boolean reverbEnabled = false;
    /** 0 关闭，1 小房间 … 6 板式混响 */
    public int reverbPreset = 0;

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
        json.put("reverbEnabled", reverbEnabled);
        json.put("reverbPreset", reverbPreset);
      } catch (Throwable e) {
        Log.w(TAG, "序列化音效配置失败", e);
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
      config.reverbEnabled = json.optBoolean("reverbEnabled", false);
      config.reverbPreset = json.optInt("reverbPreset", 0);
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
  private final AudioManager audioManager;

  private volatile Config config;
  private volatile Status status = new Status();
  private volatile StatusListener statusListener;

  private volatile int sessionId = 0;
  private int attachedSessionId = 0;
  private boolean attached = false;
  private int auxCount = 0;
  /** 当前会话里高级均衡器已经试过并失败，别反复重建，等换会话再试 */
  private boolean dynamicsDisabled = false;

  private DynamicsProcessing dynamics;
  private Equalizer equalizer;
  private BassBoost bassBoost;
  private Virtualizer virtualizer;
  private LoudnessEnhancer loudness;
  private PresetReverb reverb;

  /**
   * 记录每个效果器是否已经处于 enabled 状态。
   * 部分 ROM 对已启用的效果再调 setEnabled(true) 会返回错误码，之前会把它当成失败
   * 直接释放并报错，表现就是低音/环绕时好时坏。
   */
  private boolean dynamicsActive = false;
  private boolean equalizerActive = false;
  private boolean bassActive = false;
  private boolean virtualizerActive = false;
  private boolean loudnessActive = false;
  private boolean reverbActive = false;

  private final Runnable pendingApply = () -> {
    try {
      apply();
    } catch (Throwable e) {
      fail(e);
    }
  };

  private final MusicManager.AudioSessionBus.Listener sessionListener;

  private AudioEffectEngine(Context context) {
    this.context = context.getApplicationContext();
    this.config = loadConfig();

    workerThread = new HandlerThread("LxAudioEffect");
    workerThread.start();
    handler = new Handler(workerThread.getLooper());
    audioManager = (AudioManager) this.context.getSystemService(Context.AUDIO_SERVICE);

    // 插拔耳机后输出路由变了要重新判断，否则环绕声会一直卡在“扬声器跳过”
    if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      try {
        audioManager.registerAudioDeviceCallback(new AudioManager.AudioDeviceCallback() {
          @Override
          public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
            handler.post(pendingApply);
          }

          @Override
          public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
            handler.post(pendingApply);
          }
        }, handler);
      } catch (Throwable e) {
        Log.w(TAG, "监听音频设备变化失败", e);
      }
    }

    // 播放器可能已经在放歌，先拿一次当前会话，避免等下次切换才生效
    sessionId = MusicManager.AudioSessionBus.getSessionId();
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
    setConfig(next, null);
  }

  /**
   * 配置改动按顺序在工作线程执行，onApplied 在该次应用完成后回调，
   * 让 JS 拿到的是最新状态而不是上一次的。
   */
  public void setConfig(Config next, Runnable onApplied) {
    config = next;
    saveConfig(next);
    handler.post(() -> {
      try {
        apply();
      } catch (Throwable e) {
        fail(e);
      }
      if (onApplied != null) onApplied.run();
    });
  }

  /** 仅释放音效，不修改持久化配置，下次会话建立时仍会恢复。 */
  public void release() {
    handler.post(this::shutdown);
  }

  private void handleSessionChanged(int id) {
    if (sessionId == id) return;
    sessionId = id;
    // 新会话可能换了输出设备，高级均衡器值得再试一次
    dynamicsDisabled = false;
    handler.removeCallbacks(pendingApply);
    // 会话刚切换时 AudioTrack 还在重建，稍等一下再挂效果
    handler.postDelayed(pendingApply, SESSION_APPLY_DELAY);
  }

  private void apply() {
    status.sessionId = sessionId;

    if (!config.enabled || sessionId <= 0) {
      shutdown();
      return;
    }

    ensureAttached();
    applyParameters();
  }

  private void fail(Throwable e) {
    Log.e(TAG, "音效应用失败", e);
    disableAndRelease();
    status.attached = false;
    status.eqMode = EQ_MODE_NONE;
    status.bandCount = 0;
    status.warning = null;
    status.error = describe(e);
    emitStatus();
  }

  private void shutdown() {
    disableAndRelease();
    status.attached = false;
    status.eqMode = EQ_MODE_NONE;
    status.bandCount = 0;
    status.error = null;
    status.warning = null;
    status.controlLost = false;
    emitStatus();
  }

  private void ensureAttached() {
    if (attached && attachedSessionId == sessionId && (dynamics != null || equalizer != null)) return;

    disableAndRelease();
    attachedSessionId = sessionId;

    if (isDynamicsSupported() && !dynamicsDisabled) {
      for (int bands : BAND_CANDIDATES) {
        try {
          dynamics = createDynamics(sessionId, bands);
          status.eqMode = EQ_MODE_DYNAMICS;
          status.bandCount = bands;
          status.dynamicsSupported = true;
          break;
        } catch (Throwable e) {
          Log.w(TAG, "DynamicsProcessing " + bands + " 段不可用: " + describe(e));
          dynamics = null;
        }
      }
      if (dynamics == null) {
        dynamicsDisabled = true;
        status.dynamicsSupported = false;
      }
    }

    if (dynamics == null) {
      try {
        equalizer = new Equalizer(PRIORITY, sessionId);
        equalizer.setEnabled(false);
        status.eqMode = EQ_MODE_EQUALIZER;
        status.bandCount = equalizer.getNumberOfBands();
        status.equalizerSupported = true;
      } catch (Throwable e) {
        status.equalizerSupported = false;
        throw new IllegalStateException("均衡器不可用：" + describe(e), e);
      }
    }

    attached = true;
  }

  private DynamicsProcessing createDynamics(int sid, int bands) {
    float[] cutoffs = cutoffsFor(bands);

    DynamicsProcessing.Config.Builder builder = new DynamicsProcessing.Config.Builder(
      DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
      2,
      true, bands,
      false, 0,
      false, 0,
      true
    );

    // 频点必须在构造时写死，构造完再改 band 在部分 ROM 上不生效
    DynamicsProcessing.Eq eq = new DynamicsProcessing.Eq(true, true, bands);
    for (int i = 0; i < bands; i++) {
      eq.setBand(i, new DynamicsProcessing.EqBand(true, cutoffs[i], 0f));
    }
    builder.setPreEqAllChannelsTo(eq);

    DynamicsProcessing.Limiter limiter = buildLimiter(false);
    builder.setLimiterByChannelIndex(0, limiter);
    builder.setLimiterByChannelIndex(1, limiter);

    DynamicsProcessing dp = new DynamicsProcessing(PRIORITY, sid, builder.build());
    dp.setEnabled(false);
    dp.setControlStatusListener((effect, granted) -> {
      status.controlLost = !granted;
      if (!granted) status.warning = "效果控制权被其它应用接管";
      emitStatus();
    });
    return dp;
  }

  private DynamicsProcessing.Limiter buildLimiter(boolean enabled) {
    return new DynamicsProcessing.Limiter(true, enabled, 0, 5f, 50f, 4f, -1f, 0f);
  }

  private void applyParameters() {
    StringBuilder errors = new StringBuilder();
    StringBuilder warnings = new StringBuilder();

    if (dynamics != null) {
      try {
        applyDynamics();
      } catch (Throwable e) {
        Log.e(TAG, "写入高级均衡器参数失败", e);
        append(errors, "高级均衡器失败：" + describe(e));
        // 参数写坏时链路可能已经异常，直接拆掉避免静音；
        // 同时标记本会话不再试高级均衡器，下次直接退到系统均衡器，免得反复重建
        releaseEffect(dynamics);
        dynamics = null;
        dynamicsActive = false;
        dynamicsDisabled = true;
        status.dynamicsSupported = false;
        attached = false;
        status.bandCount = 0;
        status.eqMode = EQ_MODE_NONE;
      }
    }

    if (dynamics == null && equalizer != null) {
      try {
        applyEqualizer();
      } catch (Throwable e) {
        Log.e(TAG, "写入系统均衡器参数失败", e);
        append(errors, "系统均衡器失败：" + describe(e));
        releaseEffect(equalizer);
        equalizer = null;
        attached = false;
        status.bandCount = 0;
        status.eqMode = EQ_MODE_NONE;
      }
    }

    if (dynamics != null || equalizer != null) {
      updateBassBoost(errors, warnings);
      updateVirtualizer(errors, warnings);
      updateLoudness(errors, warnings);
      updateReverb(errors, warnings);
    }

    status.attached = dynamics != null || equalizer != null;
    status.error = errors.length() > 0 ? errors.toString() : null;
    status.warning = warnings.length() > 0 ? warnings.toString() : null;
    emitStatus();
  }

  private void applyDynamics() {
    // 先启用再写参数：部分 ROM 在 disabled 状态下会丢掉第一次写入
    if (!dynamicsActive) {
      int rc = dynamics.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        throw new IllegalStateException("启用失败 rc=" + rc);
      }
      dynamicsActive = true;
    }
    // 控制权被别的应用抢走只做提示，不能因此拆掉 EQ，否则用户会觉得整个音效都失效了
    try {
      if (dynamics.hasControl()) {
        status.controlLost = false;
      } else {
        status.controlLost = true;
      }
    } catch (Throwable ignored) {
    }

    int bands = status.bandCount;
    float[] cutoffs = cutoffsFor(bands);
    DynamicsProcessing.Eq eq = new DynamicsProcessing.Eq(true, true, bands);
    for (int i = 0; i < bands; i++) {
      eq.setBand(i, new DynamicsProcessing.EqBand(true, cutoffs[i], sampleBand(cutoffs, i)));
    }
    dynamics.setPreEqAllChannelsTo(eq);
    dynamics.setInputGainAllChannelsTo(preampDb());
    dynamics.setLimiterAllChannelsTo(buildLimiter(config.limiterEnabled));
  }

  private void applyEqualizer() {
    if (!equalizerActive) {
      int rc = equalizer.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        throw new IllegalStateException("启用失败 rc=" + rc);
      }
      equalizerActive = true;
    }

    short[] range = equalizer.getBandLevelRange();
    short minLevel = range[0];
    short maxLevel = range[1];
    short bandCount = equalizer.getNumberOfBands();
    float preamp = preampDb();

    for (short band = 0; band < bandCount; band++) {
      float centerHz = equalizer.getCenterFreq(band) / 1000f;
      float gain = config.eqEnabled ? gainAt(centerHz) + preamp : 0f;
      gain = clamp(gain, minLevel / 100f, maxLevel / 100f);
      equalizer.setBandLevel(band, (short) Math.round(gain * 100f));
    }
  }

  private float preampDb() {
    return config.eqEnabled ? clamp(config.preampDb, -15f, 15f) : 0f;
  }

  /**
   * 把用户 10 段曲线映射到底层频段。
   * 一个底层频段覆盖 [low, high]，只在中心点取样会漏掉窄峰，所以两端各补一个采样点。
   */
  private float sampleBand(float[] cutoffs, int index) {
    if (!config.eqEnabled) return 0f;
    float low = index == 0 ? 20f : cutoffs[index - 1];
    float high = cutoffs[index];
    float center = (float) Math.sqrt(Math.max(20f, low) * high);
    float db = gainAt(center);
    float a = gainAt(low + (high - low) * 0.06f);
    float b = gainAt(high - (high - low) * 0.06f);
    if (Math.abs(a) > Math.abs(db)) db = a;
    if (Math.abs(b) > Math.abs(db)) db = b;
    return clamp(db, -15f, 15f);
  }

  /** 按对数频率在 10 段增益之间插值 */
  private float gainAt(float frequencyHz) {
    if (frequencyHz <= BAND_CUTOFFS[0]) return config.bands[0];
    if (frequencyHz >= BAND_CUTOFFS[BAND_COUNT - 1]) return config.bands[BAND_COUNT - 1];

    int index = 0;
    while (index < BAND_COUNT - 2 && BAND_CUTOFFS[index + 1] < frequencyHz) index++;

    float low = BAND_CUTOFFS[index];
    float high = BAND_CUTOFFS[index + 1];
    float ratio = (float) (Math.log(frequencyHz / low) / Math.log(high / low));
    return config.bands[index] + (config.bands[index + 1] - config.bands[index]) * ratio;
  }

  private static float[] cutoffsFor(int bands) {
    if (bands == BAND_COUNT) return BAND_CUTOFFS.clone();
    float[] out = new float[bands];
    double lo = Math.log10(20.0);
    double hi = Math.log10(20000.0);
    for (int i = 0; i < bands; i++) {
      out[i] = (float) Math.pow(10, lo + (hi - lo) * (i + 1) / bands);
    }
    return out;
  }

  private boolean reserveAux(StringBuilder warnings) {
    if (auxCount >= MAX_AUX_EFFECTS) {
      append(warnings, "同时开启的效果过多，部分效果未启用");
      return false;
    }
    auxCount++;
    return true;
  }

  private void updateBassBoost(StringBuilder errors, StringBuilder warnings) {
    boolean want = config.enabled && config.bassEnabled;

    if (!want) {
      if (bassBoost != null && bassActive) {
        disableEffect(bassBoost);
        bassActive = false;
      }
      return;
    }

    if (bassBoost == null) {
      if (!reserveAux(warnings)) return;
      try {
        bassBoost = new BassBoost(PRIORITY, sessionId);
        bassBoost.setEnabled(false);
        bassActive = false;
      } catch (Throwable e) {
        bassBoost = null;
        auxCount = Math.max(0, auxCount - 1);
        status.bassSupported = false;
        append(errors, "低音增强不可用：" + describe(e));
        return;
      }
    }

    try {
      // 强度范围各机型不同，有的上限只有 100，直接写 500 会抛非法参数
      bassBoost.setStrength(clampStrength(config.bassStrength, bassBoost.getStrengthRange()));
    } catch (Throwable e) {
      Log.w(TAG, "设置低音强度失败: " + describe(e));
    }

    // 已经开着就不要再 enable 一次，重复启用部分 ROM 会返回错误码，进而被误判成失败
    if (bassActive) return;

    try {
      int rc = bassBoost.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        append(errors, "低音增强启用失败 rc=" + rc);
        releaseEffect(bassBoost);
        bassBoost = null;
        bassActive = false;
        auxCount = Math.max(0, auxCount - 1);
        return;
      }
      bassActive = true;
    } catch (Throwable e) {
      releaseEffect(bassBoost);
      bassBoost = null;
      bassActive = false;
      auxCount = Math.max(0, auxCount - 1);
      status.bassSupported = false;
      append(errors, "低音增强失败：" + describe(e));
    }
  }

  private void updateVirtualizer(StringBuilder errors, StringBuilder warnings) {
    boolean want = config.enabled && config.virtualizerEnabled;

    // 虚拟环绕依赖双声道输出，扬声器上启用后不少 ROM 会直接把整条输出弄成静音。
    // 这里直接释放并归还名额，只 disable 会一直占着效果链
    if (want && !isHeadsetOutput()) {
      if (virtualizer != null) {
        releaseEffect(virtualizer);
        virtualizer = null;
        virtualizerActive = false;
        auxCount = Math.max(0, auxCount - 1);
      }
      append(warnings, "环绕声需要耳机输出，当前为扬声器，已跳过");
      return;
    }

    if (!want) {
      if (virtualizer != null && virtualizerActive) {
        disableEffect(virtualizer);
        virtualizerActive = false;
      }
      return;
    }

    if (virtualizer == null) {
      if (!reserveAux(warnings)) return;
      try {
        virtualizer = new Virtualizer(PRIORITY, sessionId);
        virtualizer.setEnabled(false);
        virtualizerActive = false;
      } catch (Throwable e) {
        virtualizer = null;
        auxCount = Math.max(0, auxCount - 1);
        status.virtualizerSupported = false;
        append(errors, "环绕声不可用：" + describe(e));
        return;
      }
    }

    try {
      virtualizer.setStrength(clampStrength(config.virtualizerStrength, virtualizer.getStrengthRange()));
    } catch (Throwable e) {
      Log.w(TAG, "设置环绕强度失败: " + describe(e));
    }

    if (virtualizerActive) return;

    try {
      int rc = virtualizer.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        append(errors, "环绕声启用失败 rc=" + rc);
        releaseEffect(virtualizer);
        virtualizer = null;
        virtualizerActive = false;
        auxCount = Math.max(0, auxCount - 1);
        return;
      }
      virtualizerActive = true;
    } catch (Throwable e) {
      releaseEffect(virtualizer);
      virtualizer = null;
      virtualizerActive = false;
      auxCount = Math.max(0, auxCount - 1);
      status.virtualizerSupported = false;
      append(errors, "环绕声失败：" + describe(e));
    }
  }

  private void updateLoudness(StringBuilder errors, StringBuilder warnings) {
    boolean want = config.enabled && config.loudnessEnabled;

    if (!want) {
      if (loudness != null && loudnessActive) {
        disableEffect(loudness);
        loudnessActive = false;
      }
      return;
    }

    if (loudness == null) {
      if (!reserveAux(warnings)) return;
      try {
        loudness = new LoudnessEnhancer(sessionId);
        loudness.setEnabled(false);
        loudnessActive = false;
      } catch (Throwable e) {
        loudness = null;
        auxCount = Math.max(0, auxCount - 1);
        status.loudnessSupported = false;
        append(errors, "响度增强不可用：" + describe(e));
        return;
      }
    }

    try {
      loudness.setTargetGain((int) clamp(config.loudnessGainMb, 0, 1500));
    } catch (Throwable e) {
      Log.w(TAG, "设置响度增益失败: " + describe(e));
    }

    if (loudnessActive) return;

    try {
      int rc = loudness.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        append(errors, "响度增强启用失败 rc=" + rc);
        releaseEffect(loudness);
        loudness = null;
        loudnessActive = false;
        auxCount = Math.max(0, auxCount - 1);
        return;
      }
      loudnessActive = true;
    } catch (Throwable e) {
      releaseEffect(loudness);
      loudness = null;
      loudnessActive = false;
      auxCount = Math.max(0, auxCount - 1);
      status.loudnessSupported = false;
      append(errors, "响度增强失败：" + describe(e));
    }
  }

  private void updateReverb(StringBuilder errors, StringBuilder warnings) {
    boolean want = config.enabled && config.reverbEnabled && config.reverbPreset > 0;

    if (!want) {
      if (reverb != null && reverbActive) {
        disableEffect(reverb);
        reverbActive = false;
      }
      return;
    }

    if (reverb == null) {
      if (!reserveAux(warnings)) return;
      try {
        reverb = new PresetReverb(PRIORITY, sessionId);
        reverb.setEnabled(false);
        reverbActive = false;
      } catch (Throwable e) {
        reverb = null;
        auxCount = Math.max(0, auxCount - 1);
        status.reverbSupported = false;
        append(errors, "混响不可用：" + describe(e));
        return;
      }
    }

    try {
      reverb.setPreset((short) clamp(config.reverbPreset, 1, 6));
    } catch (Throwable e) {
      Log.w(TAG, "设置混响预设失败: " + describe(e));
    }

    if (reverbActive) return;

    try {
      int rc = reverb.setEnabled(true);
      if (rc != AudioEffect.SUCCESS) {
        append(errors, "混响启用失败 rc=" + rc);
        releaseEffect(reverb);
        reverb = null;
        reverbActive = false;
        auxCount = Math.max(0, auxCount - 1);
        return;
      }
      reverbActive = true;
    } catch (Throwable e) {
      releaseEffect(reverb);
      reverb = null;
      reverbActive = false;
      auxCount = Math.max(0, auxCount - 1);
      status.reverbSupported = false;
      append(errors, "混响失败：" + describe(e));
    }
  }

  /**
   * 先全部关闭再统一释放。
   * 有些 ROM 在播放中直接 release 会把 AudioTrack 留在静音状态，先 setEnabled(false) 能降低概率。
   */
  private void disableAndRelease() {
    attached = false;
    attachedSessionId = 0;
    auxCount = 0;
    dynamicsActive = false;
    equalizerActive = false;
    bassActive = false;
    virtualizerActive = false;
    loudnessActive = false;
    reverbActive = false;

    disableEffect(dynamics);
    disableEffect(equalizer);
    disableEffect(bassBoost);
    disableEffect(virtualizer);
    disableEffect(loudness);
    disableEffect(reverb);

    releaseOnly(dynamics);
    releaseOnly(equalizer);
    releaseOnly(bassBoost);
    releaseOnly(virtualizer);
    releaseOnly(loudness);
    releaseOnly(reverb);

    dynamics = null;
    equalizer = null;
    bassBoost = null;
    virtualizer = null;
    loudness = null;
    reverb = null;
  }

  private static void disableEffect(AudioEffect effect) {
    if (effect == null) return;
    try {
      effect.setEnabled(false);
    } catch (Throwable ignored) {
    }
  }

  private static void releaseOnly(AudioEffect effect) {
    if (effect == null) return;
    try {
      effect.release();
    } catch (Throwable ignored) {
    }
  }

  private static void releaseEffect(AudioEffect effect) {
    disableEffect(effect);
    releaseOnly(effect);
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
      Log.w(TAG, "读取音效配置失败", e);
    }
    return new Config();
  }

  private void saveConfig(Config value) {
    try {
      prefs().edit().putString(PREF_KEY, value.toJson().toString()).apply();
    } catch (Throwable e) {
      Log.w(TAG, "保存音效配置失败", e);
    }
  }

  private SharedPreferences prefs() {
    return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
  }

  private static void append(StringBuilder builder, String text) {
    if (builder.length() > 0) builder.append("；");
    builder.append(text);
  }

  /** 当前输出是否走耳机/蓝牙/USB，扬声器下不适合开虚拟环绕 */
  private boolean isHeadsetOutput() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
    try {
      AudioManager manager = audioManager;
      if (manager == null) return true;
      for (AudioDeviceInfo device : manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
        switch (device.getType()) {
          case AudioDeviceInfo.TYPE_WIRED_HEADSET:
          case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
          case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
          case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
          case AudioDeviceInfo.TYPE_USB_DEVICE:
          case AudioDeviceInfo.TYPE_USB_ACCESSORY:
          case AudioDeviceInfo.TYPE_USB_HEADSET:
            return true;
          default:
            break;
        }
      }
    } catch (Throwable e) {
      Log.w(TAG, "读取音频输出设备失败", e);
      // 判断不出来就不拦，交给 setEnabled 的返回码兜底
      return true;
    }
    return false;
  }

  /**
   * 强度范围每个机型都可能不同（有的上限 100，有的 1000），
   * 直接用固定 0-1000 会抛非法参数，必须按设备返回的区间收敛
   */
  private static short clampStrength(int value, short[] range) {
    int min = range != null && range.length > 1 ? range[0] : 0;
    int max = range != null && range.length > 1 ? range[1] : 1000;
    if (max <= min) return (short) clamp(value, 0, 1000);
    // 界面上的强度按 0-1000 语义给，设备区间不是 1000 时按比例映射，
    // 直接 clamp 会把 500 变成 100（满强度），听起来就是低音糊成一团
    float ratio = clamp(value, 0, 1000) / 1000f;
    return (short) (min + (max - min) * ratio);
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
