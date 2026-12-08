import {execFile} from 'node:child_process';
import {join} from 'node:path';
// Receives a ChildProcess created by this QA run; never signals a discovered PID.
export async function stopOwnedChild(child, timeoutMs = 20000) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  let timer;
  const exited = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('Owned QA child did not exit')), timeoutMs);
    child.once('exit', resolve);
    child.once('error', reject);
  });
  try {
    if (process.platform === 'win32') {
      // TerminateProcess alone leaves native ASR descendants holding DLLs open.
      const tree = new Promise(resolve => execFile(join(process.env.SystemRoot,'System32/taskkill.exe'),
        ['/PID',String(child.pid),'/T','/F'], {timeout:timeoutMs}, resolve));
      const [, error] = await Promise.all([exited, tree]);
      if (error && error.code !== 128) throw error;
    } else {
      child.kill('SIGTERM');
      await exited;
    }
  } finally { clearTimeout(timer); }
}
