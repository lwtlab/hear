import {encryptLog} from './log-crypto.mjs';
import {verifyCandidate} from './verify-direct-candidate.mjs';
const version=process.env.CANDIDATE_VERSION??'2.1.0';
if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version))throw Error('Invalid expected candidate version');
const {CANDIDATE_RUN:run,CANDIDATE_ATTEMPT:attempt,SOURCE_SHA:source,CANDIDATE_WORKFLOW:workflow}=process.env;
if(!/^[a-f0-9]{40}$/.test(source)||!/^[a-f0-9]{40}$/.test(workflow)||!/^\d+$/.test(run)||!/^\d+$/.test(attempt))throw Error('Explicit immutable identity required');
if(process.argv.includes('--assets')) {
 verifyCandidate('candidate',{source,workflow,run,attempt,version,platform:process.platform+'-'+process.arch});
 console.log('Source-bound candidate digests verified before installation');
}else{
 encryptLog(Buffer.from('preflight'),process.env.HEAR_LOG_PUBLIC_KEY);
 const r=await fetch('https://api.github.com/repos/lwtlab/hear/actions/runs/'+run+'/attempts/'+attempt,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'}});
 if(!r.ok)throw Error('Upstream run lookup failed: '+r.status);
 const c=await r.json();
 if(c.head_sha!==workflow||c.status!=='completed'||c.path!=='.github/workflows/direct-release-candidates.yml'||c.event!=='workflow_dispatch'||String(c.run_attempt)!==attempt)throw Error('Expected a successful exact candidate workflow/run/attempt');
 const jobsResponse=await fetch('https://api.github.com/repos/lwtlab/hear/actions/runs/'+run+'/attempts/'+attempt+'/jobs?per_page=100',{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'}});
 if(!jobsResponse.ok)throw Error('Upstream jobs lookup failed');
 const jobs=await jobsResponse.json(),platform=process.platform+'-'+process.arch;
 const matching=jobs.jobs.filter(j=>j.name.startsWith('package ('+platform+','));
 if(matching.length!==1||matching[0].status!=='completed'||matching[0].conclusion!=='success')throw Error('Exact platform packaging job did not pass');
 console.log('Trusted successful platform job/run/attempt verified');
}
