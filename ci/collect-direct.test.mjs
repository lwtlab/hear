import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { directAssets } from './collect-direct.mjs';
import { gpuManifest } from './cuda-manifest-fixture.mjs';

test('Linux deb and AppImage retain separate byte-bound manifests; changed bytes and missing feeds block upload', t => {
  const release = mkdtempSync(join(tmpdir(), 'hear-direct-assets-')); t.after(() => rmSync(release, { recursive: true, force: true }));
  const source = 'a'.repeat(40), version = '2.1.0';
  for (const ext of ['deb', 'AppImage']) {
    const name = `AIHear-${version}-linux-x64.${ext}`; writeFileSync(join(release, name), ext);
    writeFileSync(join(release, `${name}.manifest.json`), JSON.stringify({ ...gpuManifest('linux-x64'), artifact: { sha256: createHash('sha256').update(ext).digest('hex') },
      source: { commit: source }, bundle: { version, distribution: 'direct' } }));
  }
  assert.throws(() => directAssets({ release, source, version, platform: 'linux-x64' }), /feed/);
  writeFileSync(join(release, 'latest-linux.yml'), 'feed');
  assert.equal(directAssets({ release, source, version, platform: 'linux-x64' }).length, 5);
  writeFileSync(join(release, 'AIHear-2.1.0-linux-x64.deb'), 'changed');
  assert.throws(() => directAssets({ release, source, version, platform: 'linux-x64' }), /identity/);
});
