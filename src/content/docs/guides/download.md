---
title: Download
description: AIHear distribution options and release requirements.
---

## AIHear 2.1.0 direct-download candidates

These links are prepared for the 2.1.0 release. Candidate validation and publication are still in progress; an unavailable asset is not a completed release.

| Platform | Installer |
| --- | --- |
| macOS Apple silicon, macOS 13 or later | [DMG](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-arm64.dmg) |
| Windows 10 version 2004 (build 19041) or later, x64 | [NSIS installer, unsigned](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-windows-x64.exe) |
| Linux x64, Ubuntu 24.04 build baseline | [deb](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-linux-x64.deb) · [AppImage](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-linux-x64.AppImage) |

The Windows installer is unsigned. Windows may show an unknown-publisher or SmartScreen prompt. Application/process-tree system audio capture remains unverified; do not rely on it until it has been checked on your machine. No automatic upgrade from the old 1.x Windows archive is promised.

Linux needs a working PulseAudio-compatible audio service. On Ubuntu 24.04, use the deb installer, which configures the app's namespace permission. AppImage requires FUSE 2 and permitted unprivileged user namespaces; a restricted AppArmor policy needs an app-specific exception. The AppImage will refuse to start if a working sandbox is unavailable. Do not disable the Electron sandbox to work around an installation problem.

Intel Macs are not supported by the 2.1.0 macOS candidate. GGUF speech recognition performance must be checked on the target machine before use for live captions.

## Mac App Store

[View AI Hear on the Mac App Store](https://apps.apple.com/app/ai-hear/id6497877058). App Store updates follow Apple's review process and can become available at a different time from direct downloads. App Store dictation copies the result to the clipboard.

See the [changelog](../changelog/), [privacy policy](../privacy/), and [all published GitHub releases](https://github.com/lwtlab/hear/releases).
