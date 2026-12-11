import {existsSync,readdirSync,statSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const expected={bytes:147951465,sha256:'60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'};
async function until(fn,ms=120000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await delay(50);}throw Error('Model cancel QA deadline: '+String(last));}
function files(dir){if(!existsSync(dir))return [];return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):e.isFile()?[join(dir,e.name)]:[]);}
const selections=models=>models.filter(m=>m.active||m.activeFile).map(m=>({id:m.id,realtime:m.active,file:m.activeFile}));
export async function cancelAndRestartRetry({getPage,profile,stop,start}){
 const list=()=>getPage().evaluate(()=>window.hearApi.listModels());await until(async()=>{const m=(await list()).find(m=>m.id==='tiny');return m?.downloaded&&!m.verifying;});const before=selections(await list());assert(!((await list()).find(m=>m.id==='base')?.downloaded));
 await getPage().evaluate(()=>window.hearApi.send({t:'downloadModel',id:'base'}));
 const staging=await until(async()=>{const m=(await list()).find(m=>m.id==='base');const file=files(join(profile,'models/.versions/base')).find(p=>p.endsWith('.part')&&statSync(p).size>0&&statSync(p).size<expected.bytes);return m?.downloading&&file;});
 const partialBytes=statSync(staging).size;assert(partialBytes>0&&partialBytes<expected.bytes);
 await getPage().evaluate(()=>window.hearApi.send({t:'cancelModelDownload',id:'base'}));
 await until(async()=>{const m=(await list()).find(m=>m.id==='base');return m&&!m.downloading&&!m.cancelling&&!m.cancelFailed;});
 assert(!existsSync(staging),'Explicit cancellation removes transaction staging by design');
 assert.deepEqual(selections(await list()),before);assert.equal((await list()).find(m=>m.id==='tiny').downloaded,true);
 await stop();await start();await until(async()=>{const m=(await list()).find(m=>m.id==='tiny');return m?.downloaded&&!m.verifying;});assert.deepEqual(selections(await list()),before);
 assert.equal((await list()).find(m=>m.id==='base').downloaded,false);
 await getPage().evaluate(()=>window.hearApi.send({t:'downloadModel',id:'base'}));
 await until(async()=>{const m=(await list()).find(m=>m.id==='base');return m?.downloaded&&!m.downloading&&!m.verifying;},1200000);
 const installed=files(join(profile,'models/.versions/base')).find(p=>p.endsWith('/ggml-base.bin')||p.endsWith('\\ggml-base.bin'));assert(installed);
 const bytes=readFileSync(installed);assert.equal(bytes.length,expected.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),expected.sha256);
 assert.deepEqual(selections(await list()),before);
 const result=await getPage().evaluate(()=>window.hearApi.runModelSelfTest('base','en'));assert(result.ok,JSON.stringify(result));assert.match(result.text,/thousands of miles/i);
 return {status:'PASS-production-cancel-cleanup-selection-preservation-and-retry-after-restart',partialBytesBeforeCancel:partialBytes,explicitCancelRemovesStaging:true,previousInstalledModelAndSelectionsPreserved:true,retryAfterRestart:true,sha256:expected.sha256,text:result.text,boundary:'Explicit cancellation intentionally removes its transaction bytes. Subsequent download is a retry, not a claim of HTTP byte-range reuse.'};
}
