import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {stopOwnedChild} from './qa-process.mjs';
test('cleanup completes for a real signalled child and is idempotent',async()=>{
 const child=spawn(process.execPath,['-e','process.stdout.write("ready");setInterval(()=>{},1000)'],{stdio:['ignore','pipe','pipe']});
 try{await once(child.stdout,'data');await stopOwnedChild(child,2000);assert(child.exitCode!==null||child.signalCode!==null);await stopOwnedChild(child,100);}finally{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}
});
test('cleanup accepts an already exited owned child',async()=>{const child=spawn(process.execPath,['-e','process.exit(0)']);await once(child,'exit');await stopOwnedChild(child,100);assert.equal(child.exitCode,0);});
