import assert from 'node:assert/strict';
export function verifyDaemonWindow(observation){
 assert(observation.ownedProcessStillAlive===true,'Owned daemon must remain alive');
 assert(observation.consoleWindow===0,'Daemon has a native console window');
 assert(observation.consoleAttached===true || (observation.consoleAttached===false&&observation.attachError===6),'Console probe failed or access denied');
 assert(observation.noVisibleConsoleWindow===true,'Native console-window observation incomplete');
 return true;
}
