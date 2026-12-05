# 耳循 EarLoop · 一句听十分钟

<img src="logo.png" width="96" height="96" align="right" alt="EarLoop logo">

> 不是背单词，是把一句话反复听进耳朵里。
> 1,500 句当代美式英语，按 4 个难度层级铺开，每句循环 5 分钟或 10 分钟，
> 满打满算 250 小时——把"看得懂但听不懂"磨成听觉反射。

这是一个**纯静态、零后端、离线可用**的英语听说训练器。打开网页就能练，
不用注册、不上传任何数据，进度存在自己浏览器的 `localStorage` 里。

**开箱即用**：全量 12,000 条母带（1,500 句 × 8 个音色变体，660 MB）已经随仓库分发，
克隆下来双击就能听，不需要自己合成。合成脚本也一并开源，方便你换音色、改语速重新生成。

**不想开浏览器？** [发布页（Releases）](https://github.com/GAOJLdayu/EarLoop/releases)里有现成的安卓离线包 `EarLoop-1.0.1-offline.apk`（209.5 MB，0 联网、0 登录、0 广告），
装到手机上息屏也能听。装之前请先核对哈希与签名，方法与责任边界见[第十节](#十安卓离线版安装与校验)。

（对，名字就是"耳环"那个谐音，念出来更像 ear-loop。）

> **先说清适用人群**：这套东西是**听说进阶**工具，不是零基础入门课。
> 至少要有**小学高年级到初中**的英语底子（大致能读懂简单句、认得千把个常见词），
> 用它把「看得懂但反应不过来」磨成「一听就懂、张口能说」，才有价值。
> 如果连基本句型和常用词都还没建立，指望靠 250 小时把它刷成"会英语"，不现实——
> 那个阶段该先补词汇和语法，而不是练听力辨音。

> **想改成自己的句子？** 直接看 [改造手册.md](改造手册.md)：语料每个字段什么意思、8 个音色怎么定、哪一步能跳过、哪些坑已经踩过。

![界面预览](docs/preview.png)

---

## 一、30 秒上手

1. 双击 `web/index.html`（直接 file:// 打开即可，语料与清单都是 `.js` 形式内嵌的）。
2. 或者起一个本地服务（推荐，音频策略更宽松）：

   ```bash
   python -m http.server 8777
   # 然后访问 http://127.0.0.1:8777/web/
   ```

3. 选一句，按 `Space` 开始听；计时到点会自动记进度并接下一句。

> 音频已全量内置，1,500 句都有 8 个音色变体。若某句听不到声音，多半是路径或缓存问题，
> 见第七节 FAQ。

快捷键：`Space` 播放/暂停 · `H` 切盲听/半提示/精学 · `↑ ↓` 或 `j k` 换句 ·
`S` 收藏 · `L` 标记已学会 · `1 2 3` 直接切三档 · `R` 重听本句。

---

## 二、它到底在练什么

核心是"一句听十分钟"：同一句话，在十分钟内以不同音色、语速、语调反复出现，
中间留白让你在脑内回放。听满 10 分钟的句子会打标，第二天可以只挑没打标的复习。

界面里能做的事：

- **三档显示**：盲听（全隐）→ 半提示（只给搭配与语音提示）→ 精学（原句 + 中文 + 词汇解析 + 连读提示）。
- **词汇解析**：核心搭配拆成卡片，点一下单独发音。
- **学会标记**：一句练完可以手动标"已学会"（`L` 键），再点一次取消；同一句累计听满 10 分钟也会自动记上，
  列表和筛选都跟着走——你在别处听懂了，回来也能补记。
- **会话计时**：5 分钟 / 10 分钟 / 无限循环；听满自动入库，可选"听完自动接句"。5 分钟档到点会先续听本句补满
  10 分钟再换句（关掉「自动接句」则停在本句），所以两个 5 分钟正好凑成一句进度。
- **螺旋三段**：前 20% 慢速清晰 → 中段多变体自然语速 → 末段快语速紧凑，越听越紧。
- **音色控制**：「自动·螺旋」按三段随机轮换；点某个音色就锁定它，整段都用这一个。
- **实时噪音**：咖啡馆 / 街道 / 通勤 / 办公室 / 雨声，Web Audio 现场合成，不占硬盘。
- **变调**：TTS 模式下可独立调；母带模式下由 v7/v8 两个变调音色承担。
- **多维筛选**：层级 × 领域 × 场景 × 语音现象 × 语法点 × 学习状态 × 全文搜索，可任意叠加。
- **语法点**：14 类结构标签（反意疑问、虚拟语气、情态完成、过去完成、被动语态、强调倒装、
  时间/条件/让步从句、比较级、非谓语动名词、情态动词、进行时、将来时、一般现在时、一般过去时），
  卡片上直接写出这句在练哪个结构，也能单独筛出来刷。
- **进度与实听分开算**：
  - **进度**（`x.x / 250 小时`）= 已学会句数 × 10 分钟，与重复听多少遍无关。
  - **实听小时** = 真实播放的墙钟时间累计（含句间留白），5 分钟档听满就是 5:00，可以超过 250 小时；
    某句磨 20 分钟就记 20 分钟，但进度只认一句。
- **分级清理**：顶栏「清理」——一级只取消已学会（进度回退，实听不动）；二级只清实听记录
  （总时长、每日热力、每句秒数归零，已学会保留）；三级全部清零。

### 它不适合谁

这句话得说明白，免得有人练了两周觉得上当：

- **完全零基础**：26 个字母认得、但没建立句子结构的人。这里的句子是真实语速、真实连读，
  `L1` 也是完整句子（"Hey, could you send me the link when you get a chance?"），不是 "This is a book"。
  零基础直接听，只会听到一团音节，十分钟变成十分钟的噪音。
- **只想背单词/刷题的人**：这里没有词表、没有选择题、没有错题本，只有"听懂"和"说顺"。
- **想三周速成的人**：250 小时是实打实的 250 小时，一天 20 分钟要听两年多；它的价值在长期复利，不在冲刺。

**它适合谁**：学过几年英语、能读能写但一听就卡的人；准备考试听力/面试/出国生活，需要把"认识"变成"反应"的人；
以及想给自家人（比如已经上初中的孩子）搭一个不用联网、没有广告的磨耳朵环境的人。

---

## 三、语料

1,500 句，分 4 层，各 375 句：

| 层级 | 定位 | 句长大致 |
| :--- | :--- | :--- |
| `L1` Junior | 初中：日常短句、高频搭配 | 6–14 词 |
| `L2` Senior | 高中：观点表达、条件与让步 | 10–18 词 |
| `L3` University | 大学：抽象讨论、数据与流程 | 14–24 词 |
| `L4` Abroad | 出国：职场会议、争论、应急 | 16–28 词 |

每条记录带 5 组标签（领域 / 场景 / 语音现象 / 语法 / 来源参照）、核心搭配、
一条针对中国学习者易错点的语音提示，以及中文译文。字段说明见
[`LICENSE-CONTENT.md`](LICENSE-CONTENT.md)。

语法标签的来路：最后 60 句（语法专项补强包）是逐句手标的；前 1,440 句由规则识别器自动打标，
结构性标签（反意疑问、情态完成、过去完成、被动、倒装、从句、比较级）可靠度高，
一般现在/过去/进行/将来这四个时态标签属于近似判断，用于筛选够用，但不当作语法教科书。

---

## 四、自己重新合成音色（可选）

音色用 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（Apache-2.0，82M 参数，本地推理）。
仓库里的音频就是用这套脚本生成的；**不跑也能正常用**，只有想换音色、调语速或改变调时才需要。

```bash
# 1) 环境（torch 用 CUDA 版才吃得上显卡；纯 CPU 也能跑，慢一个数量级）
pip install torch --index-url https://download.pytorch.org/whl/cu128
pip install -r tools/requirements.txt
python -m spacy download en_core_web_sm

# 2) 合成：1,500 句 × 8 变体 = 12,000 条
python tools/synth_kokoro.py --all

# 也可以只做一部分，脚本支持断点续跑（已存在的文件自动跳过）
python tools/synth_kokoro.py --levels L1 --limit 20
python tools/synth_kokoro.py --ids L1-001,L2-014
```

产出写入 `audio/masters_oss/<Lx>/<ID>/<variant>.mp3`，并自动重建
`web/data/masters.js`（前端读这份清单）。

8 个变体的设计：

| id | 音色 | 语速 | 变调 | 用途 |
| :--- | :--- | :--- | :--- | :--- |
| `v1_f_clear` | af_heart | 0.82 | — | 首次精听，慢速清晰 |
| `v2_m_clear` | am_michael | 0.88 | — | 男声慢速对照 |
| `v3_f_nat` | af_bella | 1.00 | — | 自然语速主力 |
| `v4_m_nat` | am_fenrir | 1.02 | — | 男声自然语速 |
| `v5_f_expr` | af_nicole | 1.06 | — | 轻快，练情绪识别 |
| `v6_m_fast` | am_puck | 1.20 | — | 快语速压力测试 |
| `v7_f_low` | af_sarah | 0.95 | −2.5 半音 | 低沉，练音色适应 |
| `v8_m_bright` | am_echo | 1.05 | +2 半音 | 明亮，练音色适应 |

音频统一归一到 −16 LUFS、24 kHz / 单声道 / 64 kbps，句间可直接拼接。
变调用 `asetrate + atempo` 实现，音高变、时长不变。

> ⚠️ 第一次运行会从 Hugging Face 下载约 312 MB 权重。国内网络可先设
> `HF_ENDPOINT=https://hf-mirror.com`。
> 如果某句话报 `NoneType` 错误，通常是 espeak-ng 没装好（它是词表外单词的发音兜底，
> 见 `THIRD-PARTY-NOTICES.md`）；脚本会用"按语素加连字符"做二层兜底，但音质以正常路径为准。

---

## 五、目录

```text
EarLoop/
├── web/                         # 训练器本体（纯静态）
│   ├── index.html
│   ├── css/style.css
│   ├── js/{app,audio,store}.js  # 界面/音频引擎/进度仓库
│   ├── assets/                  # favicon.ico / favicon-32.png / apple-touch-icon.png / icon-512.png
│   └── data/
│       ├── corpus.js/.json      # 1,500 句语料（CC BY 4.0）
│       └── masters.js           # 已合成母带清单（含 MASTER_BASE）
├── audio/masters_oss/           # 全量母带：1,500 句 × 8 变体 = 12,000 条，660 MB
├── dist/                        # 本地副本，已 gitignore（APK 走 Releases）
│   ├── EarLoop-1.0.1-offline.apk        # 安卓侧载包（209.5 MB）
│   └── EarLoop-1.0.1-offline.apk.sha256 # 校验用
├── tools/
│   ├── synth_kokoro.py          # 批量合成母带
│   └── requirements.txt
├── MobileAPP/                   # 安卓工程源码（不含工具链、密钥、构建产物）
│   ├── app/android/             # Gradle 工程 + Java 壳（MainActivity / PlaybackService / ShellPlugin）
│   ├── appweb/                  # mobile.css（窄屏布局）、shell.js（时间轴引擎 + 原生桥）
│   └── scripts/                 # 音频转码、前端同步、前端自检、手机尺寸截图
├── logo.png                     # 项目图标 512×512（仓库头像用）
├── docs/
│   ├── preview.png              # 界面截图
│   ├── logo.png
│   ├── social-preview.png       # GitHub Social preview 1280×640
│   ├── screenshot-phone.png     # 手机版界面（折叠态）
│   ├── screenshot-phone-open.png# 手机版界面（展开音色与参数）
│   └── sponsor.png              # 微信赞赏码（打赏用，见第十一节）
├── LICENSE                      # 代码 MIT
├── LICENSE-CONTENT.md           # 语料 CC BY 4.0 + 来源说明
├── 改造手册.md                   # 换成自己句子的完整说明（HTML / 音频 / App）
└── THIRD-PARTY-NOTICES.md       # 第三方模型/库许可
```

`web/data/masters.js` 里有一行 `window.MASTER_BASE='../audio/masters_oss'`。
如果你想改用别的音频目录（比如 NAS 上的共享目录），改这一行即可，
清单里的 id 与 `web/js/audio.js` 的 `VARIANTS` 必须对得上，否则会静默回退到系统语音。

---

## 六、关于 660 MB 音频

仓库里 99% 的体积是音频，本仓库选择**直接 git 提交**，不启用 Git LFS：clone 下来就是真实 mp3，
不用装 `git-lfs`，双击或起个本地服务就能听。

| 方式 | 适合 | 说明 |
| :--- | :--- | :--- |
| **直接 git 提交（本仓库采用）** | 想开箱即用的人 | 克隆约 660 MB，音频永久留在 git 历史里，好处是零额外工具 |
| Git LFS | fork 后想减负 | 在 `.gitattributes` 里加一行 `*.mp3 filter=lfs diff=lfs merge=lfs -text`，并先装好 `git-lfs`；未装 LFS 的人 clone 只会拿到指针文件 |
| Releases / 网盘 | 面向普通使用者 | 仓库只放代码与语料，音频打包成 `masters_oss.zip` 放附件，下载解压到 `audio/` |

GitHub 单文件上限 100 MB，本仓库单个 mp3 只有 30–60 KB，不会触发；仓库官方建议控制在 1 GB 以内、
5 GB 是强建议上限，所以不建议在这之上再叠加无损格式或重复变体。

安卓离线包（209.5 MB）同理走 Releases 附件，`.gitignore` 已经排除了 `dist/*.apk`，避免 `git push` 被拒。

---

## 七、许可与致谢

- **代码**：MIT，见 [`LICENSE`](LICENSE)。
- **语料**：CC BY 4.0，转发请署名「耳循 EarLoop · 一句听十分钟」，见 [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md)。
- **语音模型**：[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（hexgrad，Apache-2.0）；
  发音兜底依赖 espeak-ng（GPL-3.0，**不随本仓库分发**）。详见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。

欢迎提 issue 报错句、补语音提示、加音色变体。
如果你也做了 MP3 成片版，注意商业 TTS 的音源通常不允许再分发，别一起传上来。

---

## 八、制作与署名

如你所料，我当然是靠大模型和Agent们支持的，感谢技术！
也感谢英语老师Mrs.Han对于某些句子提出的质疑，但反而验证了我们所选句子的地道性。
（讲真，学校学得很多所谓“地道表达”可能太过正式或已经过时了）

| 环节 | 参与方 |
| :--- | :--- |
| 英语句子的主笔者 | **Gemini 4 Neon** |
| 代码、搭建、执行 | **豆包工作 + DeepSeek V4.1 Flash** |
| 审核者 | **豆包工作 + DeepSeek V4.1 Flash** |
| LOGO | **Gemini 4 Neon** |

1,500 句语料由上述流程逐句撰写、编译、合成、复核；其中最后 60 句（语法专项补强包）的语法标签为手工标注，
其余 1,440 句由规则识别器自动打标后再人工抽检。发现错句、别扭译法或标签不准，欢迎提 issue。

仓库图标建议直接上传 `logo.png`（512×512）；GitHub 的 Social preview 用 `docs/social-preview.png`（1280×640）。

---

## 九、常见问题

**进度和实听时长为什么不一样？**
进度按"句子"算：一句练会就是 10 分钟，1,500 句封顶 250 小时，重复听不叠加；
实听按"墙钟"算：真实播放多少就记多少（句间留白也计入），某句磨 20 分钟就记 20 分钟，所以实听可以超过 250 小时。
「已学会」可以手动标，某句累计听满 10 分钟也会自动记上；5 分钟档到点会先续听本句补满，凑满 10 分钟才算一句。
手动标"已学会"只推进度、不增加实听——你在通勤路上听懂了，回来标一下，账目是对的。

**两个 5 分钟会推进度吗？**
会。同一句累计听满 10 分钟就自动记为已学会，进度 +10 分钟。而且 5 分钟档到点时不会立刻换句，
会先续听本句补满 10 分钟（状态栏会写"半程已到，自动续听本句"）；不想要这个行为，把「听完自动接句」关掉，
5 分钟后就会停住，再手动听一轮同样算满 10 分钟。注意：只有**同一句**的 5+5 才算，两句各 5 分钟都是半程。

**音色为什么每次不一样？**
默认「自动·螺旋」会按三段从不同变体池里随机挑（前 20% 慢速、中段自然语速、末段快语速）。
想始终听同一个声音，点一下对应音色就锁定了，再点「自动·螺旋」恢复轮换。

**某句没声音 / 切到机械音？**
那句对应的 mp3 没取到，前端自动退到系统语音。先确认 `audio/masters_oss/<层级>/<ID>/` 下有 8 个 mp3；
再用本地服务打开（`python -m http.server 8777`）而不是双击 file://，浏览器对本地文件的音频策略更严。
确实是文件缺了，跑 `python tools/synth_kokoro.py --ids <ID>` 单独补一句即可。

**换电脑后进度没了？**
进度在浏览器 `localStorage`（键名 `earloop.v1`），换设备请在设置里导出 JSON 再导入。

**想把进度清零 / 只清实听记录？**
顶栏「清理」里有三级：一级只取消已学会（进度回退，实听记录保留）；二级只清实听（总时长、每日热力、每句秒数归零）；三级全部清零。
想彻底重置连收藏一起清，浏览器控制台执行 `localStorage.removeItem('earloop.v1')` 后刷新。

**能不能手机用？**
能。两条路：一是把整个目录丢到任意静态托管（GitHub Pages / Vercel / 自建 nginx），手机浏览器打开；
二是直接装发布页里的安卓离线包 `EarLoop-1.0.1-offline.apk`，不联网、不登录、不装浏览器也能用，
安装与校验见下一节。

---

## 十、安卓离线版：安装与校验

仓库里**不放 APK**：209.5 MB 超过 GitHub 单文件 100 MB 上限，二进制也不该进 git。所以有两条路：

1. **直接用**：从[发布页（Releases）](https://github.com/GAOJLdayu/EarLoop/releases)下载预编译包，装到手机；
2. **自己打**：拉源码，`MobileAPP/` 里是完整的安卓工程 + 构建脚本（源码约 0.7 MB），第一次要下约 1 GB 工具链，之后每次改完 2 分钟出包——步骤见 [10.6](#106-自己从源码打-apk)。

自己打出来的包用的是你自己的签名，和官方包**不能互相覆盖**（换包前先导出进度）。

### 10.1 拿到的是什么

| 文件（Releases 附件） | 大小 | 说明 |
| :--- | ---: | :--- |
| `EarLoop-1.0.1-offline.apk` | 209.5 MB | 预编译好的安装包，`versionCode 2` / `versionName 1.0.1` |
| `EarLoop-1.0.1-offline.apk.sha256` | 93 B | 上面那个包的 SHA-256，校验用 |

- 包名 `com.earloop.app`，应用名「耳循 EarLoop」，minSdk 26（Android 8.0+），targetSdk 35。
- 12,000 条 Opus 母带（1,500 句 × 8 音色）全在包内，**开飞行模式也能完整使用**。
- 权限只有 4 项：`FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_MEDIA_PLAYBACK`、`WAKE_LOCK`、`POST_NOTIFICATIONS`（外加 AndroidX 自带的一条 `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`）。**没有 `INTERNET`，没有定位、通讯录、存储读取、广告 ID。**

> 这个 210 MB 的包不适合直接进 git（GitHub 单文件上限 100 MB），正式分发走 Releases，把 apk 作为 release asset 上传；
> 仓库工作区里的 `dist/` 只是本地副本，已在 `.gitignore` 里排除。

### 10.2 装到手机

1. **传包**：数据线拷贝、网盘、或局域网起个服务（`python -m http.server 8777`，手机同 Wi-Fi 打开）。
   微信/QQ 直接发 apk 常被拦或改名，不推荐。
2. **安装**：手机文件管理器点开 apk → 允许「安装未知应用」→ 安装。
3. **首次打开**：会请求通知权限，建议允许（锁屏/通知栏的播放控制要用它）。
4. **给后台权限**（小米/OPPO/vivo 尤其需要）：设置 → 应用 → 耳循 → 打开「自启动」「后台无限制」，电池策略设为「不优化」。否则息屏十分钟可能被系统杀掉。
5. **升级**：直接覆盖安装，进度不丢（存在应用私有目录的 `localStorage` 里）。**卸载会清空进度**，卸载前先在顶栏「导出」存一份 JSON。

### 10.3 手机上怎么用

- 版面是窄屏专用：句子卡片在前，筛选和句子列表在后，播放条吸底。「音色与参数」收在一行折叠里，点开可选音色、语速、跟读留白、音调、环境噪音。
- 播放条三行：`盲听 / 半提示 / 精学` ＋ 计时 → `上一句 / 播放 / 下一句` → `5 分钟 / 10 分钟 / 循环`。
- 锁屏和通知栏有播放控制，息屏能继续听；**一次最多连排一句 10 分钟**，到段尾会停，自动接下一句需要屏幕亮着（这是离线时间轴方案的边界，不是 bug）。
- 顶栏四个按钮：继续（回到上次那句）、导出、导入、清理。换手机就靠导出/导入 JSON。

### 10.4 下载后先校验（重要）

下载来源不可靠时，「看起来一样」的包完全可以是改过的。这里有两个独立的锚点：

**① 文件哈希——证明文件一个字节都没变**

```powershell
# Windows PowerShell
Get-FileHash .\EarLoop-1.0.1-offline.apk -Algorithm SHA256
```

```bash
# macOS
shasum -a 256 EarLoop-1.0.1-offline.apk
# Linux / Android Termux
sha256sum EarLoop-1.0.1-offline.apk
```

应当得到（与 `.sha256` 文件里那一行一致）：

```text
f74b7d08cc6a6909251b5e0f39af8a8cb86c6b520cd038fb17b0fa7ed325bff5
```

对不上就两种情况：下载损坏，或者文件被改过。**别装，重下。**

**② 签名证书指纹——证明是谁打的包**

改包必然要重新签名，而重新签名就换了证书，这一项抄不走也伪造不了（除非拿到我的私钥）：

```text
证书 DN:        CN=EarLoop, OU=Family, O=EarLoop, L=Hangzhou, ST=Zhejiang, C=CN
证书 SHA-256:   f06dfe86e3a2b4a11d008bf6a16d44ac74d4873e8d0e56e755c5ad4519536b21
```

有 Android SDK 的话：

```bash
apksigner verify --print-certs EarLoop-1.0.1-offline.apk
```

没有 SDK 就装个「APK 签名校验 / Hash Droid」之类的工具看证书 SHA-256，跟上面比。

**③ 顺手查权限（可选，需 Android SDK）**

```bash
aapt2 dump permissions EarLoop-1.0.1-offline.apk
```

看到 `android.permission.INTERNET` 就说明这个包能联网，和我发布的不是同一个东西。

### 10.5 为什么不上应用商店，以及责任边界

国内主流应用商店基本要求企业主体、软件著作权/备案等资质，个人开发者上架门槛很高；而且上架往往要接统计、推送、广告 SDK，正好和这个项目的三条底线（0 联网 / 0 登录 / 0 广告）冲突。所以这里只提供**侧载包**：源码全在仓库里，谁都可以自己审、自己构建。

我能负责的，是**这个仓库发布的那一个包**：

- 它的源码在这里，构建脚本在这里，权限清单可以用上面的命令复核，包内没有任何联网、统计、广告、推送代码。
- 它用固定密钥签名，签名指纹写在上面的 10.4 里。

我不能负责的：

- 任何第三方转载、二次打包、改名、加壳、捆绑分发的版本。那些包里的东西我没有写过，也不承担任何责任。
- 因此：**请只从[本仓库的 Releases 页面](https://github.com/GAOJLdayu/EarLoop/releases)获取**，装之前按 10.4 核对哈希与签名。哈希或签名对不上，就别装。
- 如果你无法自行核验，或者所在环境限制侧载，用网页版就好——功能完全一样，浏览器打开即用，什么都不用装。
- 想更彻底：按 [10.6](#106-自己从源码打-apk) 自己从源码构建；也可以把包丢到 VirusTotal 之类的多引擎扫描（注意上传后会公开，介意就别传）。

### 10.6 自己从源码打 APK

`MobileAPP/` 里是完整可构建的工程（Capacitor 7 + 一层薄 Java 壳），不含任何预编译产物和密钥。

**需要装的东西**（一次性，约 1 GB）：

| 依赖 | 版本 | 说明 |
| :--- | :--- | :--- |
| Node.js | ≥ 22（Capacitor 9 才要求 24，这里锁的是 7.6.x） | `npm ci` 装依赖 |
| JDK | 21 | 编 Java、跑 Gradle |
| Android SDK | platform 35 + build-tools 35.0.0 | 装 Android Studio 最省事，或只下 cmdline-tools |
| Python | 3.10+ | 转音频、同步前端 |

**构建步骤**（在仓库根目录执行）：

```bash
# 1) 装前端依赖（Capacitor 7）
cd MobileAPP/app && npm ci && cd ../..

# 2) mp3 母带 → Opus（1,500 句 × 8 = 12,000 条，8 进程约 20 分钟，产出 202 MB）
python MobileAPP/scripts/build_mobile_audio.py

# 3) 前端 + 音频 → 安卓工程（约 40 秒）
python MobileAPP/scripts/sync_web.py
cd MobileAPP/app && npx cap sync android && cd ..
#    注意用 sync 不是 copy：首次会生成 capacitor-cordova-android-plugins/，缺了它 Gradle 直接报错

# 4) 密钥（第一次）：生成自己的，别用别人的
cd MobileAPP/app/android
keytool -genkeypair -v -keystore keys/earloop-release.jks -alias earloop \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=EarLoop, OU=Family, O=EarLoop, L=Hangzhou, ST=Zhejiang, C=CN"
cp keystore.properties.example keystore.properties   # 再改成你自己的口令

# 5) 打包
./gradlew assembleRelease      # Windows: gradlew.bat assembleRelease
```

产物：`MobileAPP/app/android/app/build/outputs/apk/release/app-release.apk`。
没有 `keystore.properties` 也能打，只是会得到 `app-release-unsigned.apk`（测试机可装，不能覆盖官方包）。

**这套流程本身验证过**：在本仓库（路径带中文 `开源`）里用 JDK 21 + Android SDK 35 跑通了 `assembleRelease`，
产出未签名包约 3.3 MB（不含音频的占位包）；加上 12,000 条 `.ogg` 后就是 209.5 MB。两个已知前提：

- **路径含中文**（比如把仓库放在中文目录下）会让 AGP 直接报错，`gradle.properties` 里已加 `android.overridePathCheck=true`，不用自己改。
- `gradle-wrapper.properties` 用的是官方 `services.gradle.org` 地址，第一次构建会下 Gradle 8.11.1（约 130 MB）；国内网络慢可以换成腾讯云/阿里云的镜像地址。

**注意**：音频转码那一步最慢也最占磁盘（约 1.5 GB 中间文件），跳过它就会得到一个没声音的包；
`build_mobile_audio.py` 会跳过已存在的文件，中断了直接重跑。

想调手机版面就改 `MobileAPP/appweb/mobile.css`（窄屏专用）和 `appweb/shell.js`（播放引擎与原生桥），
改完从第 3 步重跑；`scripts/check_app_web.js` 是自带的前端自检（10 项断言），`scripts/shot_app.js` 可以截 360×800 的界面图先看效果。

---

## 十一、支持这个项目

**如果它真的帮到了你（比心）**

这套东西是我给自己和家人练耳朵做的，全部语料、全部音频、全部功能都免费，不打赏也一样能用。

如果它真的让你的英语听力有了质的变化，欢迎请我喝杯咖啡 ☕

打赏是自愿的、无偿的支持，不构成购买，也不换取额外服务。

<img src="docs/sponsor.png" alt="微信赞赏码" width="360">

二维码若失效，提个 issue 告诉我，我会更新，非常感谢。
