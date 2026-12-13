import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import { gpuManifest } from './cuda-manifest-fixture.mjs';
import {verifyCandidate} from './verify-direct-candidate.mjs';
const expected={source:'a'.repeat(40),workflow:'b'.repeat(40),run:'12',attempt:'1',platform:'win32-x64'};
function fixture(version='2.1.0'){const dir=mkdtempSync(join(tmpdir(),'hear-candidate-qa-'));const installer='AIHear-'+version+'-windows-x64.exe';const digest=bytes=>createHash('sha256').update(bytes).digest('hex');writeFileSync(join(dir,installer),'owned-installer-control');writeFileSync(join(dir,installer+'.manifest.json'),JSON.stringify({...gpuManifest('win32-x64'),source:{commit:expected.source},bundle:{version,distribution:'direct-unsigned'},artifact:{sha256:digest(readFileSync(join(dir,installer)))}}));writeFileSync(join(dir,'latest.yml'),'version: 2.1.0\n');const assets=[installer,installer+'.manifest.json','latest.yml'].map(name=>{const bytes=readFileSync(join(dir,name));return {name,bytes:bytes.length,sha256:digest(bytes)};});writeFileSync(join(dir,'candidate.json'),JSON.stringify({...expected,product:'AIHear',version,assets}));return dir;}
test('verifies exact source, workflow, run, attempt and every delivered byte',()=>{const dir=fixture();try{assert.equal(verifyCandidate(dir,expected).version,'2.1.0');for(const key of ['source','workflow','run','attempt','platform'])assert.throws(()=>verifyCandidate(dir,{...expected,[key]:key==='platform'?'linux-x64':key==='run'||key==='attempt'?'2':'c'.repeat(40)}),/identity mismatch/);writeFileSync(join(dir,'AIHear-2.1.0-windows-x64.exe'),'tampered');assert.throws(()=>verifyCandidate(dir,expected),/digest mismatch/);}finally{rmSync(dir,{recursive:true,force:true});}});
test('rejects unsafe receipt paths and unlisted material before installation',()=>{const dir=fixture();try{writeFileSync(join(dir,'extra.exe'),'unlisted');assert.throws(()=>verifyCandidate(dir,expected),/Unexpected/);rmSync(join(dir,'extra.exe'));const receipt=JSON.parse(readFileSync(join(dir,'candidate.json')));receipt.assets[0].name='../outside.exe';writeFileSync(join(dir,'candidate.json'),JSON.stringify(receipt));assert.throws(()=>verifyCandidate(dir,expected),/Unsafe/);}finally{rmSync(dir,{recursive:true,force:true});}});

test('hotfix versions are explicit and cannot pass through an older expected version',()=>{
 const dir=fixture('2.1.1');
 try{
  assert.throws(()=>verifyCandidate(dir,expected),/Wrong product or version/);
  assert.equal(verifyCandidate(dir,{...expected,version:'2.1.1'}).version,'2.1.1');
  assert.throws(()=>verifyCandidate(dir,{...expected,version:'2.1.2'}),/Wrong product or version/);
  assert.throws(()=>verifyCandidate(dir,{...expected,version:'../bad'}),/Invalid expected/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
