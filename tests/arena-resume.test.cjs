const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
test('arena geometry fits phone, tablet, laptop, desktop and ultrawide; preference scales by available room',()=>{
 const source=read('js/arena-viewport.js'),c=vm.createContext({});vm.runInContext(source.slice(0,source.indexOf('(function(){')),c);
 for(const [w,h,expected] of [[348,720,'stack'],[378,764,'stack'],[744,944,'stack'],[1000,680,'split'],[1099,680,'split'],[1100,680,'wide'],[1222,470,'wide'],[1342,680,'wide'],[1512,780,'wide'],[1896,996,'wide'],[1900,1360,'wide'],[1512,440,'wide'],[1512,320,'wide'],[1512,280,'wide']]){
  for(const study of [false,true]){
   const a=c.arenaGeometry(w,h,study);assert.equal(a.mode,expected);
   const rails=expected==='wide'?2:expected==='split'?1:0;
   assert.ok(a.size+rails*(a.rail+a.gap)<=w);
   if(expected!=='stack')assert.ok(a.size<=Math.max(320,h-(study&&expected!=='wide'?30:0)));
   if(w===1222&&h===470){assert.equal(a.size,h,'zoomed desktop keeps the full height-limited board');assert.equal(a.railHeight,a.size);assert.equal(a.fit,true);}
   assert.equal(a.fit,expected==='wide'&&h>=320);
   const small=c.arenaGeometry(w,h,study,()=>.7);assert.ok(small.size<=a.size&&small.size>=Math.min(320,a.size));
  }
 }
});
test('wide study uses a single title row and restores the chapter above the board on smaller screens',()=>{
 const js=read('js/arena-viewport.js'),css=read('css/arena-viewport.css'),html=read('study/index.html');
 assert.match(js,/if\(nextMode==='wide'\)titleRow\.append\(chapter\);else panel\.insertBefore\(chapter,frame\)/);
 assert.ok(js.indexOf('titleRow.append(chapter)')<js.indexOf('const height=Math.floor(innerHeight'));
 assert.match(css,/\.ca-arena-header #study-chapter-name\[hidden\]\{display:none!important\}/);
 assert.doesNotMatch(css,/margin-top:30px!important/);
 assert.equal((html.match(/id="study-chapter-name"/g)||[]).length,1);
});
test('OAuth returns only to known pages or validated study deep links',()=>{
 const s=read('js/main.js'),c=vm.createContext({URLSearchParams});vm.runInContext(s.slice(s.indexOf('function caLoginDestination'),s.indexOf('function caStudyLoginHref')),c);
 assert.equal(c.caLoginDestination('study/?book=checkmate-patterns&part=3&puzzle=17'),'study/?book=checkmate-patterns&part=3&puzzle=17');
 for(const unsafe of ['https://evil.test','//evil.test','study/?book=../admin','study/?book=x&next=https://evil.test','study/?book=x&puzzle=-1'])assert.equal(c.caLoginDestination(unsafe),'account.html');
});
test('study route identifies requested book, topic and unsolved puzzle without trusting arbitrary input',()=>{
 const s=read('js/study-arena.js'),c=vm.createContext({URLSearchParams,location:{search:'?book=sample&part=3&puzzle=4'}});vm.runInContext(s.slice(s.indexOf('function studyRoute'),s.indexOf('function resumeKey')),c);
 assert.equal(c.studyRoute().book,'sample');assert.equal(c.studyRoute().part,'3');assert.equal(c.studyRoute().puzzle,4);
 c.location.search='?book=../admin&puzzle=2';assert.equal(c.studyRoute(),null);
});
test('durable study checkpoint flags cannot be downgraded by an older tab',()=>{
 const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
 const s=read('js/study-arena.js'),c=vm.createContext({localStorage:storage(),sessionStorage:storage(),me:{id:'tester'},cycle:{id:'cycle'},number:3,wrong:false,assisted:false,seconds:()=>6,studyMoveAttempts:[],played:[],study:{},revisionPractice:null,g:{},results:new Map(),done:false});
 vm.runInContext(s.slice(s.indexOf('function localCheckpointKey'),s.indexOf('function stopClock')),c);
 c.localStorage.setItem(c.localCheckpointKey(),JSON.stringify({wrong:true,assisted:false,seconds:12}));c.sessionStorage.setItem(c.localCheckpointKey(),JSON.stringify({wrong:false,assisted:true,seconds:8}));
 c.persistCheckpoint();assert.equal(c.readLocalCheckpoint(3).wrong,true);assert.equal(c.readLocalCheckpoint(3).assisted,true);assert.equal(c.readLocalCheckpoint(3).seconds,12);
 assert.equal(c.readLocalCheckpoint(4),null);c.clearCheckpoint(3);assert.equal(c.readLocalCheckpoint(3),null);
});
test('opening a chapter deep link restores the requested unattempted puzzle within its authorized topic',async()=>{
 const s=read('js/study-arena.js'),calls=[],state={cycle:{id:'c1',total:5,current_puzzle:1},results:[{puzzle:3}]};
 const c=vm.createContext({study:{id:'sample',title:'Sample',total:5,parts:[{title:'First',start:1,end:2},{title:'Second',start:3,end:5}]},cycle:null,results:new Map(),number:1,activePart:null,prefetched:null,pendingResults:new Map(),saveFailed:false,stopBoard:()=>{},restoreQueue:()=>{},show:()=>{},text:()=>{},complete:()=>false,loadPuzzle:async n=>calls.push(n),updateProgress:()=>{},renderParts:()=>calls.push('parts'),controls:()=>{},setStudyRoute:()=>{}});
 vm.runInContext(s.slice(s.indexOf('function applyState'),s.indexOf('function nextTarget')),c);
 vm.runInContext(s.slice(s.indexOf('async function openCycle'),s.indexOf('function updateProgress')),c);
 await c.openCycle(state,{part:'3',puzzle:4});assert.deepEqual(calls,[4]);assert.equal(c.activePart.start,3);
 calls.length=0;c.study.parts=[{title:'New 1',start:1,end:3},{title:'New 2',start:4,end:5}];await c.openCycle(state,{part:'3',puzzle:4});assert.deepEqual(calls,[4]);assert.equal(c.activePart.start,4);
});

test('touch landscape uses a height-limited board without changing desktop geometry or portrait board size',()=>{
 const source=read('js/arena-viewport.js'),c=vm.createContext({});vm.runInContext(source.slice(0,source.indexOf('(function(){')),c);
 for(const [w,h] of [[720,250],[820,290],[590,185],[480,220]]){
  for(const study of [true,false]){
   const a=c.arenaGeometry(w,h,study,()=>.7,true,true);
   assert.equal(a.mode,'split');assert.ok(a.size<=h-(study?30:0));
   assert.ok(a.size+a.rail+a.gap<=w);assert.equal(a.fit,false);
   if(study)assert.ok(c.arenaGeometry(w,h,true,undefined,true,false).size>=a.size);
  }
 }
 assert.equal(c.arenaGeometry(370,700,true).size,370);
 assert.equal(c.arenaGeometry(1342,680,true).size,680);
 assert.equal(c.arenaGeometry(720,250,true).mode,'stack');
});
