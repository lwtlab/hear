import {test} from 'node:test';
import assert from 'node:assert/strict';
import {patchAppImageBuilder} from './prepare-appimage-builder.mjs';
test('AppImage toolchain drift is rejected before patching',()=>{
 assert.throws(()=>patchAppImageBuilder('different installed builder'),/Unexpected AppImage builder bytes/);
});
