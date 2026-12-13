import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,readdirSync} from 'node:fs';
import {basename,join} from 'node:path';
import {directAssets} from './collect-direct.mjs';
export function verifyCandidate(dir,{source,workflow,run,attempt,platform,version='2.1.0'}) {
  if(!/^[a-f0-9]{40}$/.test(source)||!/^[a-f0-9]{40}$/.test(workflow)||!/^\d+$/.test(String(run))||!/^\d+$/.test(String(attempt)))throw Error('Invalid expected candidate identity');
  if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version))throw Error('Invalid expected candidate version');
  const c=JSON.parse(readFileSync(join(dir,'candidate.json')));
  for(const [key,value] of Object.entries({source,workflow,run,attempt,platform}))if(String(c[key])!==String(value))throw Error('Candidate identity mismatch: '+key);
  if(c.product!=='AIHear'||c.version!==version||!Array.isArray(c.assets))throw Error('Wrong product or version');
  const names=new Set();
  for(const item of c.assets){if(typeof item.name!=='string'||basename(item.name)!==item.name||item.name.includes('\\')||names.has(item.name))throw Error('Unsafe or duplicate asset');names.add(item.name);const p=join(dir,item.name),s=lstatSync(p);if(!s.isFile()||s.isSymbolicLink()||s.size!==item.bytes||createHash('sha256').update(readFileSync(p)).digest('hex')!==item.sha256)throw Error('Asset digest mismatch: '+item.name);}
  const selected=directAssets({release:dir,version:c.version,platform,source});
  if(selected.length!==names.size||selected.some(n=>!names.has(n))||readdirSync(dir).some(n=>n!=='candidate.json'&&!names.has(n)))throw Error('Unexpected candidate contents');
  return c;
}
