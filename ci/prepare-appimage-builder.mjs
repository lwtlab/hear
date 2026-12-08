// Reproducible delivery-toolchain patch, not a mutation to the frozen app source.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export const BEFORE='4d3b63afc9939ace718e0b3537e2b1508c15fde7fd030206cbe207bcb6a8f030';
export const AFTER='39aa92b8aeec3c0ad44815875ef9409338a09092d48f46238401e274e0c26d6c';
const hash=source=>createHash('sha256').update(source).digest('hex');
export function patchAppImageBuilder(source){
 if(hash(source)!==BEFORE)throw Error('Unexpected AppImage builder bytes; review the pinned toolchain patch');
 const begin=source.indexOf('HAVE_NO_SANDBOX=0\n'),end=source.indexOf('\natexit()\n',begin);
 assert(begin>=0&&end>begin);
 const patched=source.slice(0,begin)+`# Keep Chromium sandboxing enabled. A failed unshare probe must never add
# --no-sandbox: AppArmor policies are executable-specific, and the probe can
# disagree with Chromium. Unsupported hosts must use the Debian package or
# configure namespace support rather than silently losing the sandbox.
NO_SANDBOX=()
`+source.slice(end);
 assert.equal(hash(patched),AFTER);
 return patched;
}
export function verifyLauncher(generateAppRunScript){
 const root=mkdtempSync(join(tmpdir(),'hear-apprun-'));
 try{
  const script=generateAppRunScript({ExecutableName:'aihear',ProductName:'AIHear',ProductFilename:'AIHear',DesktopFileName:'aihear.desktop',ResourceName:'appimagekit-aihear'});
  writeFileSync(join(root,'AppRun'),script);
  writeFileSync(join(root,'unshare'),'#!/bin/sh\nexit 1\n',{mode:0o755});
  writeFileSync(join(root,'aihear'),'#!/bin/sh\nprintf \'%s\\n\' "$@" > "$APPDIR/args"\n',{mode:0o755});
  execFileSync('bash',[join(root,'AppRun'),'--user-data-dir=owned-profile','--lang=en-US'],{env:{...process.env,APPDIR:root}});
  assert.deepEqual(readFileSync(join(root,'args'),'utf8').trim().split('\n'),['--user-data-dir=owned-profile','--lang=en-US']);
 }finally{rmSync(root,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.platform!=='linux')throw Error('This delivery patch is Linux-only');
 const req=createRequire(join(process.cwd(),'package.json'));
 const builder=createRequire(req.resolve('electron-builder'));
 assert.equal(builder('app-builder-lib/package.json').version,'26.15.3');
 const file=builder.resolve('app-builder-lib/out/targets/appimage/appImageUtil.js');
 writeFileSync(file,patchAppImageBuilder(readFileSync(file,'utf8')));
 verifyLauncher(builder('app-builder-lib/out/targets/appimage/appImageUtil.js').generateAppRunScript);
 console.log(JSON.stringify({builder:'app-builder-lib@26.15.3',before:BEFORE,after:AFTER,namespaceFailureCannotDisableSandbox:true}));
}
