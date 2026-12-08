import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const bin=join(process.cwd(),'.cache/ffmpeg-lgpl/dist/bin');
const env={...process.env,PATH:join(process.env.SystemRoot,'System32')};
const r=spawnSync(join(bin,'ffmpeg.exe'),['-version'],{env,encoding:'utf8',timeout:15000});
assert.ifError(r.error);assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/ffmpeg version 7\.1\.1/);
console.log('FFmpeg loads with system-only PATH; bundled DLL closure verified');
