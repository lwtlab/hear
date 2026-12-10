import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sourcePaths } from './dispatch.mjs';
import { requireCudaManifest } from './cuda-candidate.mjs';

export function directAssets({ release, version, platform, source }) {
  const windows = platform === 'win32-x64';
  if (!windows && platform !== 'linux-x64') throw Error('Unsupported direct candidate platform');
  const prefix = `AIHear-${version}-${windows ? 'windows' : 'linux'}-x64.`;
  const names = readdirSync(release).filter(name => (name.startsWith(prefix) && /\.(exe|deb|AppImage|blockmap|manifest\.json)$/.test(name))
    || name === (windows ? 'latest.yml' : 'latest-linux.yml'));
  const expected = windows ? ['exe'] : ['deb', 'AppImage'];
  for (const extension of expected) {
    const name = prefix + extension;
    if (!names.includes(name) || !names.includes(`${name}.manifest.json`)) throw Error('Missing installer or its distinct manifest');
    const manifest = JSON.parse(readFileSync(join(release, `${name}.manifest.json`)));
    const digest = createHash('sha256').update(readFileSync(join(release, name))).digest('hex');
    if (manifest.artifact.sha256 !== digest || manifest.source.commit !== source || manifest.bundle.version !== version
      || manifest.bundle.distribution !== (windows ? 'direct-unsigned' : 'direct')) throw Error('Candidate manifest identity mismatch');
    requireCudaManifest(manifest, platform);
  }
  if (!names.includes(windows ? 'latest.yml' : 'latest-linux.yml')) throw Error('Missing update feed');
  return names.sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
const { app, core } = sourcePaths();
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
if (git(core, 'rev-parse', 'HEAD') !== process.env.SOURCE_REF || git(core, 'status', '--porcelain')) throw Error('Changed source checkout');
const version = JSON.parse(readFileSync(join(app, 'apps/desktop/package.json'))).version;
const platform = `${process.platform}-${process.arch}`;
if (!['linux-x64', 'win32-x64'].includes(platform)) throw Error('Unsupported direct candidate platform');
const release = join(app, 'apps/desktop/release');
const names = directAssets({ release, version, platform, source: process.env.SOURCE_REF });
mkdirSync('direct-candidate', { recursive: true });
const assets = names.sort().map(name => {
  const path = join(release, name);
  if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw Error('Expected regular candidate asset');
  const bytes = readFileSync(path);
  copyFileSync(path, join('direct-candidate', name));
  return { name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
});
writeFileSync('direct-candidate/candidate.json', JSON.stringify({ schemaVersion: 1, product: 'AIHear', version, platform,
  source: process.env.SOURCE_REF, workflow: git('.', 'rev-parse', 'HEAD'), run: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT,
  distribution: process.platform === 'win32' ? 'direct-unsigned' : 'direct', assets,
  acceptance: { installation: 'NOT_RUN', upgrade: 'NOT_RUN', realAudio: 'NOT_RUN', cudaInference: 'NOT_RUN', cudaNoDeviceFallback: 'NOT_RUN' } }, null, 2) + '\n');
}
