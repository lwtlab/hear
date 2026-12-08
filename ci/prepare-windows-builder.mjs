// Add explicit app-local runtime inputs through the pinned delivery toolchain.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const BEFORE='d2edce3e690c3bee805a8431d8256770d4f8c6dd7a3ea88ee28303101c4fe79f';
const hash=source=>createHash('sha256').update(source).digest('hex');
export function patchWindowsBuilder(source){
 if(hash(source)!==BEFORE)throw Error('Unexpected Windows builder bytes; review the pinned toolchain patch');
 const anchor='function getDefaultConfig() {\n    return {\n        directories:';
 assert.equal(source.split(anchor).length,2);
 return source.replace(anchor,`function getDefaultConfig() {
    return {
        extraFiles: [".", "resources/resources/bin/win32-x64", "resources/resources/bin/win32-x64/qwen3"].map(to => ({
            from: process.env.HEAR_CI_VC_RUNTIME_DIR, to, filter: ["*.dll", "MSVC-RUNTIME.json", "MSVC-RUNTIME-NOTICE.txt"]
        })),
        directories:`);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.platform,'win32');
 const runtime=process.env.HEAR_CI_VC_RUNTIME_DIR;
 assert(runtime&&existsSync(join(runtime,'MSVC-RUNTIME.json')));
 const req=createRequire(join(process.cwd(),'package.json')),builder=createRequire(req.resolve('electron-builder'));
 assert.equal(builder('app-builder-lib/package.json').version,'26.15.3');
 const file=builder.resolve('app-builder-lib/out/util/config/config.js');
 const patched=patchWindowsBuilder(readFileSync(file,'utf8'));writeFileSync(file,patched);
 const api=builder('app-builder-lib/out/util/config/config.js'),config=api.doMergeConfigs([]);
 assert.deepEqual(config.extraFiles.map(f=>f.to),['.','resources/resources/bin/win32-x64','resources/resources/bin/win32-x64/qwen3']);
 assert(config.extraFiles.every(f=>f.from===runtime));
 await api.validateConfiguration(config,{isEnabled:false});
 console.log(JSON.stringify({builder:'app-builder-lib@26.15.3',before:BEFORE,after:hash(patched),runtimeLocations:config.extraFiles.map(f=>f.to)}));
}
