const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"..","js","puzzle-selection.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"..","js","puzzle-library.js"),"utf8");
function library(rows){
  const file="1234567890abcdef/1500-0000.json",requests=[];
  const context=vm.createContext({AbortController,AbortSignal,URL,Set,Map,Math,console,navigator:{onLine:true},location:{href:"https://example.test/"},fetch:async(url)=>{
    requests.push(url);
    return {ok:true,json:async()=>String(url).endsWith("manifest.json")?{version:1,total:rows.length,sources:[{name:"test.csv"}],chunks:[{file,count:rows.length,min:rows[0][3],max:rows.at(-1)[3]}]}:rows};
  }});
  vm.runInContext(code+";globalThis.Library=PuzzleLibrary",context);
  return {instance:new context.Library(),requests};
}
const fen="8/8/8/8/8/8/3K4/7k w - - 0 1";
test("wins select higher, losses select lower, exclusions prevent repeats",async()=>{
  const {instance}=library([["Low01",fen,"d2d3",1400,"endgame",0],["Mid01",fen,"d2d3",1500,"endgame",0],["High1",fen,"d2d3",1600,"endgame",0]]);
  await instance.open();
  assert.equal((await instance.next(1500,1,new Set())).id,"High1");
  assert.equal((await instance.next(1500,-1,new Set())).id,"Low01");
  assert.equal((await instance.next(1500,0,new Set(["Low01","Mid01"]))).id,"High1");
});
test("library boundaries are explicit and CSVs are never requested",async()=>{
  const {instance,requests}=library([["Only1",fen,"d2d3",1500,"endgame",0]]);
  await instance.open();
  assert.equal((await instance.next(2500,1,new Set())).boundary,true);
  await assert.rejects(instance.next(1500,0,new Set(["Only1"])),/No eligible puzzles/);
  assert(requests.every(url=>!url.endsWith(".csv")));
  instance.close();assert.equal(instance.controller.signal.aborted,true);
});

test("concurrent reads share a single network batch",async()=>{
 const {instance,requests}=library([["Only1",fen,"d2d3",1500,"endgame",0]]);
 const m=await instance.open();
 const [a,b]=await Promise.all([instance.read(m.chunks[0]),instance.read(m.chunks[0])]);
 assert.equal(a,b);assert.equal(requests.filter(url=>url.includes("/library/")).length,1);
});
test("public manifest survives reload via Cache Storage; invalid and expired entries are refetched",async()=>{
 const requests=[],cache=new Map(),url="https://pub-84448f2e546a432c823c8c933dd181a1.r2.dev/manifest.json";
 const manifest={version:1,total:1,sources:[{name:"test.csv"}],chunks:[{file:"1234567890abcdef/1500-0000.json",count:1,min:1500,max:1500}]};
 const store={match:async k=>cache.get(k)?.clone(),put:async(k,r)=>cache.set(k,r.clone()),delete:async k=>cache.delete(k)};
 const ctx=vm.createContext({AbortController,AbortSignal,DOMException,URL,Response,Set,Map,Math,console,navigator:{onLine:true},location:{href:"https://example.test/"},caches:{open:async()=>store},fetch:async u=>{requests.push(u);return {ok:true,json:async()=>manifest}}});
 vm.runInContext(code+";globalThis.Library=PuzzleLibrary",ctx);
 await new ctx.Library().open();await new ctx.Library().open();
 assert.equal(requests.length,1);
 cache.set(url,new Response(JSON.stringify({version:1}),{headers:{"X-CA-Cached-At":String(Date.now())}}));
 await new ctx.Library().open();assert.equal(requests.length,2);
 cache.set(url,new Response(JSON.stringify(manifest),{headers:{"X-CA-Cached-At":String(Date.now()-310000)}}));
 await new ctx.Library().open();assert.equal(requests.length,3);
});
