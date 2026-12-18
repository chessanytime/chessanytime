let revisionPractice=null;
let studyMoveAttempts=[];
// Study Arena uses the same board renderer as Puzzle Arena, but its own independent training state.
let g=null,cur=null,sel=null,last=null,flip=false,done=true,hintSq=null,puzzleWaiting=false;
let puzzlePremove=null,studyReplyPending=false;
let boardMarks=[],userBoardMarks=[],activeGesture=null,puzzleMoveFeedback=null,liveReviewFrame=null;
let studySession=null,studySessionToken=null,books=[],filter='all',study=null,cycle=null,results=new Map();
let activePart=null,unavailablePosition=false;
let number=1,tree=[],initialFen='',played=[],wrong=false,assisted=false,elapsed=0,clockStart=0,reviewIndex=0;
let generation=0,timer=null,busy=false,pendingResults=new Map(),saving=null,saveFailed=false,coverUrls=[];
const byId=id=>document.getElementById(id);
const show=(id,value)=>byId(id).hidden=!value;
const text=(id,value)=>byId(id).textContent=value;
const apiBase=new URL('https://chessanytime-study.sos-shubham.workers.dev/study-api/');
function status(message='',retry=false){text('study-status',message);show('study-reconnect',retry)}
const SESSION_CACHE='caStudySessionV2';
let exchangePending=null,exchangeToken=null,sessionExpires=0,positionCheckpoint=false,prefetched=null;
const checkpointJobs=new Map();
let studyRetryTimer=null,studyRetryDelay=1500,studyRecovering=false;
function scheduleStudyRecovery(){
 if(studyRetryTimer!==null||document.hidden||navigator.onLine===false||!lichessToken)return;
 studyRetryTimer=setTimeout(()=>{studyRetryTimer=null;void recoverStudyConnection();},studyRetryDelay);
 studyRetryDelay=Math.min(30000,studyRetryDelay*2);
}
function clearStudyRetry(){clearTimeout(studyRetryTimer);studyRetryTimer=null;studyRetryDelay=1500;}
// Cache only the authorized bookshelf and small cover thumbnails within this tab.
// All puzzle access and results still go through the authenticated Worker.
const SHELF_CACHE='caStudyBookshelfV1',SHELF_TTL=5*60*1000,COVER_TTL=15*60*1000;
let shelfCache=null,shelfOwner=null,shelfRevision=0;
const coverPending=new Map();
function clearShelfCache(){
 shelfRevision++;shelfCache=null;shelfOwner=null;coverPending.clear();
 try{sessionStorage.removeItem(SHELF_CACHE)}catch{}
}
function persistShelf(){
 if(!shelfCache)return;
 try{sessionStorage.setItem(SHELF_CACHE,JSON.stringify(shelfCache))}catch{}
}
async function restoreShelf(owner){
 const tag=await fingerprint(owner);
 if(owner!==lichessToken||!me)return false;
 let saved=null;try{saved=JSON.parse(sessionStorage.getItem(SHELF_CACHE)||'null')}catch{}
 if(shelfOwner===owner&&shelfCache?.tag===tag)return true;
 if(saved?.tag!==tag){clearShelfCache();saved=null;}
 shelfOwner=owner;
 shelfCache={tag,savedAt:0,data:null,covers:{},...(saved?.tag===tag?saved:{})};
 if(!shelfCache.covers||typeof shelfCache.covers!=='object')shelfCache.covers={};
 return true;
}
function shelfFresh(){
 return shelfCache?.data&&Array.isArray(shelfCache.data.studies)&&Date.now()-shelfCache.savedAt>=0&&Date.now()-shelfCache.savedAt<SHELF_TTL;
}
function saveShelf(data){
 if(!shelfCache||shelfOwner!==lichessToken)return;
 shelfCache.data=data;shelfCache.savedAt=Date.now();
 const ids=new Set(data.studies.filter(b=>b.cover).map(b=>b.id));
 for(const id of Object.keys(shelfCache.covers))if(!ids.has(id))delete shelfCache.covers[id];
 persistShelf();
}
function cachedCover(id){
 if(shelfOwner!==lichessToken)return null;
 const c=shelfCache?.covers?.[id];
 return c&&Date.now()-c.at>=0&&Date.now()-c.at<COVER_TTL&&typeof c.src==='string'&&c.src.startsWith('data:image/jpeg;base64,')?c.src:null;
}
async function smallCover(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,480/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");ctx.fillStyle='#142238';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const src=canvas.toDataURL('image/jpeg',0.82);
  return src.startsWith('data:image/jpeg;base64,')&&src.length<250000?src:null;
 }finally{URL.revokeObjectURL(url);}
}
async function getCover(book){
 const cached=cachedCover(book.id);if(cached)return {src:cached};
 const owner=lichessToken,cache=shelfCache,key=book.id;
 if(coverPending.has(key))return coverPending.get(key);
 const work=(async()=>{
  const blob=await api(book.id+'/cover','GET',undefined,true);
  if(owner!==lichessToken||cache!==shelfCache)return null;
  let src=null;try{src=await smallCover(blob)}catch{}
  if(owner!==lichessToken||cache!==shelfCache)return null;
  if(src&&cache){
   cache.covers[key]={src,at:Date.now()};
   const entries=Object.entries(cache.covers).sort((a,b)=>b[1].at-a[1].at);
   let size=0;for(const [id,c] of entries){size+=c.src.length;if(size>2000000)delete cache.covers[id];}
   persistShelf();
  }
  return src?{src}:{blob};
 })();
 coverPending.set(key,work);
 try{return await work}finally{if(coverPending.get(key)===work)coverPending.delete(key);}
}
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
  const response=await fetch(new URL('session',apiBase),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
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
async function requestStudy(path='',method='GET',data,raw=false){
 const ownerToken=lichessToken;
 const send=session=>fetch(new URL(path,apiBase),{method,headers:{Authorization:'Bearer '+session,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
 let used=await exchange();
 if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
 let r=await send(used);
 if(r.status===401){
  if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
  if(studySession===used){forgetSession();used=await exchange(true)}else used=await exchange();
  r=await send(used);
 }
 if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
 if(!r.ok){const e=await r.json().catch(()=>null);const error=Error(e?.error||'Study Arena is awaiting Cloudflare backend activation.');error.status=r.status;throw error;}
 const payload=await (raw?r.blob():r.json());
 if(lichessToken!==ownerToken)throw Error('Your login changed. Please retry.');
 return payload;
}
async function api(...args){
 const connection=globalThis.caPuzzleConnection;
 try{const data=await requestStudy(...args);connection?.report('library','online');return data;}
 catch(error){if(connection?.transient(error)){connection.report('library','reconnecting');if(!args[3])scheduleStudyRecovery();}throw error;}
}
const route=(suffix='')=>study.id+'/cycles/'+cycle.id+(suffix?'/'+suffix:'');
// A route is a pointer, never an authorization grant. All content is rechecked by the API.
function studyRoute(){
 const q=new URLSearchParams(location.search),book=q.get('book'),part=q.get('part'),puzzle=Number(q.get('puzzle'));
 return /^[a-z0-9][a-z0-9_-]{0,79}$/.test(book||'')?{book,part:part==='all'?'all':/^[1-9]\d{0,4}$/.test(part||'')?part:null,puzzle:Number.isInteger(puzzle)&&puzzle>0&&puzzle<=20000?puzzle:null}:null;
}
function resumeKey(){return 'caStudyResume:'+String(me?.id||'').toLowerCase()}
function readResume(){try{return JSON.parse(localStorage.getItem(resumeKey())||'null')}catch{return null}}
function setStudyRoute(view,push=false){
 const url=new URL(location.href);url.search='';url.hash='';
 if(view?.book){url.searchParams.set('book',view.book);if(view.part)url.searchParams.set('part',view.part);if(view.puzzle)url.searchParams.set('puzzle',String(view.puzzle));}
 if(url.href!==location.href)history[push?'pushState':'replaceState']({caStudy:true,depth:view?.book?Math.max(0,Number(history.state?.depth)||0)+(push?1:0):0},'',url.href);
 if(view?.book&&view.puzzle&&cycle&&!revisionPractice){try{localStorage.setItem(resumeKey(),JSON.stringify({...view,cycle:cycle.id}))}catch{}}
}
function renderContinue(){
 const root=byId('study-continue');root.replaceChildren();
 const saved=readResume(),book=books.find(b=>b.id===saved?.book&&b.cycles?.[0]?.id===saved.cycle&&!b.cycles[0].completed_at)||books.find(b=>b.cycles?.[0]&&!b.cycles[0].completed_at);
 root.hidden=!book;if(!book)return;
 const latest=book.cycles[0],info=document.createElement('div'),label=document.createElement('small'),title=document.createElement('strong'),detail=document.createElement('span'),button=document.createElement('button');
 label.textContent='CONTINUE LEARNING';title.textContent=book.title;detail.textContent=(latest.attempted||0)+' / '+book.total+' attempted · Puzzle '+latest.current_puzzle;
 info.append(label,title,detail);button.className='study-primary';button.type='button';button.textContent='Continue study →';
 button.onclick=()=>openStudy(book,saved?.book===book.id&&saved.cycle===latest.id?saved:{book:book.id,part:'all',puzzle:latest.current_puzzle});root.append(info,button);
}
function localCheckpointKey(n=number){return 'caStudyCheckpoint:'+String(me?.id||'').toLowerCase()+':'+cycle.id+':'+n}
function readLocalCheckpoint(n){
 const key=localCheckpointKey(n);let tab=null,durable=null;
 try{tab=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
 try{durable=JSON.parse(localStorage.getItem(key)||'null')}catch{}
 return tab||durable?{...durable,...tab,wrong:!!(tab?.wrong||durable?.wrong),assisted:!!(tab?.assisted||durable?.assisted),seconds:Math.max(tab?.seconds||0,durable?.seconds||0)}:null;
}
function persistCheckpoint(){
 if(revisionPractice||!study||!cycle||!g||results.has(number)||done)return;
 const key=localCheckpointKey(),previous=readLocalCheckpoint(number),data={wrong:!!(wrong||previous?.wrong),assisted:!!(assisted||previous?.assisted),seconds:Math.max(seconds(),previous?.seconds||0),attempts:studyMoveAttempts.slice(),played:played.slice(),flip:typeof flip==="boolean"?flip:undefined,hintSq:typeof hintSq==="string"?hintSq:null};
 try{sessionStorage.setItem(key,JSON.stringify(data))}catch{}
 // Durable grading flags only; restricted puzzle content stays in the authorized tab.
 try{localStorage.setItem(key,JSON.stringify({wrong:data.wrong,assisted:data.assisted,seconds:data.seconds}))}catch{}
}
function reviewSnapshotKey(n=number){return localCheckpointKey(n)+':review'}
function saveReviewSnapshot(){if(!study||!cycle||revisionPractice||!g)return;try{sessionStorage.setItem(reviewSnapshotKey(),JSON.stringify({played:played.slice(),wrong,assisted,flip,done:!!done,reviewIndex}));}catch{}}
function readReviewSnapshot(n){try{return JSON.parse(sessionStorage.getItem(reviewSnapshotKey(n))||'null')}catch{return null}}
function clearCheckpoint(n){try{sessionStorage.removeItem(localCheckpointKey(n));localStorage.removeItem(localCheckpointKey(n))}catch{}}

function stopClock(){if(clockStart){elapsed+=Math.max(0,performance.now()-clockStart);clockStart=0;}}
function startClock(){if(!done&&!puzzleWaiting&&!document.hidden&&!clockStart)clockStart=performance.now();}
function seconds(){return Math.min(86400,Math.floor((elapsed+(clockStart?performance.now()-clockStart:0))/1000))}
function stopBoard(){show('study-analyze',false);byId('study-analyze').disabled=true;unavailablePosition=false;text('study-chapter-name','');show('study-chapter-name',false);generation++;clearTimeout(timer);document.getElementById('promotion-dialog').close();stopClock();done=true;puzzleWaiting=false;studyReplyPending=false;puzzleClearPremove();g=null;cur=null;sel=null;last=null;hintSq=null;activeGesture=null;boardMarks=[];userBoardMarks=[];puzzleMoveFeedback=null;liveReviewFrame=null;clearGhost();draw()}
function releaseCovers(){coverUrls.forEach(URL.revokeObjectURL);coverUrls=[];}
function clearState(){clearStudyRetry();checkpointJobs.clear();revisionPractice=null;clearShelfCache();forgetSession();prefetched=null;positionCheckpoint=false;stopBoard();study=null;cycle=null;activePart=null;pendingResults=new Map();saving=null;saveFailed=false;books=[];results.clear();releaseCovers();byId('study-books').replaceChildren();show('study-library',false);show('study-parts-view',false);show('study-workspace',false);show('study-report-view',false);}
function displayShelf(data){
 positionCheckpoint=data.features?.positionCheckpoint===true;books=data.studies;
 show('study-library',true);show('study-parts-view',false);show('study-workspace',false);show('study-report-view',false);renderBooks();
}
async function refreshShelf(owner,revision){
 try{
  const data=await api();
  if(owner!==lichessToken||revision!==shelfRevision||study)return;
  if(!Array.isArray(data.studies))throw Error('Invalid study bookshelf.');
  const changed=JSON.stringify(books)!==JSON.stringify(data.studies);
  saveShelf(data);
  if(changed||byId('study-library').hidden)displayShelf(data);
  else positionCheckpoint=data.features?.positionCheckpoint===true;
  status('');
 }catch(e){
  if(owner!==lichessToken||revision!==shelfRevision||study)return;
  if(e.status===401||e.status===403){clearState();show('study-library',false);status(e.message,true);return;}
  status(byId('study-library').hidden?e.message:'Showing saved bookshelf. Could not refresh: '+e.message,true);
 }
}
async function boot(){
 if(busy||study)return;busy=true;let released=false;
 try{
  await lichessReady;
  if(!me||!lichessToken){clearState();byId('study-login').querySelector('a').href=caStudyLoginHref();show('study-login',true);status('');return;}
  const owner=lichessToken;
  if(!await restoreShelf(owner))return;
  const revision=++shelfRevision;
  show('study-login',false);
  const target=studyRoute();
  if(target){
   status('Restoring your study…');const data=await api();
   if(owner!==lichessToken||revision!==shelfRevision)return;
   if(!Array.isArray(data.studies))throw Error('Invalid study bookshelf.');
   saveShelf(data);books=data.studies;positionCheckpoint=data.features?.positionCheckpoint===true;
   const book=books.find(b=>b.id===target.book);
   busy=false;released=true;
   if(book){await openStudy(book,target);return;}
   setStudyRoute(null);displayShelf(data);status('This study is no longer available.');return;
  }
  if(shelfFresh()){displayShelf(shelfCache.data);status('');}
  else status('Loading your study bookshelf…');
  // Release the UI immediately after the cached view is available.
  busy=false;released=true;
  await refreshShelf(owner,revision);
 }catch(e){status(e.message,true);}
 finally{if(!released)busy=false;}
}
function matches(book,selected=filter){
 const cycles=book.cycles||[];
 if(selected==='assigned')return book.assigned;
 if(selected==='progress')return cycles.some(c=>!c.completed_at);
 if(selected==='completed')return cycles.some(c=>c.completed_at);
 return true;
}
function attemptLabel(n){
 const suffix=n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');
 return n+suffix+' attempt';
}
function completedAttempts(cycles=[]){
 return cycles.filter(c=>c.completed_at).slice().sort((a,b)=>a.number-b.number);
}
function attemptAccuracy(c){
 const graded=c.total-(c.unavailable||0);return Number.isInteger(c.correct)&&Number.isInteger(c.total)&&graded>0&&c.correct>=0&&c.correct<=graded?String(Number((100*c.correct/graded).toFixed(1)))+'%':null;
}
function renderBookAttempts(book,root){
 const completed=completedAttempts(book.cycles);
 if(!completed.length)return;
 const drawAttempts=()=>{
  root.replaceChildren();
  const select=document.createElement('select');select.className='study-attempt-select';select.setAttribute('aria-label','Completed attempt accuracy for '+book.title);
  for(const c of [...completed].sort((a,b)=>b.number-a.number)){const opt=document.createElement('option');opt.value=String(c.number);opt.textContent=attemptLabel(c.number)+' · '+(attemptAccuracy(c)||'—');select.append(opt);}
  root.append(select);
 };
 drawAttempts();
 // Older Workers have no aggregated correct count. One authorized report supplies
 // the completed-cycle comparison, so older deployed versions still work.
 if(completed.some(c=>!Number.isInteger(c.correct))){
  api(book.id+'/cycles/'+completed.at(-1).id+'/report').then(data=>{
   if(!root.isConnected)return;
   const counts=new Map((data.comparisons||[]).map(c=>[c.number,c]));
   for(const c of completed)if(counts.has(c.number)){const match=counts.get(c.number);c.correct=match.correct;c.unavailable=match.unavailable||0;}
   drawAttempts();
  }).catch(()=>{});
 }
}
function renderBooks(){
 renderContinue();releaseCovers();const list=byId('study-books');list.replaceChildren();
 const visible=books.filter(b=>matches(b));
 text('study-library-summary',books.length+' '+(books.length===1?'study':'studies')+' available');
 document.querySelectorAll('[data-count]').forEach(el=>{el.textContent=books.filter(b=>matches(b,el.dataset.count)).length});
 if(!visible.length){const empty=document.createElement('div');empty.className='study-empty';const icon=document.createElement('div');icon.textContent='♞';icon.setAttribute('aria-hidden','true');const h=document.createElement('h3');h.textContent=books.length?'No studies in this category':'Your bookshelf is empty';const p=document.createElement('p');p.textContent=books.length?'Try another filter to find your studies.':'No studies have been published for your account yet.';empty.append(icon,h,p);list.append(empty);return;}
 const make=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el};
 for(const book of visible){
  const card=make('article','study-book');
  const cover=make('button','study-cover',book.title);cover.type='button';cover.setAttribute('aria-label','Open '+book.title);cover.onclick=()=>openStudy(book);card.append(cover);
  const paintCover=src=>{const img=document.createElement('img');img.alt='Cover of '+book.title;img.src=src;cover.replaceChildren(img)};
  if(book.cover){
   const cached=cachedCover(book.id);
   if(cached)paintCover(cached);
   else getCover(book).then(value=>{if(!value||!cover.isConnected)return;if(value.src)paintCover(value.src);else{const url=URL.createObjectURL(value.blob);coverUrls.push(url);paintCover(url)}}).catch(()=>{});
  }
  const content=make('div','study-book-body');card.append(content);
  const latest=book.cycles?.[0],count=latest?.attempted||0,pct=Math.round(count/book.total*100);
  const badge=make('span','study-book-badge',latest?.completed_at?'Completed':latest?'In progress':book.assigned?'Assigned':'Ready to train');badge.dataset.state=latest?.completed_at?'completed':latest?'progress':'ready';content.append(badge);
  const heading=make('h3'),titleButton=make('button','study-book-title',book.title);titleButton.type='button';titleButton.onclick=()=>openStudy(book);heading.append(titleButton);content.append(heading);
  content.append(make('p','study-book-meta',book.total.toLocaleString()+' puzzles'+(studyParts(book).length?' · '+studyParts(book).length+' parts':'')+(book.assigned?' · Assigned to you':'')));
  if(typeof book.ratingLevel==='string'&&book.ratingLevel.trim())content.append(make('p','study-book-rating','Rating level: '+book.ratingLevel));
  const attempts=make('div','study-book-attempts');content.append(attempts);renderBookAttempts(book,attempts);
  if(book.description)content.append(make('p','study-description',book.description));
  const line=make('div','study-book-progress-label');line.append(make('span','',count+' / '+book.total+' attempted'),make('strong','',pct+'%'));content.append(line);
  const progress=document.createElement('progress');progress.max=book.total;progress.value=count;progress.setAttribute('aria-label','Study progress');content.append(progress);
  const button=make('button','study-primary',latest?.completed_at?'Open study':latest?'Continue study':'Start study');button.onclick=()=>openStudy(book);content.append(button);list.append(card);
 }
}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderBooks()});
async function run(action,allowPending=false){
 if(busy||(!allowPending&&pendingResults.size)||saveFailed||puzzleWaiting)return;busy=true;status('');
 try{await action()}catch(e){status(e.message,!study);text('mt',e.message);}
 finally{busy=false;controls();}
}
async function openStudy(book,resume=null){
 await run(async()=>{
  const owner=lichessToken;shelfRevision++;study=book;
  try{
   const history=await api(book.id+'/cycles');if(owner!==lichessToken)return;study={...book,...history.study,cycles:history.cycles};const current=history.cycles[0];
   const state=current?await api(book.id+'/cycles/'+current.id):await api(book.id+'/cycles','POST',{});
   if(owner!==lichessToken)return;
   if(!studyRoute())setStudyRoute({book:book.id},true);await openCycle(state,resume);
  }catch(e){if(owner!==lichessToken)return;study=null;cycle=null;activePart=null;stopBoard();show('study-workspace',false);show('study-parts-view',false);show('study-library',true);renderBooks();status(e.message,true);throw e;}
 });
}
function applyState(data){cycle=data.cycle;results=new Map(data.results.map(x=>[x.puzzle,x]));}
// Parts are contiguous ranges in the original PGN numbering, sharing a single cycle.
function studyParts(book){
 const total=book.total,parts=book.parts;
 if(Array.isArray(parts)&&parts.length>0&&parts.every((p,i)=>p&&typeof p.title==='string'&&p.title.trim()&&Number.isInteger(p.start)&&Number.isInteger(p.end)&&p.start===(i?parts[i-1].end+1:1)&&p.end>=p.start&&p.end<=total)&&parts.at(-1).end===total)return parts;
 // An untagged book is always one collection, regardless of size.
 return [];
}
function rangeCount(part,confirmed){let count=0;for(let n=part.start;n<=part.end;n++)if(confirmed.has(n))count++;return count;}
function firstInRange(part,confirmed,current=part.start){
 const size=part.end-part.start+1,from=current>=part.start&&current<=part.end?current:part.start;
 for(let i=0;i<size;i++){const n=part.start+(from-part.start+i)%size;if(!confirmed.has(n))return n;}
 return null;
}
// Sequential order, wrapping to skipped/unattempted puzzles within the chosen range.
function nextUnattempted(current,total,confirmed,pending=new Map(),start=1,end=total){
 const size=end-start+1;
 for(let offset=1;offset<size;offset++){const n=start+(current-start+offset)%size;if(!confirmed.has(n)&&!pending.has(n))return n;}
 return null;
}
function nextTarget(){if(revisionPractice)return revisionPractice.puzzles[revisionPractice.index+1]??null;return cycle?nextUnattempted(number,cycle.total,results,pendingResults,activePart?.start||1,activePart?.end||cycle.total):null}
function partComplete(){return !revisionPractice&&!!activePart&&rangeCount(activePart,results)===activePart.end-activePart.start+1;}
function complete(){return !revisionPractice&&!!cycle?.completed_at&&results.size===cycle.total&&!pendingResults.size}
function queueKey(){return 'caStudyPending:'+String(me?.id||me?.username||'').toLowerCase()+':'+cycle.id}
function persistQueue(){
 const key=queueKey();
 try{if(pendingResults.size)sessionStorage.setItem(key,JSON.stringify([...pendingResults]));else sessionStorage.removeItem(key)}catch{}
 try{if(pendingResults.size)localStorage.setItem(key,JSON.stringify([...pendingResults].map(([n,r])=>[n,{status:r.status,seconds:r.seconds}])));else localStorage.removeItem(key)}catch{}
}
function restoreQueue(){
 pendingResults=new Map();saveFailed=false;
 for(const storage of [localStorage,sessionStorage])try{for(const [n,value] of JSON.parse(storage.getItem(queueKey())||'[]'))if(Number.isInteger(n)&&n>=1&&n<=cycle.total&&!results.has(n)&&['correct','incorrect','assisted','unavailable'].includes(value?.status)&&Number.isFinite(value.seconds))pendingResults.set(n,value)}catch{}
 persistQueue();
}
function renderParts(){
 if(study&&!revisionPractice)setStudyRoute({book:study.id});
 const list=byId('study-parts-list');list.replaceChildren();
 text('study-parts-title',study.title);text('study-parts-summary',results.size+' / '+cycle.total+' puzzles attempted · '+Math.round(results.size/cycle.total*100)+'% complete');
 const add=(part,label,whole=false)=>{
  const button=document.createElement('button');button.type='button';button.className='study-part-card'+(whole?' study-part-whole':'');
  const count=rangeCount(part,results),total=part.end-part.start+1,finished=count===total;
  const title=document.createElement('strong');title.textContent=label;
  const details=document.createElement('span');details.textContent=(whole?'All puzzles':'Puzzles '+part.start+'–'+part.end)+' · '+count+' / '+total+' attempted';
  const bar=document.createElement('progress');bar.max=total;bar.value=count;bar.setAttribute('aria-label',label+' progress');
  const action=document.createElement('span');action.className='study-part-action';action.textContent=finished?'Completed ✓':count?'Continue →':'Start →';
  button.append(title,details,bar,action);button.disabled=finished;button.onclick=()=>run(()=>startPart(whole?null:part));list.append(button);
 };
 add({start:1,end:cycle.total},'Whole book',true);
 for(const part of studyParts(study))add(part,part.title);
 show('study-library',false);show('study-workspace',false);show('study-report-view',false);show('study-parts-view',true);
}
async function startPart(part){
 const range=part||{start:1,end:cycle.total},n=firstInRange(range,results,cycle.current_puzzle);
 if(n===null)return;
 activePart=part;prefetched=null;
 setStudyRoute({book:study.id,part:part?String(part.start):'all',puzzle:n},true);
 show('study-parts-view',false);show('study-workspace',true);
 try{await loadPuzzle(n);updateProgress();controls();}catch(e){stopBoard();activePart=null;renderParts();throw e;}
}
async function openCycle(state,resume=null){
 stopBoard();prefetched=null;activePart=null;applyState(state);number=cycle.current_puzzle;restoreQueue();
 show('study-library',false);show('study-parts-view',false);show('study-report-view',false);show('study-workspace',true);
 text('study-title',String(study.title||'').replace(/_/g,' '));
 if(pendingResults.size)await saveResults();
 if(saveFailed){updateProgress();controls();return;}
 if(complete()){setStudyRoute({book:study.id});updateProgress();controls();return;}
 const parts=studyParts(study);
 if(parts.length){
  // A regrouped study may have different part starts. Route by the immutable
  // puzzle number first, then by the old part-start marker if no puzzle was saved.
  const savedNumber=Number.isInteger(resume?.puzzle)&&resume.puzzle>=1&&resume.puzzle<=cycle.total?resume.puzzle:Number(resume?.part);
  const part=resume?.part==='all'?null:parts.find(p=>savedNumber>=p.start&&savedNumber<=p.end)||parts.find(p=>String(p.start)===resume?.part);
  if((resume?.part||resume?.puzzle)&&(part||resume?.part==='all')){activePart=part;const range=part||{start:1,end:cycle.total};const desired=resume.puzzle>=range.start&&resume.puzzle<=range.end?resume.puzzle:cycle.current_puzzle;const n=resume.puzzle>=range.start&&resume.puzzle<=range.end?resume.puzzle:firstInRange(range,results,desired);if(n!==null){await loadPuzzle(n);updateProgress();return;}}
  renderParts();return;
 }
 if(resume?.puzzle>=1&&resume.puzzle<=cycle.total)number=resume.puzzle;
 else if(results.has(number))number=nextTarget()||number;
 await loadPuzzle(number);updateProgress();
}
function skippedSet(){try{return new Set(JSON.parse(localStorage.getItem(queueKey()+':skipped')||'[]'))}catch{return new Set()}}
function markSkipped(n){if(!cycle||results.has(n)||revisionPractice)return;try{const set=skippedSet();set.add(n);localStorage.setItem(queueKey()+':skipped',JSON.stringify([...set]));}catch{}}
function updateProgress(){
 if(revisionPractice){text('study-puzzle-label','Revision '+(revisionPractice.index+1)+' of '+revisionPractice.puzzles.length);return;}
 if(!cycle)return;
 const total=cycle.total,count=results.size;byId('study-progress').max=total;byId('study-progress').value=count;
 text('study-percent',Math.round(count/total*100)+'%');
 text('study-count',count+' / '+total+' attempted');
 text('study-attempted',String(count));text('study-remaining',String(total-count));
 text('study-puzzle-label',cycle.completed_at?'Study completed':'Puzzle '+number+' of '+total);
 const skips=skippedSet(),stats={correct:0,incorrect:0,assisted:0,unavailable:0};
 for(const r of results.values())if(r.status in stats)stats[r.status]++;
 const skipped=[...skips].filter(n=>!results.has(n)).length;
 text('study-result-summary',stats.correct+' correct · '+stats.incorrect+' incorrect · '+stats.assisted+' assisted · '+skipped+' skipped'+(stats.unavailable?' · '+stats.unavailable+' ungraded':''));
 const input=byId('study-jump-number');input.min=activePart?.start||1;input.max=activePart?.end||cycle.total;input.value=number;
 const indicator=byId('study-jump-status');indicator.textContent=results.get(number)?.status|| (skips.has(number)?'Skipped':'Unattempted');
 show('study-part-progress',!!activePart);if(activePart){const partTotal=activePart.end-activePart.start+1,partCount=rangeCount(activePart,results);text('study-part-name',activePart.title);text('study-part-count',partCount+' / '+partTotal+' attempted');byId('study-part-bar').max=partTotal;byId('study-part-bar').value=partCount;}
 if(!study.cycles)study.cycles=[];
 let c=study.cycles.find(x=>x.id===cycle.id);if(!c){c={...cycle};study.cycles.unshift(c);}
 c.attempted=count;c.completed_at=cycle.completed_at;
}
// Always analyse the original puzzle position, independent of moves, replay or board flips.
function studyAnalysisUrl(){
 if(!g||unavailablePosition)return null;
 const fen=String(initialFen||'').trim().replace(/\s+/g,' ');
 if(!/^[prnbqkPRNBQK1-8/]+ [wb] (?:[KQkq]+|-) (?:[a-h][36]|-) \d+ \d+$/.test(fen))return null;
 return 'https://lichess.org/analysis/'+fen.replace(/ /g,'_')+'?color='+(fen.split(' ')[1]==='b'?'black':'white');
}
function studyCanAnalyze(){
 return !!g&&!unavailablePosition&&(wrong||done)&&!!studyAnalysisUrl();
}
function controls(){
 const finished=complete(),hasBoard=!!g;
 const canAnalyze=studyCanAnalyze();
 show('study-analyze',canAnalyze);byId('study-analyze').disabled=!canAnalyze;
 show('study-board-panel',hasBoard||!finished);show('study-play-card',hasBoard||!finished);
 show('study-completion',finished);
 show('study-part-completion',!finished&&partComplete());
 show('study-choose-part',!revisionPractice&&!!study&&studyParts(study).length>0&&!finished);
 byId('study-choose-part').disabled=busy||pendingResults.size>0||puzzleWaiting||saveFailed;
 byId('study-part-next').disabled=byId('study-choose-part').disabled;
 byId('st').classList.toggle('ok',done&&!!g&&!unavailablePosition&&!wrong&&!assisted);byId('st').classList.toggle('no',done&&!!g&&!unavailablePosition&&wrong);
 const blocked=busy||saveFailed||!g||puzzleWaiting, target=nextTarget();
 show('study-navigator',!revisionPractice&&!!cycle&&!finished&&hasBoard);
 byId('study-jump-go').disabled=blocked||pendingResults.size>0;
 byId('study-jump-number').disabled=byId('study-jump-go').disabled;
 const needsReview=unavailablePosition&&!results.has(number)&&!pendingResults.has(number);
 text('practice-next',needsReview?'Next · ungraded →':'Next Puzzle →');
 byId('study-back').disabled=busy||pendingResults.size>0||puzzleWaiting;
 show('practice-next',done&&hasBoard&&!finished&&(target!==null||needsReview));
 byId('practice-next').disabled=blocked;
 show('study-skip',!done&&hasBoard&&target!==null);
 byId('study-skip').disabled=blocked;
 show('study-help',!done&&hasBoard);
 byId('bh').disabled=blocked||done;
 byId('practice-giveup').disabled=blocked||done;
 show('study-retry',done&&hasBoard&&!finished&&!unavailablePosition&&!pendingResults.has(number));byId('study-retry').disabled=busy||saveFailed;
 show('study-save',saveFailed);byId('study-save').disabled=!!saving;
 for(const id of ['study-first','study-prev-move'])byId(id).disabled=!done||!g||reviewIndex<=0;
 for(const id of ['study-next-move','study-last'])byId(id).disabled=!done||!g||reviewIndex>=played.length;
 if(revisionPractice){show('practice-next',done&&hasBoard);text('practice-next',target===null?'Finish revision':'Next mistake →');show('study-skip',!done&&hasBoard);show('study-retry',done&&hasBoard&&!unavailablePosition);}
 show('study-history-report',!!study&&!revisionPractice);byId('study-history-report').disabled=busy||pendingResults.size>0||puzzleWaiting;byId('study-report').disabled=busy||!finished;byId('study-new').disabled=busy||!finished;
}
async function checkpoint(){
 if(revisionPractice||!study||!cycle||!g||results.has(number)||done)return;
 persistCheckpoint();
 if(navigator.onLine===false){globalThis.caPuzzleConnection?.report('library','reconnecting');throw new TypeError('Network offline — progress saved on this device.');}
 const owner=lichessToken,path=route('checkpoint/'+number),n=number,cycleId=cycle.id;
 const saved=readLocalCheckpoint(n),body={wrong:!!(wrong||saved?.wrong),assisted:!!(assisted||saved?.assisted),seconds:Math.max(seconds(),saved?.seconds||0),attempts:studyMoveAttempts.slice()};
 const key=owner+':'+path,signature=JSON.stringify(body);
 let job=checkpointJobs.get(key);
 if(!job){job={pending:null,signature:null,sent:null};checkpointJobs.set(key,job);}
 if(job.signature===signature&&job.pending)return job.pending;
 if(!job.pending&&job.sent===signature)return;
 const previous=job.pending;
 const work=(async()=>{
  if(previous)try{await previous}catch{}
  if(lichessToken!==owner||cycle?.id!==cycleId||results.has(n))return;
  if(job.sent===signature)return;
  await api(path,'POST',body);
  job.sent=signature;
 })();
 job.signature=signature;job.pending=work;
 try{return await work}finally{
  if(job.pending===work){job.pending=null;job.signature=null;}
  if(checkpointJobs.size>12)for(const [k,v] of checkpointJobs){if(!v.pending&&k!==key)checkpointJobs.delete(k);if(checkpointJobs.size<=12)break;}
 }
}
function preloadNext(){
 prefetched=null;if(revisionPractice||document.hidden||navigator.onLine===false||navigator.connection?.saveData||/^(slow-2g|2g)$/.test(navigator.connection?.effectiveType||""))return;
 const target=nextTarget();
 if(!positionCheckpoint||!cycle||target===null)return;
 const path=route('puzzle/'+target);
 // Data is not displayed until a fresh authorized position request succeeds.
 prefetched={path,promise:api(path).catch(()=>null)};
}
// A read-only board preserves even duplicate/missing kings; no chess-engine
// normalization of invalid positions or fabricated solution is necessary.
function diagramPosition(fen){
 const [placement,side]=String(fen??'').trim().split(/\s+/);
 const rows=(placement||'').split('/');
 const board=Array.from({length:8},()=>Array(8).fill(null));
 let representable=rows.length===8;
 if(representable)for(let r=0;r<8;r++){
  let f=0;for(const p of rows[r]){
   if(/^[1-8]$/.test(p)){f+=Number(p);continue;}
   if(!/^[prnbqkPRNBQK]$/.test(p)||f>=8){representable=false;break;}
   board[r][f++]={type:p.toLowerCase(),color:p===p.toUpperCase()?'w':'b'};
  }if(f!==8)representable=false;
 }
 return {representable,board:()=>representable?board:Array.from({length:8},()=>Array(8).fill(null)),turn:()=>side==='b'?'b':'w',in_check:()=>false,moves:()=>[],get:s=>representable?board[8-Number(s[1])]?.['abcdefgh'.indexOf(s[0])]:null,fen:()=>fen};
}
async function loadPuzzle(n,{fresh=false}={}){
 const path=route('puzzle/'+n);
 let data;
 if(revisionPractice){data=await api(study.id+'/cycles/'+revisionPractice.report.cycle.id+'/puzzle/'+n);data={...data,checkpoint:null};}
 else if(positionCheckpoint){
  const cached=prefetched?.path===path?prefetched.promise:null;
  prefetched=null;
  const [puzzleData,position]=await Promise.all([cached?cached.then(d=>d||api(path)):api(path),api(route('position/'+n),'POST',{})]);
  data={...puzzleData,checkpoint:position.checkpoint};
 }else{
  data=await api(path);await api(route('position/'+n),'POST',{});
 }
 stopBoard();number=n;const p=data.puzzle;initialFen=p.fen;
 const chapter=typeof p.chapterName==='string'?p.chapterName.trim():'';text('study-chapter-name',chapter);show('study-chapter-name',!!chapter);
 unavailablePosition=!!p.unavailable||!p.moves?.length;g=unavailablePosition?diagramPosition(initialFen):new Chess(initialFen);cur={side0:g.turn()};
 tree=p.moves||[];studyMoveAttempts=[];played=[];reviewIndex=0;flip=cur.side0==='b';done=unavailablePosition;
 // Explicit retries reset the board while retaining unfinished first-attempt grading.
 const practice=fresh&&results.has(n);
 const saved=!revisionPractice&&!practice?(results.has(n)?readReviewSnapshot(n):readLocalCheckpoint(n)):null;
 if(practice){data.checkpoint=null;try{sessionStorage.removeItem(reviewSnapshotKey(n))}catch{}}
 wrong=!!(data.checkpoint?.wrong||saved?.wrong);assisted=!!(data.checkpoint?.assisted||saved?.assisted);elapsed=Math.max(data.checkpoint?.seconds||0,saved?.seconds||0)*1000;clockStart=0;
 if(fresh&&!unavailablePosition){
  studyMoveAttempts=Array.isArray(saved?.attempts)?saved.attempts.slice(0,100):[];
  persistCheckpoint();
 }else if(saved&&!unavailablePosition){
  if(typeof saved.flip==='boolean')flip=saved.flip;
  studyMoveAttempts=Array.isArray(saved.attempts)?saved.attempts.slice(0,100):[];
  for(const u of Array.isArray(saved.played)?saved.played:[]){const node=tree.find(x=>x.uci===u);if(!node||!moveUci(u))break;played.push(u);tree=node.moves;last=[u.slice(0,2),u.slice(2,4)];}
  if(tree.length&&g.turn()!==cur.side0){const node=tree[0],u=node.uci;if(moveUci(u)){played.push(u);tree=node.moves;last=[u.slice(0,2),u.slice(2,4)];}}
  reviewIndex=played.length;
  if(!done&&typeof saved.hintSq==='string'&&/^[a-h][1-8]$/.test(saved.hintSq)&&tree[0]?.uci.slice(0,2)===saved.hintSq)hintSq=saved.hintSq;
 }
 if(!revisionPractice)setStudyRoute({book:study.id,part:activePart?String(activePart.start):'all',puzzle:n});
 skipMoveAnimation=true;draw();startClock();
 byId('ca-turn-piece').src='images/pieces/cburnett/'+(flip?'b':'w')+'K.svg';text('st',(flip?'Black':'White')+' to play');const previous=results.get(number);
 text('mt',previous?'First result: '+previous.status+'. Practice again without changing your report.':nextTarget()===null?(activePart?'Last remaining puzzle in this part.':'Last remaining puzzle — finish it to complete the study.') : '');
 if(unavailablePosition){text('st',p.unavailable==='invalid-position'?'Illegal position':p.unavailable==='invalid-solution'?'Invalid recorded solution':'No solution recorded');text('mt',g.representable?'View the diagram, then move on. This position is not graded.':'The supplied FEN cannot be displayed as a board. Continue without grading.');}
 if(!unavailablePosition&&played.length&&!tree.length&&!done){finish();if(Number.isInteger(saved?.reviewIndex))review(Math.max(0,Math.min(played.length,saved.reviewIndex)),true);return;}
 updateProgress();controls();preloadNext();
}
function navigate(){
 if(revisionPractice){run(async()=>{const n=nextTarget();if(n===null){await endRevision();return;}await loadPuzzle(n);revisionPractice.index++;updateProgress();},true);return;}
 if(unavailablePosition&&!results.has(number)&&!pendingResults.has(number)){pendingResults.set(number,{status:'unavailable',seconds:0});persistQueue();saveResults();controls();}
 const n=nextTarget();if(n===null)return;
 run(async()=>{stopClock();try{await checkpoint();await loadPuzzle(n)}catch(e){startClock();throw e}},true);
}
byId('practice-next').onclick=navigate;byId('study-skip').onclick=()=>{if(!done)markSkipped(number);navigate()};
byId('study-jump-number').addEventListener('input',()=>{const n=Number(byId('study-jump-number').value);text('study-jump-status',results.get(n)?.status||(skippedSet().has(n)?'Skipped':'Unattempted'))});
byId('study-jump-go').onclick=()=>{const n=Number(byId('study-jump-number').value);if(!Number.isInteger(n)||n<(activePart?.start||1)||n>(activePart?.end||cycle.total)){status('Choose a puzzle in the current part.');return;}run(async()=>{stopClock();try{await checkpoint();if(n!==number&&!done)markSkipped(number);await loadPuzzle(n,{fresh:true});}catch(e){startClock();throw e}})};
async function backToLibrary(){
 if(revisionPractice){await endRevision();return;}
 stopClock();try{await checkpoint();}catch(e){startClock();throw e;}
 // Reflect the confirmed local cycle instantly; the server refresh follows in the background.
 if(study&&cycle){
  const book=books.find(b=>b.id===study.id);
  if(book){
   const latest={...cycle,attempted:results.size,correct:[...results.values()].filter(r=>r.status==='correct').length,unavailable:[...results.values()].filter(r=>r.status==='unavailable').length};
   book.cycles=[latest,...(book.cycles||[]).filter(c=>c.id!==latest.id)].sort((a,b)=>b.number-a.number);
   if(shelfCache?.data)saveShelf({...shelfCache.data,studies:books});
  }
 }
 stopBoard();prefetched=null;study=null;cycle=null;activePart=null;
 const depth=history.state?.caStudy?Number(history.state.depth):0;
 if(depth>0){history.go(-depth);return;}
 setStudyRoute(null);
 show('study-workspace',false);show('study-parts-view',false);show('study-library',true);renderBooks();
 const revision=++shelfRevision;void refreshShelf(lichessToken,revision);
}
byId('study-back').onclick=()=>run(backToLibrary);
byId('study-parts-back').onclick=()=>run(backToLibrary);
async function chooseParts(){stopClock();try{await checkpoint();stopBoard();prefetched=null;activePart=null;setStudyRoute({book:study.id},true);renderParts()}catch(e){startClock();throw e}}
byId('study-choose-part').onclick=()=>run(chooseParts);
byId('study-part-next').onclick=()=>run(chooseParts);
byId('study-retry').onclick=()=>run(()=>loadPuzzle(number,{fresh:true}),true);
byId('study-new').onclick=()=>{if(revisionPractice||!complete())return;run(async()=>{stopClock();await openCycle(await api(study.id+'/cycles','POST',{}));})};
// The shared board renderer uses the position after the recorded reply for legal premoves.
function puzzleCanPremove(){return !!g&&!!cur&&!done&&puzzleWaiting&&studyReplyPending&&!busy&&!saveFailed&&g.turn()!==cur.side0&&!!tree[0]?.moves?.length;}
function puzzleInputPosition(){
 if(!puzzleCanPremove())return g;
 const pos=new Chess(g.fen()),u=tree[0].uci;
 return pos.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})&&pos.turn()===cur.side0?pos:null;
}
function puzzleClearPremove(){puzzlePremove=null;}
// Match Puzzle Arena: anchor the four pieces to the promotion square and extend inward.
function positionStudyPromotionChooser(dialog,to){
 const board=byId('bd'),square=board?.querySelector('.sq[data-s="'+to+'"]');
 if(!square)return false;
 const rect=square.getBoundingClientRect(),bounds=board.getBoundingClientRect(),size=rect.width;
 const fromBottom=rect.top>bounds.top+bounds.height/2;
 dialog.style.setProperty('--promotion-size',size+'px');
 dialog.style.left=rect.left+'px';
 dialog.style.top=(fromBottom?rect.bottom-size*4:rect.top)+'px';
 dialog.classList.toggle('from-bottom',fromBottom);
 return size>0;
}
function requestStudyPromotion(from,to,legal){
 const dialog=byId('promotion-dialog');
 if(!dialog||dialog.open)return;
 const epoch=generation,color=legal[0]?.color||cur?.side0||g.turn();
 if(!positionStudyPromotionChooser(dialog,to))return;
 dialog.dataset.destination=to;
 const names={q:'Queen',n:'Knight',r:'Rook',b:'Bishop'};
 for(const button of dialog.querySelectorAll('[data-promotion]')){
  const piece=button.dataset.promotion;
  button.disabled=!legal.some(move=>move.promotion===piece);
  const image=document.createElement('img');image.src='images/pieces/cburnett/'+color+piece.toUpperCase()+'.svg';image.alt='';image.draggable=false;
  button.replaceChildren(image);button.setAttribute('aria-label','Promote to '+names[piece]);button.title=names[piece];
  button.onclick=()=>{
   dialog.close();
   if(epoch===generation)play(from,to,piece);
  };
 }
 dialog.showModal();
}
function puzzleQueuePremove(from,to,promotion){
 if(!puzzleCanPremove())return false;
 const legal=puzzleInputPosition()?.moves({square:from,verbose:true}).filter(m=>m.to===to)||[];
 if(!legal.length)return false;
 if(!promotion&&legal.some(m=>m.promotion)){requestStudyPromotion(from,to,legal);return true;}
 if(!legal.some(m=>(m.promotion||undefined)===(promotion||undefined)))return false;
 puzzlePremove={from,to,promotion,generation};sel=null;draw();return true;
}
function moveUci(u){return g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});}
function advance(node){
 const m=moveUci(node.uci);if(!m)throw Error('Invalid recorded solution.');played.push(node.uci);reviewIndex=played.length;last=[m.from,m.to];window.boardSound?.(m);tree=node.moves;return m;
}
function play(from,to,promotion){
 if(typeof caAnalysisPlay==='function'&&caAnalysisPlay(from,to,promotion))return;
 if(puzzleCanPremove()){puzzleQueuePremove(from,to,promotion);return;}
 if(!g||done||puzzleWaiting||busy||saveFailed||g.turn()!==cur.side0)return;
 const legal=g.moves({square:from,verbose:true}).filter(m=>m.to===to);if(!legal.length)return;
 if(!promotion&&legal.some(m=>m.promotion)){requestStudyPromotion(from,to,legal);return;}
 if(!legal.some(m=>(m.promotion||undefined)===(promotion||undefined)))return;
 const u=from+to+(promotion||''),node=tree.find(x=>x.uci===u);sel=null;hintSq=null;boardMarks=[];userBoardMarks=[];
 if(!revisionPractice&&!results.has(number)&&studyMoveAttempts.length<100){const m=legal.find(x=>(x.promotion||'')===(promotion||''));studyMoveAttempts.push({id:crypto.randomUUID(),fen:g.fen(),uci:u,san:m.san,correct:!!node,at:Date.now()});}
 if(!node){
  const m=moveUci(u);if(!m)return;wrong=true;stopClock();puzzleWaiting=true;studyReplyPending=false;puzzleClearPremove();last=[from,to];puzzleMoveFeedback={square:to,correct:false};window.boardSound?.(m);draw();text('st','Not quite — try again');controls();
  const epoch=generation;checkpoint().catch(e=>{if(epoch===generation)status('Could not save attempt yet: '+e.message)});
  timer=setTimeout(()=>{if(epoch!==generation)return;g.undo();puzzleWaiting=false;last=played.length?[played.at(-1).slice(0,2),played.at(-1).slice(2,4)]:null;puzzleMoveFeedback=null;draw();startClock();controls()},400);return;
 }
 const m=advance(node);checkpoint().catch(()=>{});puzzleMoveFeedback={square:m.to,correct:true};stopClock();
 if(!tree.length){finish();return;}
 puzzleWaiting=true;studyReplyPending=true;draw();controls();const epoch=generation;
 timer=setTimeout(()=>{
  if(epoch!==generation)return;
  const queued=puzzlePremove;puzzleClearPremove();studyReplyPending=false;puzzleWaiting=false;
  try{advance(tree[0]);persistCheckpoint();puzzleMoveFeedback=null;if(!tree.length){finish();return;}startClock();text('st','Find the next move');draw();controls();
   if(queued&&queued.generation===generation&&g.moves({square:queued.from,verbose:true}).some(m=>m.to===queued.to&&(m.promotion||undefined)===(queued.promotion||undefined)))play(queued.from,queued.to,queued.promotion);
  }catch(e){status(e.message);puzzleWaiting=false;draw();controls();}
 },350);
}
byId('bh').onclick=()=>{if(!tree.length||done||puzzleWaiting)return;assisted=true;hintSq=tree[0].uci.slice(0,2);sel=null;draw();text('mt','Look at the highlighted piece.');checkpoint().catch(e=>status('Could not save hint yet: '+e.message));};
byId('practice-giveup').onclick=()=>{
 if(done||puzzleWaiting)return;wrong=true;stopClock();puzzleWaiting=true;studyReplyPending=false;puzzleClearPremove();controls();sel=null;hintSq=null;puzzleMoveFeedback=null;const epoch=generation;
 text('st','Solution replay');checkpoint().catch(e=>status(e.message));
 function step(){if(epoch!==generation)return;if(!tree.length){puzzleWaiting=false;finish();return;}try{advance(tree[0]);draw();timer=setTimeout(step,550)}catch(e){status(e.message);puzzleWaiting=false;controls()}}
 step();
};
function finish(){
 if(done)return;stopClock();done=true;puzzleWaiting=false;studyReplyPending=false;puzzleClearPremove();hintSq=null;sel=null;reviewIndex=played.length;draw();
 saveReviewSnapshot();const verdict=wrong?'incorrect':assisted?'assisted':'correct';text('st',verdict==='correct'?'Correct!':verdict==='assisted'?'Solved with assistance':'Solution completed');
 if(revisionPractice){text('mt','Revision only — no result saved.');controls();return;}
 if(results.has(number)){text('mt','Original result preserved: '+results.get(number).status);controls();return;}
 pendingResults.set(number,{status:verdict,seconds:seconds(),attempts:studyMoveAttempts.slice()});persistQueue();
 text('mt','Saving first result…');controls();saveResults();
}
async function saveResults(){
 if(saving)return saving;
 const owner=lichessToken,cycleId=cycle?.id,queue=pendingResults;
 if(!queue.size)return;
 saveFailed=false;
 const work=(async()=>{
  while(queue.size&&cycle?.id===cycleId&&lichessToken===owner){
   const [n,result]=queue.entries().next().value;
   try{
    const data=await api(route('result/'+n),'POST',result);
    if(cycle?.id!==cycleId||lichessToken!==owner||pendingResults!==queue)return;
    applyState(data);queue.delete(n);persistQueue();if(typeof clearCheckpoint==='function')clearCheckpoint(n);updateProgress();
    if(done&&number===n)text('mt',cycle.completed_at?'Study complete! Your report is ready.':'First result saved.');
   }catch(e){
    if(cycle?.id!==cycleId||pendingResults!==queue||lichessToken!==owner)return;
    saveFailed=true;status('Progress not saved yet. Please retry saving. '+e.message);break;
   }
   controls();
  }
 })();
 saving=work;controls();
 try{await work}finally{if(saving===work){saving=null;controls();}}
}
byId('study-save').onclick=async()=>{
 status('');await saveResults();
 if(!saveFailed&&!g&&cycle&&!complete())await run(()=>{if(studyParts(study).length){renderParts();return;}return loadPuzzle(results.has(number)?nextTarget()||number:number)},true);
};
window.addEventListener('beforeunload',e=>{persistCheckpoint();if(pendingResults.size){e.preventDefault();e.returnValue='';}});
function review(n,silent=false){
 if(!done||!g||n<0||n>played.length||n===reviewIndex)return;
 const board=new Chess(initialFen);let m=null;
 for(const u of played.slice(0,n))m=board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
 const oldIndex=reviewIndex;reviewIndex=n;liveReviewFrame=n===played.length?null:{position:board,last:m?[m.from,m.to]:null};
 if(!silent&&n>oldIndex&&m)window.boardSound?.(m);else if(!silent&&n<oldIndex){const next=played[n];if(next){const undone=board.move({from:next.slice(0,2),to:next.slice(2,4),promotion:next[4]});if(undone)window.boardSound?.(undone);board.undo();}}
 draw();controls();saveReviewSnapshot();
}
byId('study-analyze').onclick=()=>{if(!studyCanAnalyze())return;const url=studyAnalysisUrl();if(url)window.open(url,'_blank','noopener,noreferrer');};
byId('study-first').onclick=()=>review(0);byId('study-prev-move').onclick=()=>review(reviewIndex-1);byId('study-next-move').onclick=()=>review(reviewIndex+1);byId('study-last').onclick=()=>review(played.length);
const studyPromotionDialog=byId('promotion-dialog');
if(studyPromotionDialog){
 studyPromotionDialog.addEventListener('click',event=>{
  if(event.target!==studyPromotionDialog)return;
  const rect=studyPromotionDialog.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom)studyPromotionDialog.close();
 });
 const reposition=()=>{if(studyPromotionDialog.open&&!positionStudyPromotionChooser(studyPromotionDialog,studyPromotionDialog.dataset.destination))studyPromotionDialog.close();};
 addEventListener('resize',reposition);
 addEventListener('scroll',reposition,{capture:true,passive:true});
 if(typeof ResizeObserver==='function')new ResizeObserver(reposition).observe(byId('bd'));
}
function duration(n){if(!Number.isFinite(n)||n<0)return '—';n=Math.round(n);return n>=3600?Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m':n>=60?Math.floor(n/60)+'m '+n%60+'s':n+'s'}
function date(s){return s?new Date(s.replace(' ','T')+'Z').toLocaleString():'—'}
async function endRevision(){const rev=revisionPractice;if(!rev)return;stopBoard();revisionPractice=null;await openCycle(await api(study.id+'/cycles/'+rev.activeCycle));stopClock();show('study-parts-view',false);report(rev.report);}
function report(data){
 const {cycle:c,results:r,comparisons}=data;const stats={correct:0,incorrect:0,assisted:0,unavailable:0};let sum=0;
 const times=[];for(const x of r){if(Object.hasOwn(stats,x.status))stats[x.status]++;if(Number.isFinite(x.seconds)&&x.seconds>=0){sum+=x.seconds;if(['correct','incorrect','assisted'].includes(x.status))times.push(x.seconds);}}
 const graded=stats.correct+stats.incorrect+stats.assisted,accuracy=graded?(stats.correct/graded*100).toFixed(1)+'%':'—',avg=times.length?(times.reduce((a,b)=>a+b,0)/times.length).toFixed(1)+'s':'—';
 times.sort((a,b)=>a-b);const median=times.length?((times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2).toFixed(1)+'s':'—';
 const root=byId('study-report-content');root.replaceChildren();
 const add=(tag,value,parent=root)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el};
 const heading=add('div','');heading.className='study-report-heading';const identity=add('div','',heading);add('h2',study.title+' — Cycle '+c.number,identity);add('p',me.username+' · Started '+date(c.started_at)+' · Completed '+date(c.completed_at),identity);const pdf=add('button','Download PDF',heading);pdf.type='button';pdf.className='study-report-pdf';pdf.onclick=()=>{try{globalThis.caReportPDF.download(globalThis.caReportPDF.study(me,study.title,data),'ChessAnyTime-study-'+study.id+'-cycle-'+c.number+'.pdf')}catch(e){alert('Unable to generate PDF. Refresh and retry.')}};
 const metrics=document.createElement('div');metrics.className='study-report-stats';root.append(metrics);
 const values=[['Accuracy',accuracy],['Correct',stats.correct+' / '+graded],['Incorrect / assisted',stats.incorrect+' / '+stats.assisted],['Ungraded',stats.unavailable],['Total time',duration(sum)],['Avg / median',avg+' / '+median]];
 for(const [label,value] of values){const el=document.createElement('div');add('span',label,el);add('strong',value,el);metrics.append(el)}
 const quality=add('div','');quality.className='study-report-quality';
 const meter=add('div','',quality);meter.className='study-report-meter';meter.setAttribute('aria-label','Correct '+stats.correct+', incorrect '+stats.incorrect+', assisted '+stats.assisted+', ungraded '+stats.unavailable);
 for(const key of ['correct','incorrect','assisted','unavailable']){const part=add('span','',meter);part.dataset.result=key;part.style.flexGrow=String(stats[key]);part.title=key+': '+stats[key];}
 add('p',graded?c.total+' puzzles · '+graded+' graded · Ungraded positions excluded from accuracy.':'No graded positions in this cycle.',quality);
 const previous=[...(comparisons||[])].filter(x=>x.number<c.number&&attemptAccuracy(x)!==null).sort((a,b)=>b.number-a.number)[0];
 if(previous&&graded){const delta=Number((stats.correct/graded*100-parseFloat(attemptAccuracy(previous))).toFixed(1));add('p',(delta>0?'+':'')+delta+' percentage points compared with Cycle '+previous.number+'.',quality);}
 add('h3','Cycle comparison');const table=document.createElement('table');table.className='study-report-table';root.append(table);
 const row=(cols,tag='td')=>{const tr=document.createElement('tr');cols.forEach(v=>add(tag,v,tr));table.append(tr)};
 row(['Cycle','Accuracy','Solving time'],'th');for(const x of comparisons||[])row([x.number,attemptAccuracy(x)||'—',duration(x.seconds)]);
 const mistakes=r.filter(x=>['incorrect','assisted'].includes(x.status)).map(x=>x.puzzle).sort((a,b)=>a-b);if(mistakes.length){const retry=add('button','Revise mistakes & assisted ('+mistakes.length+')');retry.type='button';retry.className='study-report-revise';retry.onclick=()=>run(async()=>{await checkpoint();revisionPractice={report:data,puzzles:mistakes,index:0,activeCycle:cycle.id};try{await loadPuzzle(mistakes[0]);show('study-report-view',false);show('study-workspace',true);text('mt','Revision only — answers are not saved.');}catch(e){revisionPractice=null;throw e;}},true);retry.title='Revision does not change your official results.';}
 add('h3','Puzzle results');
 const attempts=Array.isArray(data.attempts)?data.attempts:[], grouped=new Map();
 for(const a of attempts){if(!grouped.has(a.puzzle))grouped.set(a.puzzle,[]);grouped.get(a.puzzle).push(a);}
 const filter=document.createElement('select');filter.setAttribute('aria-label','Filter puzzle results');for(const [value,label] of [['all','All puzzles'],['incorrect','Mistakes'],['correct','Correct'],['assisted','Assisted'],['unavailable','Ungraded']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;filter.append(opt);}root.append(filter);
 const sort=document.createElement('select');sort.setAttribute('aria-label','Sort puzzle results');for(const [value,label] of [['number','Puzzle order'],['slow','Slowest first'],['fast','Fastest first']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;sort.append(opt);}root.append(sort);
 const resultCount=add('p','');resultCount.className='study-report-count';
 const list=document.createElement('div');list.style.overflowX='auto';root.append(list);const more=add('button','Show more results');more.type='button';more.className='study-secondary';let limit=30;
 function renderResults(){list.replaceChildren();const t=document.createElement('table');t.className='study-report-table';list.append(t);
 const header=document.createElement('tr');for(const label of ['Puzzle','Result','Time','Your moves','Review'])add('th',label,header);t.append(header);
 const matching=[...r].filter(x=>filter.value==='all'||filter.value===x.status).sort((a,b)=>sort.value==='slow'?(b.seconds||0)-(a.seconds||0):sort.value==='fast'?(a.seconds||0)-(b.seconds||0):a.puzzle-b.puzzle);resultCount.textContent=Math.min(limit,matching.length)+' of '+matching.length+' results';more.hidden=matching.length<=limit;
 for(const x of matching.slice(0,limit)){const tr=document.createElement('tr');t.append(tr);add('td',x.puzzle,tr);add('td',x.status,tr);add('td',duration(x.seconds),tr);const cell=add('td','',tr);const moves=grouped.get(x.puzzle)||[];if(!moves.length)cell.textContent='—';for(const a of moves){const link=add('a',a.san+(a.correct?' ✓':' ✗'),cell);link.style.display='inline-block';link.style.marginRight='8px';link.href='https://lichess.org/analysis/'+a.fen.replace(/ /g,'_');link.target='_blank';link.rel='noopener noreferrer';link.title='Position before this move';}
 const review=add('td','',tr);const btn=add('button','View solution',review);btn.type='button';btn.className='study-report-solution';btn.onclick=async()=>{btn.disabled=true;try{const d=await api(study.id+'/cycles/'+c.id+'/puzzle/'+x.puzzle);const p=d.puzzle,board=new Chess(p.fen),line=[];let nodes=p.moves||[];while(nodes.length){const node=nodes[0],u=typeof node==='string'?node:node.uci;if(!u)break;const m=board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;line.push(m.san);nodes=node.moves||[];}btn.replaceWith(document.createTextNode(line.join(' ')||'No solution available'));}catch(e){btn.textContent='Retry solution';btn.disabled=false;}};}
 }filter.onchange=sort.onchange=()=>{limit=30;renderResults()};more.onclick=()=>{limit+=30;renderResults()};renderResults();

 show('study-workspace',false);show('study-report-view',true);
}
function openHistoryReport(){return run(async()=>{
 stopClock();
 const data=await api(study.id+'/cycles');study.cycles=data.cycles;
 const chooser=byId('study-report-cycle');chooser.replaceChildren();
 const completed=data.cycles.filter(c=>c.completed_at);
 for(const c of completed){const opt=document.createElement('option');opt.value=c.id;opt.textContent='Cycle '+c.number;chooser.append(opt);}
 if(!completed.length){startClock();alert('No completed cycle reports yet.');return;}
 const selected=completed.find(c=>c.id===cycle.id)||completed[0];chooser.value=selected.id;show('study-report-history',completed.length>1);
 try{report(await api(study.id+'/cycles/'+selected.id+'/report'));}catch(e){startClock();throw e;}
});}
byId('study-report').onclick=openHistoryReport;
byId('study-history-report').onclick=openHistoryReport;
byId('study-report-cycle').onchange=e=>run(async()=>{report(await api(study.id+'/cycles/'+e.target.value+'/report'))});

byId('study-report-close').onclick=()=>{show('study-report-view',false);show('study-workspace',true);startClock();};
window.addEventListener('popstate',()=>{persistCheckpoint();location.reload()});
window.addEventListener('pagehide',()=>{persistCheckpoint();if(done)saveReviewSnapshot()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopClock();persistCheckpoint();if(navigator.onLine!==false)checkpoint().catch(()=>{});clearTimeout(studyRetryTimer);studyRetryTimer=null;}else{startClock();if(saveFailed||globalThis.caPuzzleConnection&&byId('ca-network-status')?.dataset.state==='reconnecting')void recoverStudyConnection();}});
setInterval(()=>{if(g&&!done&&!document.hidden&&!busy)checkpoint().catch(()=>{});},30000);
document.addEventListener('lichess-session-change',()=>{
 if(!me||!lichessToken){clearState();byId('study-login').querySelector('a').href=caStudyLoginHref();show('study-login',true);status('');return;}
 // An account switch must discard the previous account's authorized content immediately.
 if(shelfOwner&&shelfOwner!==lichessToken){clearState();status('Checking your Lichess session…');if(busy)scheduleStudyRecovery();else void boot();return;}
 if(!study&&!busy)void boot();
});
byId('study-reconnect').onclick=()=>boot();
async function recoverStudyConnection(){
 if(studyRecovering||document.hidden||navigator.onLine===false||!lichessToken)return;
 if(busy){scheduleStudyRecovery();return;}
 studyRecovering=true;
 try{
  if(!study)await boot();
  else if(saveFailed&&!saving){
   await saveResults();
   if(!saveFailed&&!g&&cycle&&!complete())await run(()=>{if(studyParts(study).length){renderParts();return;}return loadPuzzle(results.has(number)?nextTarget()||number:number)},true);
  }else if(g&&!done)await checkpoint();
  if(!saveFailed&&studyRetryTimer===null)clearStudyRetry();
 }catch(error){if(globalThis.caPuzzleConnection?.transient(error))scheduleStudyRecovery();}
 finally{studyRecovering=false;}
}
window.addEventListener('online',recoverStudyConnection);
document.addEventListener('ca-network-recovered',recoverStudyConnection);
window.addEventListener('DOMContentLoaded',boot);

// Board sizing is viewport-based, not dependent on changing puzzle controls.
 // CSS --study-fit-board handles viewport resize and the shared board resizer.

