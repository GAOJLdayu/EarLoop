# 第三方组件与内容说明

本仓库的**代码**（HTML/CSS/JS 与 `tools/` 下的 Python）按 MIT 发布；
**语料**按 CC BY 4.0 发布。下面列出用到的第三方模型、库与外部内容，以及各自的许可义务。

## 1. 语音合成模型

### Kokoro-82M

- 用途：生成 `audio/masters_oss/` 下的全部母带音频（仓库内附全量母带）。
- 作者/发布：hexgrad，权重许可证 **Apache-2.0**。
- 地址：https://huggingface.co/hexgrad/Kokoro-82M
- 义务：保留版权与许可声明；若你修改并再分发权重，需注明改动。
  **本仓库不再分发权重**，只提供加载脚本，模型由用户本机自动下载。

### espeak-ng（运行时依赖，未随仓库分发）

- 用途：Kokoro 的发音前端（misaki/phonemizer）在遇到词表外单词（专名、生僻词）时，
  调用 espeak-ng 生成 IPA 音素，否则该句会合成失败。
- 许可证：**GPL-3.0**。
- 注意：本仓库**不打包、不分发** espeak-ng 的任何二进制或数据文件；
  它由使用者在本地通过 `pip install espeakng-loader` 自行安装。
  因为不构成分发，本仓库代码仍按 MIT 授权。如果你要把整套环境打成绿色包发给别人，
  请自行确认 GPL-3.0 的合规方式（通常需要一并提供 espeak-ng 源码与许可文本）。

## 2. Python 依赖（均由使用者自行安装，未随仓库分发）

| 组件 | 用途 | 许可证 |
| :--- | :--- | :--- |
| PyTorch | 推理运行时 | BSD-3-Clause |
| kokoro（pip 包） | Kokoro 推理管线 | Apache-2.0 |
| misaki | 英语 G2P（字素→音素） | 见仓库 kgraph/hexgrad/misaki |
| spaCy + en_core_web_sm | 分词/词性，供 G2P 使用 | MIT |
| phonemizer | 调用 espeak-ng 的封装 | GPL-3.0 |
| espeakng-loader | 提供 espeak-ng 动态库路径 | MIT |
| imageio-ffmpeg / FFmpeg | 变调与 MP3 编码 | BSD / LGPL-2.1+（FFmpeg 构建差异较大，分发二进制前请自行确认） |
| mutagen | 读取 MP3 时长 | GPL-2.0+ |
| NumPy | 数值处理 | BSD-3-Clause |

> 仓库里的 `tools/synth_kokoro.py` 只是**调用**上述库，不包含、不修改它们的源码。

## 3. 前端

- 无任何 CDN、Web 字体、第三方 JS 库或统计脚本，全部为手写原生实现，
  离线可用，也不收集任何数据。
- 训练进度只写入浏览器 `localStorage`（键名 `earloop.v1`），不上传、不含账号信息。

## 4. 语料

- 1,500 句为面向听说训练重新撰写的句子，按 CC BY 4.0 授权，
  来源与原创性说明见 `LICENSE-CONTENT.md`。

## 5. 本仓库包含 / 不包含的内容

**已包含**：`audio/masters_oss/` 下的全量母带（12,000 条 mp3，660 MB），
由 Kokoro-82M 在本机合成；音频本身按 CC BY 4.0 授权，可随仓库分发。

**未包含**（避免许可与体积问题）：

- Kokoro 模型权重本体（312 MB）——首次运行 `tools/synth_kokoro.py` 时由脚本自动下载；
- 用商业 TTS 音色合成的另一套母带与 5/10 分钟 MP3（约 7.8 GB）——该音源不允许再分发，
  只留在作者本地自用，也不在本仓库的构建流程里。
