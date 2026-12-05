package cn.toside.music.mobile.clipboard;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

import java.util.ArrayList;
import java.util.List;

public class LhClipboardModule extends ReactContextBaseJavaModule {
  public static final String NAME = "LhClipboard";

  public LhClipboardModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return NAME;
  }

  // A single ClipData can carry several items. The community library only resolves
  // item 0, so clipboard content holding multiple links loses everything after the first.
  @ReactMethod
  public void getTexts(Promise promise) {
    try {
      ClipboardManager manager = (ClipboardManager) getReactApplicationContext().getSystemService(Context.CLIPBOARD_SERVICE);
      List<String> texts = new ArrayList<>();
      if (manager != null && manager.hasPrimaryClip()) {
        ClipData clipData = manager.getPrimaryClip();
        for (int i = 0; clipData != null && i < clipData.getItemCount(); i++) {
          ClipData.Item item = clipData.getItemAt(i);
          CharSequence text = item.getText();
          // Non-text items (html / intent) need coercion, otherwise getText() is null
          if (text == null) text = item.coerceToText(getReactApplicationContext());
          if (text != null && text.length() > 0) texts.add(text.toString());
        }
      }
      promise.resolve(texts);
    } catch (Exception e) {
      promise.reject("clipboard_read_failed", e);
    }
  }
}
