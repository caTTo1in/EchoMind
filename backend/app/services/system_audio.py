from __future__ import annotations

import asyncio
import threading
from typing import Any, Callable, Coroutine, Dict, Optional

import numpy as np

from app.services.vad import UtteranceSegmenter


def _resample_to_16k_mono_pcm16(
    raw_bytes: bytes, channels: int, src_rate: int
) -> bytes:
    arr = np.frombuffer(raw_bytes, dtype=np.int16)
    if channels > 1:
        usable = (arr.size // channels) * channels
        arr = arr[:usable].reshape(-1, channels).mean(axis=1).astype(np.float32)
    else:
        arr = arr.astype(np.float32)

    if arr.size == 0:
        return b""

    if src_rate != 16000:
        target_len = max(1, int(round(arr.size * 16000 / src_rate)))
        x_old = np.linspace(0.0, 1.0, num=arr.size, endpoint=False)
        x_new = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
        arr = np.interp(x_new, x_old, arr)

    return np.clip(arr, -32768, 32767).astype(np.int16).tobytes()


def check_system_audio_support() -> Dict[str, Any]:
    try:
        import pyaudiowpatch as pyaudio  # type: ignore
    except ImportError:
        return {
            "available": False,
            "hint": "如需 Windows 原生双轨采集（系统内录+麦克风），可运行: pip install PyAudioWPatch；也可直接使用浏览器内录/麦克风。",
        }

    p = None
    try:
        p = pyaudio.PyAudio()
        wasapi = p.get_host_api_info_by_type(pyaudio.paWASAPI)
        default_speakers = p.get_device_info_by_index(wasapi["defaultOutputDevice"])
        loopback_name = default_speakers.get("name", "Default Output")
        return {
            "available": True,
            "hint": f"已就绪（Windows WASAPI 双轨内录：{loopback_name}）",
        }
    except Exception as exc:
        return {"available": False, "hint": f"WASAPI 初始化失败: {exc}"}
    finally:
        if p is not None:
            p.terminate()


def list_audio_devices() -> Dict[str, Any]:
    """Enumerates Windows WASAPI loopback output speakers and microphone input devices."""
    try:
        import pyaudiowpatch as pyaudio  # type: ignore
    except ImportError:
        return {
            "available": False,
            "speakers": [],
            "mics": [],
            "hint": "未安装 PyAudioWPatch，仅支持浏览器收音。",
        }

    p = None
    try:
        p = pyaudio.PyAudio()
        wasapi = p.get_host_api_info_by_type(pyaudio.paWASAPI)
        default_out = p.get_device_info_by_index(wasapi["defaultOutputDevice"])
        default_out_name = str(default_out.get("name", ""))

        default_in_idx = -1
        try:
            default_in_idx = int(p.get_default_input_device_info().get("index", -1))
        except Exception:
            pass

        speakers = []
        seen_spk = set()
        for dev in p.get_loopback_device_info_generator():
            name = str(dev.get("name", "")).strip()
            if not name or name in seen_spk:
                continue
            seen_spk.add(name)
            speakers.append(
                {
                    "index": int(dev["index"]),
                    "name": name,
                    "is_default": bool(default_out_name and default_out_name in name),
                }
            )

        mics = []
        seen_mic = set()
        for idx in range(p.get_device_count()):
            dev = p.get_device_info_by_index(idx)
            if int(dev.get("maxInputChannels", 0)) <= 0:
                continue
            if dev.get("isLoopbackDevice", False):
                continue
            # Prefer WASAPI or default host API inputs to avoid duplicate MME/DirectSound clones
            host_idx = int(dev.get("hostApi", -1))
            if host_idx != int(wasapi["index"]) and idx != default_in_idx:
                continue
            name = str(dev.get("name", "")).strip()
            if not name or name in seen_mic:
                continue
            seen_mic.add(name)
            mics.append(
                {
                    "index": idx,
                    "name": name,
                    "is_default": idx == default_in_idx,
                }
            )

        return {
            "available": True,
            "speakers": speakers,
            "mics": mics,
            "hint": "Windows WASAPI 音频设备已枚举",
        }
    except Exception as exc:
        return {"available": False, "speakers": [], "mics": [], "hint": f"枚举设备失败: {exc}"}
    finally:
        if p is not None:
            p.terminate()


class WindowsDualTrackCapturer:
    """
    Captures Windows WASAPI system loopback (teacher/interviewer) AND microphone (self)
    simultaneously, cleanly separating speaker roles without diarization errors.
    Includes device-disconnect notifications, graceful tail flush, and dual-track raw PCM callback.
    """

    def __init__(
        self,
        loop: asyncio.AbstractEventLoop,
        on_utterance: Callable[[bytes, str], Coroutine[Any, Any, None]],
        on_interim: Optional[Callable[[bytes, str], Coroutine[Any, Any, None]]] = None,
        on_level: Optional[Callable[[float, str], Coroutine[Any, Any, None]]] = None,
        on_raw_pcm: Optional[Callable[[bytes, str], None]] = None,
        on_error: Optional[Callable[[str, str], Coroutine[Any, Any, None]]] = None,
        rms_threshold: float = 0.012,
        silence_ms: int = 700,
    ) -> None:
        self.loop = loop
        self.on_utterance = on_utterance
        self.on_interim = on_interim
        self.on_level = on_level
        self.on_raw_pcm = on_raw_pcm
        self.on_error = on_error
        self.rms_threshold = rms_threshold
        self.silence_ms = silence_ms
        self._stop_event = threading.Event()
        self._threads: list[threading.Thread] = []

    def start(
        self,
        include_loopback: bool = True,
        include_mic: bool = True,
        loopback_device_name: str = "",
        mic_device_name: str = "",
    ) -> None:
        import pyaudiowpatch as pyaudio  # type: ignore

        self._stop_event.clear()
        p = pyaudio.PyAudio()

        try:
            if include_loopback:
                wasapi = p.get_host_api_info_by_type(pyaudio.paWASAPI)
                default_speakers = p.get_device_info_by_index(wasapi["defaultOutputDevice"])
                loopback_dev = None
                if loopback_device_name.strip():
                    for dev in p.get_loopback_device_info_generator():
                        if loopback_device_name.strip() == str(dev.get("name", "")).strip():
                            loopback_dev = dev
                            break
                if loopback_dev is None:
                    loopback_dev = default_speakers
                    if not loopback_dev.get("isLoopbackDevice", False):
                        for dev in p.get_loopback_device_info_generator():
                            if default_speakers["name"] in dev["name"]:
                                loopback_dev = dev
                                break
                t = threading.Thread(
                    target=self._capture_worker,
                    args=(
                        loopback_dev["index"],
                        int(loopback_dev["maxInputChannels"]),
                        int(loopback_dev["defaultSampleRate"]),
                        "speaker",
                    ),
                    daemon=True,
                )
                t.start()
                self._threads.append(t)

            if include_mic:
                try:
                    mic_dev = None
                    if mic_device_name.strip():
                        for idx in range(p.get_device_count()):
                            dev = p.get_device_info_by_index(idx)
                            if (
                                int(dev.get("maxInputChannels", 0)) > 0
                                and not dev.get("isLoopbackDevice", False)
                                and str(dev.get("name", "")).strip() == mic_device_name.strip()
                            ):
                                mic_dev = dev
                                break
                    if mic_dev is None:
                        mic_dev = p.get_default_input_device_info()
                    t = threading.Thread(
                        target=self._capture_worker,
                        args=(
                            mic_dev["index"],
                            max(1, int(mic_dev["maxInputChannels"])),
                            int(mic_dev["defaultSampleRate"]),
                            "self",
                        ),
                        daemon=True,
                    )
                    t.start()
                    self._threads.append(t)
                except Exception as exc:
                    if self.on_error is not None:
                        asyncio.run_coroutine_threadsafe(
                            self.on_error("self", f"未检测到可用麦克风设备: {exc}"), self.loop
                        )
        finally:
            p.terminate()

    def _capture_worker(
        self, device_index: int, channels: int, sample_rate: int, speaker_role: str
    ) -> None:
        import pyaudiowpatch as pyaudio  # type: ignore

        p = pyaudio.PyAudio()
        segmenter = UtteranceSegmenter(
            sample_rate=16000,
            rms_threshold=self.rms_threshold,
            silence_ms=self.silence_ms,
        )
        frames_per_buffer = max(512, int(sample_rate * 0.1))  # 100ms chunks
        stream = None
        try:
            stream = p.open(
                format=pyaudio.paInt16,
                channels=channels,
                rate=sample_rate,
                input=True,
                input_device_index=device_index,
                frames_per_buffer=frames_per_buffer,
            )
            while not self._stop_event.is_set():
                raw = stream.read(frames_per_buffer, exception_on_overflow=False)
                pcm16 = _resample_to_16k_mono_pcm16(raw, channels, sample_rate)
                if self.on_raw_pcm is not None:
                    self.on_raw_pcm(pcm16, speaker_role)
                utterances, interim, rms = segmenter.push_pcm16_streaming(pcm16)
                if self.on_level is not None:
                    asyncio.run_coroutine_threadsafe(
                        self.on_level(rms, speaker_role), self.loop
                    )
                if interim is not None and self.on_interim is not None:
                    asyncio.run_coroutine_threadsafe(
                        self.on_interim(interim, speaker_role), self.loop
                    )
                for utt in utterances:
                    asyncio.run_coroutine_threadsafe(
                        self.on_utterance(utt, speaker_role), self.loop
                    )
        except Exception as exc:
            if not self._stop_event.is_set() and self.on_error is not None:
                label = "系统内录" if speaker_role == "speaker" else "麦克风"
                asyncio.run_coroutine_threadsafe(
                    self.on_error(speaker_role, f"{label}采集异常（可能拔插或切换了音频设备）: {exc}"),
                    self.loop,
                )
        finally:
            # Flush any trailing unfinished sentence on clean stop
            try:
                tail = segmenter.flush()
                if tail and not self.loop.is_closed():
                    asyncio.run_coroutine_threadsafe(
                        self.on_utterance(tail, speaker_role), self.loop
                    )
            except Exception:
                pass
            if stream is not None:
                try:
                    stream.stop_stream()
                    stream.close()
                except Exception:
                    pass
            p.terminate()

    def stop(self) -> None:
        self._stop_event.set()
        for t in self._threads:
            t.join(timeout=1.5)
        self._threads.clear()
