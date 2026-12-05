package cn.toside.music.mobile.audiofx;

import android.os.Build;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

public class AudioEffectModule extends ReactContextBaseJavaModule {
  public static final String EVENT_NAME = "audio-effect-status";

  private final ReactApplicationContext reactContext;
  private final AudioEffectEngine engine;

  AudioEffectModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    this.engine = AudioEffectEngine.getInstance(reactContext);
    this.engine.setStatusListener(status -> emitStatus(status));
  }

  @Override
  public String getName() {
    return "AudioEffectModule";
  }

  // Android 上 NativeEventEmitter 不会回调这两个方法，保留只是为了不触发 RN 的兼容警告
  @ReactMethod
  public void addListener(String eventName) {
  }

  @ReactMethod
  public void removeListeners(Integer count) {
  }

  @ReactMethod
  public void getCapabilities(Promise promise) {
    WritableMap result = Arguments.createMap();
    result.putBoolean("dynamics", AudioEffectEngine.isDynamicsSupported());
    result.putBoolean("equalizer", true);
    result.putBoolean("bassBoost", true);
    result.putBoolean("virtualizer", true);
    result.putBoolean("loudnessEnhancer", true);
    result.putBoolean("reverb", Build.VERSION.SDK_INT >= Build.VERSION_CODES.GINGERBREAD);
    result.putInt("androidSdk", Build.VERSION.SDK_INT);
    promise.resolve(result);
  }

  @ReactMethod
  public void getStatus(Promise promise) {
    promise.resolve(statusToMap(engine.getStatus()));
  }

  /**
   * 配置在工作线程串行应用，应用到哪一步就把哪一步的状态回给 JS，
   * 否则界面拿到的永远是上一次的旧状态。
   */
  @ReactMethod
  public void setConfig(ReadableMap map, Promise promise) {
    try {
      AudioEffectEngine.Config config = parseConfig(map);
      engine.setConfig(config, () -> {
        try {
          promise.resolve(statusToMap(engine.getStatus()));
        } catch (Throwable ignored) {
        }
      });
    } catch (Throwable e) {
      promise.reject("audio_effect_set_config_failed", e);
    }
  }

  @ReactMethod
  public void release(Promise promise) {
    engine.release();
    promise.resolve(null);
  }

  private void emitStatus(AudioEffectEngine.Status status) {
    if (!reactContext.hasActiveReactInstance()) return;
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
      .emit(EVENT_NAME, statusToMap(status));
  }

  private static AudioEffectEngine.Config parseConfig(ReadableMap map) {
    AudioEffectEngine.Config config = new AudioEffectEngine.Config();
    if (map.hasKey("enabled")) config.enabled = map.getBoolean("enabled");
    if (map.hasKey("eqEnabled")) config.eqEnabled = map.getBoolean("eqEnabled");
    if (map.hasKey("bands")) {
      ReadableArray bands = map.getArray("bands");
      if (bands != null) {
        for (int i = 0; i < AudioEffectEngine.BAND_COUNT && i < bands.size(); i++) {
          config.bands[i] = (float) bands.getDouble(i);
        }
      }
    }
    if (map.hasKey("preampDb")) config.preampDb = (float) map.getDouble("preampDb");
    if (map.hasKey("bassEnabled")) config.bassEnabled = map.getBoolean("bassEnabled");
    if (map.hasKey("bassStrength")) config.bassStrength = map.getInt("bassStrength");
    if (map.hasKey("virtualizerEnabled")) config.virtualizerEnabled = map.getBoolean("virtualizerEnabled");
    if (map.hasKey("virtualizerStrength")) config.virtualizerStrength = map.getInt("virtualizerStrength");
    if (map.hasKey("loudnessEnabled")) config.loudnessEnabled = map.getBoolean("loudnessEnabled");
    if (map.hasKey("loudnessGainMb")) config.loudnessGainMb = map.getInt("loudnessGainMb");
    if (map.hasKey("limiterEnabled")) config.limiterEnabled = map.getBoolean("limiterEnabled");
    if (map.hasKey("reverbEnabled")) config.reverbEnabled = map.getBoolean("reverbEnabled");
    if (map.hasKey("reverbPreset")) config.reverbPreset = map.getInt("reverbPreset");
    return config;
  }

  private static WritableMap statusToMap(AudioEffectEngine.Status status) {
    WritableMap result = Arguments.createMap();
    result.putInt("sessionId", status.sessionId);
    result.putBoolean("attached", status.attached);
    result.putString("eqMode", status.eqMode);
    result.putInt("bandCount", status.bandCount);
    if (status.error == null) result.putNull("error");
    else result.putString("error", status.error);
    if (status.warning == null) result.putNull("warning");
    else result.putString("warning", status.warning);
    result.putBoolean("controlLost", status.controlLost);
    result.putBoolean("dynamicsSupported", status.dynamicsSupported);
    result.putBoolean("equalizerSupported", status.equalizerSupported);
    result.putBoolean("bassSupported", status.bassSupported);
    result.putBoolean("virtualizerSupported", status.virtualizerSupported);
    result.putBoolean("loudnessSupported", status.loudnessSupported);
    result.putBoolean("reverbSupported", status.reverbSupported);
    return result;
  }
}
