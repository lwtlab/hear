---
title: 下载
description: AIHear 分发渠道与安装要求。
---

## AIHear 直接下载

AI Hear 2.1.3 直接下载版同时提供 macOS、Windows 和 Linux 安装包，修复实时音频顺序、停止与退出，并恢复 Linux 应用图标。Windows 和 Linux 的 2.1.0 包仍已撤回；请使用下方的当前版本。Mac App Store 版本遵循 Apple 独立审核流程。

| 平台 | 安装包 |
| --- | --- |
| macOS Apple 芯片，macOS 13 或更新版本 | 2.1.3 [DMG](https://github.com/lwtlab/hear/releases/download/v2.1.3/AIHear-2.1.3-arm64.dmg) |
| Windows x64，Windows 10 build 19041 或更新版本 | [2.1.3 NSIS 安装包](https://github.com/lwtlab/hear/releases/download/v2.1.3/AIHear-2.1.3-windows-x64.exe) |
| Linux x64，基于 Ubuntu 24.04 构建 | 2.1.3 [deb](https://github.com/lwtlab/hear/releases/download/v2.1.3/AIHear-2.1.3-linux-x64.deb) · [AppImage](https://github.com/lwtlab/hear/releases/download/v2.1.3/AIHear-2.1.3-linux-x64.AppImage) |

Windows 和 Linux 包含 Whisper、SenseVoice、Qwen3-ASR GGUF 的 CUDA 加速，并已随包提供 CUDA 12.8.1 运行库，无需另装 CUDA Toolkit。已验证的 NVIDIA 驱动基线为 Windows 572.61、Linux 570.124.06 或更新版本；保留 Pascal GTX 10 系列支持。三个引擎分别通过了实际 GPU 推理和无 CUDA 设备时的 CPU 后备验收。

Windows 安装器未签名，系统可能显示未知发布者或 SmartScreen 提示。系统音采集已通过播放器窗口测试；请在目标应用和音频设备上确认兼容性。不承诺旧版 1.x Windows 压缩包能自动升级到本版。

Linux 需要可用且兼容 PulseAudio 的音频服务。在限制用户命名空间的 Ubuntu 24.04 上建议使用 deb。AppImage 需要 FUSE 2 和可用的用户命名空间，可能需要仅针对应用的 AppArmor 授权；其原始启动包装已独立于 deb 验证。请勿通过关闭 Electron sandbox 绕过安装问题。

如果没有可用麦克风，请主动关闭麦克风，只转录系统声音；也可以连接麦克风后重试。应用不会静默替你更改输入选择。

macOS 不支持 Intel Mac。Parakeet 仅提供给 macOS 14 或更新版本，使用 FluidAudio／Core ML；其余 macOS 功能支持 macOS 13 或更新版本。GGUF 语音模型用于实时字幕前，请先验证目标机器上的性能。

## Mac App Store

[在 Mac App Store 查看 AI Hear](https://apps.apple.com/app/ai-hear/id6497877058)。App Store 更新须经过 Apple 审核，到达时间可能与直接下载版不同。App Store 听写将结果复制到剪贴板。

查看[更新日志](../changelog/)、[隐私政策](../privacy/)或[已经发布的 GitHub 版本](https://github.com/lwtlab/hear/releases)。
