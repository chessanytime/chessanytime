import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../study/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../js/study-arena.js',import.meta.url),'utf8');
test('Study UI retains required controls and four filters',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const m of js.matchAll(/(?:byId|text|show|getElementById)\('([^']+)'/g))assert.ok(ids.includes(m[1]),m[1]);
 assert.deepEqual([...html.matchAll(/data-filter="([^"]+)"/g)].map(m=>m[1]),['all','assigned','progress','completed']);
 assert.deepEqual([...html.matchAll(/data-count="([^"]+)"/g)].map(m=>m[1]),['all','assigned','progress','completed']);
});
test('bookshelf filters include all qualifying cycles rather than just latest cycle',()=>{
 const start=js.indexOf('function matches('),end=js.indexOf('function renderBooks()',start);
 const c=vm.createContext({filter:'all'});vm.runInContext(js.slice(start,end),c);
 const book={assigned:true,cycles:[{completed_at:null},{completed_at:'yesterday'}]};
 assert.equal(c.matches(book,'all'),true);
 assert.equal(c.matches(book,'assigned'),true);
 assert.equal(c.matches(book,'progress'),true);
 assert.equal(c.matches(book,'completed'),true);
 assert.equal(c.matches({assigned:false,cycles:[]},'assigned'),false);
 assert.equal(c.matches({cycles:[]},'progress'),false);
});

test('sequential navigation wraps to deferred puzzles, ignoring saved and pending results',()=>{
 const start=js.indexOf('function nextUnattempted('),end=js.indexOf('function nextTarget()',start);
 const c=vm.createContext({});vm.runInContext(js.slice(start,end),c);
 const saved=new Map([[1,{}],[3,{}],[5,{}]]),pending=new Map([[4,{}]]);
 assert.equal(c.nextUnattempted(3,5,saved,pending),2);
 assert.equal(c.nextUnattempted(1,5,saved,pending),2);
 assert.equal(c.nextUnattempted(2,5,saved,pending),null);
 assert.equal(c.nextUnattempted(1,1,new Map()),null);
 assert.equal(c.nextUnattempted(4,6,new Map([[5,{}]])),6);
});
test('solver has skip and completion-only actions, not a navigator or cycle manager',()=>{
 for(const id of ['study-number','study-grid','study-jump','study-cycles','study-reset','study-prev'])assert.ok(!html.includes('id="'+id+'"'),id);
 assert.match(html,/id="study-skip"/);
 assert.match(html,/id="study-completion" hidden/);
 assert.match(js,/show\('study-completion',finished\)/);
 assert.match(js,/if\(!complete\(\)\)return;run\(/);
});
test('result saves remain tied to their original puzzle even when player advances',async()=>{
 const start=js.indexOf('async function saveResults()'),end=js.indexOf("byId('study-save').onclick",start);
 const calls=[],resolvers=[];
 const c=vm.createContext({pendingResults:new Map([[1,{status:'correct',seconds:3}]]),saving:null,saveFailed:false,lichessToken:'owner',cycle:{id:'c',total:3},number:2,done:false,
  api:(path,method,payload)=>new Promise(resolve=>{calls.push([path,payload]);resolvers.push(resolve)}),
  route:p=>p,applyState:()=>{},persistQueue:()=>{},updateProgress:()=>{},controls:()=>{},text:()=>{},status:()=>{}});
 vm.runInContext(js.slice(start,end),c);
 const work=c.saveResults();
 assert.equal(calls[0][0],'result/1');
 c.pendingResults.set(2,{status:'incorrect',seconds:7});c.number=3;
 resolvers.shift()({});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls[1][0],'result/2');
 resolvers.shift()({});await work;
 assert.equal(c.pendingResults.size,0);
 assert.equal(c.number,3);
});
test('study reuses Puzzle Arena header styles, real move icons and primary action controls',()=>{
 const puzzle=fs.readFileSync(new URL('../puzzles.html',import.meta.url),'utf8');
 const extractIcons=source=>[...source.matchAll(/<button id="(?:review-(?:first|prev|next|last)|study-(?:first|prev-move|next-move|last))"[^>]*>\s*(<svg[\s\S]*?<\/svg>)/g)].map(m=>m[1]);
 assert.equal(extractIcons(html).length,4);
 assert.deepEqual(extractIcons(html),extractIcons(puzzle));
 for(const id of ['puzzles','puzzle-review','ca-turn-piece','practice-next','bh','practice-giveup','st','mt'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/href="css\/puzzle-compact\.css\?v=19"/);
 assert.match(html,/class="ca-puzzle-action-slot"/);
 const css=fs.readFileSync(new URL('../css/study-arena.css',import.meta.url),'utf8');
 assert.match(css,/--study-fit-board:max\(200px,calc\(100svh - 270px\)\)/);
 assert.match(js,/innerHeight-top-occupiedHeight\(review\)-occupiedHeight\(drawing\)-12/);
});
