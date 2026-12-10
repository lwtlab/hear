import test from 'node:test';
import assert from 'node:assert/strict';
import { compilerEnvironment } from './windows-compiler-env.mjs';
test('decoder selects one MinGW ABI for Opus and FFmpeg without changing CUDA host compilation', () => {
  const env = { HEAR_CI_MSVC_BIN: 'C:\\MSVC\\bin', PATH: 'C:\\msys64\\ucrt64\\bin', CC: 'cl', CXX: 'cl' };
  const decoder = compilerEnvironment(env, 'win32', 'ffmpeg-build');
  assert.equal(decoder.CC, 'gcc');
  assert.equal(decoder.CXX, 'g++');
  for (const phase of ['asr-build', 'qwen-build', 'core-build']) {
    const native = compilerEnvironment(env, 'win32', phase);
    assert.equal(native.CC, 'cl');
    assert.equal(native.CXX, 'cl');
    assert.equal(native.PATH, env.HEAR_CI_MSVC_BIN + ';' + env.PATH);
  }
  assert.equal(env.CC, 'cl');
  assert.deepEqual(compilerEnvironment(env, 'linux', 'ffmpeg-build'), env);
});
test('MSVC wins over Git Bash GNU link.exe and case-duplicate Windows PATH', () => {
  const env = { HEAR_CI_MSVC_BIN: 'C:\\Program Files\\MSVC\\bin', Path: 'C:\\Program Files\\Git\\usr\\bin;C:\\Windows', PATH: 'other' };
  const result = compilerEnvironment(env, 'win32');
  assert.equal(result.PATH, env.HEAR_CI_MSVC_BIN + ';' + env.Path);
  assert.equal(result.CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER, env.HEAR_CI_MSVC_BIN + '\\link.exe');
  assert.equal(Object.keys(result).filter(key => /^path$/i.test(key)).length, 1);
  assert.deepEqual(compilerEnvironment(env, 'linux'), env);
  assert.deepEqual(compilerEnvironment({ PATH: 'unmodified' }, 'win32'), { PATH: 'unmodified' });
});
