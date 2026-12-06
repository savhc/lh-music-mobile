package cn.toside.music.mobile.shizuku;

import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;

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
  private static final String SHIZUKU_PACKAGE = "moe.shizuku.privileged.api";

  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private Promise pendingPermission = null;

  /**
   * binder 由 Shizuku 服务端异步推送到 provider，应用刚启动时 pingBinder 往往还是 false。
   * 这里常驻监听，后续判断可用性时再配合短暂等待，避免误报“未安装”。
   */
  private final Shizuku.OnBinderReceivedListener binderReceivedListener = () -> {
  };
  private final Shizuku.OnBinderDeadListener binderDeadListener = () -> {
  };
  private final Shizuku.OnRequestPermissionResultListener permissionListener = (requestCode, grantResult) -> {
    Promise target = pendingPermission;
    pendingPermission = null;
    if (target != null) target.resolve(grantResult == PackageManager.PERMISSION_GRANTED);
  };

  public ShizukuHelperModule(ReactApplicationContext reactContext) {
    super(reactContext);
    try {
      Shizuku.addBinderReceivedListener(binderReceivedListener);
      Shizuku.addBinderDeadListener(binderDeadListener);
      Shizuku.addRequestPermissionResultListener(permissionListener);
    } catch (Throwable ignored) {
      // 没装 Shizuku 时这些调用会抛异常，保持静默，由 isAvailable 统一告诉 JS
    }
  }

  @Override
  public String getName() {
    return NAME;
  }

  @Override
  public void invalidate() {
    try {
      Shizuku.removeBinderReceivedListener(binderReceivedListener);
      Shizuku.removeBinderDeadListener(binderDeadListener);
      Shizuku.removeRequestPermissionResultListener(permissionListener);
    } catch (Throwable ignored) {
    }
    super.invalidate();
  }

  /** 服务是否连上（binder 已收到） */
  @ReactMethod
  public void isAvailable(Promise promise) {
    promise.resolve(waitForBinder(1200));
  }

  /** Shizuku 应用是否已安装，用来区分“没装”和“装了但服务没启动” */
  @ReactMethod
  public void isInstalled(Promise promise) {
    try {
      getReactApplicationContext().getPackageManager().getPackageInfo(SHIZUKU_PACKAGE, 0);
      promise.resolve(true);
    } catch (Throwable e) {
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void checkPermission(Promise promise) {
    try {
      if (!Shizuku.pingBinder()) {
        promise.resolve(false);
        return;
      }
      promise.resolve(Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED);
    } catch (Throwable e) {
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void requestPermission(Promise promise) {
    try {
      if (!waitForBinder(1500)) {
        // binder 没到就弹不出授权框，返回 false 让界面提示去启动 Shizuku 服务
        promise.resolve(false);
        return;
      }
      if (Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED) {
        promise.resolve(true);
        return;
      }
      if (Shizuku.shouldShowRequestPermissionRationale()) {
        // 拒绝过之后 Shizuku 不再弹窗，只能在 Shizuku 应用里手动授权
        promise.resolve(false);
        return;
      }

      Promise previous = pendingPermission;
      pendingPermission = promise;
      if (previous != null) previous.resolve(false);

      // 会拉起 Shizuku 的授权页，必须在主线程
      mainHandler.post(() -> {
        try {
          Shizuku.requestPermission(REQUEST_CODE);
        } catch (Throwable e) {
          Promise target = pendingPermission;
          pendingPermission = null;
          if (target != null) target.resolve(false);
        }
      });
    } catch (Throwable e) {
      pendingPermission = null;
      promise.reject("shizuku_permission_failed", e);
    }
  }

  // 剪贴板后台读取由 appops 管控，授权后用 shell 身份放开自身 uid 的 READ_CLIPBOARD
  @ReactMethod
  public void grantClipboardAccess(Promise promise) {
    try {
      if (!waitForBinder(1500)) {
        promise.reject("shizuku_binder_unavailable", "Shizuku service is not connected");
        return;
      }
      String pkg = getReactApplicationContext().getPackageName();
      StringBuilder result = new StringBuilder();
      result.append(exec("appops set " + pkg + " READ_CLIPBOARD allow"));
      try {
        // 部分 ROM 只认这个权限，失败也不影响 appops 那条路
        result.append(exec("pm grant " + pkg + " android.permission.READ_CLIPBOARD_IN_BACKGROUND"));
      } catch (Throwable ignored) {
      }
      promise.resolve(result.toString());
    } catch (Throwable e) {
      promise.reject("shizuku_exec_failed", e);
    }
  }

  /** 等 binder 就绪，期间不阻塞 UI 线程（ReactMethod 跑在原生模块线程） */
  private boolean waitForBinder(long timeoutMs) {
    long deadline = System.currentTimeMillis() + timeoutMs;
    while (true) {
      try {
        if (Shizuku.pingBinder()) return true;
      } catch (Throwable e) {
        return false;
      }
      if (System.currentTimeMillis() >= deadline) return false;
      try {
        Thread.sleep(80);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        return false;
      }
    }
  }

  // 13.1.5 把 newProcess 改成了私有方法，只能反射调用
  private String exec(String command) throws Exception {
    Method newProcess = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
    newProcess.setAccessible(true);
    Process process = (Process) newProcess.invoke(null, new Object[]{ new String[]{ "sh", "-c", command }, null, null });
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
