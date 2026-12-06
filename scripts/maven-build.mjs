import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

// Retry only an explicit HTTP rate limit, not compiler or test failures.
export function isMavenRateLimit(output){
 return /(?:HTTP(?:\s+Status)?\s*[:=]?\s*429\b|\bstatus(?:\s+code)?\s*[:=]?\s*429\b|\b429\s+Too Many Requests\b)/i.test(output);
}

export async function buildMaven(cwd,{
 run=()=>spawnSync(process.platform==='win32'?'mvn.cmd':'mvn',
  ['-B','-ntp','-DskipTests','clean','package'],
  {cwd,encoding:'utf8',shell:process.platform==='win32',maxBuffer:32*1024*1024}),
 sleep=delay,
 log=console.log,
 write=(result)=>{if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write(result.stderr);}
}={}){
 const backoff=[20000,40000,80000];
 for(let attempt=0;attempt<=backoff.length;attempt++){
  const result=run();
  write(result);
  if(result.error)throw result.error;
  if(result.status===0)return;
  const output=(result.stdout??'')+'\n'+(result.stderr??'');
  if(attempt===backoff.length||!isMavenRateLimit(output)){
   throw new Error('Maven package failed (exit '+result.status+', attempt '+(attempt+1)+')');
  }
  log('[Owler toolchain] Maven Central HTTP 429; retry '+(attempt+1)+'/'+backoff.length+' in '+backoff[attempt]/1000+'s.');
  await sleep(backoff[attempt]);
 }
}
