import test from 'node:test';
import assert from 'node:assert/strict';
import { requireCudaManifest } from './cuda-candidate.mjs';
import { gpuManifest } from './cuda-manifest-fixture.mjs';
test('CPU, incomplete CUDA and mismatched packaged binaries are rejected before upload', () => {
  for (const platform of ['win32-x64', 'linux-x64']) {
    assert.equal(requireCudaManifest(gpuManifest(platform), platform).backend, 'cuda');
    for (const change of [m => { m.asrAcceleration.backend = 'cpu'; }, m => { m.asrAcceleration.architectures = 'native'; },
      m => m.bundleFiles.pop(), m => { m.asrAcceleration.engines[0].sha256 = 'c'.repeat(64); }]) {
      const m = gpuManifest(platform); change(m); assert.throws(() => requireCudaManifest(m, platform));
    }
    assert.throws(() => requireCudaManifest({}, platform), /CUDA/);
  }
});
