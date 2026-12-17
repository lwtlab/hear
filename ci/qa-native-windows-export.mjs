import assert from'node:assert/strict';import fs from'node:fs';import{join,resolve,sep}from'node:path';import{execFileSync}from'node:child_process';import{createHash}from'node:crypto';
export async function nativeWindowsExports({page,appPid,executable,profile,out,recordingId}){
 assert.equal(process.platform,'win32');assert.equal(process.env.GITHUB_ACTIONS,'true');assert(Number.isSafeInteger(appPid)&&appPid>0);
 const directory=join(out,'exports');fs.mkdirSync(directory,{recursive:true});const results={};
 for(const type of ['txt','vtt','srt']){
  const destination=join(directory,'public-recording.'+type);assert(destination.startsWith(resolve(out)+sep));assert(!fs.existsSync(destination));const screenshot=join(out,'native-save-'+type+'.png');
  let outcome,failure;const request=page.evaluate(({recordingId,type})=>window.hearApi.exportRecording(recordingId,type,'raw'),{recordingId,type}).then(r=>outcome=r,e=>failure=e);
  await new Promise(resolve=>setTimeout(resolve,250));if(failure)throw failure;
  const output=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',join(import.meta.dirname,'qa-native-windows-save.ps1'),'-AppPid',String(appPid),'-Executable',executable,'-OwnedProfileDir',profile,'-Destination',destination,'-Screenshot',screenshot],{windowsHide:true,encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']});
  const native=JSON.parse(output.trim());let timer;try{await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Native export did not finish after Save')),30000);})]);}finally{clearTimeout(timer);}if(failure)throw failure;assert(outcome.ok,JSON.stringify(outcome));assert.equal(resolve(outcome.path),resolve(destination));
  const bytes=fs.readFileSync(destination),text=bytes.toString('utf8');assert.match(text,/thousands of miles/i);if(type==='vtt')assert.match(text,/^WEBVTT/);if(type==='srt')assert.match(text,/\d{2}:\d{2}:\d{2},\d{3} -->/);
  results[type]={status:'PASS',native,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),screenshotSha256:createHash('sha256').update(fs.readFileSync(screenshot)).digest('hex')};
 }
 return{status:'PASS_REAL_NATIVE_DIALOGS_AND_EXPORTED_CONTENT',results,scope:'Fresh runner only; actual packaged app IFileDialog and UIAutomation. Native screenshots must be visually reviewed; no desktop audio or application Quit claim.'};
}
