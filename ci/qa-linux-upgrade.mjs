// Exact old -> new DEB upgrade on a disposable runner. Public sample and owned
// profile only; no physical capture, injected input PCM or dialog bypass.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {join,resolve,basename} from 'node:path';
import fs from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {verifyCandidate} from './verify-direct-candidate.mjs';
import {stopOwnedChild} from './qa-process.mjs';
const root=resolve(import.meta.dirname,'..'),out=join(root,'qa-upgrade-results'),profile=join(out,'profile'),phase=process.argv[2];
assert.equal(process.platform,'linux');assert(['before','after'].includes(phase));
const executable='/opt/AIHear/aihear';
const candidate=verifyCandidate(join(root,'candidate'),{source:process.env.SOURCE_SHA,workflow:process.env.CANDIDATE_WORKFLOW,run:process.env.CANDIDATE_RUN,attempt:process.env.CANDIDATE_ATTEMPT,version:process.env.CANDIDATE_VERSION,platform:'linux-x64'});
const reportPath=join(out,'report.json');
if(phase==='before'){assert(!fs.existsSync(out));fs.mkdirSync(profile,{recursive:true,mode:0o700});fs.writeFileSync(join(profile,'ui.json'),JSON.stringify({lang:'en'}));fs.writeFileSync(join(profile,'audio.json'),JSON.stringify({mic:{enabled:false,gain:.61},system:{enabled:false,gain:.83,source:{kind:'system'}}}));}
const report=phase==='before'?{candidate,qa:{workflow:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT},kind:'actual-deb-upgrade-and-native-exports',profile,acceptance:{},boundary:'Fresh disposable Linux runner, real apt old/new packages, same owned profile, public bundled FLEURS sample. No physical input or live-audio claim.'}:JSON.parse(fs.readFileSync(reportPath));
let child,browser,page;
const {chromium}=createRequire(join(root,'qa-deps/package.json'))('playwright-core');
const hash=async file=>{const h=createHash('sha256');for await(const b of fs.createReadStream(file))h.update(b);return h.digest('hex');};
async function until(fn,ms=120000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){if(e.fatal)throw e;last=e;}await delay(150);}throw Error('Deadline: '+String(last));}
const save=()=>fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
function run(name,args,timeout=10000){try{return execFileSync(name,args,{encoding:'utf8',timeout,stdio:['ignore','pipe','pipe']}).trim();}catch(error){if(name==='/usr/bin/python3'&&error.stderr)console.error(error.stderr.toString());throw error;}}
async function stop(){try{if(browser)await browser.close();}finally{browser=null;await stopOwnedChild(child);child=null;}}
const env={...process.env,GDK_BACKEND:'x11'};delete env.WAYLAND_DISPLAY;for(const k of Object.keys(env))if(k.startsWith('HEAR_')||['NODE_OPTIONS','ELECTRON_RUN_AS_NODE','ELECTRON_DISABLE_SANDBOX','ELECTRON_RENDERER_URL'].includes(k))delete env[k];
async function start(debug=true){
 const fd=fs.openSync(join(out,phase+'-launch.log'),'a',0o600),args=['--user-data-dir='+profile,'--lang=en-US'];let port;
 if(debug){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));port=s.address().port;await new Promise(r=>s.close(r));args.push('--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port);}
 child=spawn(executable,args,{env,stdio:['ignore',fd,fd]});fs.closeSync(fd);
 if(!debug){
  const window=await until(()=>{const ids=run('xwininfo',['-root','-tree']).match(/0x[0-9a-f]+/g)||[];return ids.find(id=>{try{return Number(run('xprop',['-id',id,'_NET_WM_PID']).split('=').pop().trim())===child.pid&&run('xwininfo',['-id',id]).includes('Map State: IsViewable');}catch{return false;}});},30000);
  const rows=[];for(const id of fs.readdirSync('/proc').filter(s=>/^\d+$/.test(s))){try{const stat=fs.readFileSync('/proc/'+id+'/stat','utf8').split(') ')[1].split(' ');rows.push([Number(id),Number(stat[1])]);}catch{}}
  const owned=new Set([child.pid]);for(let i=0;i<12;i++)for(const [pid,parent]of rows)if(owned.has(parent))owned.add(pid);
  let count=0;for(const pid of owned){try{const cmd=fs.readFileSync('/proc/'+pid+'/cmdline','utf8');assert(!cmd.includes('--no-sandbox')&&!cmd.includes('--disable-setuid-sandbox'));if(cmd.includes('--type=renderer')){const text=fs.readFileSync('/proc/'+pid+'/status','utf8');assert(/Seccomp:\s+2/.test(text)&&/NoNewPrivs:\s+1/.test(text));count++;}}catch(e){if(e.code!=='ENOENT')throw e;}}
  assert(count>0);report.acceptance['ordinary-'+phase]={status:'PASS',nativeWindow:window,debugArguments:false,sandboxedRenderers:count};
  if(phase==='after')report.installedIcons=JSON.parse(run('/usr/bin/python3',[join(root,'ci/qa-linux-icons.py'),String(child.pid),window,join(out,'icons')],30000));
  return;
 }
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1000});return true;}catch{return false;}},40000);
 page=await until(()=>browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('window=manage')),15000);await page.waitForFunction(()=>!!window.hearApi);assert(fs.existsSync(join(profile,'logs')));
}
async function verifyInstalled(manifest,version,source){
 assert.equal(run('dpkg-query',['-W','-f=${Version}','aihear']),version);assert.equal(manifest.bundle.version,version);assert.equal(manifest.source.commit,source);
 for(const f of manifest.bundleFiles){const file=resolve('/opt/AIHear',f.path);assert(file.startsWith('/opt/AIHear/'));assert.equal(await hash(file),f.sha256,f.path);}
 return{version,source,bundleFilesVerified:manifest.bundleFiles.length,appAsarSha256:await hash('/opt/AIHear/resources/app.asar')};
}
const tiny=()=>page.evaluate(async()=>(await window.hearApi.listModels()).find(m=>m.id==='tiny'));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?walk(join(dir,d.name)):d.isFile()?[join(dir,d.name)]:[]);
function windows(){return [...new Set(run('xwininfo',['-root','-tree']).match(/0x[0-9a-f]+/g)||[])];}
async function nativeExport(id,type){
 assert(process.env.XAUTHORITY?.includes('/xvfb-run.')&&Number(process.env.DISPLAY?.slice(1).split('.')[0])>=90);
 const destination=join(out,'exports','upgraded.'+type);fs.mkdirSync(join(out,'exports'),{recursive:true});assert(!fs.existsSync(destination));const before=new Set(windows());
 let outcome,failure;const request=page.evaluate(({id,type})=>window.hearApi.exportRecording(id,type,'raw'),{id,type}).then(r=>{outcome=r;},e=>{failure=e;});
 const dialog=await until(()=>{
  if(failure)throw failure;
  return windows().find(w=>{if(before.has(w))return false;try{const props=run('xprop',['-id',w,'_NET_WM_WINDOW_TYPE','_NET_WM_PID','WM_CLASS','WM_NAME']);return /_NET_WM_WINDOW_TYPE_DIALOG/.test(props)&&run('xwininfo',['-id',w]).includes('Map State: IsViewable')&&/aihear|save|portal|gtk/i.test(props);}catch{return false;}});
 },20000);
 const properties=run('xprop',['-id',dialog,'_NET_WM_WINDOW_TYPE','_NET_WM_PID','WM_CLASS','WM_NAME']);
 run('scrot',['--overwrite',join(out,'save-dialog-'+type+'.png')]);
 const dialogPid=Number(run('xprop',['-id',dialog,'_NET_WM_PID']).split('=').pop().trim());assert(Number.isSafeInteger(dialogPid)&&dialogPid>1);
 const nativeInteraction=JSON.parse(run('/usr/bin/python3',[join(root,'ci/qa-native-save-x11.py'),String(dialogPid),destination],25000));
 await until(()=>{if(failure)throw failure;return outcome;},30000);await request;assert(outcome.ok);assert.equal(resolve(outcome.path),resolve(destination));const text=fs.readFileSync(destination,'utf8');assert.match(text,/thousands of miles/i);
 if(type==='vtt')assert.match(text,/^WEBVTT/);if(type==='srt')assert.match(text,/\d{2}:\d{2}:\d{2},\d{3} -->/);
 return{status:'PASS',dialog,dialogProperties:properties,nativeInteraction,output:basename(destination),bytes:Buffer.byteLength(text),sha256:await hash(destination)};
}
try{
 // This is a test-machine prerequisite, before any app operation. Introspection
 // bindings alone do not install the org.a11y.Bus activation service.
 const accessibility=run('dbus-send',['--session','--print-reply','--dest=org.a11y.Bus','/org/a11y/bus','org.a11y.Bus.GetAddress']);
 assert.match(accessibility,/unix:/);report.testInfrastructure={accessibilityBus:'PASS-private-session-activation'};
 report.stage=phase;save();
 if(phase==='before'){
  const old=JSON.parse(fs.readFileSync(join(root,'baseline/AIHear-2.1.2-linux-x64.deb.manifest.json')));report.baseline=await verifyInstalled(old,'2.1.2','2d1ec19b325ace30ac443edbe764e5f49ca8eef3');
  await start(false);await stop();await start();await page.evaluate(()=>window.hearApi.setOnboarding({onboardedVersion:1}));
  assert.equal((await tiny()).downloaded,false);await page.evaluate(()=>window.hearApi.send({t:'downloadModel',id:'tiny'}));await until(async()=>{const m=await tiny();return m?.downloaded&&!m.verifying;},600000);await page.evaluate(()=>window.hearApi.send({t:'setActiveModel',id:'tiny',scope:'file'}));await until(async()=>(await tiny()).activeFile);
  const sample='/opt/AIHear/resources/resources/samples/en.wav';assert.equal(await hash(sample),'1577c1b3a7b62d24513c94bacca2e431555b5a1e0f4d43af235bf3296db87c67');
  await page.evaluate(sample=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Old file inference deadline')),120000);const off=window.hearApi.onEvent(e=>{if(e.t==='fileTranscribe'&&['done','error'].includes(e.job.phase)){off();clearTimeout(timer);e.job.phase==='done'?resolve():reject(Error(e.job.message));}});window.hearApi.send({t:'transcribeFile',path:sample});}),sample);
  const detail=await until(()=>page.evaluate(async()=>{const all=await window.hearApi.listRecordings();return all.length?await window.hearApi.getRecording(all[0].id):null;}));assert(detail.hasAudio);assert.match(detail.segments.map(s=>s.text).join(' '),/thousands of miles/i);
  // File completion precedes asynchronous WAV->Opus compaction. Bind the committed
  // audio bytes only after that transaction, so upgrade retention remains exact.
  const audio=join(profile,'recordings',detail.id,'audio.opus');await until(()=>fs.existsSync(audio)&&fs.statSync(audio).size>80&&!fs.existsSync(join(profile,'recordings',detail.id,'audio.wav')),60000);
  report.retained={recordingId:detail.id,segments:detail.segments,audioSha256:await hash(audio),audioFile:basename(audio),audioConfig:await page.evaluate(()=>window.hearApi.getAudioSettings()),modelId:'tiny'};
  const model=walk(join(profile,'models/.versions/tiny')).find(p=>basename(p)==='ggml-tiny.bin');assert(model);assert.equal(await hash(model),'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21');report.retained.modelSha256=await hash(model);
  report.acceptance.baselineData='PASS-real-old-app-download-and-file-recording';report.status='PASS_BASELINE_READY_FOR_APT_UPGRADE';
 }else{
  const manifest=JSON.parse(fs.readFileSync(join(root,'candidate',`AIHear-${process.env.CANDIDATE_VERSION}-linux-x64.deb.manifest.json`)));report.upgraded=await verifyInstalled(manifest,process.env.CANDIDATE_VERSION,process.env.SOURCE_SHA);
  await start(false);await stop();await start();const old=report.retained;assert.deepEqual(await page.evaluate(()=>window.hearApi.getAudioSettings()),old.audioConfig);
  const m=await until(async()=>{const x=await tiny();return x?.downloaded&&!x.verifying&&x;});assert(m.activeFile);
  const detail=await page.evaluate(id=>window.hearApi.getRecording(id),old.recordingId);assert(detail.hasAudio);assert.deepEqual(detail.segments,old.segments);assert.equal(await hash(join(profile,'recordings',old.recordingId,old.audioFile)),old.audioSha256);
  const model=walk(join(profile,'models/.versions/tiny')).find(p=>basename(p)==='ggml-tiny.bin');assert.equal(await hash(model),old.modelSha256);const test=await page.evaluate(()=>window.hearApi.runModelSelfTest('tiny','en'));assert(test.ok);assert.match(test.text,/thousands of miles/i);
  report.acceptance.packageUpgrade=`PASS-actual-apt2.1.2-to${process.env.CANDIDATE_VERSION}-same-opt-path`;report.acceptance.profileRetention='PASS-settings-segments-audio-bytes';report.acceptance.modelReuse='PASS-existing-model-digest-selection-and-selftest';save();
  await page.getByText('en.wav',{exact:true}).first().click();await page.screenshot({path:join(out,'upgraded-recording.png')});
  report.nativeExports={};for(const type of ['txt','vtt','srt']){report.stage='native-export-'+type;save();report.nativeExports[type]=await nativeExport(old.recordingId,type);save();}
  report.acceptance.nativeExports='PASS-native-GTK-save-dialog-and-correct-txt-vtt-srt';report.status='PASS_DEFINED_UPGRADE_AND_NATIVE_EXPORTS';
 }
}catch(e){report.status='FAIL';report.errorName=e.name;
 try{if(report.retained){const dir=join(profile,'recordings',report.retained.recordingId);report.retainedAudioAtFailure=[];for(const name of fs.readdirSync(dir).filter(n=>/^audio\.(wav|opus)$/.test(n)))report.retainedAudioAtFailure.push({name,bytes:fs.statSync(join(dir,name)).size,sha256:await hash(join(dir,name))});}
 if(phase==='after'){report.nativeWindowTreeAtFailure=run('xwininfo',['-root','-tree']);run('scrot',['--overwrite',join(out,'failure-screen.png')]);}}catch{}
 console.error(e.stack);process.exitCode=1;}
finally{try{await stop();report.cleanup=true;}catch(e){report.cleanup=false;console.error(e.stack);process.exitCode=1;}save();}
