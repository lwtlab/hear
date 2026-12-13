import test from 'node:test';import assert from 'node:assert/strict';import{verifyDaemonWindow}from'./console-window-policy.mjs';
const hidden={consoleAttached:true,attachError:0,consoleWindow:0,ownedProcessStillAlive:true,noVisibleConsoleWindow:true};
test('accepts actual CREATE_NO_WINDOW attachable console without a window',()=>assert.equal(verifyDaemonWindow(hidden),true));
test('accepts detached live daemon',()=>assert.equal(verifyDaemonWindow({...hidden,consoleAttached:false,attachError:6}),true));
test('rejects visible-window control, exited process, denied probe and incomplete proof',()=>{for(const delta of[{consoleWindow:6226102},{ownedProcessStillAlive:false},{consoleAttached:false,attachError:5},{noVisibleConsoleWindow:false}])assert.throws(()=>verifyDaemonWindow({...hidden,...delta}));});
