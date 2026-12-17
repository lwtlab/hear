import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyCandidate} from './verify-direct-candidate.mjs';

export function parseUpgradeBaseline(raw, targetVersion) {
  if(!raw)return null;
  const b=JSON.parse(raw);
  const keys=['run','attempt','source','workflow','version','installerSha256'];
  if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>typeof b[k]!=='string'))throw Error('Complete immutable upgrade baseline required');
  for(const k of ['run','attempt'])if(!/^[1-9]\d*$/.test(b[k]))throw Error('Invalid baseline '+k);
  for(const k of ['source','workflow'])if(!/^[a-f0-9]{40}$/.test(b[k]))throw Error('Invalid baseline '+k);
  if(!/^[a-f0-9]{64}$/.test(b.installerSha256))throw Error('Invalid baseline installer digest');
  const version=v=>{if(!/^\d+\.\d+\.\d+$/.test(v))throw Error('Stable upgrade versions required');return v.split('.').map(Number);};
  const old=version(b.version),next=version(targetVersion);
  const differing=old.findIndex((n,i)=>n!==next[i]);
  if(differing<0||old[differing]>=next[differing])throw Error('Baseline must precede target version');
  return b;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const b=parseUpgradeBaseline(process.env.UPGRADE_BASELINE,process.env.CANDIDATE_VERSION);
  if(process.argv.includes('--prepare')) {
    if(b)appendFileSync(process.env.GITHUB_OUTPUT,`run=${b.run}\nattempt=${b.attempt}\n`);
  } else if(process.argv.includes('--verify')) {
    if(!b)throw Error('Upgrade baseline missing');
    const c=verifyCandidate('prior-candidate',{...b,platform:'win32-x64'});
    const name=`AIHear-${b.version}-windows-x64.exe`;
    if(c.assets.find(a=>a.name===name)?.sha256!==b.installerSha256)throw Error('Wrong original installer');
    mkdirSync('qa-results',{recursive:true});
    writeFileSync('qa-results/upgrade-baseline-verified.json',JSON.stringify({...b,installer:join(resolve('prior-candidate'),name),verified:true},null,2)+'\n');
  } else throw Error('Expected --prepare or --verify');
}
