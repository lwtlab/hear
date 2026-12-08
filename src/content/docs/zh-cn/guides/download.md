---
title: 下载
description: AIHear 分发渠道与安装要求。
---

## AIHear 2.1.0 直接下载候选

以下链接为 2.1.0 发布准备。候选仍在验收与发布流程中；附件尚不可下载不代表已经正式发布。

| 平台 | 安装包 |
| --- | --- |
| macOS Apple 芯片，macOS 13 或更新版本 | [DMG](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-arm64.dmg) |
| Windows 10 2004（build 19041）或更新版本，x64 | [NSIS 安装器，未签名](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-windows-x64.exe) |
| Linux x64，基于 Ubuntu 24.04 构建 | [deb](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-linux-x64.deb) · [AppImage](https://github.com/lwtlab/hear/releases/download/v2.1.0/AIHear-2.1.0-linux-x64.AppImage) |

Windows 安装器未签名，系统可能显示未知发布者或 SmartScreen 提示。应用／进程树系统音采集仍未验收，使用前须在目标机器验证。不承诺旧版 1.x Windows 压缩包能自动升级到本版。

Linux 需要可用且兼容 PulseAudio 的音频服务。Ubuntu 24.04 优先使用 deb 安装器，它会为应用配置命名空间权限。AppImage 需要 FUSE 2 和可用的非特权用户命名空间；受限 AppArmor 策略需要针对该应用的例外配置。沙盒不可用时，AppImage 将拒绝启动。请勿通过关闭 Electron sandbox 绕过安装问题。

本轮 macOS 候选不支持 Intel Mac。GGUF 语音模型用于实时字幕前，请先验证目标机器上的性能。

## Mac App Store

[在 Mac App Store 查看 AI Hear](https://apps.apple.com/app/ai-hear/id6497877058)。App Store 更新须经过 Apple 审核，到达时间可能与直接下载版不同。App Store 听写将结果复制到剪贴板。

查看[更新日志](../changelog/)、[隐私政策](../privacy/)或[已经发布的 GitHub 版本](https://github.com/lwtlab/hear/releases)。
