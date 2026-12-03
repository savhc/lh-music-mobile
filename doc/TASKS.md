# LH Music 任务看板

> 维护：savhc / AI 协作
> 最后更新：2026-12-03

## 一、已接手任务

### T-01 移动端下载功能移植（参考 lx-music-mobile-pride）

| 项 | 内容 |
| --- | --- |
| 状态 | **进行中**（2026-12-03：核心与 UI 已落地，待构建与真机验证） |
| 接手人 | AI（Trae） |
| 分支 | `main` |
| 参考实现 | `Ref/lx-music-mobile-pride` |
| 优先级 | 高 |

**背景**

上游 LX Music 移动版已移除下载能力，当前仓库仅保留部分下载相关残留。`Ref/lx-music-mobile-pride` 在相近版本（v1.9.5）上完整实现了下载队列，适合作为移植蓝本。

**当前缺口**

- `src/screens/Home/Views/Download/index.js` 仅为占位页（只渲染一行“下载”文字）。
- `src/core/music/download.ts` 只保留取链逻辑，落盘相关代码均被注释。
- `src/config/defaultSetting.ts` 仅有 `download.fileName`，缺少保存路径、音质、封面/歌词嵌入等 8 项配置。
- `src/utils/fs.ts` 缺少下载目录创建、媒体库扫描、下载目标存在性判断与删除等工具。

**移植范围**

1. 核心：下载任务队列、进度/速度、取消、失败重试、落盘、封面与歌词/元数据嵌入（`core/music/downloader.ts`、`downloadInfo.ts`、`download.ts`）。
2. 工具：文件名模板与扩展名推导、Content-Length 解析（`utils/download.ts`）；下载目录与媒体库扫描（`utils/fs.ts`）。
3. UI：下载页列表与操作、音质选择弹窗、设置页 Download 分组（保存路径、音质、文件名格式、嵌入封面/歌词及翻译/音译等）。
4. 配置与类型：`download.*` 设置项、`types/download_list.d.ts`、三语 i18n 文案、菜单入口与事件。
5. 适配：参考实现中的 `global.lx` 需改为 `global.lh`；类型命名空间 `LX.*` 需改为 `LH.*`。

**实施进度（2026-12-03）**

- 新增 `src/core/music/downloader.ts`、`downloadInfo.ts`、`src/utils/download.ts`、`src/components/MusicDownloadModal.tsx` 与设置页 `Download` 分组。
- `src/utils/fs.ts` 增加下载目录、媒体库扫描、目标存在性判断与删除工具。
- 下载页由占位替换为任务列表 + 本地文件列表，支持播放、删除记录/文件。
- 在线列表与“我的列表”歌曲菜单加入下载入口；导航新增 `nav_download`。
- `download.*` 设置、三语 i18n、`app_setting` 类型已补齐。
- 待办：安装依赖后运行 lint；真机验证权限流程、标准/无损下载与元数据写入。

**验收标准**

- 可在歌曲菜单选择音质并发起下载，下载页实时显示进度与状态。
- 下载完成后文件落在设置目录，Android 媒体库可扫描到。
- 断开/取消/失败有明确提示，不产生半成品文件。
- `npm run lint` 通过；真机完成一次标准音质与一次无损下载验证。

**风险与约定**

- 下载能力依赖用户自建音源，不内置任何音频内容。
- 参考实现的接口基于 v1.9.5，本仓库为 v1.9.4，合并时需逐个文件比对，避免覆盖上游后续修复。
- 下载仅在用户主动操作时触发，不做后台自动批量下载。

## 二、候选任务（未认领）

| 编号 | 任务 | 参考仓库 | 说明 |
| --- | --- | --- | --- |
| T-02 | 播放音效 / 均衡器 | `lx-music-desktop`、`RocoEQ`、`Audio_EQ` | RN 侧无 Web Audio，需评估原生 ExoPlayer 音频会话方案 |
| T-03 | 插件系统 | `extension-kit`、`extension-template`、`MaidMic` | 沙箱与白名单 API 设计 |
| T-04 | Shizuku 免 root 全局音效 | `Shizuku`、`Stellar`、`wecho`、`RootlessViPER4Android` | 侵入性高，需真机与权限流程验证 |
| T-05 | 主题 / Monet 取色 | `Audio_EQ` | 与现有主题系统整合 |

## 三、构建环境检查（2026-12-03）

| 项 | 现状 | 结论 |
| --- | --- | --- |
| Node | v24.18.0，npm 11.16.0（`.nvmrc` 要求 v18） | 版本不匹配，建议切到 Node 18 LTS；当前机器未安装 nvm |
| JDK | 默认 java 为 25.0.5；`D:\java\java17` 为 17.0.16 | Gradle 8.8 以 JDK 17 运行验证通过；`JAVA_HOME` 未设置，构建前需指向 JDK 17 |
| Android SDK | `C:\Users\Lenovo\AppData\Local\Android\Sdk` | platforms 34/36/37、build-tools 34/35/36 齐全，满足 compileSdk 36 / buildTools 35.0.0 |
| NDK | 26.1.10909125 缺失 | `newArchEnabled=false` 时纯 JS 打包可不依赖；若走原生构建需补装 |
| SDK 定位 | `ANDROID_HOME` 未设置，`android/local.properties` 缺失 | Gradle 目前找不到 SDK，需补 `local.properties` |
| Gradle Wrapper | 8.8；本地仅有 `-bin` 发行版，wrapper 配置为 `-all` | 首次构建会额外下载约 130MB |
| JS 依赖 | `node_modules` 未安装 | 构建前需安装依赖（网络 + 磁盘） |
| 内存 | 总 7.84GB；原 `gradle.properties` 为 `-Xmx4096m -XX:MaxMetaspaceSize=2048m` | 已调整为 `-Xmx2048m -XX:MaxMetaspaceSize=512m`，`workers.max=2`、关闭并行与常驻 daemon |
| 磁盘 | C: 可用 8.2GB，D: 可用 102.5GB | 充足；Gradle 缓存当前在 C 盘，如需遵循“缓存放项目目录”可设置 `GRADLE_USER_HOME`（会重新下载依赖） |

**结论**：工具链本身可用，但尚未具备直接执行 `assembleRelease` 的条件（缺 `node_modules`、`local.properties`）。Gradle 内存参数已按小内存机器下调，本次未执行完整构建。
