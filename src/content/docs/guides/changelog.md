---
title: What's new
description: Latest AI Hear improvements and release history.
---

## 2.1.3

AI Hear 2.1.3 improves live transcription and application shutdown on Windows, Linux and macOS.

- Preserve already-16kHz recognition audio across live input blocks, avoiding audio changes caused by repeated per-block resampling.
- Preserve incoming live audio order, including burst input, so concurrent writes cannot rearrange speech before recognition.
- Drain accepted audio and pending captions when stopping a session, and isolate late events from a restarted session.
- Keep recognized phrases in live and saved transcripts when voice detection adjusts where an utterance begins.
- Keep the interface responsive while native transcription finishes, and fix the first application quit request being lost.
- Keep the local Whisper backend running when a partial model token leaves an incomplete UTF-8 sequence in a reply.
- Report the first transcription backend failure promptly, stop accepting further audio for that failed session, and allow a clean restart.
- Restore standard Linux application icons and desktop entry matching.
- Correct Whisper's automatic language argument. Recognition accuracy still depends on the model, language and recording.

All three direct-download platforms use 2.1.3. See [downloads](../download/) for installers and requirements. Mac App Store updates follow a separate review schedule.

## 2.1.2 — Linux

- Detect microphone failures before starting live captions and show an actionable error instead of starting a silent session.
- For system audio only, turn Microphone off explicitly; input choices are never changed silently.
- Retry live captions and global-shortcut dictation after a microphone becomes available.
- Preserve existing model files, recordings and audio preferences during an upgrade.

Linux 2.1.0 has been withdrawn, including the old packages mirrored in 2.1.1. At this Linux 2.1.2 rollout, Windows was at 2.1.1 and macOS at 2.1.0. See [downloads](../download/) for current versions.

## 2.1.1 — Windows

- Fix the terminal window that could appear when starting live captions with Whisper, SenseVoice or Qwen3-ASR.
- Keep background model prewarming and audio processing hidden.
- Fix an intermittent startup crash during CPU fallback on affected NVIDIA drivers.
- Windows 2.1.0 was withdrawn on 2026-12-13 and replaced by this 2.1.1 fix. Current installers are listed in [downloads](../download/).

At the 2.1.1 rollout, macOS and Linux retained 2.1.0. See the newer entries above and [downloads](../download/) for subsequent versions.

## 2.1.0

Windows and Linux 2.1.0 packages have been withdrawn; use the fixed versions in [downloads](../download/). macOS 2.1.0 packages remain in the historical release.

- Qwen3-ASR GGUF models join the existing MLX options on supported platforms. Check performance on your own machine before using GGUF for live captions.
- Cancel model downloads, verify installed model integrity, and repair damaged models while retaining your selections.
- More accurate saved audio durations and playback during compression.
- Direct downloads for Windows x64 and Linux x64, alongside macOS Apple silicon. Whisper, SenseVoice and Qwen3-ASR GGUF include bundled CUDA 12.8.1 runtime libraries, with Pascal support and CPU fallback.
- Fix Parakeet TDT v3 and Japanese loading and self-tests after a fresh model installation. Verify and preserve older model layouts for rollback.

The Windows installer is unsigned and may trigger publisher or SmartScreen prompts. Windows system audio capture has been tested with a player window; check compatibility with your application and audio device. Installation, audio-device behavior and upgrade support are assessed separately for each platform and installer format.

See the [download guide](../download/) for distribution options. Mac App Store availability follows Apple's separate review process.

## 2.0.0

**AI Hear 2.0 is a complete rewrite of 1.x.** The original app focused on a live-caption overlay.
2.0 keeps that experience and turns it into a private, local-first transcription workspace where
live sessions, files, and dictation can be saved, searched, edited, replayed, translated, and
summarized.

### New in 2.0

**A local library.** Live-caption sessions, dictations, and file transcriptions are saved on your
Mac. Search across transcripts, browse by source and date, rename recordings, and export or delete
items in bulk.

**File transcription.** Drop in common audio or video formats and transcribe them offline. Live
captions and file transcription remember separate models, languages, and prompts, so a fast meeting
setup does not overwrite a more accurate file workflow.

**Dictation.** Start from anywhere with a global shortcut and optionally polish or translate the
result with AI. The direct-download build can paste automatically after you grant Accessibility
permission; the Mac App Store build copies the result to the clipboard for you to paste.

**Local AI and follow-up questions.** Generate summaries, key points, action items, meeting minutes,
or polished text, then continue with follow-up questions in the same saved conversation. The
built-in local model works without an API key or uploading your transcript; you can also connect an
OpenAI-compatible provider of your choice.

### Upgraded from 1.x

**Live captions.** The floating, always-on-top caption window now supports partial captions as you
speak, sentence-sized final captions, bilingual display, per-scenario language and prompt controls,
and faster model startup.

**Microphone and system audio together.** 1.x captured one source at a time. 2.0 can mix microphone
and system audio simultaneously with independent gain, and can narrow system capture to an app,
window, or display.

**More local speech engines.** Alongside Whisper, 2.0 adds SenseVoice, Qwen3-ASR, and Parakeet models,
including low-latency streaming options on supported macOS versions. The first-run guide recommends,
downloads, and checks a suitable model before your first real session.

**Translation.** The unofficial Microsoft, Bing, and Google integrations from 1.x are replaced by
Apple on-device translation where available, the built-in local model, or a user-configured
OpenAI-compatible provider. The searchable target list covers more than 60 languages and also
supports custom entries and same-language polishing.

**Editing and close listening.** Correct original text or translations, split and merge sentences,
adjust timestamps, undo changes, and restore the model output. Playback supports sentence jumps,
single-sentence and A–B loops, speed control, in-transcript search, and TXT/VTT/SRT export.

**A more native Mac app.** 2.0 adds a guided setup, light and dark themes, the system accent color,
native menus and dialogs, local storage management, and interfaces in English, Simplified Chinese,
Traditional Chinese, Japanese, and Korean.

**Privacy by default.** Audio, recordings, transcripts, and speech recognition stay on your Mac.
Text is sent off-device only when you choose and use a cloud AI provider. There are no accounts or
usage analytics. Optional crash reporting is off by default and never includes audio, transcript
content, or API keys. See the [privacy policy](/guides/privacy/).

### Requirements and compatibility

AI Hear 2.0 requires an Apple silicon Mac running macOS 13 Ventura or later. Intel Mac and Windows
users should remain on AI Hear 1.x.

The following specialized 1.x features are not yet available in 2.0: custom caption text colors,
Windows GPU selection, the LAN/SSE caption server, and SOCKS proxy support. If one is essential to
your workflow, [tell us](/guides/feedback/).
