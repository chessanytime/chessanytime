import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../js/study-arena.js',import.meta.url),'utf8').split('const route=')[0];
test('Study sessions reuse on refresh, coalesce parallel login, refresh on 401 and isolate account changes',async()=>{
 const memory=new Map(),calls=[];
 const sessionStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 let seq=0,rejectSession=null;
 const fetch=async(url,options)=>{
  const path=url.pathname;calls.push(path);
  assert.equal(url.origin,'https://chessanytime-study.sos-shubham.workers.dev');
  if(path.endsWith('/session')){assert.equal(options.redirect,'error');return Response.json({session:'signed-'+ ++seq})}
  if(options.headers.Authorization==='Bearer '+rejectSession)return Response.json({error:'expired'},{status:401});
  return Response.json({studies:[]});
 };
 function tab(token='token-a'){
  const ctx=vm.createContext({URL,TextEncoder,AbortSignal,crypto:webcrypto,sessionStorage,fetch,lichessToken:token,me:{id:'alice'},Date,console});
  vm.runInContext(source,ctx);return {ctx,api:()=>vm.runInContext('api()',ctx)};
 }
 const first=tab();
 await Promise.all([first.api(),first.api()]);
 assert.equal(calls.filter(x=>x.endsWith('/session')).length,1);
 assert.ok(!calls.some(x=>x.endsWith('/health')));
 const refresh=tab();await refresh.api();
 assert.equal(seq,1);
 rejectSession='signed-1';await refresh.api();assert.equal(seq,2);
 const another=tab('token-b');await another.api();assert.equal(seq,3);
 vm.runInContext('forgetSession()',another.ctx);assert.equal(memory.size,0);
});
