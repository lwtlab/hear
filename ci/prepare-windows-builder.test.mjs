import {test} from 'node:test';
import assert from 'node:assert/strict';
import {patchWindowsBuilder} from './prepare-windows-builder.mjs';
test('Windows runtime toolchain patch refuses unreviewed builder bytes',()=>{
 assert.throws(()=>patchWindowsBuilder('different builder'),/Unexpected Windows builder bytes/);
});
