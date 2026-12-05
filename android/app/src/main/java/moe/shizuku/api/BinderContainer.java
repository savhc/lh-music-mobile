package moe.shizuku.api;

import android.os.IBinder;
import android.os.Parcel;
import android.os.Parcelable;

/**
 * 与 Shizuku 服务端约定的 binder 容器。
 *
 * <p>原实现随 dev.rikka.shizuku:provider 一起分发，那个包把 minSdk 抬到 23。
 * 项目只用 api 包、provider 自己实现，因此这里按同样的 Parcelable 协议补一份，
 * 否则 Bundle 反序列化时会直接抛 ClassNotFoundException。
 */
public class BinderContainer implements Parcelable {

  public IBinder binder;

  public BinderContainer(IBinder binder) {
    this.binder = binder;
  }

  protected BinderContainer(Parcel in) {
    this.binder = in.readStrongBinder();
  }

  public IBinder getBinder() {
    return binder;
  }

  @Override
  public int describeContents() {
    return 0;
  }

  @Override
  public void writeToParcel(Parcel dest, int flags) {
    dest.writeStrongBinder(this.binder);
  }

  public static final Creator<BinderContainer> CREATOR = new Creator<BinderContainer>() {
    @Override
    public BinderContainer createFromParcel(Parcel source) {
      return new BinderContainer(source);
    }

    @Override
    public BinderContainer[] newArray(int size) {
      return new BinderContainer[size];
    }
  };
}
