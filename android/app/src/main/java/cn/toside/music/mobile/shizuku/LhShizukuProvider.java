package cn.toside.music.mobile.shizuku;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.IBinder;
import android.util.Log;

import moe.shizuku.api.BinderContainer;
import rikka.shizuku.Shizuku;

/**
 * 替代 dev.rikka.shizuku:provider（该包要求 minSdk 23，会顶高整个 App 的下限）
 * 只做一件事：接收 Shizuku 服务端通过 ContentProvider.call("sendBinder") 传来的 binder
 */
public class LhShizukuProvider extends ContentProvider {
  private static final String TAG = "LhShizukuProvider";
  private static final String METHOD_SEND_BINDER = "sendBinder";
  private static final String EXTRA_BINDER = "moe.shizuku.privileged.api.intent.extra.BINDER";

  @Override
  public void attachInfo(Context context, ProviderInfo info) {
    super.attachInfo(context, info);
    // 服务端按 packageName + ".shizuku" 定位 provider，多进程会拿到错误的实例
    if (info.multiprocess) throw new IllegalStateException("android:multiprocess must be false");
    if (!info.exported) throw new IllegalStateException("android:exported must be true");
  }

  @Override
  public boolean onCreate() {
    return true;
  }

  @Override
  public Bundle call(String method, String arg, Bundle extras) {
    if (extras == null || !METHOD_SEND_BINDER.equals(method)) return null;
    try {
      // 已经有活的 binder 就不重复接管，避免服务端多次推送时把连接状态打乱
      if (Shizuku.pingBinder()) return new Bundle();
      extras.setClassLoader(BinderContainer.class.getClassLoader());
      BinderContainer container = extras.getParcelable(EXTRA_BINDER);
      IBinder binder = container == null ? null : container.getBinder();
      if (binder == null) return null;
      // 交给 Shizuku API 接管，之后 pingBinder / requestPermission 才可用
      Shizuku.onBinderReceived(binder, getContext().getPackageName());
      return new Bundle();
    } catch (Throwable e) {
      Log.e(TAG, "receive binder failed: " + e);
      return null;
    }
  }

  @Override
  public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
    return null;
  }

  @Override
  public String getType(Uri uri) {
    return null;
  }

  @Override
  public Uri insert(Uri uri, ContentValues values) {
    return null;
  }

  @Override
  public int delete(Uri uri, String selection, String[] selectionArgs) {
    return 0;
  }

  @Override
  public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
    return 0;
  }
}
