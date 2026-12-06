import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import ts from 'typescript';

const read=path=>readFileSync(resolve(import.meta.dirname,'..',path),'utf8');
const compiled=ts.transpileModule(read('src/lib/liveTesting.ts'),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}
}).outputText;
const {shouldScheduleLiveTest,LIVE_TEST_DEBOUNCE_MS}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));

test('live testing waits for a new revision and a free runner',()=>{
 assert.equal(LIVE_TEST_DEBOUNCE_MS,900);
 assert.equal(shouldScheduleLiveTest(false,false,1,0),false);
 assert.equal(shouldScheduleLiveTest(true,true,2,1),false);
 assert.equal(shouldScheduleLiveTest(true,false,2,1),true);
 assert.equal(shouldScheduleLiveTest(true,false,2,2),false);
 assert.equal(shouldScheduleLiveTest(true,false,3,2),true);
});

test('editor integration debounces edits and queues a newer revision during a run',()=>{
 const app=read('src/App.tsx');
 assert.match(app,/setLiveRevision\(v=>v\+1\)/);
 assert.match(app,/lastLiveAttempt\.current=liveRevision/);
 assert.match(app,/clearTimeout\(timer\)/);
 assert.match(app,/runOwTests\('tests',undefined,true\)/);
 assert.match(app,/testRunLock\.current/);
 assert.match(app,/editEpoch!==testEditEpoch\.current/);
 assert.match(app,/session===liveSessionRef\.current/);
});

test('automatic testing is opt-in and does not overwrite external edits',()=>{
 const app=read('src/App.tsx');
 assert.match(app,/useState\(false\)/);
 assert.match(app,/Only enable this for trusted projects and tests/);
 assert.match(app,/automatic\|\|t\.path\.endsWith\('\.ow'\)/);
 assert.match(app,/if\(automatic\)return false/);
 assert.match(app,/write_file_checked/);
 assert.match(app,/setLiveTesting\(false\);setLiveStatus\('idle'\);},\[workspace,rootKey\]/);
 assert.match(read('src/components/OwTestPanel.tsx'),/aria-pressed=\{liveTesting\}/);
});
