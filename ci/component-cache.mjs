// Cache is a build input, never an installation/ASR acceptance receipt.
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, appendFileSync } from 'node:fs';
import { appendFile, copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { compilerEnvironment } from './windows-compiler-env.mjs';

const schema = 1;
const desktopPath = 'apps/hear/apps/desktop';
export const digest = value => createHash('sha256').update(value).digest('hex');
export const fileHash = async file => { const h = createHash('sha256'); for await (const chunk of createReadStream(file)) h.update(chunk); return h.digest('hex'); };
const inside = (root, path) => path === root || path.startsWith(root + sep);
const safeName = name => typeof name === 'string' && name.length > 0 && !name.includes('\\') && !/^[A-Za-z]:/.test(name) && !isAbsolute(name) && !name.split('/').some(p => ['.', '..', ''].includes(p));
function run(command, args, options = {}) {
  const env = { ...(options.env ?? process.env) }; delete env.HEAR_BUILD_CACHE_KEY;
  const r = spawnSync(command, args, { encoding: 'utf8', ...options, env });
  if (r.error || r.status !== 0) {
    if (process.env.RUNNER_TEMP) appendFileSync(join(process.env.RUNNER_TEMP, 'hear-private.log'), `\n--- component-cache ${basename(command)} ---\n${r.stdout ?? ''}${r.stderr ?? ''}\n`, { mode: 0o600 });
    throw new Error(`${basename(command)} failed (${r.status ?? 'spawn'}); details belong in encrypted diagnostics`);
  }
  return r.stdout.trim();
}
async function exists(path) { try { await stat(path); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } }
function secret(value) {
  const key = Buffer.from(value ?? '', 'base64');
  if (key.length !== 32 || key.toString('base64') !== value) throw new Error('Cache encryption key must be canonical base64 of 32 random bytes');
  return key;
}
export function cacheIdentity({ component, toolchain, inputs, rustSources, keyId }) {
  if (!['myserver', 'qwen', 'ffmpeg', 'cargo', 'probe'].includes(component)) throw new Error('Unknown cache component');
  const prefix = `hear-build-v${schema}-${component}-${digest(JSON.stringify({ toolchain, inputs, keyId }))}-`;
  return { component, prefix, key: prefix + digest(JSON.stringify(component === 'cargo' ? rustSources : inputs)) };
}
const git = (core, args) => run('git', ['-C', core, ...args]);
async function inputFiles(core, names) {
  const result = {};
  for (const name of [...new Set(names)].sort()) {
    if (!safeName(name)) throw new Error('Unsafe source input');
    result[name] = await fileHash(join(core, name));
  }
  return result;
}
function compilerVersion(command, args, env) {
  const childEnv = { ...env }; delete childEnv.HEAR_BUILD_CACHE_KEY;
  const r = spawnSync(command, args, { env: childEnv, encoding: 'utf8' });
  if (r.error) throw new Error(`Required compiler ${basename(command)} unavailable`);
  const text = (r.stdout + r.stderr).trim();
  if (!text) throw new Error(`Required compiler ${basename(command)} returned no version`);
  return text;
}
export async function prepare(component, { core, env = process.env } = {}) {
  core = resolve(core ?? env.HEAR_CORE_DIR ?? 'core');
  if (!env.HEAR_BUILD_CACHE_KEY) return { schema, component, enabled: false, reason: 'KEY_NOT_CONFIGURED' };
  const keyId = digest(secret(env.HEAR_BUILD_CACHE_KEY));
  const helperHash = await fileHash(new URL(import.meta.url));
  const phase = component === 'ffmpeg' ? 'ffmpeg-build' : 'core-build';
  const compilerEnv = compilerEnvironment(env, process.platform, phase);
  const backend = process.platform === 'darwin' ? 'metal' : 'cuda';
  const toolchain = { platform: process.platform, arch: process.arch, node: process.version,
    image: env.ImageOS ?? process.platform, imageVersion: env.ImageVersion ?? '', helperHash,
    compilerAdapter: await fileHash(new URL('./windows-compiler-env.mjs', import.meta.url)) };
  let inputs, rustSources;
  if (component === 'probe') {
    if (env.HEAR_CACHE_PROBE !== '1') throw new Error('Probe must be explicitly enabled');
    inputs = await inputFiles(core, ['probe-input.json']);
  } else {
    toolchain.cmake = compilerVersion('cmake', ['--version'], compilerEnv);
    toolchain.compiler = component === 'ffmpeg' || process.platform !== 'win32'
      ? compilerVersion(compilerEnv.CXX ?? (process.platform === 'darwin' ? 'clang++' : 'g++'), ['--version'], compilerEnv)
      : compilerVersion('cl.exe', [], compilerEnv);
    toolchain.flags = Object.fromEntries(['CC', 'CXX', 'CFLAGS', 'CXXFLAGS', 'LDFLAGS', 'RUSTFLAGS', 'CARGO_ENCODED_RUSTFLAGS', 'MACOSX_DEPLOYMENT_TARGET', 'HEAR_CUDA_ARCHITECTURES'].map(k => [k, env[k] ?? '']));
    if (component === 'cargo') {
      toolchain.rustc = compilerVersion('rustc', ['-Vv'], compilerEnv);
      toolchain.napi = process.versions.napi;
      inputs = await inputFiles(core, ['Cargo.lock', 'hear-core/scripts/build.sh', 'apps/hear/scripts/ci-core.sh', '.cargo/config.toml']);
      const tracked = git(core, ['ls-files', '-z']).split('\0').filter(n => /(?:\.rs$|(?:^|\/)Cargo\.toml$)/.test(n));
      rustSources = { files: await inputFiles(core, tracked), gitlinks: git(core, ['ls-files', '--stage']).split('\n').filter(l => l.startsWith('160000 ')) };
    } else if (component === 'ffmpeg') {
      inputs = await inputFiles(core, [`${desktopPath}/scripts/build-ffmpeg-lgpl.sh`]);
      toolchain.make = compilerVersion('make', ['--version'], compilerEnv);
      toolchain.nasm = compilerVersion('nasm', ['-v'], compilerEnv);
      if (process.platform === 'win32') {
        if (!env.MINGW_PREFIX) throw new Error('Decoder cache key requires its actual MinGW environment');
        const mingw = run('cygpath', ['-w', env.MINGW_PREFIX]);
        toolchain.runtime = {};
        for (const name of ['zlib1.dll', 'libz-1.dll', 'libwinpthread-1.dll']) {
          const file = join(mingw, 'bin', name);
          if (await exists(file)) toolchain.runtime[name] = await fileHash(file);
        }
      } else toolchain.zlib = compilerVersion('pkg-config', ['--modversion', 'zlib'], compilerEnv);
    } else {
      toolchain.backend = backend;
      toolchain.cuda = backend === 'cuda' ? compilerVersion(join(env.CUDAToolkit_ROOT ?? env.CUDA_PATH, 'bin', process.platform === 'win32' ? 'nvcc.exe' : 'nvcc'), ['--version'], compilerEnv) : '';
      const common = ['scripts/cuda-runtime.mjs', 'scripts/cuda-toolkit.lock.json'];
      const lifetime = (await import(pathToFileURL(join(core, 'native/windows-cuda-lifetime/runtime-files.mjs')))).WINDOWS_CUDA_LIFETIME_FILES;
      if (component === 'myserver') {
        const files = [`${desktopPath}/scripts/build-myserver.sh`, `${desktopPath}/scripts/record-myserver-build.mjs`, `${desktopPath}/scripts/myserver/CMakeLists.txt`, `${desktopPath}/scripts/myserver/sensevoice-cuda-precision.cmake`, ...lifetime, ...common];
        inputs = { files: await inputFiles(core, files), revision: git(core, ['-C', `${desktopPath}/vendor/whisper.cpp`, 'rev-parse', 'HEAD']) };
      } else {
        const adapter = (await import(pathToFileURL(join(core, 'native/qwen3-asr/runtime-files.mjs')))).ASR_ADAPTER_FILES;
        inputs = { files: await inputFiles(core, ['scripts/build-reader-llama.mjs', ...adapter, ...common]), revision: git(core, ['-C', 'third_party/llama.cpp-upstream', 'rev-parse', 'HEAD']) };
      }
    }
  }
  return { schema, enabled: true, core, component, backend, toolchain, inputs, rustSources, ...cacheIdentity({ component, toolchain, inputs, rustSources, keyId }) };
}
export function locations(plan, env = process.env) {
  const desktop = join(plan.core, desktopPath), cargo = env.CARGO_HOME ?? join(homedir(), '.cargo');
  return plan.component === 'myserver' ? { runtime: join(desktop, '.cache/myserver', plan.backend === 'cuda' ? 'build-cuda' : 'build') }
    : plan.component === 'qwen' ? { runtime: join(plan.core, '.llama-build', `upstream-${plan.backend}`) }
    : plan.component === 'ffmpeg' ? { runtime: join(desktop, '.cache/ffmpeg-lgpl/dist') }
    : plan.component === 'cargo' ? { target: join(env.CARGO_TARGET_DIR ?? join(plan.core, 'target'), 'release'), registry: join(cargo, 'registry'), git: join(cargo, 'git') }
    : { runtime: join(plan.core, 'probe-dist') };
}
// Qwen's build tree also contains intermediates; only ship the runtime and receipt.
function permitted(plan, root, name) {
  if (plan.component === 'myserver') return name.startsWith('bin/');
  return plan.component !== 'qwen' || ['reader-build.json', 'LICENSE.llama.cpp'].includes(name) || name.startsWith('bin/');
}
async function enumerate(root, prefix = '') {
  const result = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (!safeName(name)) throw new Error('Unsafe build output path');
    if (entry.isDirectory()) result.push(...await enumerate(root, name));
    else if (entry.isFile() || entry.isSymbolicLink()) result.push(name);
    else throw new Error('Unsupported build output type');
  }
  return result;
}
export async function validateRuntime(plan, roots) {
  if (plan.component === 'cargo') return; // Cargo always checks inputs and builds; a hit never skips compilation.
  const runtime = roots.runtime, suffix = process.platform === 'win32' ? '.exe' : '';
  if (plan.component === 'probe') {
    if ((await readFile(join(runtime, 'runtime.txt'), 'utf8')) !== 'owned cache smoke fixture\n') throw new Error('Probe payload mismatch');
    return;
  }
  if (plan.component === 'ffmpeg') {
    const info = await readFile(join(runtime, 'BUILD-INFO.txt'), 'utf8');
    if (!info.includes('LGPL-2.1') || !info.includes('SHA-256:')) throw new Error('Decoder build receipt missing');
    const env = { ...process.env };
    if (process.platform === 'linux') env.LD_LIBRARY_PATH = join(runtime, 'lib');
    if (process.platform === 'darwin') env.DYLD_LIBRARY_PATH = join(runtime, 'lib');
    const version = run(join(runtime, 'bin', 'ffmpeg' + suffix), ['-version'], { env });
    if (/configuration:.*(?:--enable-gpl|--enable-nonfree|--enable-version3)/.test(version)) throw new Error('Incompatible decoder license configuration');
    return;
  }
  const myserverBin = plan.component === 'myserver' ? (await exists(join(runtime, 'bin/myserver-build.json')) ? join(runtime, 'bin') : join(runtime, 'bin/Release')) : null;
  const record = JSON.parse(await readFile(join(myserverBin ?? runtime, plan.component === 'myserver' ? 'myserver-build.json' : 'reader-build.json')));
  if (record.backend !== plan.backend || record.platform !== process.platform || record.arch !== process.arch || record.revision !== plan.inputs.revision) throw new Error('Cached runtime source/target mismatch');
  let bin = myserverBin ?? runtime;
  if (plan.component === 'myserver') {
    const { verifyMyserverSourceInputs } = await import(pathToFileURL(join(plan.core, desktopPath, 'scripts/record-myserver-build.mjs')));
    verifyMyserverSourceInputs(record, join(plan.core, desktopPath));
    for (const name of ['myserver' + suffix, 'myserver-sv' + suffix]) if (!record.files?.[name]) throw new Error('Incomplete engine pair');
  } else {
    if (record.runtime !== 'upstream-asr') throw new Error('Wrong Qwen runtime contract');
    const expected = (await import(pathToFileURL(join(plan.core, 'native/qwen3-asr/runtime-files.mjs')))).ASR_ADAPTER_FILES;
    if (Object.keys(record.adapterFiles ?? {}).length !== expected.length) throw new Error('Incomplete Qwen adapter receipt');
    for (const name of expected) if (await fileHash(join(plan.core, name)) !== record.adapterFiles[name]) throw new Error('Qwen adapter changed');
    bin = await exists(join(runtime, 'bin', 'reader-qwen3-asr' + suffix)) ? join(runtime, 'bin') : join(runtime, 'bin/Release');
    if (!record.files?.['reader-qwen3-asr' + suffix]) throw new Error('Qwen executable absent from receipt');
    await stat(join(runtime, 'LICENSE.llama.cpp'));
  }
  if (!record.files || !Object.keys(record.files).length) throw new Error('Runtime hashes absent');
  for (const [name, checksum] of Object.entries(record.files)) if (!safeName(name) || name.includes('/') || await fileHash(join(bin, name)) !== checksum) throw new Error('Runtime receipt hash mismatch');
  if (plan.backend === 'cuda') {
    const { verifyCudaRuntime } = await import(pathToFileURL(join(plan.core, 'scripts/cuda-runtime.mjs')));
    verifyCudaRuntime({ directory: bin, record: record.cuda });
  }
}
export async function pack(plan, directory, value, { env = process.env } = {}) {
  if (!plan.enabled) return { saved: false, reason: 'DISABLED' };
  const roots = locations(plan, env); await validateRuntime(plan, roots);
  const work = join(directory, 'packing'); await rm(work, { recursive: true, force: true }); await mkdir(join(work, 'files'), { recursive: true });
  const manifest = { schema, key: plan.key, prefix: plan.prefix, component: plan.component, builtSource: env.HEAR_RELEASE_SOURCE_SHA ?? null, files: [] };
  try {
    for (const [label, root] of Object.entries(roots)) {
      if (!await exists(root)) { if (plan.component !== 'cargo') throw new Error('Runtime output missing'); continue; }
      const realRoot = await realpath(root);
      for (const name of await enumerate(root)) {
        if (!permitted(plan, root, name)) continue;
        const src = join(root, name), actual = await realpath(src);
        if (!inside(realRoot, actual)) { if (plan.component === 'cargo') continue; throw new Error('Runtime symlink escapes component'); }
        const path = `${label}/${name}`, dest = join(work, 'files', path); await mkdir(dirname(dest), { recursive: true }); await copyFile(src, dest);
        const mode = (await stat(src)).mode & 0o777;
        manifest.files.push({ path, sha256: await fileHash(dest), mode });
      }
    }
    if (!manifest.files.length) throw new Error('Empty cache payload');
    await writeFile(join(work, 'manifest.json'), JSON.stringify(manifest));
    const archive = join(directory, 'plain.tar.gz');
    // GNU tar interprets C:\\... archive arguments as remote host syntax.
    // Relative archive/member roots work with GNU tar and native BSD tar.
    run('tar', ['-czf', 'plain.tar.gz', '-C', 'packing', '.'], { cwd: directory });
    const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', secret(value), nonce);
    cipher.setAAD(Buffer.from(`hear-component-cache:${schema}`));
    await pipeline(createReadStream(archive), cipher, createWriteStream(join(directory, 'payload.enc'), { mode: 0o600 }));
    await writeFile(join(directory, 'envelope.json'), JSON.stringify({ schema, nonce: nonce.toString('base64'), tag: cipher.getAuthTag().toString('base64'), sha256: await fileHash(join(directory, 'payload.enc')) }));
    return { saved: true, key: plan.key, files: manifest.files.length };
  } finally { await rm(work, { recursive: true, force: true }); await rm(join(directory, 'plain.tar.gz'), { force: true }); }
}
export async function restore(plan, directory, value, { env = process.env } = {}) {
  if (!plan.enabled || !await exists(join(directory, 'envelope.json'))) return { hit: false, reason: plan.enabled ? 'MISS' : 'DISABLED' };
  const roots = locations(plan, env), work = join(directory, 'restoring'), archive = join(directory, 'plain.tar.gz');
  await rm(work, { recursive: true, force: true }); await mkdir(work, { recursive: true });
  try {
    const envelope = JSON.parse(await readFile(join(directory, 'envelope.json')));
    if (envelope.schema !== schema || await fileHash(join(directory, 'payload.enc')) !== envelope.sha256) throw new Error('Encrypted cache envelope mismatch');
    const decipher = createDecipheriv('aes-256-gcm', secret(value), Buffer.from(envelope.nonce, 'base64'));
    decipher.setAAD(Buffer.from(`hear-component-cache:${schema}`)); decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    await pipeline(createReadStream(join(directory, 'payload.enc')), decipher, createWriteStream(archive, { mode: 0o600 }));
    // Authentication completes before listing, extraction, validation or execution.
    const members = run('tar', ['-tzf', 'plain.tar.gz'], { cwd: directory }).split('\n').filter(n => n && n !== './');
    for (let member of members) { member = member.replace(/^\.\//, '').replace(/\/$/, ''); if (!safeName(member) || (member !== 'manifest.json' && member !== 'files' && !member.startsWith('files/'))) throw new Error('Unsafe cache archive member'); }
    run('tar', ['-xzf', 'plain.tar.gz', '-C', 'restoring'], { cwd: directory });
    const manifest = JSON.parse(await readFile(join(work, 'manifest.json')));
    if (manifest.schema !== schema || manifest.component !== plan.component || (manifest.key !== plan.key && !(plan.component === 'cargo' && manifest.prefix === plan.prefix))) throw new Error('Cache input identity mismatch');
    if (!Array.isArray(manifest.files) || !manifest.files.length) throw new Error('Empty cache manifest');
    const seen = new Set(), staged = Object.fromEntries(Object.keys(roots).map(label => [label, join(work, 'files', label)]));
    for (const file of manifest.files) {
      const label = file.path?.split('/')[0];
      if (!safeName(file.path) || !roots[label] || seen.has(file.path)) throw new Error('Invalid cache file path');
      seen.add(file.path); const source = join(work, 'files', file.path);
      if (!(await lstat(source)).isFile() || !inside(await realpath(work), await realpath(source)) || await fileHash(source) !== file.sha256) throw new Error('Cache content mismatch');
    }
    await validateRuntime(plan, staged);
    // No destination is touched until authentication and every file/receipt pass.
    // Replace a complete runtime, so old DLLs cannot join independently cached engines.
    if (plan.component !== 'cargo') for (const root of Object.values(roots)) await rm(root, { recursive: true, force: true });
    for (const file of manifest.files) {
      const [label, ...names] = file.path.split('/'), destination = join(roots[label], ...names);
      await mkdir(dirname(destination), { recursive: true }); await copyFile(join(work, 'files', file.path), destination);
    }
    return { hit: true, key: manifest.key, builtSource: manifest.builtSource, files: manifest.files.length, compilationRequired: plan.component === 'cargo' };
  } finally { await rm(work, { recursive: true, force: true }); await rm(archive, { force: true }); }
}
async function output(values, env) { if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join('')); }
async function cli() {
  const [operation, component] = process.argv.slice(2), env = process.env;
  const directory = resolve(env.HEAR_CACHE_DIRECTORY ?? join(env.RUNNER_TEMP ?? '.', 'hear-component-cache', component));
  const planPath = join(env.RUNNER_TEMP ?? '.', `hear-cache-plan-${component}.json`);
  if (operation === 'key') {
    const plan = await prepare(component); await mkdir(dirname(planPath), { recursive: true }); await writeFile(planPath, JSON.stringify(plan));
    await output({ enabled: plan.enabled, key: plan.key ?? 'disabled', prefix: plan.prefix ?? 'disabled' }, env); return;
  }
  const plan = JSON.parse(await readFile(planPath));
  let result;
  if (operation === 'restore') {
    try { result = await restore(plan, directory, env.HEAR_BUILD_CACHE_KEY); }
    catch (e) { result = { hit: false, reason: 'REJECTED', error: e.message }; await rm(directory, { recursive: true, force: true }); }
  } else if (operation === 'save') {
    await mkdir(directory, { recursive: true }); result = await pack(plan, directory, env.HEAR_BUILD_CACHE_KEY);
  } else throw new Error('Unknown cache operation');
  await output({ hit: result.hit ?? false, saved: result.saved ?? false }, env);
  await writeFile(join(env.RUNNER_TEMP ?? '.', `hear-cache-result-${component}-${operation}.json`), JSON.stringify(result));
  console.log(JSON.stringify({ component, operation, ...result }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await cli();
