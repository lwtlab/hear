import {spawn,execFileSync} from 'node:child_process';
import {readFileSync,existsSync,openSync,closeSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {stopOwnedChild} from './qa-process.mjs';
async function until(fn,ms=30000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await delay(250);}throw Error('Owned PulseAudio timeout: '+String(last));}
export async function ownedPulse(out){
 const socket=join(out,'pulse.socket'),sink='aihear_release_qa';
 assert(!existsSync(socket));const fd=openSync(join(out,'pulse.log'),'a',0o600);
 const daemon=spawn('/usr/bin/pulseaudio',['--daemonize=no','--use-pid-file=no','--exit-idle-time=-1','-n','--load=module-native-protocol-unix socket='+socket+' auth-anonymous=1','--load=module-null-sink sink_name='+sink+' rate=48000 channels=2'],{stdio:['ignore',fd,fd]});closeSync(fd);
 const env={...process.env,PULSE_SERVER:'unix:'+socket};
 const pactl=args=>execFileSync('/usr/bin/pactl',args,{env,encoding:'utf8',stdio:['ignore','pipe','ignore']});
 let player,keepPlaying=false;
 try{await until(()=>{assert.equal(daemon.exitCode,null);return pactl(['--format=json','list','sinks']).includes(sink);});}catch(e){await stopOwnedChild(daemon);throw e;}
 return {server:env.PULSE_SERVER,async verify({page,sample,profile,ffmpeg}){
  await page.evaluate(()=>window.hearApi.send({t:'setActiveModel',id:'tiny',scope:'realtime'}));
  await until(()=>page.evaluate(async()=>{const m=(await window.hearApi.listModels()).find(m=>m.id==='tiny');return m?.active&&m.downloaded&&!m.verifying;}));
  const digest=createHash('sha256').update(readFileSync(sample)).digest('hex');assert.equal(digest,'1577c1b3a7b62d24513c94bacca2e431555b5a1e0f4d43af235bf3296db87c67');
  const source=(await page.evaluate(()=>window.hearApi.listAudioSources())).find(s=>s.kind==='output'&&s.outputId===sink);assert(source,'Owned monitor not enumerated');
  const sources=JSON.parse(pactl(['--format=json','list','sources']));const monitor=sources.find(s=>s.name===sink+'.monitor');assert.equal(monitor?.properties?.['device.class'],'monitor');
  await page.evaluate(()=>{window.__pulseQa=[];window.__pulseQaDispose=window.hearApi.onEvent(e=>{if(['status','segment','error'].includes(e.t))window.__pulseQa.push(e);});});
  await page.evaluate(outputId=>window.hearApi.send({t:'start',config:{engine:'whisper',targetLang:'zh',audio:{mic:{enabled:false,gain:0},system:{enabled:true,gain:1,source:{kind:'output',outputId}}}}}),sink);
  const playerExits=[];
  keepPlaying=true;const play=()=>{if(!keepPlaying)return;player=spawn('/usr/bin/paplay',['--device='+sink,sample],{env,stdio:'ignore'});player.once('exit',(code,signal)=>{playerExits.push({code,signal});if(keepPlaying)setTimeout(play,1000);});};play();
  try{await until(()=>page.evaluate(()=>window.__pulseQa.some(e=>e.t==='segment'&&e.isFinal&&/thousands of miles/i.test(e.text))),120000);}catch(error){
   const diagnostic={events:await page.evaluate(()=>window.__pulseQa),models:await page.evaluate(()=>window.hearApi.listModels()),playerExits,sources:JSON.parse(pactl(['--format=json','list','sources'])),sourceOutputs:JSON.parse(pactl(['--format=json','list','source-outputs']))};
   writeFileSync(join(out,'owned-monitor-failure.json'),JSON.stringify(diagnostic,null,2)+'\n');console.error('[QA-owned-monitor-failure]',JSON.stringify(diagnostic));
   await page.screenshot({path:join(out,'owned-monitor-failure.png')});
   // Profile belongs entirely to this approved public sample. Retain its targeted
   // capture/engine logs only in the existing encrypted CI diagnostic envelope.
   for(const name of readdirSync(join(profile,'logs'))){if(!name.endsWith('.log'))continue;console.error('[QA-owned-audio-log]',name);console.error(readFileSync(join(profile,'logs',name),'utf8').slice(-20000));}
   throw error;
  }
  const live=await page.evaluate(()=>window.__pulseQa);await page.screenshot({path:join(out,'owned-monitor-live.png')});
  keepPlaying=false;await stopOwnedChild(player);player=null;
  await page.evaluate(()=>window.hearApi.send({t:'stop'}));
  await until(()=>page.evaluate(()=>window.__pulseQa.some(e=>e.t==='status'&&e.state==='idle')));
  const recording=await until(()=>page.evaluate(async()=>{const r=(await window.hearApi.listRecordings()).find(r=>r.origin==='live');if(!r)return null;const d=await window.hearApi.getRecording(r.id);return d?.hasAudio&&d.segments.some(s=>/thousands of miles/i.test(s.text))?d:null;}));
  const audio=join(profile,'recordings',recording.id,'audio.opus');await until(()=>existsSync(audio));
  const pcm=execFileSync(ffmpeg,['-v','error','-i',audio,'-f','f32le','-ac','1','-ar','16000','pipe:1'],{maxBuffer:30*1024*1024});let peak=0;for(let i=0;i<pcm.length;i+=4)peak=Math.max(peak,Math.abs(pcm.readFloatLE(i)));assert(peak>.001);assert(pcm.length>64000);
  return {status:'PASS-real-packaged-PulseAudio-monitor-live-ASR-and-saved-audio',source:{kind:'output',outputId:sink},sampleSha256:digest,microphoneEnabled:false,recordingId:recording.id,pcmSeconds:pcm.length/64000,peak,audioSha256:createHash('sha256').update(readFileSync(audio)).digest('hex'),segments:live.filter(e=>e.t==='segment'&&e.isFinal),boundary:'Isolated owned PulseAudio server and virtual output with only approved public sample playback. Exercises actual packaged monitor capture and recording; does not claim physical hardware or a PipeWire-specific host test.'};
 },async stop(){keepPlaying=false;await stopOwnedChild(player);await stopOwnedChild(daemon);}};
}
