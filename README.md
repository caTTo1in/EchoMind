<div align="center">

# EchoMind

**面向课堂学习与面试备考的开源实时听写、结构化总结与智能应答桌面副驾驶（Desktop Copilot）**

<p align="center"><b>简体中文</b> | <a href="./README_EN.md">English</a></p>

[![CI](https://github.com/caTTo1in/EchoMind/actions/workflows/ci.yml/badge.svg)](https://github.com/caTTo1in/EchoMind/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-14151A.svg)](./LICENSE)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB.svg)](https://www.python.org/)
[![React 19 + TypeScript](https://img.shields.io/badge/React-19%20%7C%20TS-0F5E59.svg)](https://react.dev/)
[![Electron Desktop](https://img.shields.io/badge/Desktop-Electron%20Transparent%20HUD-4F46E5.svg)](https://www.electronjs.org/)
[![Local ASR](https://img.shields.io/badge/ASR-SenseVoice%20%2B%20Silero%20VAD-059669.svg)](https://github.com/k2-fsa/sherpa-onnx)

**零语音识别费用（本地免费离线逐字转写） · Silero 神经 VAD 断句 · 双轨内录 & 离线录音导入 · 液态玻璃透明悬浮窗 · 自定义全局快捷键**

</div>

---

## 项目简介

不同于传统「只管录音转文字、不管理解与互动」的听写工具，**EchoMind** 是一个独立可双击启动的桌面应用，采用 **快慢双通道多 Agent 架构**，在本地逐字实时听写的同时，自动完成：

- **听懂上下文**：关联你的 PPT / PDF / Word 课件、岗位 JD、个人简历、自填自我介绍与项目 STAR 闪卡；
- **实时应答与主动思考**：课堂场景下过滤无效口水话、针对真问题与易混边界给出简明解答与提问建议；面试场景下结合你的真实项目经历输出第一人称口述骨架与追问预警；
- **自动纪要与归档复盘**：边听边整理高密度分节文字纪要，自动保存录音供课后回放，结束一键归档进可拖拽分类的资料库。

---

## 界面与功能详解

### 1. 课堂模式工作台（Classroom Mode）

![课堂模式工作台](docs/images/01-classroom.png)

- **高密度连续听写流（左侧）**：
  - 支持 **本地免费离线 SenseVoice（`sherpa-onnx`）+ Silero 神经网络 VAD** 精准断句（抗风扇/键盘噪声，自动防声学回声重复）与逐字实时流式预览，自动合并短句成连贯段落，无冗余碎片格子；
  - 支持 **自定义专业术语 / 热词纠偏词典**（如 `单飞 -> SingleFlight`），实时转写自动纠偏，且任意听写段落均支持 **双击就地修正错别字**；
  - 检测到易混概念、隐含假设或值得追问的知识点时，直接在对应段落下方内嵌简洁的 **`? 疑问胶囊`**，点击 **`回答`** 即可在听写流就地流式展开精炼答案，并可一键 **`+ 记入笔记`**。
- **离线录音文件批量导入（顶栏「导入录音」按钮）**：
  - 课后或会后手头有录音文件？一键导入 `.wav`（原生免依赖解析）或 `.mp3` / `.m4a` / `.aac` / `.ogg` / `.flac` / `.webm`（本机装有 `ffmpeg` 时自动解码），自动执行 **Silero 神经 VAD 切段 + 本地免费 SenseVoice 批量转写**、自动保存可回放音频并生成结构化课程纪要。
- **随堂笔记 / AI Chat（右上）**：
  - 自由记录随堂灵感与重点公式（自动持久化），随时切换 **`AI Chat`** 标签基于当前课堂上下文、课件与纪要向 AI 自由追问。
- **实时结构化课程纪要（右下）**：
  - 随听写推进自动维护滚动上下文记忆，并整理为清晰的 Markdown 分节纪要（核心原理、风险点、工程对策等）。
- **课件上传、BM25 精准检索与出处标注（顶栏「课件」按钮）**：
  - 支持上传 `.pptx` / `.pdf` / `.docx` / `.md` / `.txt` 课件与补充笔记，内置 **Okapi BM25 + 页码/Slide 感知检索**，AI 回答下方自动附带参考出处标签（如 `分布式系统.pdf · 第 14 页` / `STAR 闪卡`），上传的原文件也可直接点击用本机 PowerPoint / Word / PDF 阅读器打开。
- **全场景双轨收音、设备自选与网课小窗（底部悬浮坞）**：
  - 支持 **Windows 原生 WASAPI 双轨内录**（同时采集电脑网课声音 + 麦克风，自动区分主讲与自己，并实时混音保存完整双轨 WAV 录音支持进度条回放）；
  - 多耳机/蓝牙/外接声卡用户可在设置中**手动指定内录扬声器与麦克风设备**，音频设备热插拔断连时自动提示；
  - 看全屏网课时点击右上角 **`网课小窗`** 可将窗口收缩置顶悬浮在屏幕角落。

---

### 2. 面试准备区（Interview Prep Hub）

![面试准备区](docs/images/02-interview-prep.png)

- **目标岗位 JD & 个人简历内联展示**：
  - 上传 PDF / Word 或直接粘贴 JD 与简历，解析后的内容直接内联显示在两张卡片内供随时核对，原文件支持一键本机打开；
  - 支持点击右上角 **`外部资料`** 导入你在其他 AI 工具中整理好的面经、公司调研或技术拆解文档，实时问答时自动读取。
- **四合一考前备考工作台**：
  1. **私密备忘录**：记录 **项目细节、项目流程、个人故事细节、反问清单**，实时面试小窗可独立弹出透明备忘录随时查看，AI 问答同步参考；
  2. **自我介绍定制**：提供 **「我的自填自我介绍」** 编辑框（自动同步给 AI 实时问答保持口径一致），并可一键让 AI 生成 1 分钟极简版 / 3 分钟亮点版或一键填入自填框微调；
  3. **项目 STAR 闪卡**：支持 **「+ 手动添加闪卡」** 自由编写/编辑/删除项目 S-T-A-R 卡片，也支持 AI 一键从简历提取，所有闪卡均同步供实时问答引用；
  4. **模拟面试对练**：AI 扮演目标岗位面试官逐题提问，提交作答后按 STAR 法则自动打分并给出可直接背诵的高分改写示范。

---

### 3. 面试透明小窗 HUD & 独立透明备忘录

> **液态玻璃透明度实时调节效果演示（92% → 14% 自由滑块穿透底层画面）**：

![面试透明小窗透明度实时调节演示](docs/images/hud-opacity-demo.gif)

![面试透明小窗 HUD 界面细节](docs/images/03-interview-hud.png)

- **原生液态玻璃半透明悬浮窗**：
  - 点击面试准备区底部 **`弹出面试透明小窗`**，桌面窗口自动收缩为置顶透明浮窗（支持 `10%–92%` 滑块自由调透明度、深浅玻璃主题切换），底下的内容清晰透出、文字锐利易读；
  - 实时结合 JD、简历、自填自我介绍与 STAR 闪卡输出极简 **「一句话定调 + 口述骨架」**，去除多余干扰卡片，专注快速口述；
  - 实时字幕区**只显示面试官说的话**（自己开口答题不刷屏），同时后台静默保留你的回答供 AI 衔接追问及面后生成完整双人录音与复盘报告（戴蓝牙耳机用户亦可在设置中一键关闭后台麦克风采集）。
- **极简专注模式（眼睛图标 / `Alt+Shift+F`）**：
  - 一键隐藏顶栏与底栏，仅保留 **AI 提词回答 + 面试官实时字幕 + 快速提问框 + 极简单行快捷键提示**。
- **独立可缩放透明备忘录小窗（📁 图标 / `Alt+Shift+M`）**：
  - 点击底栏文件夹图标会在旁侧**独立弹出一个小巧半透明的备忘录窗口**（默认 `300×360`），可自由拖动位置并通过右下角拖拽手柄随时调节大小。
- **一键共享面试音频**：
  - 底部精简为 **`共享面试音频`**（同时开启系统音频采集面试官 + 麦克风采集自己）+ 📁 备忘录 + **`结束复盘`**。

#### 全局键盘快捷键（支持在设置页一键自定义）

所有快捷键均可在右上角 **「设置 → 全局快捷键自定义」** 中点击录制修改、实时检测系统占用冲突并一键恢复默认，以下为默认键位：

| 默认快捷键 | 功能说明 |
| :--- | :--- |
| `Alt + Shift + A` | 立即对最近一句听写内容触发 AI 回答 |
| `Alt + Shift + R` | 一键开启 / 停止「共享面试音频」（双轨收音） |
| `Alt + Shift + M` | 打开 / 关闭独立透明备忘录小窗 |
| `Alt + Shift + F` | 切换极简专注模式（仅保留回答、字幕、输入框与快捷键提示） |
| `Alt + Shift + ↑ / ↓` | 上下平滑滚动最新回答内容 |
| `Alt + Shift + H` | 一键隐藏 / 显隐悬浮小窗（不抢占其他软件焦点） |
| `Alt + Shift + L` | 一键切换中文 / 英文面试提词输出（支持中文简历自动输出地道英文口述骨架） |

---

### 4. 资料库（拖拽文件夹归档）& 草稿箱

![资料库与文件夹归档](docs/images/04-materials-library.png)

- **草稿箱 vs 资料库清晰分层**：
  - 未生成总结的临时听写与备考会话自动留在 **`草稿箱`**（支持重命名、手动归档或彻底删除连同录音）；
  - 点击「结束并总结」或手动归档后的记录自动进入 **`资料库`**。
- **文件夹树、原生拖拽归类、一键导出与全局全文搜索**：
  - 支持新建/删除自定义文件夹（如 `计算机系统`、`机器学习`、`面经复盘`），直接把听写条目**拖到目标文件夹**即可完成分类；
  - 支持 **一键导出完整 Markdown**（合并复盘总结 + 随堂笔记 + 问答出处 + 逐字稿，直接导入 Obsidian / Notion / 飞书）与 **导出 `.srt` 时间轴字幕**；
  - 顶栏搜索支持 **跨会话全局全文检索**（穿透搜索所有会话的听写原文、笔记、纪要、回答与课件），实时预览命中片段并一键跳转；
  - 右侧支持查看完整 Markdown 复盘总结、切换听写原文、回放保存的 WAV 录音、追加补充课件或直接用本机软件打开原文件。

---

### 5. 系统与模型设置（BYOK · 数据与 Key 100% 本地）

![系统与模型设置](docs/images/05-settings.png)

- **大模型可插拔 + 一键连通性测试（兼容所有 OpenAI 格式接口）**：
  - 内置 **DeepSeek**、**OpenAI**、**本地 Ollama** 一键预设，也可填入硅基流动、通义千问、Kimi 等任意兼容 Base URL；
  - 支持分别指定快通道模型（意图路由 / 实时应答）与深度模型（疑问分析 / 复盘报告），内置长连接池复用大幅降低首字延迟；
  - 提供 **`测试连接`** 按钮，一键验证 Key、Base URL 与模型名是否可用并显示实时往返延迟（ms），排查配置零门槛。
- **语音转文字（ASR）三档自由切换**：
  - **本地离线识别（推荐，免费）**：基于 `sherpa-onnx` + `SenseVoiceSmall int8` 模型（启动自动后台预热）与 **Silero 神经 VAD**，纯 CPU 约 100ms 即可完成 3 秒音频解码，支持中/英/日/韩/粤语自动识别与逐字流式预览，**零语音 API 费用**；
  - **云端 API 识别**：兼容 OpenAI Whisper、硅基流动 SenseVoice 等音频转写接口；
  - **纯文本调试**：无需语音模型即可手动输入文字完整体验所有 Agent 能力。
- **音频采集设备自选 & 全局快捷键自定义**：
  - 支持手动指定 Windows WASAPI 内录扬声器与麦克风设备（支持一键刷新设备列表），完美适配蓝牙耳机、虚拟声卡与外置麦；
  - 桌面端支持在设置页点击录制修改全部 8 个全局快捷键，实时提示系统快捷键冲突并自动持久化到本地。
- **触发灵敏度调节 & 断线自动重连**：可分别微调「提问检测灵敏度」与「主动疑问 / 追问预警灵敏度」；内置 WebSocket 25 秒心跳保活与指数退避自动重连，长网课稳如磐石。

---

## 技术架构

```mermaid
flowchart LR
    A["双轨音频 / 离线录音<br/>Windows WASAPI / 麦克风 / WAV·MP3"] --> B["Silero 神经 VAD 断句<br/>+ 420ms 滑窗预览 + 回声去重"]
    B --> C["可插拔 ASR<br/>本地 SenseVoice / 云端 API"]
    C --> D["快通道 Agent<br/>意图路由 + 连接池流式应答"]
    C --> E["慢通道 Agent<br/>主动疑问 / 追问预警 / 滚动纪要"]
    F["上下文知识库<br/>课件 / JD / 简历 / 自我介绍 / STAR 闪卡"] --> D
    F --> E
    D --> G["FastAPI WebSocket 实时推送<br/>心跳保活 + 断线自动重连"]
    E --> G
    G --> H["Electron 桌面应用<br/>液态玻璃 HUD + 独立备忘录 + 自定义快捷键"]
```

### 目录结构

```text
EchoMind/
├── backend/                     # Python FastAPI + WebSocket 多通道 Agent 引擎
│   ├── app/
│   │   ├── config.py            # 本地配置管理（config.local.json 绝不入库）
│   │   ├── main.py              # REST API、WebSocket 推流与静态前端托管
│   │   ├── models/schemas.py    # Pydantic 数据模型
│   │   └── services/
│   │       ├── agent_engine.py  # 路由 / 实时应答 / 疑问 / 追问 / 纪要 / 模拟面试
│   │       ├── doc_parser.py    # PDF / DOCX / PPTX / MD 解析、BM25 检索与页码出处标注
│   │       ├── llm_client.py    # OpenAI 兼容异步流式客户端（连接池复用 + 连通测试）
│   │       ├── system_audio.py  # Windows 原生 WASAPI 双轨内录与设备枚举
│   │       ├── audio_importer.py# 离线录音解码（原生 WAV / ffmpeg）与批量转写切段
│   │       ├── audio_recorder.py# 实时双轨混音 WAV 录音存储
│   │       ├── session_store.py # 本地 JSON 会话、文件夹与原文件持久化
│   │       ├── vad.py           # Silero 神经 VAD 实时断句、流式滑窗与能量兜底
│   │       └── asr/             # 可插拔 ASR（sherpa-onnx 后台预热 / Cloud Whisper / Mock）
│   ├── scripts/download_local_asr.py  # 一键下载免费本地 SenseVoice 模型
│   ├── tests/                   # pytest 自动化单元测试与全链路接口测试
│   └── requirements.txt
├── frontend/                    # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/components/          # TopNavBar / ClassroomView / InterviewPrepView / InterviewHudView / FloatingMemoWindow / MaterialsLibraryView 等
├── desktop/                     # Electron 无边框透明桌面应用外壳
│   ├── main.js                  # 自动托管后端、透明悬浮窗、独立备忘录窗、全局快捷键
│   ├── preload.js               # 安全上下文桥接 IPC
│   └── assets/                  # 桌面应用图标
├── docs/images/                 # README 功能演示截图
├── setup.ps1                    # Windows 一键全自动安装脚本
├── start-desktop.ps1            # 独立桌面应用启动脚本
├── 启动EchoMind.bat              # 双击启动批处理
├── .env.example                 # 环境变量模板
└── config.example.json          # 配置文件模板
```

---

## 快速开始

### 环境要求

- **操作系统**：Windows 10 / 11（推荐，完整支持原生双轨内录与液态玻璃透明悬浮窗；macOS / Linux 可运行网页与基础桌面端）
- **Python**：3.9 及以上
- **Node.js**：18 及以上

### 方式一：下载 Windows 一键安装包 `.exe`（最推荐 · 零环境依赖）

**不需要安装 Python、不需要 Node.js、不需要敲任何命令行！**

1. 前往本仓库右侧 [**Releases 页面**](https://github.com/caTTo1in/EchoMind/releases/latest) 下载：
   - **`EchoMind-Setup-x.y.z.exe`**（标准安装向导，双击一路下一步自动创建桌面快捷方式）；或
   - **`EchoMind-x.y.z-win-x64.zip`**（绿色免安装版，解压后双击 `EchoMind.exe` 直接运行）。
2. 双击桌面 **`EchoMind`** 图标启动软件；
3. 点击右上角 **`设置`** 图标：
   - 选择 DeepSeek / OpenAI / 本地 Ollama，填入你自己的 API Key 并点击 **`保存设置`**；
   - 在「语音转文字（ASR）」卡片中点击 **`一键下载免费模型 (~228MB)`**（内置国内高速镜像与进度条），完成后即可永久免费离线逐字听写！

---

### 方式二：下载源码后双击 `一键安装EchoMind.bat`

如果你克隆或下载了源码压缩包：

1. 直接 **双击项目根目录的 `一键安装EchoMind.bat`**（脚本会自动检测并尝试通过 `winget` 补齐 Python / Node.js，全程使用清华 PyPI / 淘宝 npm / Electron 国内镜像加速，自动下载免费离线模型并创建桌面快捷方式）；
2. 安装完成后会自动拉起 EchoMind，之后直接双击桌面或根目录的 **`EchoMind.lnk`** 即可启动！

> 开发者如需手动在本地自行打包 `.exe` 安装包，运行 `powershell -ExecutionPolicy Bypass -File .\build-installer.ps1` 即可。

---

### 方式三：手机 / 平板免电脑直用（移动端 PWA 网页版）

出门在外或线下教室没带电脑？直接用 **iPhone Safari / Android Chrome** 打开在线移动端 PWA（由本仓库 `mobile/` 自动部署至 GitHub Pages，自带 HTTPS 麦克风权限，100% 手机本地存储）：

- **访问地址**：[`https://catto1in.github.io/EchoMind/`](https://catto1in.github.io/EchoMind/)
- **安装到手机桌面**：iPhone 点底部「分享 → 添加到主屏幕」/ Android 点右上角菜单「安装应用」，即可像原生 App 一样全屏运行；
- **功能覆盖**：手机实时听写（支持浏览器免费原生语音识别 & 硅基流动 SenseVoice / Groq 云端高精度识别）、导入手机录音、实时纪要与笔记、深色护眼面试提词器（中英切换 + STAR 闪卡 + 私密备忘 + 模拟面试）、术语纠偏与一键导出 Markdown。

---

### 方式四：开发者手动分步启动

<details>
<summary>点击展开手动安装与开发热重载步骤</summary>

#### 1. 安装并启动后端

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 可选：免费离线本地语音识别 + Windows 双轨内录
pip install sherpa-onnx PyAudioWPatch
python scripts/download_local_asr.py

# 启动后端 (http://127.0.0.1:8000)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

#### 2. 安装并构建前端（或开发模式运行）

```powershell
cd frontend
npm install

# 方式 A：构建静态资源供独立桌面应用直接加载
npm run build

# 方式 B：开发模式热重载 (http://127.0.0.1:5173)
npm run dev
```

#### 3. 启动桌面应用外壳

```powershell
cd desktop
npm install
npm start
```

</details>

---

## 隐私与 API Key 安全说明

- **所有数据仅保存在你的本机**：课程听写、录音、简历、JD、私密备忘录与 API Key 均只存在本地 `data/` 与 `config.local.json`，EchoMind 不设任何第三方中转服务器。
- **防泄露保护**：`.gitignore` 已默认屏蔽 `config.local.json`、`.env`、`data/`、`models/` 与 `.lnk` 文件；二次开发提交代码前请务必确认未将上述本地文件加入 Git 暂存区。

---

## 常见问题（FAQ）

<details>
<summary>1. 下载本地 SenseVoice 语音模型较慢怎么办？</summary>

`backend/scripts/download_local_asr.py` 默认支持国内镜像自动跳转；如果网络不稳定，也可以手动下载 `sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17` 解压到项目根目录的 `models/` 文件夹，或在设置中切换为「云端 API 识别」（支持硅基流动免费/低价 SenseVoice API）。
</details>

<details>
<summary>2. 为什么必须用桌面版（EchoMind.lnk）而不是浏览器开面试透明小窗？</summary>

Chrome / Edge 的画中画（Document Picture-in-Picture）受浏览器底层限制是不透明窗口；通过 Electron 桌面端启动时，EchoMind 采用 Windows 原生 DWM 像素级透明渲染，才能真正透出底下的画面并支持独立可缩放的透明备忘录小窗与全局快捷键。
</details>

<details>
<summary>3. 使用声明</summary>

本项目仅供个人**课堂学习、笔记整理、模拟面试练习与个人知识管理**使用。请在各类在线会议、考试与面试场景中严格遵守主办方及平台规则。
</details>

---

## License

本项目基于 [MIT License](./LICENSE) 开源，欢迎 Star、Fork 与提交 Issue / PR！
