import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
export async function nativeExport({page,pid,recordingId,destination,type}) {
  assert(!existsSync(destination));
  const linuxDefault=process.platform==='linux'?join(process.env.HOME,'en.wav.'+type):null;
  if(linuxDefault)assert(!existsSync(linuxDefault),'Refuse an overwrite in the disposable runner home');
  // Keep the real production IPC and native save dialog; only type into our process.
  const result=page.evaluate(({recordingId,type})=>window.hearApi.exportRecording(recordingId,type,'raw'),{recordingId,type});
  let invocationState={state:'pending'};
  result.then(value=>{invocationState={state:'resolved',value};},error=>{invocationState={state:'rejected',name:error.name,message:error.message};});
  const end=Date.now()+25000; let dialog;
  while(Date.now()<end&&!dialog){
    if(process.platform==='linux'){
      let found='';try{found=execFileSync('xdotool',['search','--onlyvisible','--pid',String(pid),'--name','Save'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch(e){if(e.status!==1)throw e;}
      const ids=found.trim().split(/\s+/).filter(Boolean);
      if(ids.length===1) dialog=ids[0];
    } else {
      const script=`Add-Type -AssemblyName UIAutomationClient; $c=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty,${pid}); $all=[System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,$c); foreach($w in $all){if($w.Current.Name -match '^Save'){Write-Output $w.Current.NativeWindowHandle}}`;
      const handles=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{encoding:'utf8'}).trim().split(/\s+/).filter(Boolean);
      if(handles.length===1)dialog=handles[0];
    }
    if(!dialog) await delay(250);
  }
  if(!dialog){
    // Retain bounded observations from our disposable CI process only. Do not
    // alter dialog selection or waive a failed native export.
    let ownedWindows;
    if(process.platform==='win32'){
      const script=`Add-Type -AssemblyName UIAutomationClient; $p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if(-not $p){@{alive=$false}|ConvertTo-Json -Compress;exit}; $c=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty,${pid}); $rows=@(); foreach($w in [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Descendants,$c)){if($w.Current.ControlType -eq [System.Windows.Automation.ControlType]::Window){$rows+=@{title=$w.Current.Name;class=$w.Current.ClassName;handle=$w.Current.NativeWindowHandle;offscreen=$w.Current.IsOffscreen}}}; @{alive=$true;session=$p.SessionId;mainWindowHandle=$p.MainWindowHandle.ToInt64();windows=$rows}|ConvertTo-Json -Compress -Depth 4`;
      try{ownedWindows=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{encoding:'utf8',timeout:15000}));}catch(error){ownedWindows={probeError:error.message};}
    }
    throw Error('Owned native save dialog not found: '+JSON.stringify({type,invocationState,ownedWindows}));
  }
  if(process.platform==='linux'){
    execFileSync('xdotool',['windowactivate','--sync',dialog]);
    await delay(700);
    execFileSync('xdotool',['key','Return']);
    await delay(700);
    if(!existsSync(linuxDefault))execFileSync('xdotool',['key','alt+s']);
  }else{
    const quoted=destination.replaceAll("'","''");
    const script=`Add-Type -AssemblyName UIAutomationClient; Add-Type -AssemblyName System.Windows.Forms; $w=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]${dialog}); if($w.Current.ProcessId -ne ${pid}){throw 'Dialog ownership changed'}; $w.SetFocus(); [System.Windows.Forms.SendKeys]::SendWait('%n'); Start-Sleep -Milliseconds 200; [System.Windows.Forms.SendKeys]::SendWait('^a'); [System.Windows.Forms.Clipboard]::SetText('${quoted}'); [System.Windows.Forms.SendKeys]::SendWait('^v'); [System.Windows.Forms.SendKeys]::SendWait('%s')`;
    execFileSync('powershell.exe',['-NoProfile','-STA','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{encoding:'utf8'});
  }
  const timed=Promise.race([result,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Native save completion timeout')),20000);t.unref();})]);
  const saved=await timed;assert.equal(saved.ok,true,JSON.stringify(saved));assert.equal(saved.path,linuxDefault??destination);assert(existsSync(saved.path));
  const text=readFileSync(saved.path,'utf8');assert.match(text,/thousands of miles/i);
  if(type==='vtt')assert.match(text,/WEBVTT/);if(type==='srt')assert.match(text,/\d{2}:\d{2}:\d{2},\d{3} -->/);
  if(linuxDefault)renameSync(saved.path,destination);
  return {type,nativeDialogOwnedPid:pid,bytes:Buffer.byteLength(text),correctText:true,nativeSaveLocation:linuxDefault?'new-default-filename-in-disposable-runner-home':'requested-owned-output-path',retainedInOwnedResults:true};
}
