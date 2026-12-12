import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../cloudflare/study/worker.mjs';
test('study access, cycle persistence, first attempt, report gate, and reset',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../cloudflare/study/schema.sql',import.meta.url),'utf8'));sql.exec(readFileSync(new URL('../cloudflare/study/migration-move-attempts.sql',import.meta.url),'utf8'));
 const prepare=(query,...args)=>({bind:(...values)=>prepare(query,...values),async all(){return{results:sql.prepare(query).all(...args)}},async first(){return sql.prepare(query).get(...args)||null},async run(){return sql.prepare(query).run(...args)}});
 const DB={prepare,async batch(statements){sql.exec('BEGIN');try{for(const q of statements)await q.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 const catalog={studies:[{id:'public',title:'Public',total:2,visibility:'public',format:'indexed-v1',ratingLevel:'1200–1600',parts:[{title:'Rook mates',start:1,end:1},{title:'Knight mates',start:2,end:2}]},{id:'private',title:'Private',total:1,visibility:'restricted',assigned:['alice']},{id:'draft',title:'Draft',total:1,visibility:'draft',assigned:['alice']}]};
 const packed=JSON.stringify({fen:'start',moves:[{uci:'e2e4',moves:[]}]});const env={DB,STUDY_SESSION_SECRET:'x'.repeat(64),STUDIES:{async get(key,options){if(key==='catalog.json')return{json:async()=>catalog};if(key==='public/index.json')return{json:async()=>[[0,packed.length],[packed.length+1,packed.length]]};if(key==='public/puzzles.ndjson'){assert.ok([0,packed.length+1].includes(options.range.offset));assert.equal(options.range.length,packed.length);return{json:async()=>JSON.parse(packed)}};if(key==='private/puzzles/1.json')return{json:async()=>({fen:'k7/8/8/8/8/8/8/K6K w - - 0 1',chapterName:'Diagram',moves:[],unavailable:'invalid-position'})};if(key.includes('/puzzles/'))return{json:async()=>({fen:'start',moves:[{uci:'e2e4',moves:[]}]})};return null}}};
 const prior=globalThis.fetch;globalThis.fetch=async(url,options)=>new Response(JSON.stringify({id:options.headers.Authorization.includes('alice')?'alice':'bob'}));
 try{
  async function call(path,method='GET',token,data){return worker.fetch(new Request('https://chessanytime.in/study-api/'+path,{method,headers:token?{Authorization:'Bearer '+token}:{},body:data===undefined?undefined:JSON.stringify(data)}),env);}
  const login=async name=>(await (await call('session','POST',null,{token:name})).json()).session;
  const alice=await login('alice'),bob=await login('bob');
  assert.equal((await call('', 'GET')).status,401);
  assert.deepEqual((await (await call('', 'GET',alice)).json()).studies.map(s=>s.id),['public','private']);
  assert.deepEqual((await (await call('', 'GET',bob)).json()).studies.map(s=>s.id),['public']);
  assert.equal((await call('private/cycles','GET',bob)).status,404);
  const metadata=await (await call('public/cycles','GET',bob)).json();assert.deepEqual(metadata.study.parts,catalog.studies[0].parts);assert.equal(metadata.study.ratingLevel,'1200–1600');
  const valid=catalog.studies[0].parts;catalog.studies[0].parts=[{title:'One topic',start:1,end:2}];
  assert.deepEqual((await (await call('public/cycles','GET',alice)).json()).study.parts,catalog.studies[0].parts);
  catalog.studies[0].parts=[{title:'Gap',start:2,end:2}];
  assert.deepEqual((await (await call('public/cycles','GET',alice)).json()).study.parts,[]);catalog.studies[0].parts=valid;
  const ungraded=await (await call('private/cycles','POST',alice,{})).json(),ur='private/cycles/'+ungraded.cycle.id;
  const diagram=await (await call(ur+'/puzzle/1','GET',alice)).json();assert.equal(diagram.puzzle.chapterName,'Diagram');assert.equal(diagram.puzzle.moves.length,0);
  const reviewed=await (await call(ur+'/result/1','POST',alice,{status:'unavailable',seconds:0})).json();assert.equal(reviewed.results[0].status,'unavailable');assert.ok(reviewed.cycle.completed_at);
  const ungradedReport=await (await call(ur+'/report','GET',alice)).json();assert.equal(ungradedReport.comparisons[0].unavailable,1);
  const init=await (await call('public/cycles','POST',alice,{})).json(),id=init.cycle.id,route='public/cycles/'+id;
  assert.equal((await call(route,'GET',bob)).status,404);
  assert.equal((await call(route+'/report','GET',alice)).status,403);
  assert.equal((await call(route+'/result/2','POST',alice,{status:'unavailable',seconds:0})).status,400);
  assert.equal((await call(route+'/position/2','POST',alice,{})).status,200);
  assert.equal((await (await call(route+'/puzzle/2','GET',alice)).json()).puzzle.moves[0].uci,'e2e4');
  assert.equal((await (await call(route,'GET',alice)).json()).cycle.current_puzzle,2);
  const prefetched=await (await call(route+'/puzzle/2','GET',alice)).json();
  assert.equal(prefetched.checkpoint,null);
  await call(route+'/checkpoint/2','POST',alice,{wrong:false,assisted:true,seconds:12});
  const position=await (await call(route+'/position/2','POST',alice,{})).json();
  assert.equal(position.checkpoint.assisted,1);assert.equal(position.checkpoint.seconds,12);
  catalog.studies[0].visibility='restricted';
  assert.equal((await call(route+'/position/2','POST',alice,{})).status,404);
  catalog.studies[0].visibility='public';
  await call(route+'/checkpoint/1','POST',alice,{wrong:true,assisted:false,seconds:5});
  const one=await (await call(route+'/result/1','POST',alice,{status:'correct',seconds:6})).json();assert.equal(one.results[0].status,'incorrect');
  const retry=await (await call(route+'/result/1','POST',alice,{status:'correct',seconds:1})).json();assert.equal(retry.results[0].seconds,6);
  const two=await (await call(route+'/result/2','POST',alice,{status:'assisted',seconds:15})).json();assert.ok(two.cycle.completed_at);
  const report=await (await call(route+'/report','GET',alice)).json();assert.equal(report.results.length,2);assert.equal(report.comparisons[0].seconds,21);
  const book=(await (await call('','GET',alice)).json()).studies.find(s=>s.id==='public');
  assert.equal(book.ratingLevel,'1200–1600');assert.equal(book.cycles[0].attempted,2);assert.equal(book.cycles[0].correct,0);
  const otherBook=(await (await call('','GET',bob)).json()).studies.find(s=>s.id==='public');assert.equal(otherBook.cycles.length,0);
  const next=await (await call('public/cycles','POST',alice,{})).json();assert.equal(next.cycle.number,2);assert.equal(next.results.length,0);
  assert.equal((await call('public/cycles','DELETE',alice,{confirm:'RESET'})).status,200);
  assert.equal((await (await call('public/cycles','GET',alice)).json()).cycles.length,0);
 }finally{globalThis.fetch=prior;sql.close();}
});

test('production browser origins and authenticated CORS preflight',async()=>{
 const env={DB:{},STUDIES:{},STUDY_SESSION_SECRET:'x'.repeat(64)};
 const base='https://chessanytime-study.sos-shubham.workers.dev/study-api/';
 const call=(path,headers={},method='GET')=>worker.fetch(new Request(base+path,{headers,method}),env);
 for(const origin of ['https://www.chessanytime.in','https://chessanytime.in']){
  const health=await call('health',{Origin:origin});
  assert.equal(health.status,200);assert.equal(health.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await health.json()).version,2);
  const preflight=await call('session',{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type, authorization'},'OPTIONS');
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(preflight.headers.get('Access-Control-Allow-Credentials'),null);
  const unauthorized=await call('',{Origin:origin});assert.equal(unauthorized.status,401);assert.equal(unauthorized.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await call('session',{Origin:origin,'Access-Control-Request-Method':'PATCH'},'OPTIONS')).status,403);
 }
 for(const origin of ['https://chessanytime.in.attacker.example','http://chessanytime.in','null']){
  const rejected=await call('health',{Origin:origin});assert.equal(rejected.status,403);assert.equal(rejected.headers.get('Access-Control-Allow-Origin'),null);
 }
 assert.equal((await call('health')).status,200);
});

test('Lichess authentication uses manual redirects and fails closed',async()=>{
 const env={DB:{},STUDIES:{},STUDY_SESSION_SECRET:'x'.repeat(64)};
 const original=globalThis.fetch;
 const call=()=>worker.fetch(new Request('https://chessanytime-study.sos-shubham.workers.dev/study-api/session',{method:'POST',headers:{Origin:'https://chessanytime.in'},body:JSON.stringify({token:'test-token'})}),env);
 try{
  let count=0;
  globalThis.fetch=async(url,options)=>{
   count++;assert.equal(url,'https://lichess.org/api/account');assert.equal(options.redirect,'manual');
   assert.equal(options.headers.Authorization,'Bearer test-token');
   return new Response(null,{status:302,headers:{Location:'https://example.com'}});
  };
  const redirect=await call();assert.equal(redirect.status,503);assert.match((await redirect.json()).error,/unexpected Lichess redirect/);assert.equal(count,1);
  globalThis.fetch=async()=>new Response('Invalid token',{status:401});
  assert.equal((await call()).status,401);
  globalThis.fetch=async()=>new Response('Slow down',{status:429});
  assert.equal((await call()).status,429);
  globalThis.fetch=async()=>new Response('not JSON');
  assert.match((await (await call()).json()).error,/invalid response/);
  globalThis.fetch=async()=>new Response(JSON.stringify({id:'shubham-singh',username:'Shubham-Singh'}));
  const ok=await call();assert.equal(ok.status,200);assert.ok((await ok.json()).session);
 }finally{globalThis.fetch=original;}
});

test('empty or inaccessible bookshelf skips D1 reads',async()=>{
 const env={DB:{prepare(){throw Error('should not query D1')}},STUDIES:{get:async()=>null},STUDY_SESSION_SECRET:'x'.repeat(64)};
 const prior=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({id:'alice'}));
 try{
  const base='https://chessanytime-study.sos-shubham.workers.dev/study-api/';
  const login=await worker.fetch(new Request(base+'session',{method:'POST',body:JSON.stringify({token:'test'})}),env);
  const {session}=await login.json();
  const response=await worker.fetch(new Request(base,{headers:{Authorization:'Bearer '+session}}),env);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{studies:[],features:{positionCheckpoint:true}});
 }finally{globalThis.fetch=prior;}
});

test('migration preserves old rows and supports ungraded results',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../cloudflare/study/schema.sql',import.meta.url),'utf8').replace(", 'unavailable'","").replace(",'unavailable'",""));
 db.exec("INSERT INTO study_cycles(id,username,study_id,number,total) VALUES('c','alice','book',1,2); INSERT INTO study_results VALUES('c',1,'correct',4)");
 db.exec(readFileSync(new URL('../cloudflare/study/migrate-unavailable.sql',import.meta.url),'utf8'));
 assert.equal(db.prepare("SELECT seconds FROM study_results WHERE puzzle=1").get().seconds,4);
 db.exec("INSERT INTO study_results VALUES('c',2,'unavailable',0)");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM study_results").get().n,2);
 db.close();
});
