# 2.1.0 delivery toolchain

Application sources remain frozen at the private source SHA recorded in each candidate.
Delivery changes live in this repository; `candidate.json` separately records the public
workflow commit, run and attempt. Retain both identities when accepting an installer.

## AppImage

`prepare-appimage-builder.mjs` applies a Linux-only, byte-pinned patch to
`app-builder-lib@26.15.3`. Its generated AppRun must never add `--no-sandbox` when a
namespace probe fails. A behavioral probe executes the actual generated launcher with
an unavailable `unshare` and checks the arguments delivered to a harmless owned executable.
Both the original and patched module SHA-256 are checked before packaging.

AppImage requires FUSE 2 and user namespace permission. Restricted Ubuntu 24.04 hosts
should use the deb package, whose installer provides the app-specific AppArmor profile.
The separate AppImage QA workflow supplies an explicit app-specific namespace profile
on its disposable runner and verifies renderer Seccomp, NoNewPrivs and the absence of
sandbox-disabling arguments. It does not relax the global kernel restriction.

## Windows

The original FFmpeg build imports `libz-1.dll`; `zlib1.dll` alone does not satisfy that
import. CI includes the actual import and runs FFmpeg with a system-only PATH.

`prepare-windows-runtime.ps1` takes x64 CRT/OpenMP binaries only from the installed
Visual Studio redistributable directories, verifies Microsoft's signatures and records
file hashes and the redistributable version. `prepare-windows-builder.mjs` adds these
explicit app-local inputs at the application root and beside both native engine groups.
The pinned patch changes the delivery dependency's default file inputs; it does not
edit the frozen application checkout or weaken source preflight.

Installed QA checks mandatory PE import closure, requires app-local Microsoft runtime
files even when the runner also has global copies, and launches the product with only
standard Windows OS paths. SDK/compiler paths cannot supply a missing FFmpeg dependency.

The Microsoft deployment references are included in the bundled runtime notice:
https://learn.microsoft.com/en-us/cpp/windows/determining-which-dlls-to-redistribute
https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files

The native core's mandatory PE imports include `dxcore.dll` and DirectML. The
Windows download baseline is therefore Windows 10 version 2004 (build 19041) or
later, following Microsoft's DXCore requirements; installed CI validation runs
on the recorded Windows 2025 image. This is a dependency floor, not a claim that
every Windows release/hardware combination has been exercised.
https://learn.microsoft.com/en-us/windows/win32/dxcore/dxcore

## Acceptance boundary

Use the exact installer hashes and manifest identities from each successful platform
job. Native file inference, model download/repair, restart and owned-profile retention
are separate from physical audio capture, upgrades and real StoreKit acceptance.
Encrypted diagnostic artifacts retain only owned synthetic QA child logs; plaintext
artifacts contain the bounded report and approved fixture screenshots.
