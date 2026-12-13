import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import worker from '../cloudflare/study/worker.mjs';
const require=createRequire(import.meta.url), {prepare}=require('../js/study-pgn-pack.js'),{splitByCount,chooseParts}=require('../js/study-partition.js');
const pgn='[Event "One"]\n[ChapterName "Échec"]\n[Topic "Opening"]\n1. e4 (1. d4) *\n\n[Event "Two"]\n[Topic "Finish"]\n1. d4 d5 *';
const pack=prepare(pgn);
const encoder=new TextEncoder(),decoder=new TextDecoder();
test('shared parser packs UTF-8 offsets, named topics, variation and original order',()=>{
 assert.equal(pack.total,2);assert.equal(pack.parts.length,2);
 const bytes=encoder.encode(pack.ndjson),[offset,length]=pack.index[0],first=JSON.parse(decoder.decode(bytes.slice(offset,offset+length)));
 assert.equal(first.chapterName,'Échec');assert.deepEqual(first.moves.map(m=>m.uci),['e2e4','d2d4']);
 const [next,size]=pack.index[1];assert.equal(next,length+1);assert.equal(JSON.parse(decoder.decode(bytes.slice(next,next+size))).moves[0].uci,'d2d4');
});
test('number grouping creates consecutive ranges, a short remainder, and protects the catalogue',()=>{
 assert.deepEqual(splitByCount(250,100),[{title:'Part 1',start:1,end:100},{title:'Part 2',start:101,end:200},{title:'Part 3',start:201,end:250}]);
 assert.deepEqual(splitByCount(100,100),[]);
 assert.equal(splitByCount(20000,100).length,200);
 assert.throws(()=>splitByCount(20000,99),/maximum 200/);
 for(const size of [0,-5,2.5,NaN,20001])assert.throws(()=>splitByCount(250,size));
 assert.deepEqual(chooseParts('original',2,pack.parts,100),pack.parts);
 assert.deepEqual(chooseParts('single',2,pack.parts,100),[]);
});
test('upload, duplicate protection, access control, confirmation, archive and restore',async()=>{
 const objects=new Map();let version=0;
 const bucket={
  async put(key,value,options){const existing=objects.get(key),cond=options?.onlyIf;
   if(cond?.etagMatches!==undefined&&existing?.etag!==cond.etagMatches)return null;
   if(cond?.etagDoesNotMatch==='*'&&existing)return null;
   const data=typeof value==='string'?encoder.encode(value):new Uint8Array(await new Response(value).arrayBuffer());
   const o={data,etag:String(++version)};objects.set(key,o);return o;},
  async get(key,options){const o=objects.get(key);if(!o)return null;const data=options?.range?o.data.slice(options.range.offset,options.range.offset+options.range.length):o.data;return {...o,body:data,json:async()=>JSON.parse(decoder.decode(data))};},
  async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])objects.delete(key);}
 };
 await bucket.put('catalog.json',JSON.stringify({studies:[]}));
 const DB={prepare(){return {bind(){return this},async all(){return{results:[]}}}}},env={DB,STUDIES:bucket,STUDY_SESSION_SECRET:'x'.repeat(64)};
 const orig=globalThis.fetch;globalThis.fetch=async(url,o)=>new Response(JSON.stringify({id:o.headers.Authorization.endsWith('admin')?'shubham-singh':'alice'}));
 try{
  async function call(path,method='GET',token,data){const multipart=data instanceof FormData;return worker.fetch(new Request('https://chessanytime.in/study-api/'+path,{method,headers:token?{Authorization:'Bearer '+token,...(data&&!multipart?{'Content-Type':'application/json'}:{})}:{},body:data===undefined?undefined:multipart?data:JSON.stringify(data)}),env)}
  const login=async name=>(await (await call('session','POST',null,{token:name})).json()).session;
  const admin=await login('admin'),alice=await login('alice');
  function form(id='new-book',changes={}){
   const f=new FormData();for(const [k,v] of Object.entries({id,title:'New book',description:'Practice',ratingLevel:'1500',visibility:'public',assigned:'[]',parts:JSON.stringify(pack.parts),...changes}))f.append(k,v);
   f.append('pgn',new Blob([pgn]),'book.pgn');f.append('cover',new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0,0])]),'cover.png');
   f.append('packed',new Blob([pack.ndjson]),'puzzles.ndjson');f.append('index',new Blob([JSON.stringify(pack.index)]),'index.json');return f;
  }
  assert.equal((await call('admin/upload','POST',alice,form())).status,403);
  assert.equal((await call('admin/upload','POST',admin,form('restricted',{visibility:'restricted'}))).status,400);
  const resp=await call('admin/upload','POST',admin,form());assert.equal(resp.status,201,await resp.clone().text());
  const {study}=await resp.json();assert.equal(study.total,2);assert.equal(study.parts.length,2);
  assert.equal((await call('admin/upload','POST',admin,form())).status,409);
  // Existing grouping is metadata-only; keep immutable object bytes and proof of original ranges.
  const before=objects.get(study.storagePrefix+'/puzzles.ndjson').data;
  assert.equal((await call('admin/studies','POST',alice,{changes:[{id:'new-book',partGrouping:{mode:'count',size:1}}]})).status,403);
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',partGrouping:{mode:'count',size:0}}]})).status,400);
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',partGrouping:{mode:'count',size:1}}]})).status,200);
  assert.deepEqual((await (await call('','GET',alice)).json()).studies[0].parts,splitByCount(2,1));
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',partGrouping:{mode:'single'}}]})).status,200);
  assert.deepEqual((await (await call('','GET',alice)).json()).studies[0].parts,[]);
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',partGrouping:{mode:'original'}}]})).status,200);
  assert.deepEqual((await (await call('','GET',alice)).json()).studies[0].parts,pack.parts);
  assert.deepEqual(objects.get(study.storagePrefix+'/puzzles.ndjson').data,before);
  const meta={parts:JSON.stringify(splitByCount(2,1)),originalParts:JSON.stringify(pack.parts),partGrouping:JSON.stringify({mode:'count',size:1})};
  assert.equal((await call('admin/upload','POST',admin,form('bad-grouping',{...meta,parts:'[]'}))).status,400);
  const divided=await call('admin/upload','POST',admin,form('numbered-book',{...meta,visibility:'draft'}));assert.equal(divided.status,201,await divided.clone().text());
  const created=(await divided.json()).study;assert.deepEqual(created.originalParts,pack.parts);assert.deepEqual(created.parts,splitByCount(2,1));

  assert.equal((await call('new-book/cover','GET',alice)).status,200);
  assert.equal((await (await call('','GET',alice)).json()).studies[0].id,'new-book');
  assert.equal((await call('admin/archive','POST',alice,{id:'new-book',confirm:'new-book'})).status,403);
  assert.equal((await call('admin/archive','POST',admin,{id:'new-book',confirm:'wrong'})).status,400);
  assert.equal((await call('admin/archive','POST',admin,{id:'new-book',confirm:'new-book'})).status,200);
  assert.equal((await call('new-book/cover','GET',alice)).status,404);
  assert.deepEqual((await (await call('','GET',alice)).json()).studies,[]);
  assert.equal((await call('admin/upload','POST',admin,form())).status,409);
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',visibility:'public'}]})).status,409);
  assert.equal((await call('admin/restore','POST',admin,{id:'new-book',confirm:'new-book'})).status,200);
  const listed=await (await call('admin','GET',admin)).json();assert.equal(listed.studies[0].visibility,'draft');assert.equal(listed.studies[0].archived,undefined);assert.equal(listed.features.upload,true);assert.equal(listed.features.partGrouping,true);
  assert.equal((await call('admin/studies','POST',admin,{changes:[{id:'new-book',visibility:'public',description:'Updated'}]})).status,200);
  assert.equal((await call('new-book/cover','GET',alice)).status,200);
  assert.equal((await (await call('','GET',alice)).json()).studies[0].description,'Updated');
  for(const key of ['puzzles.pgn','puzzles.ndjson','index.json','cover.png'])assert.ok(objects.has(study.storagePrefix+'/'+key));
 }finally{globalThis.fetch=orig;}
});
