# 耳循 EarLoop · Android 离线版

给自家人侧载（sideload）用的安装包，**不上应用商店**。

> **这是开源副本里的工程说明，和原开发机上的目录略有不同**：
> 这里只有源码（`app/`、`appweb/`、`scripts/`），**没有** `toolchain/`（便携 JDK/Android SDK/Gradle）、
> `gradle-home/`、`app/www/`、`build/mobile_audio/`、`dist/`，也**没有签名密钥**。
> 第一次构建需要自己装 Node 22 / JDK 21 / Android SDK 35，并按 `app/android/keystore.properties.example`
> 生成自己的密钥。完整步骤见仓库根 README 的[第十节 10.6](../README.md#106-自己从源码打-apk)。
> 下面这份文档保留的是设计取舍与验收方法，路径按仓库结构写，照着执行即可。

三条不肯让步的底线，都在工程里落了地：

| 底线 | 怎么做的 | 怎么验证 |
| :--- | :--- | :--- |
| **0 联网** | 清单里不申请 `INTERNET`，还用 `tools:node="remove"` 把依赖库可能合进来的网络权限全删了；页面、音频全在 APK 的 `assets/public` 里，由 WebViewAssetLoader 拦截 `https://localhost` 读取 | `aapt2 dump permissions` 只剩 4 项权限，无 `INTERNET` / `ACCESS_NETWORK_STATE` / `AD_ID` |
| **0 登录** | 没有账号体系，进度存 `localStorage`（键 `earloop.v1`），导出/导入走本地 JSON | 「导出」按钮 → 系统分享面板发给自己 |
| **0 广告** | 依赖只有 AndroidX + Capacitor，没有统计、推送、崩溃上报、广告 SDK，也没过任何第三方加固/分发平台 | `build.gradle` 依赖清单 + APK 里 12,458 个 entry 全部可追溯 |

顺带解释了「系统安装器里的推荐广告」：那是小米/OPPO/vivo 自带安装器弹的，不是 App 里的；装完进 App 全程干净。

---

## 一、成品

- `dist/EarLoop-1.0.1-offline.apk` —— 209.5 MB，minSdk 26（Android 8.0+），targetSdk 35
- `dist/EarLoop-1.0.1-offline.apk.sha256` —— 传输后核对用（`f74b7d08cc6a6909251b5e0f39af8a8cb86c6b520cd038fb17b0fa7ed325bff5`）
- `docs/screenshot-phone.png` —— 手机尺寸界面预览（折叠态）
- `docs/screenshot-phone-open.png` —— 展开音色与参数后的样子

签名：自签 `keys/earloop-release.jks`（别名 `earloop`，10,000 天有效），APK Signature Scheme **v2 + v3**。

### 1.0.1 改了什么

1.0.0 在手机上跑起来后，唯一的问题是**版面比例**：句子卡片被吸底播放条压到只剩一行半，音色变体 9 个 chip 每个占一整行。1.0.1 只动 `appweb/mobile.css` 和 `appweb/shell.js`，播放引擎与原生层一行没改：

- 句子卡片份额变大：正文 28 px、卡片内边距收紧，卡片本身用**青色**（logo 冷色）描边 + 左侧 3 px 亮边。
- 「音色变体 + 语速/留白/音调/噪音」整块折叠成一行 **「音色与参数 ▸ 展开」**（珊瑚色描边），点开才占地方；展开后 8 个音色是一行**横向滑动**，不再一色一行。
- 播放条重排成三行：模式（盲听/半提示/精学）+ 计时 / 上一句·播放·下一句 / 5 分钟·10 分钟·循环。原来挤成一行的 5-10-循环 现在是三等分整行按钮，右侧计时不再被裁掉。
- 参数改成两列网格，噪音下拉与 4 个滑杆一屏放得下。

> 网页版（`web/`）不受影响：这些规则只在 App 构建时注入的 `mobile.css` 里，`@media (max-width:1080px)` 才生效。

---

## 二、目录

```text
MobileAPP/
├── app/                      # Capacitor 工程（www 是构建产物，别手改）
│   ├── www/                  # = ../web + shell.js + mobile.css + audio/*.ogg
│   ├── appweb/               # App 专用前端代码（唯一手写处）
│   │   ├── shell.js          # 整段预排程播放 + 音频时钟记账 + 原生桥
│   │   └── mobile.css        # 窄屏布局：卡片前置、播放条吸底三行、音色与参数折叠
│   └── android/              # 原生壳
│       ├── keystore.properties / keys/earloop-release.jks
│       └── app/src/main/java/com/earloop/app/{MainActivity,ShellPlugin,PlaybackService}.java
├── scripts/
│   ├── build_mobile_audio.py # 12,000 条 mp3 → 24kbps Opus（12,000 个 .ogg / 202 MB）
│   ├── sync_web.py           # ../web → app/www，打 App 专用补丁
│   ├── make_android_icons.py # logo.png → 各密度图标
│   ├── check_app_web.js      # 无头 Chrome 自检 11 项（时间轴/记账/暂停续播）
│   └── shot_app.js           # 手机尺寸截图
├── build/                    # mobile_audio + 构建日志（可删）
├── dist/                     # 交付的 APK 与 sha256
├── docs/
└── toolchain/                # 便携 JDK 21 + Android SDK + Gradle 发行包（不进仓库）
```

`toolchain/` 一共约 1.6 GB，全部解压在本地，没有往系统里装任何东西，也不改注册表。

---

## 三、重新构建（三步）

```powershell
# 0) 环境（每次新开终端都要设）
$env:JAVA_HOME   = "<你的 JDK 21 目录>"
$env:ANDROID_HOME = "<你的 Android SDK 目录>"
$env:GRADLE_USER_HOME = "$PWD\gradle-home"

# 1) 网页 → App 资源（会全量重拷 12,000 条音频，约 40 秒）
python scripts\build_mobile_audio.py   # 只在音频有变动时跑；已存在的会自动跳过
python scripts\sync_web.py

# 2) 拷进原生工程（约 20 秒；首次必须用 sync，它会生成 capacitor-cordova-android-plugins/）
cd app; npx cap sync android

# 3) 打包（约 1 分钟）
cd android; .\gradlew.bat assembleRelease
# 产物 android\app\build\outputs\apk\release\app-release.apk
```

自检：

```powershell
# 另开一个终端起静态服务（根目录指到 MobileAPP\app\www）
python -m http.server 8777 --bind 127.0.0.1 --directory app\www
node scripts\check_app_web.js   # 11 项断言
```

> `sync_web.py` 会先清空 `www`，所以**不要用「只同步代码」的偷懒参数**——音频会一起被清掉。
> `gradle-wrapper.properties` 里的 `distributionUrl` 指向本地 `toolchain/gradle-8.11.1-bin.zip`，离线也能构建。

---

## 四、和原手册不一样的地方（都是踩过之后改的）

1. **没用 Media3 / ExoPlayer 做播放队列**：母带是 3–12 秒的短句，10 分钟会话靠「螺旋三段 + 留白」现拼，交给 ExoPlayer 反而要重写整套编排。改成 **Web Audio 一次性把整段 10 分钟排进时间轴**（所有 source 提前 `start(绝对时刻)`），JS 被系统冻结也不影响出声；记账改读 `AudioContext` 时钟，暂停时一起冻结，所以不会多算也不会少算。原生侧只保留**前台服务 + WakeLock + 锁屏控制**（`PlaybackService`，约 200 行）。
2. **音色保留 8 个**（手册写 6 个）：母带本来就是 8 套，转码成本一样，没必要砍。
3. **音频用 24 kbps Opus 单声道 24 kHz**：202 MB / 12,000 条。试过 16k（150 MB）和 20k（170 MB），24k 在耳机里齿音最自然，仍远低于 250 MB 上限。
4. **Android 8.0 起步（minSdk 26）**：为了用系统原生 `Notification.MediaStyle` + 通知渠道，不额外引 `androidx.media`。
5. **App 端不再二次减速**：母带合成时已经按变体速度（0.82×–1.22×）录好，网页端又乘了一次 `rate`，实际比设计更慢；App 只应用「语速」滑杆（默认 1.00×），更接近原始设计。代价：滑杆偏离 1.00 时音高会跟着变（Web Audio 没有原生变速不变调）。
6. **导出进度走系统分享**：WebView 里 `a[download]` 不落地，`ShellPlugin.saveText()` 写到 App 私有目录再用 FileProvider 分享，可以发微信给自己。

---

## 五、安装（给家人的话）

1. 把 `EarLoop-1.0.1-offline.apk` 发到手机（微信/QQ/数据线都行），点开安装。
2. 系统可能提示「未知来源」「安全检测」「纯净模式」——选**继续安装 / 单次允许**；安装器底部的「猜你喜欢」是手机厂商的推广，不是 App 的东西。
3. 首次点播放会请求「通知」权限，允许它才能在锁屏/通知栏看到播放控制。
4. 装完断网也能用：开飞行模式冷启动，句子、音色、底噪、进度全部正常。

命令行安装（开了 USB 调试）：

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r dist\EarLoop-1.0.1-offline.apk
```

---

## 六、已验证 / 未验证

**已验证（本机自动化）**

- 12,000 条母带转码 0 失败，202.5 MB
- 前端 10 项断言全过：会话启动、音频时钟推进、实听秒数与时钟一致、循环计数、暂停冻结、续播沿用进度、5 分钟档参数（1.0.1 重排 DOM 后复跑仍 10/10）
- APK：12,000 条音频 + `shell.js` + `mobile.css` 都在；权限只剩 4 项；v2 + v3 签名可验；209.5 MB；versionCode 2 / versionName 1.0.1
- 网页端回归：1,500 句、母带 200、音源正常

**已验证（真机，1.0.0 装机反馈）**

- 小米手机侧载安装成功，不白屏；**锁屏继续播放正常**；基础功能（选句、播放、计时、导出）均可用，即 `INTERNET` 移除后的本地加载链路成立。

**未验证**

- 息屏 10 分钟是否被国产 ROM 杀进程（已加前台服务 + WakeLock；小米/OPPO 还需在系统设置里允许「自启动 / 后台无限制」）。
- 锁屏按钮、蓝牙耳机按键的实际响应（依赖 `MediaSession` 回传 JS）。
- 1.0.1 新版的折叠面板在真机上的手感（触控滑动音色条）——截图为桌面 Chrome 模拟，未经真机点按。

---

## 七、已知限制

- **息屏时一次最多听一句**：时间轴预排 10 分钟，到点自然停；自动接下一句需要 JS 醒着。醒了会立刻结算并顺延。
- **「循环」档（0 分钟）**：App 里按 10 分钟一段续排，息屏时同样停在段尾。
- **iOS**：没有签名证书，走不了 IPA；iPhone 家人用 Safari「添加到主屏幕」的 PWA 方案，或直接听导出的 MP3。
- **不做热更新**：所有资源都在 APK 里，改内容必须重新打包、重新安装（这正是「0 联网、0 后门」的代价）。

---

## 八、密钥

`app/android/keys/earloop-release.jks` + `app/android/keystore.properties`（口令在里面）。

**丢了的后果**：已装的 App 无法覆盖升级，只能卸载重装（进度会丢，先导出 JSON）。建议把这两个文件连同口令一起备份到自己的 NAS 或密码管理器，别只留在这一台电脑上。

证书指纹（发给别人核对「这个包是不是我打的」用）：

```text
CN=EarLoop, OU=Family, O=EarLoop, L=Hangzhou, ST=Zhejiang, C=CN
SHA-256: f06dfe86e3a2b4a11d008bf6a16d44ac74d4873e8d0e56e755c5ad4519536b21
```

