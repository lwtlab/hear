import { win32 } from 'node:path';
export function compilerEnvironment(env, platform = process.platform, phase) {
  if (platform !== 'win32') return { ...env };
  const result = { ...env };
  if (phase === 'ffmpeg-build') {
    // Opus must use the same MinGW ABI as FFmpeg, even with VsDevCmd active.
    // Otherwise CMake picks cl.exe and GCC cannot link its CRT references.
    result.CC = 'gcc';
    result.CXX = 'g++';
  }
  if (!env.HEAR_CI_MSVC_BIN) return result;
  // Git Bash exposes a GNU coreutils link.exe. It must never be Rust's linker
  // or nvcc's host linker, even after the outer shell reorders PATH.
  const path = Object.entries(env).find(([key]) => /^path$/i.test(key))?.[1] ?? '';
  for (const key of Object.keys(result)) if (/^path$/i.test(key)) delete result[key];
  result.PATH = env.HEAR_CI_MSVC_BIN + ';' + path;
  result.CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = win32.join(env.HEAR_CI_MSVC_BIN, 'link.exe');
  return result;
}
