import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const workflow = readFileSync(new URL('../.github/workflows/direct-release-candidates.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('only authenticated runtime hits can skip compilation; Cargo, packaging and checks still run', () => {
  for (const component of ['myserver', 'qwen', 'ffmpeg', 'linux-ffmpeg']) assert.match(workflow, new RegExp(`if: [^\n]*steps.cache-${component}-restore.outputs.hit != 'true'`));
  assert.match(workflow, /- run: node ci\/private-step.mjs core-build app bash scripts\/ci-core.sh/);
  assert.match(workflow, /- name: Build official product installers without publishing\n        run:/);
  assert.match(workflow, /- name: Collect explicit installers and source-bound manifests\n        run:/);
  const prefixes = workflow.split('\n').filter(l => l.trim().startsWith('restore-keys:'));
  assert.equal(prefixes.length, 1); assert.match(prefixes[0], /cache-cargo-key.outputs.prefix/);
});
test('cache action uploads only ciphertext and its envelope, never raw private build trees', () => {
  const actions = workflow.split(/      - /).filter(s => s.includes('uses: actions/cache/'));
  assert.equal(actions.length, 10);
  for (const action of actions) {
    assert.match(action, /\/payload.enc/); assert.match(action, /\/envelope.json/);
    assert.doesNotMatch(action, /path:.*(?:target|\.cargo|\.llama-build)/);
    assert.match(action, /actions\/cache\/(?:restore|save)@[a-f0-9]{40}/);
  }
  const ids = [...workflow.matchAll(/^        id: (.+)$/gm)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length);
});
