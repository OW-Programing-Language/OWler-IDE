import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMaven,isMavenRateLimit,mavenArguments} from '../scripts/maven-build.mjs';

const limited={status:1,stdout:'[ERROR] Could not transfer artifact: HTTP Status: 429',stderr:''};
const success={status:0,stdout:'BUILD SUCCESS',stderr:''};
const broken={status:1,stdout:'[ERROR] Compilation failure',stderr:''};

function scenario(results){
 const waits=[],logs=[],outputs=[],mirrors=[];
 let calls=0;
 const options={allowMirror:false,run:useMirror=>{mirrors.push(useMirror);return results[calls++]},sleep:async ms=>waits.push(ms),log:msg=>logs.push(msg),write:result=>outputs.push(result)};
 return {waits,logs,outputs,mirrors,options,calls:()=>calls};
}

test('recognizes Maven HTTP 429 diagnostics',()=>{
 assert.ok(isMavenRateLimit('HTTP Status: 429'));
 assert.ok(isMavenRateLimit('failed due to status 429'));
 assert.ok(isMavenRateLimit('429 Too Many Requests'));
 assert.equal(isMavenRateLimit('Compilation failed at line 429'),false);
 assert.equal(isMavenRateLimit('HTTP Status: 403'),false);
});

test('a successful build needs no retry',async()=>{
 const s=scenario([success]);
 await buildMaven('.',s.options);
 assert.equal(s.calls(),1);
 assert.deepEqual(s.waits,[]);
});

test('temporary Maven rate limiting recovers with increasing backoff',async()=>{
 const s=scenario([limited,limited,success]);
 await buildMaven('.',s.options);
 assert.equal(s.calls(),3);
 assert.deepEqual(s.waits,[20000,40000]);
 assert.equal(s.outputs.length,3);
});

test('persistent rate limiting stops after four attempts and fails the build',async()=>{
 const s=scenario([limited,limited,limited,limited]);
 await assert.rejects(buildMaven('.',s.options),/attempt 4/);
 assert.equal(s.calls(),4);
 assert.deepEqual(s.waits,[20000,40000,80000]);
});

test('real compiler errors fail immediately',async()=>{
 const s=scenario([broken]);
 await assert.rejects(buildMaven('.',s.options),/attempt 1/);
 assert.equal(s.calls(),1);
 assert.deepEqual(s.waits,[]);
});

test('missing Maven executable fails immediately',async()=>{
 const s=scenario([{status:null,error:new Error('spawn mvn ENOENT')}]);
 await assert.rejects(buildMaven('.',s.options),/ENOENT/);
 assert.equal(s.calls(),1);
 assert.deepEqual(s.waits,[]);
});

test('CI switches to the Google Central mirror only after HTTP 429',async()=>{
 const s=scenario([limited,success]);
 await buildMaven('.',{...s.options,allowMirror:true});
 assert.deepEqual(s.mirrors,[false,true]);
 assert.ok(s.logs.some(message=>message.includes('switching to Google Cloud Central mirror')));
 assert.deepEqual(s.waits,[20000]);
});

test('persistent mirror rate limiting still fails after bounded retries',async()=>{
 const s=scenario([limited,limited,limited,limited]);
 await assert.rejects(buildMaven('.',{...s.options,allowMirror:true}),/attempt 4/);
 assert.deepEqual(s.mirrors,[false,true,true,true]);
});

test('CI never switches mirror for a real compilation error',async()=>{
 const s=scenario([broken]);
 await assert.rejects(buildMaven('.',{...s.options,allowMirror:true}),/attempt 1/);
 assert.deepEqual(s.mirrors,[false]);
});

test('local builds retain configured Maven repositories by default',async()=>{
 const s=scenario([limited,success]);
 await buildMaven('.',s.options);
 assert.deepEqual(s.mirrors,[false,false]);
});

test('mirror settings are passed only for fallback and Windows paths are quoted',()=>{
 assert.ok(!mavenArguments(false,false).includes('-s'));
 const args=mavenArguments(true,false);
 assert.match(args[args.indexOf('-s')+1],/maven-central-mirror\.xml$/);
 const win=mavenArguments(true,true);
 assert.match(win[win.indexOf('-s')+1],/^".*maven-central-mirror\.xml"$/);
 assert.deepEqual(args.slice(-3),['-DskipTests','clean','package']);
});
