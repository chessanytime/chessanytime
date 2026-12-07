const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../js/main.js"),"utf8");
function browser(){
 const persistent=new Map(),tabs=[],queue=[],channels=[];
 const flush=()=>{let n=0;while(queue.length){if(++n>1000)throw Error("message loop");queue.shift()();}};
 const storage=(map,change)=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,String(v));change?.(k)},removeItem:k=>{map.delete(k);change?.(k)}});
 function tab(storageMap=new Map()){
  const listeners=new Map(),docEvents=new Map(),t={storageMap,fire:(type,e={})=>{for(const f of listeners.get(type)||[])f(e)}};
  function add(map,type,fn){if(!map.has(type))map.set(type,[]);map.get(type).push(fn);}
  const document={getElementById:()=>null,querySelectorAll:()=>[],querySelector:()=>null,body:{dataset:{page:"puzzles"}},addEventListener:(type,fn)=>add(docEvents,type,fn),dispatchEvent:e=>{for(const f of docEvents.get(e.type)||[])f(e)}};
  const localStorage=storage(persistent,k=>{for(const other of tabs)if(other!==t)queue.push(()=>other.fire("storage",{key:k}))});
  class BroadcastChannel{constructor(name){this.name=name;this.tab=t;channels.push(this)}postMessage(data){for(const c of channels)if(c!==this&&c.name===this.name)queue.push(()=>c.onmessage?.({data:structuredClone(data)}));}}
  const ctx=vm.createContext({document,localStorage,sessionStorage:storage(storageMap),BroadcastChannel,crypto:require("node:crypto").webcrypto,CustomEvent:class {constructor(type){this.type=type}},addEventListener:(type,fn)=>add(listeners,type,fn),location:{search:"",href:"https://www.chessanytime.in/puzzles.html"},URL,URLSearchParams,console});
  t.ctx=ctx;tabs.push(t);vm.runInContext(source,ctx);
  t.js=s=>vm.runInContext(s,ctx);return t;
 }
 return {tab,flush,persistent};
}
test("login and logout sync between existing and newly opened tabs, without persistent tokens",()=>{
 const b=browser(),a=b.tab(),c=b.tab();b.flush();
 assert.equal(c.js("caTabSession.read()"),null);
 a.js('caTabSession.login("test-token",{id:"tester",username:"Tester"},null)');b.flush();
 assert.equal(c.js("caTabSession.read().session.token"),"test-token");
 const d=b.tab();b.flush();assert.equal(d.js("caTabSession.read().account.username"),"Tester");
 assert.ok(!JSON.stringify([...b.persistent]).includes("test-token"));
 d.js('caTabSession.logout("test-token")');b.flush();
 for(const t of [a,c,d])assert.equal(t.js("caTabSession.read()"),null);
});
test("session survives refreshing a tab; stale copied session cannot resurrect after logout",()=>{
 const b=browser(),a=b.tab();b.flush();
 a.js('caTabSession.login("old-token",{id:"tester",username:"Tester"},null)');b.flush();
 const snapshot=new Map(a.storageMap),r=b.tab(new Map(snapshot));b.flush();assert.equal(r.js("caTabSession.read().session.token"),"old-token");
 a.js('caTabSession.logout("old-token")');
 const stale=b.tab(snapshot);b.flush();assert.equal(stale.js("caTabSession.read()"),null);
});
test("switching accounts synchronizes all tabs and old requests cannot invalidate newer session",()=>{
 const b=browser(),a=b.tab(),c=b.tab();b.flush();
 a.js('caTabSession.login("first",{id:"first",username:"First"},null)');b.flush();
 c.js('caTabSession.login("second",{id:"second",username:"Second"},null)');b.flush();
 assert.equal(a.js("caTabSession.read().account.id"),"second");
 assert.equal(a.js('caTabSession.logout("first")'),false);
 assert.equal(a.js('caTabSession.refresh("first",{id:"first",username:"First"})'),false);
 assert.equal(c.js("caTabSession.read().session.token"),"second");
});
test("old per-tab storage migrates without exposing token in local storage",()=>{
 const b=browser(),a=b.tab(new Map([["caLichessSession",JSON.stringify({token:"legacy",verifiedAt:Date.now()})],["caLichessAccount",JSON.stringify({id:"old",username:"Old"})]]));b.flush();
 const c=b.tab();b.flush();assert.equal(a.js("caTabSession.read().session.token"),"legacy");assert.equal(c.js("caTabSession.read().session.token"),"legacy");
 assert.ok(!JSON.stringify([...b.persistent]).includes("legacy"));
});
