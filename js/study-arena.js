// Study Arena uses the same board renderer as Puzzle Arena, but its own independent training state.
let g=null,cur=null,sel=null,last=null,flip=false,done=true,hintSq=null,puzzleWaiting=false;
let boardMarks=[],userBoardMarks=[],activeGesture=null,puzzleMoveFeedback=null,liveReviewFrame=null;
let studySession=null,studySessionToken=null,books=[],filter='all',study=null,cycle=null,results=new Map();
let number=1,tree=[],initialFen='',played=[],wrong=false,assisted=false,elapsed=0,clockStart=0,reviewIndex=0;
let generation=0,timer=null,busy=false,pendingResult=null,reportLines=[],coverUrls=[];
const byId=id=>document.getElementById(id);
const show=(id,value)=>byId(id).hidden=!value;
const text=(id,value)=>byId(id).textContent=value;
const apiBase=new URL('https://chessanytime-study.sos-shubham.workers.dev/study-api/');
function status(message='',retry=false){text('study-status',message);show('study-reconnect',retry)}
const SESSION_CACHE='caStudySessionV2';
let exchangePending=null,exchangeToken=null,sessionExpires=0,positionCheckpoint=false,prefetched=null;
function forgetSession(){studySession=null;studySessionToken=null;sessionExpires=0;try{sessionStorage.removeItem(SESSION_CACHE)}catch{}}
async function fingerprint(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('')}
async function exchange(force=false){
 const token=lichessToken;
 if(!me||!token)throw Error('Please log in with Lichess.');
 if(!force&&studySession&&studySessionToken===token&&sessionExpires>Date.now())return studySession;
 if(exchangePending&&exchangeToken===token)return exchangePending;
 exchangeToken=token;
 const work=(async()=>{
  const tag=await fingerprint(token);
  let cached=null;try{cached=JSON.parse(sessionStorage.getItem(SESSION_CACHE)||'null')}catch{}
  if(!force&&cached?.tag===tag&&typeof cached.session==='string'&&cached.expires>Date.now()){
   if(lichessToken!==token)throw Error('Your login changed. Please retry.');
   studySession=cached.session;studySessionToken=token;sessionExpires=cached.expires;return studySession;
  }
  // API origin is fixed, HTTPS and owned by Chess AnyTime. Never follow redirects.
  const response=await fetch(new URL('session',apiBase),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data?.session)throw Error(data?.error||'Study Arena is awaiting Cloudflare backend activation.');
  if(lichessToken!==token||!me)throw Error('Your login changed. Please retry.');
  studySession=data.session;studySessionToken=token;sessionExpires=Date.now()+14*60*1000;
  try{sessionStorage.setItem(SESSION_CACHE,JSON.stringify({tag,session:studySession,expires:sessionExpires}))}catch{}
  return studySession;
 })();
 exchangePending=work;
 try{return await work}finally{if(exchangePending===work){exchangePending=null;exchangeToken=null}}
}
async function api(path='',method='GET',data,raw=false){
 const ownerToken=lichessToken;
 const send=session=>fetch(new URL(path,apiBase),{method,headers:{Authorization:'Bearer '+session,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 let used=await exchange();
 if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
 let r=await send(used);
 if(r.status===401){
  if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
  if(studySession===used){forgetSession();used=await exchange(true)}else used=await exchange();
  r=await send(used);
 }
 if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
 if(!r.ok){const e=await r.json().catch(()=>null);throw Error(e?.error||'Study Arena is awaiting Cloudflare backend activation.');}
 return raw?r.blob():r.json();
}
const route=(suffix='')=>study.id+'/cycles/'+cycle.id+(suffix?'/'+suffix:'');
function stopClock(){if(clockStart){elapsed+=Math.max(0,performance.now()-clockStart);clockStart=0;}}
function startClock(){if(!done&&!puzzleWaiting&&!document.hidden&&!clockStart)clockStart=performance.now();}
function seconds(){return Math.min(86400,Math.floor((elapsed+(clockStart?performance.now()-clockStart:0))/1000))}
function stopBoard(){generation++;clearTimeout(timer);document.getElementById('promotion-dialog').close();stopClock();done=true;puzzleWaiting=false;g=null;cur=null;sel=null;last=null;hintSq=null;activeGesture=null;boardMarks=[];userBoardMarks=[];puzzleMoveFeedback=null;liveReviewFrame=null;clearGhost();draw()}
function releaseCovers(){coverUrls.forEach(URL.revokeObjectURL);coverUrls=[];}
function clearState(){forgetSession();prefetched=null;positionCheckpoint=false;stopBoard();study=null;cycle=null;pendingResult=null;books=[];results.clear();releaseCovers();byId('study-books').replaceChildren();show('study-library',false);show('study-workspace',false);show('study-report-view',false);}
async function boot(){
 if(busy)return;busy=true;status('Loading your study bookshelf…');
 try{
  await lichessReady;
  if(!me||!lichessToken){clearState();show('study-login',true);status('');return;}
  show('study-login',false);const data=await api();positionCheckpoint=data.features?.positionCheckpoint===true;books=data.studies;show('study-library',true);show('study-workspace',false);show('study-report-view',false);renderBooks();status('');
 }catch(e){status(e.message,true);}
 finally{busy=false;}
}
function matches(book,selected=filter){
 const cycles=book.cycles||[];
 if(selected==='assigned')return book.assigned;
 if(selected==='progress')return cycles.some(c=>!c.completed_at);
 if(selected==='completed')return cycles.some(c=>c.completed_at);
 return true;
}
function renderBooks(){
 releaseCovers();const list=byId('study-books');list.replaceChildren();
 const visible=books.filter(b=>matches(b));
 text('study-library-summary',books.length+' '+(books.length===1?'study':'studies')+' available');
 document.querySelectorAll('[data-count]').forEach(el=>{el.textContent=books.filter(b=>matches(b,el.dataset.count)).length});
 if(!visible.length){const empty=document.createElement('div');empty.className='study-empty';const icon=document.createElement('div');icon.textContent='♞';icon.setAttribute('aria-hidden','true');const h=document.createElement('h3');h.textContent=books.length?'No studies in this category':'Your bookshelf is empty';const p=document.createElement('p');p.textContent=books.length?'Try another filter to find your studies.':'No studies have been published for your account yet.';empty.append(icon,h,p);list.append(empty);return;}
 const make=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el};
 for(const book of visible){
  const card=make('article','study-book');
  const cover=make('div','study-cover',book.title);card.append(cover);
  if(book.cover)api(book.id+'/cover','GET',undefined,true).then(blob=>{if(!cover.isConnected)return;const url=URL.createObjectURL(blob);coverUrls.push(url);const img=document.createElement('img');img.alt='Cover of '+book.title;img.src=url;cover.replaceChildren(img)}).catch(()=>{});
  const content=make('div','study-book-body');card.append(content);
  const latest=book.cycles?.[0],count=latest?.attempted||0,pct=Math.round(count/book.total*100);
  const badge=make('span','study-book-badge',latest?.completed_at?'Completed':latest?'In progress':book.assigned?'Assigned':'Ready to train');badge.dataset.state=latest?.completed_at?'completed':latest?'progress':'ready';content.append(badge);
  content.append(make('h3','',book.title));
  content.append(make('p','study-book-meta',book.total.toLocaleString()+' puzzles'+(book.assigned?' · Assigned to you':'')));
  if(book.description)content.append(make('p','study-description',book.description));
  const line=make('div','study-book-progress-label');line.append(make('span','',count+' / '+book.total+' attempted'),make('strong','',pct+'%'));content.append(line);
  const progress=document.createElement('progress');progress.max=book.total;progress.value=count;progress.setAttribute('aria-label','Study progress');content.append(progress);
  const button=make('button','study-primary',latest?.completed_at?'Open study':latest?'Continue study':'Start study');button.onclick=()=>openStudy(book);content.append(button);list.append(card);
 }
}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderBooks()});
async function run(action){
 if(busy||pendingResult||puzzleWaiting)return;busy=true;status('');
 try{await action()}catch(e){status(e.message);text('study-detail',e.message);}
 finally{busy=false;controls();}
}
async function openStudy(book){
 await run(async()=>{
  study=book;
  let current=book.cycles?.[0];
  if(!current){const data=await api(book.id+'/cycles');study={...book,...data.study,cycles:data.cycles};current=data.cycles[0];}
  const state=current?await api(book.id+'/cycles/'+current.id):await api(book.id+'/cycles','POST',{});
  await openCycle(state);
 });
}
function applyState(data){cycle=data.cycle;results=new Map(data.results.map(x=>[x.puzzle,x]));}
async function refreshCycles(){
 const data=await api(study.id+'/cycles');study.cycles=data.cycles;
 const chooser=byId('study-cycles');chooser.replaceChildren();
 for(const c of data.cycles){const opt=document.createElement('option');opt.value=c.id;opt.textContent='Cycle '+c.number+' · '+c.attempted+'/'+c.total+(c.completed_at?' · Completed':'');chooser.append(opt);}
 chooser.value=cycle.id;
}
async function openCycle(state){
 stopBoard();applyState(state);number=cycle.current_puzzle;
 show('study-library',false);show('study-report-view',false);show('study-workspace',true);
 text('study-title',study.title);text('study-cycle-label','Cycle '+cycle.number);byId('study-number').max=cycle.total;
 await Promise.all([refreshCycles(),loadPuzzle(number)]);updateProgress();
}
function updateProgress(){
 const total=cycle.total,count=results.size;byId('study-progress').max=total;byId('study-progress').value=count;
 text('study-count',count+' / '+total+' · '+Math.round(count/total*100)+'%');byId('study-report').disabled=count!==total||!cycle.completed_at;
 const grid=byId('study-grid');grid.replaceChildren();const first=Math.floor((number-1)/100)*100+1,lastNumber=Math.min(first+99,total);
 for(let n=first;n<=lastNumber;n++){const b=document.createElement('button');b.textContent=n;b.dataset.status=results.get(n)?.status||'unattempted';b.setAttribute('aria-label','Puzzle '+n+', '+b.dataset.status);b.setAttribute('aria-current',String(n===number));b.onclick=()=>navigate(n);grid.append(b);}
 byId('study-number').value=number;text('study-puzzle-label','PUZZLE '+number+' OF '+total);
 const c=study.cycles?.find(x=>x.id===cycle.id);if(c){c.attempted=count;c.completed_at=cycle.completed_at;}
 const opt=[...byId('study-cycles').options].find(x=>x.value===cycle.id);if(opt)opt.textContent='Cycle '+cycle.number+' · '+count+'/'+total+(cycle.completed_at?' · Completed':'');
}
function controls(){
 byId('study-verdict').closest('.study-play-card').dataset.phase=done&&g?(wrong?'incorrect':assisted?'assisted':'correct'):'active';
 const blocked=busy||!!pendingResult||!g||puzzleWaiting;
 ['study-prev','study-next','study-jump','study-new','study-reset','study-back','study-cycles'].forEach(id=>byId(id).disabled=busy||!!pendingResult||puzzleWaiting);
 byId('study-prev').disabled=blocked||number<=1;byId('study-next').disabled=blocked||!cycle||number>=cycle.total;
 byId('study-hint').disabled=blocked||done||puzzleWaiting;
 byId('study-solution').disabled=blocked||done||puzzleWaiting;
 show('study-retry',done&&!!g&&!pendingResult);byId('study-retry').disabled=busy;
 show('study-save',!!pendingResult);byId('study-save').disabled=busy;
 for(const id of ['study-first','study-prev-move'])byId(id).disabled=!done||!g||reviewIndex<=0;
 for(const id of ['study-next-move','study-last'])byId(id).disabled=!done||!g||reviewIndex>=played.length;
 if(cycle)byId('study-report').disabled=busy||!!pendingResult||results.size!==cycle.total||!cycle.completed_at;
}
async function checkpoint(){
 if(!study||!cycle||!g||results.has(number)||done)return;
 await api(route('checkpoint/'+number),'POST',{wrong,assisted,seconds:seconds()});
}
function preloadNext(){
 prefetched=null;
 if(!positionCheckpoint||!cycle||number>=cycle.total)return;
 const path=route('puzzle/'+(number+1));
 // Data is not displayed until a fresh authorized position request succeeds.
 prefetched={path,promise:api(path).catch(()=>null)};
}
async function loadPuzzle(n){
 const path=route('puzzle/'+n);
 let data;
 if(positionCheckpoint){
  const cached=prefetched?.path===path?prefetched.promise:null;
  prefetched=null;
  const [puzzleData,position]=await Promise.all([cached?cached.then(d=>d||api(path)):api(path),api(route('position/'+n),'POST',{})]);
  data={...puzzleData,checkpoint:position.checkpoint};
 }else{
  data=await api(path);await api(route('position/'+n),'POST',{});
 }
 stopBoard();number=n;const p=data.puzzle;initialFen=p.fen;g=new Chess(initialFen);cur={side0:g.turn()};
 tree=p.moves;played=[];reviewIndex=0;flip=cur.side0==='b';done=false;wrong=!!data.checkpoint?.wrong;assisted=!!data.checkpoint?.assisted;elapsed=(data.checkpoint?.seconds||0)*1000;clockStart=0;
 skipMoveAnimation=true;draw();startClock();
 text('study-turn-piece',flip?'♚':'♔');text('study-verdict',(flip?'Black':'White')+' to move');const previous=results.get(number);
 text('study-detail',previous?'First result: '+previous.status+'. Practice again without changing your report.':'Find the best move.');
 updateProgress();controls();preloadNext();
}
function navigate(n){if(!cycle||!Number.isInteger(n)||n<1||n>cycle.total||n===number)return;run(async()=>{stopClock();try{await checkpoint();await loadPuzzle(n)}catch(e){startClock();throw e}});}
byId('study-prev').onclick=()=>navigate(number-1);byId('study-next').onclick=()=>navigate(number+1);
byId('study-jump').onclick=()=>navigate(Number(byId('study-number').value));byId('study-number').onkeydown=e=>{if(e.key==='Enter')navigate(Number(e.target.value))};
byId('study-back').onclick=()=>run(async()=>{stopClock();await checkpoint();stopBoard();prefetched=null;study=null;cycle=null;show('study-workspace',false);const d=await api();books=d.studies;show('study-library',true);renderBooks()});
byId('study-retry').onclick=()=>run(()=>loadPuzzle(number));
byId('study-new').onclick=()=>{if(!cycle.completed_at&&!confirm('Start a new cycle? Your unfinished cycle will remain available.'))return;run(async()=>{stopClock();await checkpoint();await openCycle(await api(study.id+'/cycles','POST',{}));})};
byId('study-cycles').onchange=e=>{const id=e.target.value;run(async()=>{stopClock();await checkpoint();await openCycle(await api(study.id+'/cycles/'+id));})};
byId('study-reset').onclick=()=>{if(!confirm('Permanently delete all your training cycles and reports for this study?'))return;run(async()=>{await api(study.id+'/cycles','DELETE',{confirm:'RESET'});await openCycle(await api(study.id+'/cycles','POST',{}));})};
function moveUci(u){return g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});}
function advance(node){
 const m=moveUci(node.uci);if(!m)throw Error('Invalid recorded solution.');played.push(node.uci);reviewIndex=played.length;last=[m.from,m.to];window.boardSound?.(m);tree=node.moves;return m;
}
function play(from,to,promotion){
 if(!g||done||puzzleWaiting||busy||pendingResult)return;
 const legal=g.moves({square:from,verbose:true}).filter(m=>m.to===to);if(!legal.length)return;
 if(!promotion&&legal.some(m=>m.promotion)){
  const dialog=byId('promotion-dialog');
  dialog.querySelectorAll('[data-promotion]').forEach(b=>{b.disabled=!legal.some(m=>m.promotion===b.dataset.promotion);b.onclick=()=>{dialog.close();play(from,to,b.dataset.promotion)}});
  dialog.showModal();return;
 }
 const u=from+to+(promotion||''),node=tree.find(x=>x.uci===u);sel=null;hintSq=null;boardMarks=[];userBoardMarks=[];
 if(!node){
  const m=moveUci(u);if(!m)return;wrong=true;stopClock();puzzleWaiting=true;last=[from,to];puzzleMoveFeedback={square:to,correct:false};window.boardSound?.(m);draw();text('study-verdict','Not quite — try again');controls();
  const epoch=generation;checkpoint().catch(e=>{if(epoch===generation)status('Could not save attempt yet: '+e.message)});
  timer=setTimeout(()=>{if(epoch!==generation)return;g.undo();puzzleWaiting=false;last=played.length?[played.at(-1).slice(0,2),played.at(-1).slice(2,4)]:null;puzzleMoveFeedback=null;draw();startClock();controls()},400);return;
 }
 const m=advance(node);puzzleMoveFeedback={square:m.to,correct:true};draw();stopClock();
 if(!tree.length){finish();return;}
 puzzleWaiting=true;controls();const epoch=generation;
 timer=setTimeout(()=>{if(epoch!==generation)return;try{advance(tree[0]);puzzleMoveFeedback=null;draw();puzzleWaiting=false;if(!tree.length)finish();else{startClock();text('study-verdict','Find the next move');controls();}}catch(e){status(e.message);puzzleWaiting=false;controls();}},350);
}
byId('study-hint').onclick=()=>{if(!tree.length||done||puzzleWaiting)return;assisted=true;hintSq=tree[0].uci.slice(0,2);sel=null;draw();text('study-detail','Look at the highlighted piece.');checkpoint().catch(e=>status('Could not save hint yet: '+e.message));};
byId('study-solution').onclick=()=>{
 if(done||puzzleWaiting)return;wrong=true;stopClock();puzzleWaiting=true;controls();sel=null;hintSq=null;puzzleMoveFeedback=null;const epoch=generation;
 text('study-verdict','Solution replay');checkpoint().catch(e=>status(e.message));
 function step(){if(epoch!==generation)return;if(!tree.length){puzzleWaiting=false;finish();return;}try{advance(tree[0]);draw();timer=setTimeout(step,550)}catch(e){status(e.message);puzzleWaiting=false;controls()}}
 step();
};
function finish(){
 if(done)return;stopClock();done=true;puzzleWaiting=false;hintSq=null;sel=null;reviewIndex=played.length;draw();
 const verdict=wrong?'incorrect':assisted?'assisted':'correct';text('study-verdict',verdict==='correct'?'Correct!':verdict==='assisted'?'Solved with assistance':'Solution completed');
 if(results.has(number)){text('study-detail','Original result preserved: '+results.get(number).status);controls();return;}
 pendingResult={status:verdict,seconds:seconds()};text('study-detail','Saving first result…');saveResult();
}
async function saveResult(){
 if(!pendingResult||busy)return;busy=true;controls();
 try{const data=await api(route('result/'+number),'POST',pendingResult);applyState(data);pendingResult=null;updateProgress();text('study-detail',cycle.completed_at?'Cycle complete! Your report is now available.':'First result saved.');status('');}
 catch(e){text('study-detail','Result not saved yet. Retry before leaving this puzzle.');status(e.message);}
 finally{busy=false;controls();}
}
byId('study-save').onclick=saveResult;
function review(n){
 if(!done||!g||n<0||n>played.length||n===reviewIndex)return;
 const board=new Chess(initialFen);let m=null;
 for(const u of played.slice(0,n))m=board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
 const oldIndex=reviewIndex;reviewIndex=n;liveReviewFrame=n===played.length?null:{position:board,last:m?[m.from,m.to]:null};
 if(n>oldIndex&&m)window.boardSound?.(m);else if(n<oldIndex){const next=played[n];if(next){const undone=board.move({from:next.slice(0,2),to:next.slice(2,4),promotion:next[4]});if(undone)window.boardSound?.(undone);board.undo();}}
 draw();controls();
}
byId('study-first').onclick=()=>review(0);byId('study-prev-move').onclick=()=>review(reviewIndex-1);byId('study-next-move').onclick=()=>review(reviewIndex+1);byId('study-last').onclick=()=>review(played.length);
function duration(n){return Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m '+n%60+'s'}
function date(s){return s?new Date(s.replace(' ','T')+'Z').toLocaleString():'—'}
function report(data){
 const {cycle:c,results:r,comparisons}=data;const stats={correct:0,incorrect:0,assisted:0};let sum=0;for(const x of r){stats[x.status]++;sum+=x.seconds}
 const accuracy=(stats.correct/c.total*100).toFixed(1)+'%',avg=(sum/c.total).toFixed(1)+'s';
 const root=byId('study-report-content');root.replaceChildren();
 const add=(tag,value,parent=root)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el};
 add('h2',study.title+' — Cycle '+c.number);add('p','Player: '+me.username);add('p','Started: '+date(c.started_at)+' · Completed: '+date(c.completed_at));
 const metrics=document.createElement('div');metrics.className='study-report-stats';root.append(metrics);
 const values=[['Total puzzles',c.total],['Correct',stats.correct],['Incorrect',stats.incorrect],['Assisted',stats.assisted],['Accuracy',accuracy],['Total solving time',duration(sum)],['Average time',avg]];
 for(const [label,value] of values){const el=document.createElement('div');add('span',label,el);add('strong',value,el);metrics.append(el)}
 add('h3','Cycle comparison');const table=document.createElement('table');table.className='study-report-table';root.append(table);
 const row=(cols,tag='td')=>{const tr=document.createElement('tr');cols.forEach(v=>add(tag,v,tr));table.append(tr)};
 row(['Cycle','Accuracy','Solving time'],'th');for(const x of comparisons)row([x.number,(x.correct/x.total*100).toFixed(1)+'%',duration(x.seconds)]);
 const missed=r.filter(x=>x.status==='incorrect').map(x=>x.puzzle);add('h3','Incorrect puzzles');add('p',missed.length?missed.join(', '):'None — well played!');
 reportLines=['Chess AnyTime | Study Arena',study.title+' - Cycle '+c.number,'Player: '+me.username,'Started: '+date(c.started_at),'Completed: '+date(c.completed_at),'',...values.map(x=>x.join(': ')),'','Cycle comparison',...comparisons.map(x=>'Cycle '+x.number+': '+(x.correct/x.total*100).toFixed(1)+'%, '+duration(x.seconds)),'','Incorrect puzzles:',...(missed.length?missed.join(', ').match(/.{1,88}(?:,|$)|.{1,88}/g):['None'])];
 show('study-workspace',false);show('study-report-view',true);
}
byId('study-report').onclick=()=>run(async()=>{stopClock();report(await api(route('report')))});
byId('study-report-close').onclick=()=>{show('study-report-view',false);show('study-workspace',true);startClock();};
byId('study-print').onclick=()=>{
 const clean=s=>String(s).normalize('NFKD').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,x=>'\\'+x);
 const lines=reportLines.flatMap(line=>String(line).match(/.{1,88}/g)||['']);
 const pages=[];for(let i=0;i<lines.length;i+=44)pages.push(lines.slice(i,i+44));
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const kids=[];
 for(const page of pages){
  const p=objects.length+1,stream=p+1;kids.push(p+' 0 R');
  const content='BT /F1 11 Tf 48 790 Td 16 TL '+page.map((line,i)=>(i?'T* ':'')+'('+clean(line)+') Tj').join('\n')+' ET';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+stream+' 0 R >>','<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream');
 }
 objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+pages.length+' >>';
 let pdf='%PDF-1.4\n',offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=study.id+'-cycle-'+cycle.number+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopClock();checkpoint().catch(()=>{});}else startClock();});
setInterval(()=>{if(g&&!done&&!document.hidden&&!busy)checkpoint().catch(()=>{});},30000);
document.addEventListener('lichess-session-change',()=>{if(!me||!lichessToken){clearState();show('study-login',true);status('');}else if(!study&&!busy)boot()});
byId('study-reconnect').onclick=()=>boot();
window.addEventListener('DOMContentLoaded',boot);
