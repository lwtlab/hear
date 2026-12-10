import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { decryptLog } from './log-crypto.mjs';
const ci = resolve(import.meta.dirname);
test('failed decoder retains the actual compiler and configure probe only in encrypted diagnostics', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hear-ci-decoder-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cache = join(dir, 'app/apps/desktop/.cache/ffmpeg-lgpl');
  mkdirSync(join(cache, 'opus-build'), { recursive: true });
  mkdirSync(join(cache, 'ffmpeg-7.1.1/ffbuild'), { recursive: true });
  writeFileSync(join(cache, 'opus-build/CMakeCache.txt'), 'PRIVATE_COMPILER_SELECTION');
  writeFileSync(join(cache, 'ffmpeg-7.1.1/ffbuild/config.log'), 'PRIVATE_OPUS_LINK_ERROR');
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const env = { ...process.env, SOURCE_LAYOUT: '', RUNNER_TEMP: dir,
    HEAR_LOG_PUBLIC_KEY: keys.publicKey.export({ type: 'spki', format: 'pem' }) };
  const result = spawnSync(process.execPath, [join(ci, 'private-step.mjs'), 'ffmpeg-build',
    'app/apps/desktop', process.execPath, '-e', 'process.exit(23)'], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.ok(!(result.stdout + result.stderr).includes('PRIVATE_'));
  const seal = spawnSync(process.execPath, [join(ci, 'seal-log.mjs')], { cwd: dir, env });
  assert.equal(seal.status, 0);
  const plaintext = decryptLog(JSON.parse(readFileSync(join(dir, 'diagnostics/build-log.enc.json'))), keys.privateKey).toString();
  assert.ok(plaintext.includes('PRIVATE_COMPILER_SELECTION'));
  assert.ok(plaintext.includes('PRIVATE_OPUS_LINK_ERROR'));
  assert.ok(!existsSync(join(dir, 'hear-private.log')));
});
test('failed private output is sealed, never echoed, and plaintext is removed', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hear-ci-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'app'));
  const env = { ...process.env, RUNNER_TEMP: dir };
  const result = spawnSync(process.execPath, [join(ci, 'private-step.mjs'), 'unit', 'app', process.execPath, '-e', 'console.error("PRIVATE_SENTINEL");process.exit(23)'], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.ok(!(result.stdout + result.stderr).includes('PRIVATE_SENTINEL'));
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  env.HEAR_LOG_PUBLIC_KEY = keys.publicKey.export({ type: 'spki', format: 'pem' });
  const seal = spawnSync(process.execPath, [join(ci, 'seal-log.mjs')], { cwd: dir, env });
  assert.equal(seal.status, 0);
  assert.ok(!existsSync(join(dir, 'hear-private.log')));
  const envelope = JSON.parse(readFileSync(join(dir, 'diagnostics/build-log.enc.json')));
  assert.ok(decryptLog(envelope, keys.privateKey).toString().includes('PRIVATE_SENTINEL'));
});
test('invalid encryption key fails closed and removes plaintext', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hear-ci-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'app'));
  const env = { ...process.env, RUNNER_TEMP: dir, HEAR_LOG_PUBLIC_KEY: 'invalid' };
  spawnSync(process.execPath, [join(ci, 'private-step.mjs'), 'unit', 'app', process.execPath, '-e', 'console.log("private")'], { cwd: dir, env });
  const seal = spawnSync(process.execPath, [join(ci, 'seal-log.mjs')], { cwd: dir, env });
  assert.notEqual(seal.status, 0); assert.ok(!existsSync(join(dir, 'hear-private.log')));
});
test('monorepo private steps execute the in-tree application without exposing output', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hear-ci-monorepo-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'core/apps/hear/apps/desktop'), { recursive: true });
  const result = spawnSync(process.execPath, [join(ci, 'private-step.mjs'), 'unit', 'app', process.execPath, '-e',
    'if (!process.cwd().replaceAll("\\\\", "/").endsWith("core/apps/hear")) process.exit(2); console.log("PRIVATE_MONOREPO")'],
    { cwd: dir, env: { ...process.env, SOURCE_LAYOUT: 'monorepo', RUNNER_TEMP: dir }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!(result.stdout + result.stderr).includes('PRIVATE_MONOREPO'));
  assert.ok(readFileSync(join(dir, 'hear-private.log'), 'utf8').includes('PRIVATE_MONOREPO'));
});
