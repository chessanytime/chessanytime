const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/study-arena.js','utf8');
function setup(){
 let sends=[],resolve;
 const c=vm.createContext({revisionPractice:null,study:{id:'test'},cycle:{id:'cycle'},g:{},results:new Map(),number:1,done:false,wrong:false,assisted:false,studyMoveAttempts:[],navigator:{onLine:true},lichessToken:'test',checkpointJobs:new Map(),persistCheckpoint(){c.persisted++},persisted:0,readLocalCheckpoint:()=>null,seconds:()=>10,route:s=>'test/cycles/cycle/'+s,api:async(path,method,body)=>{sends.push(body);await new Promise(r=>{resolve=r})}});
 vm.runInContext(source.slice(source.indexOf('async function checkpoint(){'),source.indexOf('function preloadNext()')),c);
 return {c,sends,release:()=>resolve()};
}
test('identical checkpoints are coalesced; later changed flags are sent in order',async()=>{
 const x=setup(),{c,sends}=x;
 const a=c.checkpoint(),b=c.checkpoint();assert.equal(sends.length,1);
 c.assisted=true;const d=c.checkpoint();assert.equal(sends.length,1);
 x.release();await a;await b;assert.equal(sends.length,2);assert.equal(sends[1].assisted,true);
 x.release();await d;await c.checkpoint();assert.equal(sends.length,2);
});
test('offline checkpoints retain local progress and do not initiate HTTP',async()=>{
 const {c,sends}=setup();c.navigator.onLine=false;
 await assert.rejects(c.checkpoint(),/Network offline/);assert.equal(c.persisted,1);assert.equal(sends.length,0);
});
