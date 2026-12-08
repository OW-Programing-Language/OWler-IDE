import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const mirrorSettings=fileURLToPath(new URL('./maven-central-mirror.xml',import.meta.url));
export function mavenArguments(useMirror,windows=process.platform==='win32'){
 // Windows invokes mvn.cmd through a shell; quote a settings path containing spaces.
 const settings=windows?'"'+mirrorSettings+'"':mirrorSettings;
 return ['-B','-ntp',...(useMirror?['-s',settings]:[]),'-DskipTests','clean','package'];
}

// Retry only an explicit HTTP rate limit, not compiler or test failures.
export function isMavenRateLimit(output){
 return /(?:HTTP(?:\s+Status)?\s*[:=]?\s*429\b|\bstatus(?:\s+code)?\s*[:=]?\s*429\b|\b429\s+Too Many Requests\b)/i.test(output);
}

export async function buildMaven(cwd,{
 allowMirror=process.env.GITHUB_ACTIONS==='true',
 run=(useMirror)=>spawnSync(process.platform==='win32'?'mvn.cmd':'mvn',
  mavenArguments(useMirror),
  {cwd,encoding:'utf8',shell:process.platform==='win32',maxBuffer:32*1024*1024}),
 sleep=delay,
 log=console.log,
 write=(result)=>{if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write(result.stderr);}
}={}){
 const backoff=[20000,40000,80000];
 let useMirror=false;
 for(let attempt=0;attempt<=backoff.length;attempt++){
  const result=run(useMirror);
  write(result);
  if(result.error)throw result.error;
  if(result.status===0)return;
  const output=(result.stdout??'')+'\n'+(result.stderr??'');
  if(attempt===backoff.length||!isMavenRateLimit(output)){
   throw new Error('Maven package failed (exit '+result.status+', attempt '+(attempt+1)+')');
  }
  const source=useMirror?'Google Central mirror':'Maven Central';
  if(allowMirror&&!useMirror){
   useMirror=true;
   log('[Owler toolchain] Maven Central HTTP 429; switching to Google Cloud Central mirror.');
  }
  log('[Owler toolchain] '+source+' HTTP 429; retry '+(attempt+1)+'/'+backoff.length+' in '+backoff[attempt]/1000+'s.');
  await sleep(backoff[attempt]);
 }
}
