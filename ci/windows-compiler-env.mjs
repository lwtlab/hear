import { win32 } from 'node:path';
export function compilerEnvironment(env, platform = process.platform) {
  if (platform !== 'win32' || !env.HEAR_CI_MSVC_BIN) return { ...env };
  // Git Bash exposes a GNU coreutils link.exe. It must never be Rust's linker
  // or nvcc's host linker, even after the outer shell reorders PATH.
  const result = { ...env };
  const path = Object.entries(env).find(([key]) => /^path$/i.test(key))?.[1] ?? '';
  for (const key of Object.keys(result)) if (/^path$/i.test(key)) delete result[key];
  result.PATH = env.HEAR_CI_MSVC_BIN + ';' + path;
  result.CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = win32.join(env.HEAR_CI_MSVC_BIN, 'link.exe');
  return result;
}
