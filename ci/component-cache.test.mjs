import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { cacheIdentity, pack, restore, prepare, digest } from './component-cache.mjs';

const key = randomBytes(32).toString('base64');
async function fixture(t, component = 'probe') {
  const root = await mkdtemp(join(tmpdir(), 'hear-cache-test-')); t.after(() => rm(root, { recursive: true, force: true }));
  const core = join(root, 'core'), cache = join(root, 'encrypted'); await mkdir(core); await mkdir(cache);
  await writeFile(join(core, 'probe-input.json'), '{"version":1}');
  const plan = { ...cacheIdentity({ component, inputs: { revision: 'pinned' }, toolchain: { compiler: '1', backend: 'cuda' }, rustSources: 'fixture', keyId: 'test' }), component, enabled: true, core, schema: 1 };
  return { root, core, cache, plan };
}
test('unrelated application commits do not invalidate engine content keys; source/toolchain/backend do', () => {
  const input = { component: 'myserver', inputs: { revision: 'vendor1', adapter: 'hash1' }, toolchain: { compiler: '1', backend: 'cuda' }, keyId: 'key' };
  const first = cacheIdentity(input);
  assert.deepEqual(cacheIdentity({ ...input, applicationCommit: 'new-ui-only-commit' }), first);
  for (const changed of [{ ...input, inputs: { ...input.inputs, adapter: 'hash2' } }, { ...input, toolchain: { ...input.toolchain, compiler: '2' } }, { ...input, toolchain: { ...input.toolchain, backend: 'cpu' } }, { ...input, keyId: 'rotated' }]) assert.notEqual(cacheIdentity(changed).key, first.key);
});
test('Cargo can restore dependency-compatible older source hints, but remains compilation-required', async t => {
  const f = await fixture(t, 'cargo'); const env = { CARGO_HOME: join(f.root, 'cargo-home') };
  await mkdir(join(f.core, 'target/release'), { recursive: true }); await writeFile(join(f.core, 'target/release/owned.rlib'), 'owned-private-compiler-output');
  const old = { ...f.plan, ...cacheIdentity({ component: 'cargo', inputs: { lock: 'same' }, toolchain: { rustc: '1' }, rustSources: 'old', keyId: 'same' }) };
  const next = { ...old, ...cacheIdentity({ component: 'cargo', inputs: { lock: 'same' }, toolchain: { rustc: '1' }, rustSources: 'new', keyId: 'same' }) };
  assert.equal(old.prefix, next.prefix); assert.notEqual(old.key, next.key);
  await pack(old, f.cache, key, { env }); await rm(join(f.core, 'target'), { recursive: true });
  const result = await restore(next, f.cache, key, { env }); assert.equal(result.hit, true); assert.equal(result.compilationRequired, true);
  assert.equal(await readFile(join(f.core, 'target/release/owned.rlib'), 'utf8'), 'owned-private-compiler-output');
});
test('real encrypted archive roundtrip restores only authenticated source-bound runtime', async t => {
  const f = await fixture(t); await mkdir(join(f.core, 'probe-dist')); await writeFile(join(f.core, 'probe-dist/runtime.txt'), 'owned cache smoke fixture\n');
  assert.equal((await pack(f.plan, f.cache, key)).saved, true);
  const ciphertext = await readFile(join(f.cache, 'payload.enc')); assert(!ciphertext.includes(Buffer.from('owned cache smoke fixture')));
  await assert.rejects(access(join(f.cache, 'packing'))); await assert.rejects(access(join(f.cache, 'plain.tar.gz')));
  await writeFile(join(f.core, 'probe-dist/stale-runtime.dll'), 'must not mix'); const result = await restore(f.plan, f.cache, key); assert.equal(result.hit, true);
  assert.equal(await readFile(join(f.core, 'probe-dist/runtime.txt'), 'utf8'), 'owned cache smoke fixture\n');
  await assert.rejects(access(join(f.core, 'probe-dist/stale-runtime.dll')));
  await assert.rejects(access(join(f.cache, 'restoring'))); await assert.rejects(access(join(f.cache, 'plain.tar.gz')));
});
test('wrong secret and changed recipe never restore or execute the cached payload', async t => {
  const f = await fixture(t); await mkdir(join(f.core, 'probe-dist')); await writeFile(join(f.core, 'probe-dist/runtime.txt'), 'owned cache smoke fixture\n'); await pack(f.plan, f.cache, key);
  await rm(join(f.core, 'probe-dist'), { recursive: true });
  await assert.rejects(restore(f.plan, f.cache, randomBytes(32).toString('base64')));
  await assert.rejects(access(join(f.core, 'probe-dist')));
  await assert.rejects(restore({ ...f.plan, key: 'different-source' }, f.cache, key), /identity mismatch/);
  await assert.rejects(access(join(f.core, 'probe-dist')));
});
test('changed encrypted bytes fail before any destination mutation', async t => {
  const f = await fixture(t); await mkdir(join(f.core, 'probe-dist')); await writeFile(join(f.core, 'probe-dist/runtime.txt'), 'owned cache smoke fixture\n'); await pack(f.plan, f.cache, key);
  const file = join(f.cache, 'payload.enc'), bytes = await readFile(file); bytes[0] ^= 1; await writeFile(file, bytes); await rm(join(f.core, 'probe-dist'), { recursive: true });
  await assert.rejects(restore(f.plan, f.cache, key), /envelope mismatch/); await assert.rejects(access(join(f.core, 'probe-dist')));
});
test('missing encryption key disables caching while malformed keys fail explicitly', async t => {
  const f = await fixture(t); assert.equal((await prepare('probe', { core: f.core, env: {} })).enabled, false);
  await assert.rejects(prepare('probe', { core: f.core, env: { HEAR_BUILD_CACHE_KEY: 'invalid' } }), /32 random bytes/);
  assert.deepEqual(await restore({ enabled: false }, f.cache, undefined), { hit: false, reason: 'DISABLED' });
});
test('ciphertext mutation with a rewritten outer checksum is still rejected by authentication', async t => {
  const f = await fixture(t); await mkdir(join(f.core, 'probe-dist')); await writeFile(join(f.core, 'probe-dist/runtime.txt'), 'owned cache smoke fixture\n'); await pack(f.plan, f.cache, key);
  const file = join(f.cache, 'payload.enc'), bytes = await readFile(file); bytes[0] ^= 1; await writeFile(file, bytes);
  const envelopeFile = join(f.cache, 'envelope.json'), envelope = JSON.parse(await readFile(envelopeFile)); envelope.sha256 = digest(bytes); await writeFile(envelopeFile, JSON.stringify(envelope));
  await rm(join(f.core, 'probe-dist'), { recursive: true }); await assert.rejects(restore(f.plan, f.cache, key));
  await assert.rejects(access(join(f.core, 'probe-dist'))); await assert.rejects(access(join(f.cache, 'plain.tar.gz')));
});
