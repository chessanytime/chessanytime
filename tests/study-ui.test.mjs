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
test('solver has skip, direct navigation and completion-only actions without a cycle manager',()=>{
 for(const id of ['study-number','study-grid','study-jump','study-cycles','study-reset','study-prev'])assert.ok(!html.includes('id="'+id+'"'),id);
 assert.match(html,/id="study-skip"/);
 assert.match(html,/id="study-completion" hidden/);
 assert.match(js,/show\('study-completion',finished\)/);
 assert.match(js,/if\(revisionPractice\|\|!complete\(\)\)return;run\(/);assert.match(html,/id="study-jump-number"/);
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
 const compact=/href="css\/arena-shared\.css\?v=([^"]+)"/;
 assert.ok(compact.test(html)&&compact.test(puzzle));
 assert.equal(html.match(compact)[1],puzzle.match(compact)[1]);
 assert.match(html,/class="ca-puzzle-action-slot"/);
 const css=fs.readFileSync(new URL('../css/study-arena.css',import.meta.url),'utf8');
 assert.match(css,/--study-fit-board:max\(200px,calc\(100svh - 270px\)\)/);
 assert.match(html,/js\/arena-viewport\.js/);
});

test('study uses the real Puzzle Arena three-column workspace and theme',()=>{
 const puzzle=fs.readFileSync(new URL('../puzzles.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../css/study-arena.css',import.meta.url),'utf8');
 for(const shared of ['class="pz ca-workspace-split" id="ca-workspace"','class="puzzle-board-panel"','class="side"','class="ca-puzzle-account"','class="ca-arena-header"','id="ca-network-status"']) {
  assert.ok(puzzle.includes(shared),shared);
  assert.ok(html.includes(shared),shared);
 }
 assert.match(html,/<main id="study-arena" class="pg study-shell">/);
 assert.match(html,/<div id="puzzles" class="is-practice"><div class="w">/);
 assert.match(css,/body\[data-page=study\]:has\(#study-workspace:not\(\[hidden\]\)\)\{background:var\(--bg\);color:var\(--tx\)\}/);
 assert.match(css,/--ca-split-board:min\(/);
 for(const id of ['study-title','study-percent','study-progress','study-attempted','study-remaining','study-puzzle-label','study-back'])assert.ok(html.slice(html.indexOf('<aside class="ca-puzzle-account"')).includes('id="'+id+'"'),id);
});
test('progress displays confirmed attempts and remaining positions without counting deferred puzzles',()=>{
 const start=js.indexOf('function updateProgress()'),end=js.indexOf('function controls()',start);
 const fields={},progress={},other={};
 const context=vm.createContext({activePart:null,revisionPractice:null,skippedSet:()=>new Set([22]),show:()=>{},cycle:{id:'sample',total:33,completed_at:null},results:new Map(Array.from({length:19},(_,i)=>[i+1,{}])),number:22,study:{cycles:[]},byId:id=>id==="study-progress"?progress:other,text:(id,value)=>fields[id]=value});
 vm.runInContext(js.slice(start,end),context);context.updateProgress();
 assert.equal(fields['study-percent'],'58%');
 assert.equal(fields['study-count'],'19 / 33 attempted');
 assert.equal(fields['study-attempted'],'19');
 assert.equal(fields['study-remaining'],'14');
 assert.equal(fields['study-puzzle-label'],'Puzzle 22 of 33');
 assert.equal(progress.max,33);assert.equal(progress.value,19);
});

function premoveHarness(tree,fen){
 const timers=[],messages=[],draws=[];
 const c=vm.createContext({tree,fen,timers,revisionPractice:null,results:new Map(),number:1,studyMoveAttempts:[],crypto:globalThis.crypto,persistCheckpoint:()=>{},g:null,cur:null,done:false,puzzleWaiting:false,studyReplyPending:false,puzzlePremove:null,busy:false,saveFailed:false,generation:1,played:[],reviewIndex:0,last:null,sel:null,hintSq:null,boardMarks:[],userBoardMarks:[],wrong:false,puzzleMoveFeedback:null,timer:null,window:{},
  setTimeout:fn=>timers.push(fn),stopClock:()=>{},startClock:()=>{},draw:()=>draws.push(c.puzzleCanPremove()),controls:()=>{},text:(...args)=>messages.push(args),status:msg=>messages.push(msg),checkpoint:async()=>{},finish:()=>{c.done=true;c.puzzleWaiting=false;c.studyReplyPending=false;c.puzzleClearPremove()}});
 vm.runInContext(fs.readFileSync(new URL('../js/vendor/chess.min.js',import.meta.url),'utf8'),c);
 vm.runInContext('g=fen?new Chess(fen):new Chess();cur={side0:g.turn()}',c);
 vm.runInContext(js.slice(js.indexOf('function puzzleCanPremove()'),js.indexOf("byId('bh').onclick")),c);
 return {c,timers,draws,messages};
}
const line=(...moves)=>moves.reduceRight((children,uci)=>[{uci,moves:children}],[]);
test('study premoves are projected after the opponent reply and execute through normal solution checking',()=>{
 const {c,timers,draws}=premoveHarness(line('e2e4','e7e5','g1f3','b8c6','f1b5'));
 c.play('e2','e4');
 assert.equal(c.puzzleCanPremove(),true);
 assert.equal(draws.at(-1),true);
 assert.equal(c.g.turn(),'b');
 assert.equal(c.puzzleInputPosition().turn(),'w');
 c.play('g1','f3');
 assert.equal(c.puzzlePremove.from,'g1');
 assert.equal(c.puzzlePremove.to,'f3');
 assert.deepEqual([...c.played],['e2e4']);
 timers.shift()();
 assert.deepEqual([...c.played],['e2e4','e7e5','g1f3']);
 assert.equal(c.puzzlePremove,null);
 c.play('f1','b5');timers.shift()();
 assert.deepEqual([...c.played],['e2e4','e7e5','g1f3','b8c6','f1b5']);
 assert.equal(c.done,true);assert.equal(c.wrong,false);
});
test('wrong premoves are recorded as mistakes and cannot queue during rollback',()=>{
 const {c,timers}=premoveHarness(line('e2e4','e7e5','g1f3'));
 c.play('e2','e4');c.play('d2','d4');timers.shift()();
 assert.equal(c.wrong,true);assert.equal(c.puzzleCanPremove(),false);
 c.play('g1','f3');assert.equal(c.puzzlePremove,null);
 timers.shift()();assert.equal(c.g.get('d2').type,'p');
 c.play('g1','f3');assert.equal(c.done,true);
});
test('premoves may be cancelled and stale timers cannot move a new puzzle',()=>{
 const {c,timers}=premoveHarness(line('e2e4','e7e5','g1f3'));
 c.play('e2','e4');c.play('g1','f3');c.puzzleClearPremove();timers.shift()();
 assert.deepEqual([...c.played],['e2e4','e7e5']);
 const other=premoveHarness(line('e2e4','e7e5','g1f3'));
 other.c.play('e2','e4');other.c.play('g1','f3');other.c.generation++;other.timers.shift()();
 assert.deepEqual([...other.c.played],['e2e4']);
});
test('premoves cannot be queued when the opponent reply ends a puzzle or during solution replay',()=>{
 const {c,timers}=premoveHarness(line('e2e4','e7e5'));
 c.play('e2','e4');assert.equal(c.puzzleCanPremove(),false);
 timers.shift()();assert.equal(c.done,true);
 const other=premoveHarness(line('e2e4','e7e5','g1f3'));
 other.c.play('e2','e4');other.c.studyReplyPending=false;
 assert.equal(other.c.puzzleCanPremove(),false);
});

test('only explicitly named topics are offered, irrespective of book or topic size',()=>{
 const c=vm.createContext({});vm.runInContext(js.slice(js.indexOf('function studyParts('),js.indexOf('function nextTarget()')),c);
 assert.equal(c.studyParts({total:100}).length,0);
 assert.equal(c.studyParts({total:1001}).length,0);
 assert.equal(c.studyParts({total:20000}).length,0);
 const parts=[{title:'Rook mates',start:1,end:300},{title:'Knight mates',start:301,end:1001}];
 assert.equal(c.studyParts({total:1001,parts})[1].title,'Knight mates');
 assert.equal(c.studyParts({total:1001,parts:[{...parts[0],end:299},parts[1]]}).length,0);
 assert.equal(c.studyParts({total:1001,parts:[{title:'All mates',start:1,end:1001}]}).length,1);
 assert.equal(c.studyParts({total:2,parts:[{title:'A',start:1,end:1},{title:'B',start:2,end:2}]}).length,2);
});
test('chapter navigation stays inside range, wraps skips, and never repeats confirmed or pending puzzles',()=>{
 const c=vm.createContext({});vm.runInContext(js.slice(js.indexOf('function studyParts('),js.indexOf('function nextTarget()')),c);
 const part={start:101,end:105},results=new Map([[102,{}],[104,{}]]),pending=new Map([[105,{}]]);
 assert.equal(c.firstInRange(part,results,102),103);
 assert.equal(c.firstInRange(part,results,33),101);
 assert.equal(c.nextUnattempted(103,1200,results,pending,101,105),101);
 results.set(101,{});assert.equal(c.nextUnattempted(103,1200,results,pending,101,105),null);
 assert.equal(c.rangeCount(part,results),3);
});
test('cover and book title share the original open-study action and native keyboard buttons',()=>{
 assert.match(js,/make\('button','study-cover',book.title\)/);
 assert.match(js,/cover.onclick=\(\)=>openStudy\(book\)/);
 assert.match(js,/make\('button','study-book-title',book.title\)/);
 assert.match(js,/titleButton.onclick=\(\)=>openStudy\(book\)/);
 assert.match(html,/id="study-parts-view"/);
 assert.match(js,/show\('study-part-completion',!finished&&partComplete\(\)\)/);
 assert.match(js,/show\('study-completion',finished\)/);
});

test('bookshelf thumbnails use landscape 16:9 while preserving clickable covers',()=>{
 const css=fs.readFileSync(new URL('../css/study-arena.css',import.meta.url),'utf8');
 assert.match(css,/\.study-cover\{[^}]*aspect-ratio:16\/9/);
 assert.match(css,/\.study-cover img\{[^}]*object-fit:cover/);
 assert.match(html,/css\/study-arena\.css\?v=[0-9-]+/);
 assert.match(js,/cover.onclick=\(\)=>openStudy\(book\)/);
});

test('bookshelf accuracy uses completed attempts only and preserves original cycle numbering',()=>{
 const c=vm.createContext({});vm.runInContext(js.slice(js.indexOf('function attemptLabel('),js.indexOf('function renderBookAttempts(')),c);
 assert.equal(c.attemptLabel(1),'1st attempt');assert.equal(c.attemptLabel(2),'2nd attempt');assert.equal(c.attemptLabel(11),'11th attempt');assert.equal(c.attemptLabel(23),'23rd attempt');
 assert.equal(c.attemptAccuracy({correct:90,total:100}),'90%');
 assert.equal(c.attemptAccuracy({correct:2,total:3}),'66.7%');
 assert.equal(c.attemptAccuracy({correct:0,total:100}),'0%');
 assert.equal(c.attemptAccuracy({total:100}),null);
 const cycles=[{number:3,completed_at:null},{number:2,completed_at:'later'},{number:1,completed_at:'earlier'}];
 assert.deepEqual([...c.completedAttempts(cycles)].map(x=>x.number),[1,2]);
 assert.match(js,/book.ratingLevel/);
 assert.ok(!html.includes('id="study-print"'));assert.ok(!js.includes("byId('study-print')"));
 assert.ok(html.includes('id="study-report"'));
});
test('legacy Worker bookshelf uses one completed report and keeps first and later accuracy',async()=>{
 const elements=()=>({children:[],textContent:'',isConnected:true,setAttribute(){},append(...x){this.children.push(...x)},replaceChildren(){this.children=[]}});
 let calls=0;
 const root=elements(),c=vm.createContext({document:{createElement:elements},api:async path=>{calls++;assert.equal(path,'book/cycles/two/report');return {comparisons:[{number:1,correct:90},{number:2,correct:95}]}}});
 vm.runInContext(js.slice(js.indexOf('function attemptLabel('),js.indexOf('function renderBooks(')),c);
 const book={id:'book',cycles:[{id:'three',number:3,total:100,completed_at:null},{id:'two',number:2,total:100,completed_at:'later'},{id:'one',number:1,total:100,completed_at:'earlier'}]};
 c.renderBookAttempts(book,root);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1);assert.deepEqual(root.children[0].children.map(x=>x.textContent),['2nd attempt · 95%','1st attempt · 90%']);
 c.renderBookAttempts(book,root);assert.equal(calls,1);
});

test('ungraded diagrams preserve pieces and are excluded from accuracy',()=>{
 const c=vm.createContext({});vm.runInContext(js.slice(js.indexOf('function diagramPosition('),js.indexOf('async function loadPuzzle(')),c);
 const g=c.diagramPosition('k7/8/8/8/8/8/8/K6K b - - 0 1');
 assert.equal(g.representable,true);assert.equal(g.turn(),'b');assert.equal(g.get('a1').type,'k');assert.equal(g.get('h1').type,'k');assert.equal(g.get('a8').color,'b');
 assert.equal(g.moves().length,0);assert.equal(c.diagramPosition('invalid').representable,false);
 vm.runInContext(js.slice(js.indexOf('function attemptAccuracy('),js.indexOf('function renderBookAttempts(')),c);
 assert.equal(c.attemptAccuracy({correct:2,total:3,unavailable:1}),'100%');assert.equal(c.attemptAccuracy({correct:0,total:1,unavailable:1}),null);
 assert.match(html,/id="study-chapter-name" hidden/);
});

test('promotion picker matches the board file, order and piece colour on both orientations',()=>{
 const rect={top:100,bottom:160,left:220,width:60},bounds={top:100,height:480};
 const buttons=['q','n','r','b'].map(piece=>({dataset:{promotion:piece},replaceChildren(image){this.img=image},setAttribute(){}}));
 const dialog={open:false,dataset:{},style:{setProperty(k,v){this[k]=v}},classList:{toggle(k,v){dialog.bottom=v}},querySelectorAll:()=>buttons,showModal(){this.open=true},close(){this.open=false}};
 const board={querySelector:selector=>selector.includes('a8')?{getBoundingClientRect:()=>rect}:null,getBoundingClientRect:()=>bounds};
 const plays=[],c=vm.createContext({byId:id=>id==='bd'?board:dialog,document:{createElement:()=>({})},generation:4,cur:{side0:'w'},g:{turn:()=> 'w'},play:(...args)=>plays.push(args)});
 vm.runInContext(js.slice(js.indexOf('function positionStudyPromotionChooser('),js.indexOf('function puzzleQueuePremove(')),c);
 const legal=buttons.map(b=>({promotion:b.dataset.promotion,color:'w'}));
 c.requestStudyPromotion('a7','a8',legal);
 assert.equal(dialog.style.left,'220px');assert.equal(dialog.style.top,'100px');assert.equal(dialog.bottom,false);assert.equal(dialog.style['--promotion-size'],'60px');
 assert.ok(buttons[0].img.src.endsWith('/wQ.svg'));buttons[1].onclick();assert.deepEqual(plays,[['a7','a8','n']]);
 rect.top=520;rect.bottom=580;
 c.requestStudyPromotion('a7','a8',legal.map(m=>({...m,color:'b'})));
 assert.equal(dialog.style.top,'340px');assert.equal(dialog.bottom,true);assert.ok(buttons[0].img.src.endsWith('/bQ.svg'));
 c.generation++;buttons[0].onclick();assert.equal(plays.length,1);
 assert.match(html,/id="promotion-dialog" class="promotion-dialog ca-board-promotion"/);
});
test('Analyze on Lichess uses the initial FEN regardless of moves, replay or board flips',()=>{
 const first='8/8/8/8/8/8/4K3/6k1 w - - 0 1',second='8/8/8/8/8/8/5K2/6k1 b - - 1 1';
 const c=vm.createContext({g:{fen:()=>first},initialFen:first,unavailablePosition:false,liveReviewFrame:null,flip:false});
 vm.runInContext(js.slice(js.indexOf('function studyAnalysisUrl('),js.indexOf('function controls()')),c);
 assert.equal(c.studyAnalysisUrl(),'https://lichess.org/analysis/'+first.replace(/ /g,'_')+'?color=white');
 c.g={fen:()=>second};c.liveReviewFrame={position:{fen:()=>second}};c.flip=true;
 assert.equal(c.studyAnalysisUrl(),'https://lichess.org/analysis/'+first.replace(/ /g,'_')+'?color=white');
 c.initialFen=second;assert.equal(c.studyAnalysisUrl(),'https://lichess.org/analysis/'+second.replace(/ /g,'_')+'?color=black');
 c.liveReviewFrame=null;c.g=null;assert.equal(c.studyAnalysisUrl(),null);
 assert.match(html,/id="study-analyze"/);
 assert.match(js,/window\.open\(url,'_blank','noopener,noreferrer'\)/);
});

test('Analysis only unlocks after a wrong attempt, solution reveal or completion, never a hint alone',()=>{
 const c=vm.createContext({g:{fen:()=> '8/8/8/8/8/8/4K3/6k1 w - - 0 1'},initialFen:'8/8/8/8/8/8/4K3/6k1 w - - 0 1',liveReviewFrame:null,flip:false,wrong:false,done:false,assisted:false,unavailablePosition:false});
 vm.runInContext(js.slice(js.indexOf('function studyAnalysisUrl('),js.indexOf('function controls()')),c);
 assert.equal(c.studyCanAnalyze(),false);
 c.assisted=true;assert.equal(c.studyCanAnalyze(),false);
 c.wrong=true;assert.equal(c.studyCanAnalyze(),true);
 c.wrong=false;c.done=true;assert.equal(c.studyCanAnalyze(),true);
 c.unavailablePosition=true;assert.equal(c.studyCanAnalyze(),false);
 c.unavailablePosition=false;c.g=null;assert.equal(c.studyCanAnalyze(),false);
 assert.match(html,/id="study-analyze"[^>]*hidden disabled/);
 assert.match(js,/show\('study-analyze',canAnalyze\)/);
 assert.match(js,/onclick=\(\)=>\{if\(!studyCanAnalyze\(\)\)return/);
});
test('Shared drawing rings are thin and extend to the square edges',()=>{
 const drawing=fs.readFileSync(new URL('../css/board-drawing.css',import.meta.url),'utf8');
 const board=fs.readFileSync(new URL('../js/chessboard-v5.js',import.meta.url),'utf8');
 assert.match(board,/c\.setAttribute\('r','\.46875'\)/);
 assert.match(drawing,/#bd \.marks circle\{stroke-width:\.0625\}/);
 assert.match(drawing,/circle\[data-preview=true\]\{stroke-width:\.046875\}/);
});

test('Promotion palette dims only the board and uses circular options with an expanded hover piece',()=>{
 const style=fs.readFileSync(new URL('../css/puzzle-training.css',import.meta.url),'utf8');
 assert.match(style,/body:has\(dialog\.ca-board-promotion\[open\]\) #bd\{filter:brightness\(\.58\)\}/);
 assert.match(style,/\.promotion-options button\{[^}]*border-radius:50%!important/);
 assert.match(style,/\.promotion-options button img\{[^}]*transform:scale\(\.8\)/);
 assert.match(style,/button:not\(:disabled\):hover\{border-radius:0!important/);
 assert.match(style,/button:not\(:disabled\):hover img\{transform:scale\(1\)\}/);
 assert.match(style,/ca-board-promotion::backdrop\{background:transparent!important\}/);
 assert.match(html,/arena-shared\.css\?v=[a-f0-9]+/);
 assert.match(fs.readFileSync(new URL('../puzzles.html',import.meta.url),'utf8'),/arena-shared\.css\?v=[a-f0-9]+/);
});

