package cn.toside.music.mobile.shizuku;

import android.content.pm.PackageManager;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

import java.io.InputStream;
import java.lang.reflect.Method;

import rikka.shizuku.Shizuku;

public class ShizukuHelperModule extends ReactContextBaseJavaModule {
  public static final String NAME = "ShizukuHelper";
  private static final int REQUEST_CODE = 0x5A17;

  private Promise pendingPermission = null;
  private Shizuku.OnRequestPermissionResultListener permissionListener = null;

  public ShizukuHelperModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return NAME;
  }

  // pingBinder 为 false 说明没装 Shizuku 或服务没启动
  @ReactMethod
  public void isAvailable(Promise promise) {
    try {
      promise.resolve(Shizuku.pingBinder());
    } catch (Throwable e) {
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void checkPermission(Promise promise) {
    try {
      promise.resolve(Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED);
    } catch (Throwable e) {
      promise.resolve(false);
    }
  }

  // v11 之后授权结果走 listener 回调，不需要 Activity.onRequestPermissionsResult
  @ReactMethod
  public void requestPermission(Promise promise) {
    try {
      if (Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED) {
        promise.resolve(true);
        return;
      }
      if (pendingPermission != null) pendingPermission.resolve(false);
      pendingPermission = promise;
      if (permissionListener == null) {
        permissionListener = (requestCode, grantResult) -> {
          Promise target = pendingPermission;
          pendingPermission = null;
          if (target != null) target.resolve(grantResult == PackageManager.PERMISSION_GRANTED);
        };
        Shizuku.addRequestPermissionResultListener(permissionListener);
      }
      Shizuku.requestPermission(REQUEST_CODE);
    } catch (Throwable e) {
      pendingPermission = null;
      promise.reject("shizuku_permission_failed", e);
    }
  }

  // 剪贴板后台读取由 appops 管控，授权后用 shell 身份放开自身 uid 的 READ_CLIPBOARD
  @ReactMethod
  public void grantClipboardAccess(Promise promise) {
    try {
      String pkg = getReactApplicationContext().getPackageName();
      StringBuilder result = new StringBuilder();
      result.append(exec("appops set " + pkg + " READ_CLIPBOARD allow"));
      try {
        // 部分 ROM 只认这个权限，失败也不影响 appops 那条路
        result.append(exec("pm grant " + pkg + " android.permission.READ_CLIPBOARD_IN_BACKGROUND"));
      } catch (Throwable ignored) {}
      promise.resolve(result.toString());
    } catch (Throwable e) {
      promise.reject("shizuku_exec_failed", e);
    }
  }

  // 13.1.5 把 newProcess 改成了私有方法，只能反射调用
  private String exec(String command) throws Exception {
    Method newProcess = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
    newProcess.setAccessible(true);
    Process process = (Process) newProcess.invoke(null, new Object[]{new String[]{"sh", "-c", command}, null, null});
    if (process == null) throw new IllegalStateException("shizuku process unavailable");
    StringBuilder output = new StringBuilder();
    try (InputStream stream = process.getInputStream()) {
      byte[] buffer = new byte[512];
      int len;
      while ((len = stream.read(buffer)) > 0) output.append(new String(buffer, 0, len));
    }
    process.waitFor();
    return output.toString();
  }
}
