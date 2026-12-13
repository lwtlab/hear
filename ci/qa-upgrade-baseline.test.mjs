import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseUpgradeBaseline} from './qa-upgrade-baseline.mjs';
const baseline={run:'123',attempt:'1',source:'a'.repeat(40),workflow:'b'.repeat(40),version:'2.1.0',installerSha256:'c'.repeat(64)};
test('optional upgrade pins the complete original installer identity',()=>{
 assert.equal(parseUpgradeBaseline('', '2.1.1'),null);
 assert.deepEqual(parseUpgradeBaseline(JSON.stringify(baseline),'2.1.1'),baseline);
 assert.doesNotThrow(()=>parseUpgradeBaseline(JSON.stringify({...baseline,version:'1.9.9'}),'2.0.0'));
});
test('malformed, ambiguous, same-version and downgrade baselines fail before executing an installer',()=>{
 for(const value of [null,[],{}, {...baseline,extra:1}, {...baseline,run:'123\nunsafe=1'}, {...baseline,attempt:'0'}, {...baseline,source:'main'}, {...baseline,workflow:'x'.repeat(40)}, {...baseline,installerSha256:'bad'}, {...baseline,version:'../../installer'}, {...baseline,version:'2.1.1'}, {...baseline,version:'2.2.0'}, {...baseline,version:'2.1.0-preview'}])assert.throws(()=>parseUpgradeBaseline(JSON.stringify(value),'2.1.1'));
 assert.throws(()=>parseUpgradeBaseline(JSON.stringify(baseline),'2.1.1\n'));
});
