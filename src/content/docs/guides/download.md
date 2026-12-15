---
title: Download
description: AIHear distribution options and release requirements.
---

## AIHear direct downloads

Linux 2.1.2 fixes microphone startup error handling and retry. Linux 2.1.0 has been withdrawn, including the old packages mirrored in the 2.1.1 release; existing users should update to 2.1.2. Windows remains at 2.1.1 and macOS at 2.1.0 with unchanged installers. The macOS App Store follows its own Apple review schedule.

| Platform | Installer |
| --- | --- |
| macOS Apple silicon, macOS 13 or later | 2.1.0 [DMG](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-arm64.dmg) |
| Windows x64, Windows 10 build 19041 or later | [2.1.1 NSIS installer](https://github.com/lwtlab/hear/releases/download/v2.1.1/AIHear-2.1.1-windows-x64.exe) |
| Linux x64, Ubuntu 24.04 build baseline | 2.1.2 [deb](https://github.com/lwtlab/hear/releases/download/v2.1.2/AIHear-2.1.2-linux-x64.deb) · [AppImage](https://github.com/lwtlab/hear/releases/download/v2.1.2/AIHear-2.1.2-linux-x64.AppImage) |

Windows and Linux include CUDA acceleration for Whisper, SenseVoice and Qwen3-ASR GGUF. CUDA 12.8.1 runtime libraries are bundled; you do not need to install the CUDA Toolkit. The validated NVIDIA driver baseline is 572.61 or newer on Windows and 570.124.06 or newer on Linux. Pascal GTX 10-series support is retained. Each engine has been checked with real GPU inference and with no CUDA device using CPU fallback.

The Windows installer is unsigned. Windows may show an unknown-publisher or SmartScreen prompt. System audio capture has been tested with a player window; check compatibility with your application and audio device. No automatic upgrade from the old 1.x Windows archive is promised.

Linux needs a working PulseAudio-compatible audio service. The DEB is recommended on restricted Ubuntu 24.04 hosts. AppImage needs FUSE 2 and permitted user namespaces; an application-specific AppArmor permission may be needed. The AppImage wrapper is validated separately from the DEB. Do not disable the Electron sandbox to work around an installation problem.

If no microphone is available, explicitly turn Microphone off to transcribe system audio only, or connect a microphone and retry. AI Hear does not silently change your input choices.

Intel Macs are not supported. Parakeet is offered only on macOS 14 or later, using FluidAudio/Core ML. The other macOS features support macOS 13 or later. GGUF speech recognition performance must be checked on the target machine before use for live captions.

## Mac App Store

[View AI Hear on the Mac App Store](https://apps.apple.com/app/ai-hear/id6497877058). App Store updates follow Apple's review process and can become available at a different time from direct downloads. App Store dictation copies the result to the clipboard.

See the [changelog](../changelog/), [privacy policy](../privacy/), and [all published GitHub releases](https://github.com/lwtlab/hear/releases).
