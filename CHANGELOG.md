# Changelog

All notable changes to **EchoMind** are documented in this file.

## [v0.6.1] - 2026-12-24

### Improved
- **Cleaner Interview HUD Subtitles**: Live Interview HUD subtitles and streaming captions now display **only the interviewer's speech**, preventing your own answers from cluttering the window while silently keeping your audio in the background for smarter AI follow-up context, full WAV replay, and complete post-interview debriefs.
- **Smarter `Alt+Shift+A` Targeting**: Fixed quick-answer hotkey in Interview Mode so it always targets the interviewer's latest question (never your own interim speech).
- **Pure Interview Teleprompter**: Removed the interview follow-up warning box across Desktop HUD & Mobile PWA to keep the teleprompter ultra-clean, faster, and lower API cost (Classroom Mode's `?` doubt pills remain intact).
- **Optional Mic Toggle in Settings**: Added `interview_capture_mic` in Settings → Audio Capture (enabled by default) for Bluetooth headset users who prefer pure system-loopback capture.

## [v0.7.0] - 2026-12-23

### Added
- **Standalone Mobile PWA (`mobile/`)**: Added a zero-backend, mobile-first PWA (React 19 + TypeScript + Tailwind v4 + Service Worker + Web App Manifest) designed for iPhone Safari, iPad, and Android Chrome — installable directly to the phone home screen with 100% local browser storage.
- **Dual Mobile ASR Engines**: Supports zero-key free browser Web Speech API live transcription AND high-accuracy cloud ASR (SiliconFlow `FunAudioLLM/SenseVoiceSmall`, Groq Whisper, OpenAI Whisper) with adaptive VAD and offline phone audio upload.
- **Mobile Teleprompter & Prep Suite**: Eye-friendly dark mobile teleprompter (ZH/EN toggle, quick private memo sheet), JD/Resume/Self-Intro/STAR flashcards, Mock Interview coach, full-text local Library search, Markdown export, and domain glossary correction.
- **GitHub Pages Auto-Deploy (`.github/workflows/pages.yml`)**: Automatically builds and deploys the Mobile PWA with free HTTPS to `https://catto1in.github.io/EchoMind/`.

## [v0.6.0] - 2026-12-23

### Added
- **Standalone Windows Installer (`EchoMind-Setup.exe`) & Portable Edition**: Added PyInstaller (`backend/echomind_backend.spec`, `backend/run_server.py`) + Electron Builder NSIS/ZIP packaging (`desktop/package.json`) and automated GitHub Actions Release workflow (`.github/workflows/release.yml`) — zero Python, Node.js, or terminal required!
- **In-App One-Click Local ASR Model Downloader**: Added `POST /api/asr/download-local` & `GET /api/asr/download-status` (`backend/app/services/model_downloader.py`) plus a live progress bar button right inside **Settings → 语音转文字 (ASR)** to download the free offline SenseVoice model (~228 MB) & Silero VAD without touching a terminal.
- **Writable User-Data Isolation (`ECHOMIND_DATA_DIR`)**: Packaged `.exe` stores `config.local.json`, `data/`, and `models/` safely under `%APPDATA%\EchoMind` so user data survives app upgrades and requires no Administrator privileges.
- **Double-Click Source Installer (`一键安装EchoMind.bat`)**: Upgraded `setup.ps1` with automatic `winget` Python/Node detection, China high-speed mirrors (Tsinghua PyPI, npmmirror, Electron mirror), Desktop shortcut creation, and auto-launch.

## [v0.5.0] - 2026-12-14

### Added
- **Domain Glossary & ASR Typo Correction Dictionary**: Configure custom `wrong -> right` rules and domain terms in Settings (`backend/app/services/glossary.py`); automatically corrects real-time streaming & offline imported transcripts and injects term hints into LLM prompts.
- **Inline Transcript Editing**: Hover any transcript paragraph to click **修正** (or double-click the paragraph) to fix ASR typos directly in place (`PATCH /api/sessions/{id}/transcripts/{seg_id}`), syncing seamlessly even across merged blocks.
- **One-Click Study Export (Markdown & SRT)**: Export any archived session as a complete Markdown bundle (minutes + notes + Q&A with citations + timestamped transcript, ready for Obsidian/Notion/Feishu) or standard `.srt` subtitles (`GET /api/sessions/{id}/export`).
- **Global Cross-Session Full-Text Search**: Upgraded top-bar search (`GET /api/search`) to search across all sessions' transcripts, notes, minutes, final reports, AI answers, and uploaded documents with instant snippet previews and jump-to-session navigation.

## [v0.4.0] - 2026-12-14

### Added
- **BM25 Retrieval & Source Citations**: Upgraded document retrieval from raw overlap scoring to zero-dependency Okapi BM25 with IDF weighting, technical-term boosting, and PDF page / PPTX slide / Markdown heading awareness (`backend/app/services/doc_parser.py`).
- **Inline Citation Badges**: Classroom answers and Interview HUD teleprompter cards now display concise reference badges (e.g., `分布式系统.pdf · 第 14 页`, `STAR 闪卡 · 项目名`, `目标岗位 JD`) so every AI answer is traceable.
- **Automated Test Suite (`pytest`)**: Added isolated unit & E2E API tests under `backend/tests/` covering BM25 ranking & citations, WAV decoding & resampling, Silero/energy VAD segmentation, dual-track WAV mixing, audio device enumeration, settings persistence, and offline audio import.
- **GitHub Actions CI & Open-Source Templates**: Added `.github/workflows/ci.yml` (automated backend `pytest` + frontend `tsc/vite build` + Electron syntax checks on every push/PR), Issue/PR templates, and live CI status badges in both `README.md` and `README_EN.md`.

## [v0.3.0] - 2026-12-10

### Added
- **Manual Audio Device Selector**: Enumerate and pick specific Windows WASAPI loopback speakers and microphones in Settings (`GET /api/audio-devices`), with graceful fallback to system defaults.
- **Offline Audio File Import**: Import existing `.wav` (native) or `.mp3/.m4a/.aac/.ogg/.flac/.webm` (via local `ffmpeg`) recordings in Classroom Mode for automatic Silero VAD segmentation, free local SenseVoice batch transcription, WAV playback persistence, and structured minutes generation.
- **Customizable Global Desktop Hotkeys**: Re-record all 8 global Electron shortcuts directly in Settings with live OS conflict feedback, persistence to `userData/hotkeys.json`, and instant reflection in the Interview HUD.
- **English Documentation**: Added `README_EN.md` with bilingual switcher.

### Changed
- Removed unused legacy frontend files (`Sidebar.tsx`, `ContextDrawer.tsx`, `uikit/`).

## [v0.2.0] - 2026-12-08

### Added
- **Silero Neural VAD**: Replaced pure energy thresholding with `silero_vad.onnx` (0.6 MB) neural speech segmentation and automatic energy fallback.
- **Bilingual Interview Teleprompter (`Alt+Shift+L`)**: One-click ZH / EN output switch in the Interview HUD even when the uploaded resume is in Chinese.
- **API Key Connectivity Test**: Added `POST /api/settings/test-llm` with live round-trip latency and actionable error hints.
- **Dual-Track Mixed WAV Recording**: Real-time mixing of system loopback + microphone tracks into playable per-session WAV files.
- **WebSocket Auto-Reconnect & Heartbeat**: 25s heartbeat keepalive and exponential-backoff reconnection.
- **LLM Connection Pooling & ASR Startup Warmup**: Reused async HTTP/TLS connections and preloaded SenseVoice in the background on startup.
- **Acoustic Echo Deduplication & Device Drop Alerts**: Automatically suppresses loudspeaker bleed into the microphone and alerts on audio device disconnects.

## [v0.1.0] - 2026-12-02

### Added
- Initial open-source release of **EchoMind**: standalone Electron desktop app, free offline SenseVoice (`sherpa-onnx`) streaming transcription, Classroom workbench, Interview Prep Hub (JD/Resume inline view, Private Memo, Self-Intro Studio, STAR Flashcards, Mock Interview), Liquid Glass Transparent HUD + independent floating Memo window, and drag-and-drop Archive Library.
