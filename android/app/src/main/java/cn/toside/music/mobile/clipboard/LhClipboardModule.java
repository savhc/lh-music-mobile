package cn.toside.music.mobile.clipboard;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.ArrayList;
import java.util.List;

public class LhClipboardModule extends ReactContextBaseJavaModule {
  public static final String NAME = "LhClipboard";
  private static final String CLIP_CHANGED_EVENT = "lhClipboardChanged";

  private ClipboardManager.OnPrimaryClipChangedListener clipListener = null;

  public LhClipboardModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return NAME;
  }

  private ClipboardManager getClipboardManager() {
    return (ClipboardManager) getReactApplicationContext().getSystemService(Context.CLIPBOARD_SERVICE);
  }

  // A single ClipData can carry several items. The community library only resolves
  // item 0, so clipboard content holding multiple links loses everything after the first.
  private List<String> readTexts(ClipboardManager manager) {
    List<String> texts = new ArrayList<>();
    try {
      if (manager == null || !manager.hasPrimaryClip()) return texts;
      ClipData clipData = manager.getPrimaryClip();
      for (int i = 0; clipData != null && i < clipData.getItemCount(); i++) {
        ClipData.Item item = clipData.getItemAt(i);
        CharSequence text = item.getText();
        // Non-text items (html / intent) need coercion, otherwise getText() is null
        if (text == null) text = item.coerceToText(getReactApplicationContext());
        if (text != null && text.length() > 0) texts.add(text.toString());
      }
    } catch (Exception ignored) {}
    return texts;
  }

  @ReactMethod
  public void getTexts(Promise promise) {
    try {
      promise.resolve(readTexts(getClipboardManager()));
    } catch (Exception e) {
      promise.reject("clipboard_read_failed", e);
    }
  }

  // 后台时能否读到内容取决于 READ_CLIPBOARD appop，普通应用只有前台可读
  @ReactMethod
  public void startWatch(Promise promise) {
    try {
      ClipboardManager manager = getClipboardManager();
      if (manager != null && clipListener == null) {
        clipListener = () -> {
          List<String> texts = readTexts(manager);
          if (texts.isEmpty()) return;
          WritableArray array = Arguments.createArray();
          for (String text : texts) array.pushString(text);
          getReactApplicationContext()
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit(CLIP_CHANGED_EVENT, array);
        };
        manager.addPrimaryClipChangedListener(clipListener);
      }
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("clipboard_watch_failed", e);
    }
  }

  @ReactMethod
  public void stopWatch(Promise promise) {
    try {
      ClipboardManager manager = getClipboardManager();
      if (manager != null && clipListener != null) {
        manager.removePrimaryClipChangedListener(clipListener);
        clipListener = null;
      }
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("clipboard_watch_failed", e);
    }
  }

  @ReactMethod
  public void addListener(String eventName) {
    // NativeEventEmitter 要求实现，事件通过 RCTDeviceEventEmitter 发送
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    // 同上
  }
}
