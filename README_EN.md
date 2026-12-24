<div align="center">

# EchoMind

**Open-Source Real-Time Transcription, Structured Minutes & Intelligent Answer Desktop Copilot for Classes & Interviews**

<p align="center"><a href="./README.md">简体中文</a> | <b>English</b></p>

[![CI](https://github.com/caTTo1in/EchoMind/actions/workflows/ci.yml/badge.svg)](https://github.com/caTTo1in/EchoMind/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-14151A.svg)](./LICENSE)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB.svg)](https://www.python.org/)
[![React 19 + TypeScript](https://img.shields.io/badge/React-19%20%7C%20TS-0F5E59.svg)](https://react.dev/)
[![Electron Desktop](https://img.shields.io/badge/Desktop-Electron%20Transparent%20HUD-4F46E5.svg)](https://www.electronjs.org/)
[![Local ASR](https://img.shields.io/badge/ASR-SenseVoice%20%2B%20Silero%20VAD-059669.svg)](https://github.com/k2-fsa/sherpa-onnx)

**Zero ASR Cost (Free Local Offline Transcription) · Silero Neural VAD · Dual-Track Audio & Offline Import · Liquid Glass Transparent HUD · Customizable Global Hotkeys**

</div>

---

## Overview

Unlike traditional voice-to-text tools that only dump raw transcripts without understanding context, **EchoMind** is a standalone desktop copilot built on a **fast/slow dual-channel multi-agent architecture**. While transcribing speech word-by-word locally for free, it simultaneously:

- **Understands Your Context**: Grounds answers in your PPTX / PDF / DOCX courseware, target Job Description (JD), personal resume, custom self-introduction, and STAR project flashcards;
- **Responds & Thinks Proactively in Real Time**: Filters filler speech in lectures, surfaces concise clarification pills & instant answers for tricky concepts, and generates first-person spoken outlines + follow-up warnings during interview prep;
- **Summarizes, Records & Archives Automatically**: Continuously maintains structured Markdown minutes, records dual-track mixed WAV audio for playback, and archives sessions into a drag-and-drop folder library.

---

## Feature Walkthrough

### 1. Classroom Mode Workbench

![Classroom Mode Workbench](docs/images/01-classroom.png)

- **High-Density Continuous Transcript Stream (Left)**:
  - Powered by **free offline local SenseVoice (`sherpa-onnx`) + Silero Neural VAD** for accurate noise-resistant segmentation, acoustic echo deduplication, and live word-by-word streaming preview;
  - Includes a **custom domain glossary / hotword correction dictionary** (`wrong -> right` rules applied live & offline) plus **double-click inline editing** to fix ASR typos on the spot;
  - When a tricky claim, implicit assumption, or question is detected, a compact **`? Question Pill`** appears inline right below the paragraph — click **Answer** to stream a concise explanation in place, or **+ Save to Notes** in one click.
- **Offline Audio File Import (Top-Right "Import Audio")**:
  - Import existing lecture/meeting recordings (`.wav` natively with zero extra dependencies; `.mp3` / `.m4a` / `.aac` / `.ogg` / `.flac` / `.webm` via local `ffmpeg`). EchoMind runs **Silero Neural VAD segmentation + free local SenseVoice batch transcription**, saves the playable recording, and auto-generates structured minutes.
- **Class Notes & Context-Aware AI Chat (Top-Right)**:
  - Jot down freeform notes & formulas (auto-saved) or switch to **AI Chat** to ask follow-up questions grounded in the live transcript, minutes, and uploaded slides.
- **Live Structured Course Minutes (Bottom-Right)**:
  - Rolling context memory automatically distills long lectures into clean Markdown sections (Core Concepts, Risks, Engineering Trade-offs, etc.).
- **Courseware Upload, BM25 Retrieval & Source Citations**:
  - Upload `.pptx` / `.pdf` / `.docx` / `.md` / `.txt` slides and notes; powered by **Okapi BM25 + page/slide-aware retrieval**, every classroom & interview answer automatically displays traceable reference badges (e.g. `DistributedSystems.pdf · Page 14`, `STAR Flashcard`), and original files remain one-click openable in local apps.
- **Dual-Track Audio Capture, Device Selector & Mini Picture-in-Picture**:
  - Captures **Windows native WASAPI loopback (system audio) + microphone simultaneously**, distinguishes speaker vs. self, and mixes both tracks into a replayable WAV file;
  - Pick exact speaker/microphone devices in Settings (ideal for Bluetooth headsets or USB interfaces) with automatic disconnect alerts, and click **Mini Window** to pin a compact floating view over fullscreen online courses.

---

### 2. Interview Prep Hub

![Interview Prep Hub](docs/images/02-interview-prep.png)

- **Inline JD & Resume Preview + External Notes**:
  - Upload PDF / DOCX or paste your target JD and resume to view parsed text inline (original files remain one-click openable);
  - Import external prep notes, company research, or interview guides compiled elsewhere — automatically retrieved during live Q&A.
- **4-in-1 Pre-Interview Toolkit**:
  1. **Private Memo**: Store **project details, workflow specifics, personal stories, and reverse-interview questions** — accessible as a separate transparent mini window during live sessions and synced to AI context;
  2. **Self-Introduction Studio**: Write your own self-intro (synced to live Q&A for consistent messaging) or generate tailored 1-minute / 3-minute drafts with one click;
  3. **Project STAR Flashcards**: Manually add/edit/delete STAR cards or auto-extract them from your resume; every card feeds live answers;
  4. **Mock Interview Coach**: Practice with an AI interviewer tailored to your JD, receiving STAR rubric scores and ready-to-speak high-scoring rewrites.

---

### 3. Liquid Glass Transparent Interview HUD & Floating Memo

> **Live Liquid Glass Opacity Demo (Smoothly adjustable from 92% down to 14%)**:

![Liquid Glass HUD Opacity Demo](docs/images/hud-opacity-demo.gif)

![Interview Transparent HUD](docs/images/03-interview-hud.png)

- **Native Pixel-Transparent Liquid Glass Overlay**:
  - Click **Launch Transparent HUD** to shrink into an always-on-top translucent overlay (`10%–92%` opacity slider, light/dark glass themes) while keeping underlying windows clearly visible;
  - Generates a crisp, distraction-free **One-Line Hook + Spoken Bullet Outline** grounded in your resume, JD, self-intro, and STAR cards;
  - Live HUD subtitles display **only the interviewer's speech** so your own answers never clutter the overlay, while silently recording your mic in the background for context-aware follow-up answers and complete post-interview debriefs (toggleable in Settings for Bluetooth headsets).
- **Minimal Focus Mode (`Alt + Shift + F`)**:
  - Hides header, alerts, and footer to leave only **AI Answer + Live Subtitles + Quick Input + Compact Hotkey Bar**.
- **Independent Resizable Transparent Memo Window (`Alt + Shift + M`)**:
  - Opens a separate `300×360` draggable, resizable translucent memo window right beside the HUD.
- **Bilingual ZH / EN Teleprompter Toggle (`Alt + Shift + L`)**:
  - Switch between Chinese and natural spoken English answers anytime — even when your uploaded resume is in Chinese.

#### Global Keyboard Shortcuts (Fully Customizable in Settings)

Every shortcut below can be re-recorded directly in **Settings → Global Hotkeys**, with instant OS conflict checks and one-click Reset to Defaults:

| Default Shortcut | Action |
| :--- | :--- |
| `Alt + Shift + A` | Trigger AI answer immediately for the latest transcript |
| `Alt + Shift + R` | Start / Stop dual-track Interview Audio capture |
| `Alt + Shift + M` | Toggle the independent transparent Memo window |
| `Alt + Shift + F` | Toggle Minimal Focus Mode |
| `Alt + Shift + ↑ / ↓` | Smoothly scroll the latest AI answer up / down |
| `Alt + Shift + H` | Show / Hide the floating HUD without stealing focus |
| `Alt + Shift + L` | Switch Chinese / English interview answer language |

---

### 4. Drag-and-Drop Library & Drafts

![Materials Library & Folders](docs/images/04-materials-library.png)

- **Clean Separation of Drafts vs. Archived Library**:
  - Unfinished or unsummarized sessions stay in **Drafts** (rename, archive, or permanently delete along with recordings);
  - Summarized or manually archived sessions move into **Library**.
- **Folder Tree, Drag-and-Drop, One-Click Export & Global Full-Text Search**:
  - Create custom folders (e.g., `Systems`, `Machine Learning`, `Interview Debriefs`) and drag sessions straight into them;
  - **One-click export** to a complete Markdown study bundle (minutes + notes + Q&A citations + full transcript for Obsidian / Notion) or standard `.srt` subtitles;
  - **Global full-text search** in the top bar searches across every session's transcripts, notes, minutes, answers, and slides with instant snippet previews;
  - Review full Markdown reports, inspect transcripts, play back saved WAV audio, attach supplementary files, or launch original documents natively.

---

### 5. Settings & Model Configuration (BYOK · 100% Local Data)

![Settings & Model Configuration](docs/images/05-settings.png)

- **Pluggable OpenAI-Compatible LLMs + One-Click Connectivity Test**:
  - One-click presets for **DeepSeek**, **OpenAI**, and **Local Ollama**, plus any custom OpenAI-compatible Base URL;
  - Separate fast-channel (routing / live Q&A) and deep-channel (proactive questions / full reports) models with HTTP/TLS connection pooling for lower first-token latency;
  - Built-in **Test Connection** button verifies your API key, endpoint, and model with live round-trip latency (ms).
- **3 ASR Modes**:
  - **Local Offline ASR (Recommended, Free)**: `sherpa-onnx` + `SenseVoiceSmall int8` (auto-warmed at startup) + **Silero Neural VAD** — ~100ms CPU decode per 3s segment, auto-detects ZH/EN/JA/KO/YUE with zero voice API fees;
  - **Cloud API ASR**: Compatible with OpenAI Whisper, SiliconFlow SenseVoice, etc.;
  - **Text-Only Debug Mode**: Test the entire multi-agent workflow without audio hardware.
- **Audio Device Selection, Custom Hotkeys & Auto-Reconnect**:
  - Choose specific Windows WASAPI loopback speaker & microphone inputs; customize all 8 global desktop hotkeys; built-in 25s WebSocket heartbeat and exponential-backoff auto-reconnect.

---

## Architecture

```mermaid
flowchart LR
    A["Dual-Track Audio / Offline Files<br/>Windows WASAPI / Mic / WAV·MP3"] --> B["Silero Neural VAD<br/>+ 420ms Preview + Echo Dedup"]
    B --> C["Pluggable ASR<br/>Local SenseVoice / Cloud API"]
    C --> D["Fast-Channel Agent<br/>Intent Router + Pooled Streaming Q&A"]
    C --> E["Slow-Channel Agent<br/>Questions / Follow-ups / Live Minutes"]
    F["Context Store<br/>Slides / JD / Resume / Intro / STAR"] --> D
    F --> E
    D --> G["FastAPI WebSocket Stream<br/>Heartbeat + Auto-Reconnect"]
    E --> G
    G --> H["Electron Desktop App<br/>Liquid Glass HUD + Memo + Custom Hotkeys"]
```

### Project Structure

```text
EchoMind/
├── backend/                     # Python FastAPI + WebSocket multi-agent engine
│   ├── app/
│   │   ├── config.py            # Local settings (config.local.json never committed)
│   │   ├── main.py              # REST API, WebSocket stream & static frontend hosting
│   │   ├── models/schemas.py    # Pydantic schemas
│   │   └── services/
│   │       ├── agent_engine.py  # Routing, Q&A, proactive questions, minutes, mock interview
│   │       ├── doc_parser.py    # PDF / DOCX / PPTX / MD parsing, BM25 retrieval & citations
│   │       ├── llm_client.py    # OpenAI-compatible async streaming client (pooled + test)
│   │       ├── system_audio.py  # Windows native WASAPI dual-track capture & device listing
│   │       ├── audio_importer.py# Offline audio decode (native WAV / ffmpeg) & batch VAD
│   │       ├── audio_recorder.py# Dual-track mixed WAV recording
│   │       ├── session_store.py # Local JSON sessions, folders & original file storage
│   │       ├── vad.py           # Silero Neural VAD with energy fallback
│   │       └── asr/             # Pluggable ASR (sherpa-onnx warmup / Cloud / Mock)
│   ├── scripts/download_local_asr.py  # One-click local SenseVoice model downloader
│   ├── tests/                   # Automated pytest unit & API E2E test suite
│   └── requirements.txt
├── frontend/                    # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/components/          # TopNavBar, ClassroomView, InterviewPrepView, InterviewHudView, etc.
├── desktop/                     # Frameless transparent Electron desktop shell
│   ├── main.js                  # Backend lifecycle, transparent HUD, memo window, custom hotkeys
│   ├── preload.js               # Context-isolated IPC bridge
│   └── assets/                  # App icons
├── docs/images/                 # Screenshots & HUD opacity demo GIF
├── setup.ps1                    # Windows one-click automated installer
├── start-desktop.ps1            # Desktop launcher script
├── 启动EchoMind.bat              # Double-click launcher
├── .env.example                 # Environment variable template
└── config.example.json          # Settings file template
```

---

## Quick Start

### Requirements

- **OS**: Windows 10 / 11 (recommended for native WASAPI dual-track capture & transparent Liquid Glass HUD; macOS / Linux can run the web & basic desktop app)
- **Python**: 3.9+
- **Node.js**: 18+

### Option 1: Download Windows One-Click Installer `.exe` (Recommended · Zero Dependencies)

**No Python, no Node.js, no terminal required!**

1. Go to [**GitHub Releases**](https://github.com/caTTo1in/EchoMind/releases/latest) and download:
   - **`EchoMind-Setup-x.y.z.exe`** (Standard Windows installer with Desktop & Start Menu shortcuts); or
   - **`EchoMind-x.y.z-win-x64.zip`** (Portable edition — extract and double-click `EchoMind.exe`).
2. Launch **EchoMind** from your Desktop shortcut.
3. Click **Settings** in the top-right corner:
   - Enter your DeepSeek / OpenAI / Ollama API Key and save;
   - Click **"一键下载免费模型 (~228MB)"** in the ASR card to download the free offline SenseVoice model right inside the app with a live progress bar.

### Option 2: Double-Click Source Installer (`一键安装EchoMind.bat`)

If you downloaded the source repository ZIP:
1. Double-click **`一键安装EchoMind.bat`** in the project root (automatically checks Python & Node.js via `winget`, uses fast mirrors, downloads offline models, builds the app, creates a Desktop shortcut, and launches EchoMind).
2. To build the `.exe` installer locally yourself, run `powershell -ExecutionPolicy Bypass -File .\build-installer.ps1`.

### Option 3: Mobile & Tablet PWA (iPhone / Android · No PC Required)

On the go or in an offline classroom? Open EchoMind's standalone **Mobile PWA** (`mobile/`, deployed with HTTPS via GitHub Pages; 100% local phone storage):

- **URL**: [`https://catto1in.github.io/EchoMind/`](https://catto1in.github.io/EchoMind/)
- **Add to Home Screen**: Tap **Share → Add to Home Screen** on iOS Safari or **Install App** on Android Chrome for a full-screen app experience.
- Includes live microphone transcription (free browser Web Speech API or SiliconFlow SenseVoice / Groq / OpenAI), audio upload, structured minutes, dark interview teleprompter (ZH/EN), STAR flashcards, mock interviews, glossary correction, and Markdown export.

### Option 4: Manual Developer Setup

<details>
<summary>Expand manual installation & dev hot-reload steps</summary>

```powershell
# 1. Backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install sherpa-onnx PyAudioWPatch
python scripts/download_local_asr.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# 2. Frontend (in a second terminal)
cd frontend
npm install
npm run build   # or `npm run dev` for hot-reload at http://127.0.0.1:5173

# 3. Electron Desktop Shell
cd desktop
npm install
npm start
```

</details>

---

## Privacy & API Key Security

- **100% Local-First**: Transcripts, recordings, resumes, JDs, memos, and API keys live exclusively on your machine (`data/` and `config.local.json`). EchoMind uses no third-party relay servers.
- **Git Safety**: `.gitignore` excludes `config.local.json`, `.env`, `data/`, `models/`, and `.lnk` by default.

---

## Disclaimer & License

EchoMind is built strictly for **personal classroom learning, note-taking, mock interview practice, and personal knowledge management**. Please always comply with the rules and policies of your classes, meetings, and interviews.

Released under the [MIT License](./LICENSE). Stars, Forks, Issues, and PRs are welcome!
