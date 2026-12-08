// Receives a ChildProcess created by this QA run; never signals a discovered PID.
export async function stopOwnedChild(child, timeoutMs = 20000) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Owned QA child did not exit')), timeoutMs);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.kill('SIGTERM');
  });
}
