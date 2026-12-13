import {createRequire} from 'node:module';
import {stopOwnedChild} from './qa-process.mjs';
import {nativeExport} from './qa-native-export.mjs';
import {ownedPulse} from './qa-pulse-monitor.mjs';
import {cancelAndRestartRetry} from './qa-model-cancel.mjs';
import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,openSync,closeSync,existsSync,readFileSync,writeFileSync,readdirSync,statSync,copyFileSync,rmSync} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'), out=join(root,'qa-results');
const req=createRequire(join(root,'qa-deps/package.json'));
const {chromium}=req('playwright-core');
import {verifyCandidate} from './verify-direct-candidate.mjs';
const SINGLE_FILE_MODELS={tiny:{repoFile:'ggml-tiny.bin',sizeBytes:77691713,sha256:'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21'}};
const candidate=verifyCandidate(join(root,'candidate'),{source:process.env.SOURCE_SHA,workflow:process.env.CANDIDATE_WORKFLOW,run:process.env.CANDIDATE_RUN,attempt:process.env.CANDIDATE_ATTEMPT,version:process.env.CANDIDATE_VERSION??'2.1.0',platform:process.platform+'-'+process.arch});
const executable=resolve(process.env.QA_EXECUTABLE);
assert(existsSync(executable));
mkdirSync(out,{recursive:true,mode:0o700});
const profile=join(out,'profile'); assert(!existsSync(profile),'Use a fresh QA directory');
const report={candidate:{source:candidate.source,workflow:candidate.workflow,run:candidate.run,attempt:candidate.attempt,platform:candidate.platform,assets:candidate.assets},qa:{workflow:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT},kind:'installed-original-production-app',profile,acceptance:{},boundary:'Production fuses and original app; isolated profile; renderer CDP/public IPC; approved bundled audio only; no physical capture or IAP claims.'};
if(process.platform==='win32'&&process.env.UPGRADE_BASELINE){
 const transition=JSON.parse(readFileSync(join(out,'installer-upgrade.json'),'utf8').replace(/^\uFEFF/,''));
 assert.equal(transition.status,'PASS-original-NSIS-to-new-NSIS-same-owned-directory');
 assert.equal(transition.observedAfter,candidate.version);
 report.installerUpgrade=transition;
 report.acceptance.installerUpgrade=transition.status;
}
let child,browser,page,pulse;
async function until(fn,ms=120000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await delay(250);}throw Error('Timed out: '+String(last));}
async function start(){const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));const fd=openSync(join(out,'launch.log'),'a',0o600);const env={...process.env};for(const k of Object.keys(env))if(k.startsWith('HEAR_')||['NODE_OPTIONS','ELECTRON_RUN_AS_NODE','ELECTRON_DISABLE_SANDBOX','ELECTRON_RENDERER_URL'].includes(k))delete env[k];child=spawn(executable,['--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--lang=en-US'],{env,stdio:['ignore',fd,fd]});closeSync(fd);await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1000});return true;}catch{return false;}},40000);page=await until(()=>browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('window=manage')),30000);await page.waitForFunction(()=>!!window.hearApi);assert(existsSync(join(profile,'logs')),'Profile isolation failed');}
async function stop(){let error;try{if(browser)await browser.close();}catch(e){error=e;}finally{browser=null;}try{await stopOwnedChild(child);}finally{child=null;}if(error)throw error;}
const models=()=>page.evaluate(()=>window.hearApi.listModels());
const tiny=async()=> (await models()).find(m=>m.id==='tiny');
async function download(){await page.evaluate(()=>window.hearApi.send({t:'downloadModel',id:'tiny'}));return until(async()=>{const m=await tiny();return m?.downloaded&&!m.verifying&&m;},600000);}
async function ordinary(){
 const fd=openSync(join(out,'ordinary.log'),'a',0o600),env={...process.env};
 for(const k of Object.keys(env))if(k.startsWith('HEAR_')||['NODE_OPTIONS','ELECTRON_RUN_AS_NODE','ELECTRON_DISABLE_SANDBOX','ELECTRON_RENDERER_URL'].includes(k))delete env[k];
 child=spawn(executable,['--user-data-dir='+profile,'--lang=en-US'],{env,stdio:['ignore',fd,fd]});closeSync(fd);
 const nativeWindow=await until(()=>{
  if(child.exitCode!==null||child.signalCode!==null)throw Error('Ordinary launch exited');
  if(process.platform==='win32'){const handle=execFileSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').MainWindowHandle'],{encoding:'utf8'}).trim();return handle!=='0'&&handle;}
  const tree=execFileSync('xwininfo',['-root','-tree'],{encoding:'utf8'});
  for(const id of tree.match(/0x[0-9a-f]+/g)||[]){try{const pid=execFileSync('xprop',['-id',id,'_NET_WM_PID'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});if(Number(pid.split('=').pop().trim())===child.pid&&execFileSync('xwininfo',['-id',id],{encoding:'utf8'}).includes('Map State: IsViewable'))return id;}catch{}}
  return false;
 },30000);
 if(process.platform==='linux'){
  const rows=[];for(const pid of readdirSync('/proc').filter(x=>/^\d+$/.test(x))){try{const text=readFileSync('/proc/'+pid+'/stat','utf8').split(') ')[1].split(' ');rows.push([Number(pid),Number(text[1])]);}catch{}}
  const own=new Set([child.pid]);for(let i=0;i<12;i++)for(const [pid,parent]of rows)if(own.has(parent))own.add(pid);
  const renderers=[];for(const pid of own){try{const cmd=readFileSync('/proc/'+pid+'/cmdline','utf8');assert(!cmd.includes('--no-sandbox')&&!cmd.includes('--disable-setuid-sandbox'));if(cmd.includes('--type=renderer')){const status=readFileSync('/proc/'+pid+'/status','utf8');assert(/Seccomp:\s+2/.test(status)&&/NoNewPrivs:\s+1/.test(status));renderers.push(pid);}}catch(e){if(e.code!=='ENOENT')throw e;}}assert(renderers.length);report.linuxSandbox={rendererCount:renderers.length,seccomp:2,noNewPrivs:1,bypassArguments:false};
 }
 report.acceptance.ordinaryLaunch={nativeWindow,arguments:['--user-data-dir=<owned-profile>','--lang=en-US'],debugArguments:false};
 await stop();
}
try{
 if(process.platform==='linux'){pulse=await ownedPulse(out);process.env.PULSE_SERVER=pulse.server;}
 await ordinary();
 await start();await page.screenshot({path:join(out,'first-onboarding.png')});report.acceptance.launch='PASS-instrumented-onboarding';
 await page.evaluate(async()=>{await window.hearApi.setOnboarding({onboardedVersion:1});window.hearApi.setUiLang('en-US');});await page.reload();await page.waitForFunction(()=>!!window.hearApi);
 assert.equal((await tiny()).downloaded,false);
 await download();report.acceptance.firstModelDownload='PASS-public-production-IPC';
 await page.evaluate(()=>window.hearApi.send({t:'setActiveModel',id:'tiny',scope:'file'}));await until(async()=>(await tiny()).activeFile);
 const sample=join(executable,'../resources/resources/samples/en.wav');assert(existsSync(sample));
 report.sampleSha256=createHash('sha256').update(readFileSync(sample)).digest('hex');
 const phases=await page.evaluate(async sample=>{const seen=[];await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Inference timeout')),120000);const dispose=window.hearApi.onEvent(e=>{if(e.t!=='fileTranscribe')return;seen.push(e.job.phase);if(['done','error'].includes(e.job.phase)){clearTimeout(timer);dispose();e.job.phase==='done'?resolve():reject(Error(e.job.message));}});window.hearApi.send({t:'transcribeFile',path:sample});});return seen;},sample);
 const detail=await page.evaluate(async()=>{const all=await window.hearApi.listRecordings();return all.length?window.hearApi.getRecording(all[0].id):null;});assert(detail);assert.match(detail.segments.map(s=>s.text).join(' '),/thousands of miles/i);report.recordingId=detail.id;report.phases=phases;report.acceptance.fileInferenceSave='PASS';await page.screenshot({path:join(out,'saved-recording.png')});
 await stop();await start();const reopened=await page.evaluate(id=>window.hearApi.getRecording(id),detail.id);assert(reopened?.segments.length);report.acceptance.restartReopen='PASS';
 report.exports=[];try{for(const type of ['txt','vtt','srt'])report.exports.push(await nativeExport({page,pid:child.pid,recordingId:detail.id,destination:join(out,'native-export.'+type),type}));report.acceptance.exports='PASS-real-native-save-dialog-txt-vtt-srt';}catch(e){report.acceptance.exports='FAIL';report.exportError=e.stack;}await stop();
 function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):e.isFile()?[join(dir,e.name)]:[]);}
 const modelFile=files(join(profile,'models/.versions/tiny')).find(p=>basename(p)===SINGLE_FILE_MODELS.tiny.repoFile);assert(modelFile);let bytes=readFileSync(modelFile);assert.equal(bytes.length,SINGLE_FILE_MODELS.tiny.sizeBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),SINGLE_FILE_MODELS.tiny.sha256);bytes[100]^=1;writeFileSync(modelFile,bytes);
 await start();await until(async()=>{const m=await tiny();return !m?.verifying&&m&&!m.downloaded;});await download();assert.equal(createHash('sha256').update(readFileSync(modelFile)).digest('hex'),SINGLE_FILE_MODELS.tiny.sha256);const selftest=await page.evaluate(()=>window.hearApi.runModelSelfTest('tiny','en'));assert(selftest.ok);assert.match(selftest.text,/thousands of miles/i);report.acceptance.modelRepair='PASS-owned-tiny-corruption-redownload-selftest';report.modelSha256=SINGLE_FILE_MODELS.tiny.sha256;await stop();
 await start();report.modelCancel=await cancelAndRestartRetry({getPage:()=>page,profile,stop,start});report.acceptance.modelCancel='PASS-production-cancel-and-retry-after-restart';await stop();
 const legacy=join(profile,'models',SINGLE_FILE_MODELS.tiny.repoFile);
 copyFileSync(modelFile,legacy);rmSync(join(profile,'models/.versions/tiny'),{recursive:true});
 rmSync(join(profile,'models.json.v2.json'),{force:true});
 writeFileSync(join(profile,'models.json'),JSON.stringify({activeModelId:'tiny',activeFileModelId:'tiny',compatibilitySentinel:'retained-unknown-2.0-field'}));
 const fixture=join(root,'ci/fixtures/published-2.0-recording');
 const provenance=JSON.parse(readFileSync(join(fixture,'provenance.json')));
 assert.equal(provenance.notUserSubmittedEvidence,true);
 const previousId='1796878002077-88c8c00e',previousDirectory=join(profile,'recordings',previousId);
 mkdirSync(previousDirectory,{recursive:true});
 for(const [name,digest]of Object.entries(provenance.files)){
  assert.equal(createHash('sha256').update(readFileSync(join(fixture,name))).digest('hex'),digest);
  copyFileSync(join(fixture,name),join(previousDirectory,name));
 }
 assert.equal(JSON.parse(readFileSync(join(previousDirectory,'metadata.json'))).diag.appVersion,'2.0.0');
 await start();
 await until(async()=>{const m=await tiny();return m?.downloaded&&!m.verifying&&m.activeFile;});
 const previous=await page.evaluate(id=>window.hearApi.getRecording(id),previousId);
 assert(previous?.hasAudio);assert.match(previous.segments.map(s=>s.text).join(' '),/thousands of miles/i);
 assert.equal(createHash('sha256').update(readFileSync(legacy)).digest('hex'),SINGLE_FILE_MODELS.tiny.sha256);
 const afterUpgrade=await page.evaluate(()=>window.hearApi.runModelSelfTest('tiny','en'));
 assert(afterUpgrade.ok);assert.match(afterUpgrade.text,/thousands of miles/i);
 const settings=JSON.parse(readFileSync(join(profile,'models.json')));
 assert.equal(settings.activeFileModelId,'tiny');assert.equal(settings.compatibilitySentinel,'retained-unknown-2.0-field');
 await stop();await start();
 const reopenedOld=await page.evaluate(id=>window.hearApi.getRecording(id),previousId);assert(reopenedOld?.hasAudio);
 for(const [name,digest]of Object.entries(provenance.files))assert.equal(createHash('sha256').update(readFileSync(join(previousDirectory,name))).digest('hex'),digest);
 report.acceptance.upgrade='PASS-2.0-flat-model-settings-and-original-recording-data-on-current-platform';
 report.upgradeBoundary='Original 2.0 producer is macOS; no Windows/Linux 2.0 installer was published. This validates its unchanged data with the actual new platform app, not a nonexistent platform installer upgrade.';
 report.upgradeFixture=provenance;
 report.acceptance.physicalAudio='NOT_RUN-hardware';
 if(pulse){report.pulseMonitor=await pulse.verify({page,sample,profile,ffmpeg:join(executable,'../resources/resources/bin/linux-x64/ffmpeg/ffmpeg')});report.acceptance.systemAudio='PASS-owned-virtual-output-production-monitor-path';}
 if(process.platform==='linux')report.acceptance.appImage='NOT_RUN-this-check-installs-deb-only';if(report.exportError)throw Error('Native exports failed; independent model, upgrade and audio results retained');report.status='PASS-bounded-checks';
}catch(e){report.status='FAIL';report.errorName=e.name;throw e;}finally{try{await stop();report.cleanup=true;}catch(e){report.cleanup=false;report.cleanupError=e.name;}try{if(pulse)await pulse.stop();}catch(e){report.cleanup=false;report.audioCleanupError=e.name;}writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});}
