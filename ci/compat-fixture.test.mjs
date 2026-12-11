import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

test('published 2.0 fixture bytes survive an actual Windows-style Git checkout',()=>{
 const root=resolve(import.meta.dirname,'..'),work=mkdtempSync(join(tmpdir(),'hear-compat-checkout-'));
 const dir='ci/fixtures/published-2.0-recording';
 const git=(...args)=>{const r=spawnSync('git',['-C',work,...args],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);};
 try{
  mkdirSync(join(work,dir),{recursive:true});
  copyFileSync(join(root,'.gitattributes'),join(work,'.gitattributes'));
  const provenance=JSON.parse(readFileSync(join(root,dir,'provenance.json')));
  for(const name of Object.keys(provenance.files))copyFileSync(join(root,dir,name),join(work,dir,name));
  git('init','-q');git('-c','core.autocrlf=false','add','.');
  git('-c','user.name=Hear QA','-c','user.email=qa@example.invalid','-c','commit.gpgsign=false','commit','-qm','Fixture byte baseline');
  for(const name of Object.keys(provenance.files))rmSync(join(work,dir,name));
  git('-c','core.autocrlf=true','checkout','HEAD','--',dir);
  for(const [name,digest]of Object.entries(provenance.files))assert.equal(createHash('sha256').update(readFileSync(join(work,dir,name))).digest('hex'),digest,name);
 }finally{rmSync(work,{recursive:true,force:true});}
});
