const $=s=>document.querySelector(s),G={w:'♚♛♜♝♞♟'};
const GL={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
let me=null,solved={};
const LICHESS_SESSION_KEY="caLichessSession",LICHESS_ACCOUNT_KEY="caLichessAccount";
// Only approved same-origin destinations can be used after OAuth.
function caLoginDestination(value){
 if(typeof value!=='string'||value.length>320)return 'account.html';
 if(['train.html','account.html','puzzles.html?mode=practice','puzzles.html?mode=missed','puzzles.html?mode=revision','puzzle-dashboard.html','puzzle-leaderboard.html','study/','admin/studies.html'].includes(value))return value;
 if(/^study\/\?/.test(value)){
  const q=new URLSearchParams(value.slice(7)),book=q.get('book'),puzzle=q.get('puzzle'),part=q.get('part');
  if(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(book||'')&&[...q.keys()].every(k=>['book','puzzle','part'].includes(k))&&(!puzzle||/^[1-9]\d{0,4}$/.test(puzzle))&&(!part||/^(all|[1-9]\d{0,4})$/.test(part)))return 'study/?'+q.toString();
 }
 return 'account.html';
}
function caStudyLoginHref(){return 'login.html?next='+encodeURIComponent(caLoginDestination('study/'+location.search));}
function renderMe(){
 const header=document.getElementById('tl');if(!header)return;
 const link=document.createElement('a');link.href=me?'account.html':'login.html';
 const puzzlePage=['puzzles','study'].includes(document.body.dataset.page);
 if (!me && puzzlePage) link.href = document.body.dataset.page==='study'?caStudyLoginHref():'login.html?next='+encodeURIComponent(caLoginDestination('puzzles.html'+(location.search||'?mode=practice')));
 if(document.body.dataset.page==='training'&&!me)link.href='login.html?next=train.html';
 link.textContent=me?(puzzlePage?me.username:'My games'):'Log in';
 link.setAttribute('aria-label',me?me.username+': view your games':'Log in with Lichess');
 header.replaceChildren(link);
 if(me&&puzzlePage){
  link.className='ca-header-account';
  link.title=me.username+' — My account';
  link.setAttribute('aria-label',me.username+': open account');
  const logout=document.createElement('button');
  logout.type='button';logout.className='ca-header-logout';logout.textContent='Log out';
  logout.setAttribute('aria-label','Log out of Chess AnyTime');
  logout.addEventListener('click',async()=>{
   if(typeof logoutLichess!=='function')return;
   logout.disabled=true;
   try{await logoutLichess();}finally{if(logout.isConnected)logout.disabled=false;}
  });
  header.append(logout);
 }
 if(me&&document.querySelector('header .nav-toggle')){
  const menu=document.createElement('details');menu.className='ca-mobile-account';
  const summary=document.createElement('summary');
  summary.setAttribute('aria-label',me.username+' — account menu');
  const name=document.createElement('span');name.textContent=me.username;
  summary.append(name);
  const panel=document.createElement('div');panel.className='ca-mobile-account-panel';
  const account=document.createElement('a');account.href='account.html';account.textContent='My account';panel.append(account);
  const out=document.createElement('button');out.type='button';out.textContent='Log out';
  out.addEventListener('click',async()=>{
   if(typeof logoutLichess!=='function'){location.href='account.html';return;}
   menu.open=false;out.disabled=true;
   try{await logoutLichess();}finally{if(out.isConnected)out.disabled=false;}
  });
  panel.append(out);menu.append(summary,panel);header.append(menu);
 }
}
// Trusted-device login: a non-exportable Web Crypto key and sealed record in IndexedDB.
// Protects against casual plaintext reads, not malicious scripts running on this origin.
const caDeviceSession=(()=>{
 async function access(id,change){
  const db=await new Promise((resolve,reject)=>{
   const open=indexedDB.open('ca-device-v1',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('sessions');
   open.onsuccess=()=>resolve(open.result);
   open.onerror=()=>reject(open.error);
  });
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('sessions',change?'readwrite':'readonly');
   const store=tx.objectStore('sessions');
   const req=change?change(store,id):store.get(id);
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
 }
 async function save(record){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=new TextEncoder().encode(JSON.stringify(record));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
  await access(record.session.generation,(s,id)=>s.put({key,iv,data},id));
 }
 async function load(id){
  const v=await access(id);if(!v)return null;
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},v.key,v.data);
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 const remove=id=>access(id,(s,k)=>s.delete(k)).catch(()=>{});
 return {save,load,remove};
})();
const caTabSession=(()=>{
 const MARKER="caLichessSessionGeneration";
 let record=null, fallbackMarker=null, channel=null;
 const marker=()=>{try{return JSON.parse(localStorage.getItem(MARKER)||"null")||fallbackMarker;}catch{return fallbackMarker;}};
 function setMarker(value){fallbackMarker=value;try{localStorage.setItem(MARKER,JSON.stringify(value));}catch{}}
 const valid=(r)=>!!(r&&r.session&&typeof r.session.token==="string"&&r.session.token&&(!Number.isFinite(r.session.providerExpiresAt)||r.session.providerExpiresAt>Date.now())&&r.account&&typeof r.account.id==="string"&&r.account.id&&typeof r.account.username==="string"&&r.account.username);
 const same=(r,m)=>valid(r)&&(!m||m.active===true&&m.generation===r.session.generation);
 function stored(){try{return {session:JSON.parse(sessionStorage.getItem(LICHESS_SESSION_KEY)||"null"),account:JSON.parse(sessionStorage.getItem(LICHESS_ACCOUNT_KEY)||"null")};}catch{return null;}}
 function put(r){record=r;try{sessionStorage.setItem(LICHESS_ACCOUNT_KEY,JSON.stringify(r.account));sessionStorage.setItem(LICHESS_SESSION_KEY,JSON.stringify(r.session));}catch{}}
 function erase(){record=null;try{sessionStorage.removeItem(LICHESS_SESSION_KEY);sessionStorage.removeItem(LICHESS_ACCOUNT_KEY);}catch{}}
 function read(){return same(record,marker())?record:null;}
 function announce(){me=read()?.account||null;renderMe();document.dispatchEvent(new CustomEvent("ca-shared-session-change"));}
 function send(data){try{channel?.postMessage(data);}catch{}}
 function request(){send({type:"request"});}
 function reconcile(){if(record&&!read()){const m=marker();if(m?.active&&m.generation===record.session.generation&&!valid(record))logout(null);else erase();announce();}if(!read())request();}
 async function login(token,account,providerExpiresAt=null,remember=false){
  const previous=marker();
  const generation=crypto.randomUUID();
  const r={session:{token,providerExpiresAt,verifiedAt:Date.now(),generation},account:{id:account.id,username:account.username,perfs:account.perfs}};
  if(remember){
   try{localStorage.setItem('caStorageTest','1');localStorage.removeItem('caStorageTest');await caDeviceSession.save(r);}
   catch{remember=false;alert('Device storage is unavailable. You will stay signed in for this session only.');}
  }
  if(previous?.generation!==marker()?.generation){
   if(remember)await caDeviceSession.remove(generation);
   throw Error('Sign-in changed in another tab. Please retry.');
  }
  setMarker({generation,active:true,remember});put(r);
  if(previous?.remember)void caDeviceSession.remove(previous.generation);
  send({type:"session",record:r});return r;
 }
 function refresh(token,account,providerExpiresAt=null){
  const r=read();if(!r||r.session.token!==token)return false;
  put({session:{...r.session,providerExpiresAt,verifiedAt:Date.now()},account:{id:account.id,username:account.username,perfs:account.perfs}});return true;
 }
 function logout(token){
  const r=read();if(token&&r?.session.token!==token&&!(record?.session.token===token&&record.session.generation===marker()?.generation))return false;
  const previous=marker();if(previous?.remember)void caDeviceSession.remove(previous.generation);
  const generation=crypto.randomUUID();setMarker({generation,active:false});erase();send({type:"logout",generation});return true;
 }
 async function restoreDevice(){
  const m=marker();if(read()||!m?.active||!m.remember)return;
  try{
   const saved=await caDeviceSession.load(m.generation);
   if(read()||marker()?.generation!==m.generation||!marker()?.active)return;
   if(same(saved,m)){put(saved);me=saved.account;renderMe();}
   else logout(null);
  }catch{ /* Transient storage failures must not revoke a valid login. */ }
 }
 const old=stored(),m=marker();
 if(valid(old)&&!m){old.session.generation=old.session.generation||crypto.randomUUID();setMarker({generation:old.session.generation,active:true});put(old);}
 else if(same(old,m))record=old;
 else erase();
 try{
  if(typeof BroadcastChannel==="function"){
   channel=new BroadcastChannel("chessanytime-lichess-session-v1");
   channel.onmessage=({data})=>{
    if(!data||typeof data!=="object")return;
    if(data.type==="request"){const r=read();if(r)send({type:"session",record:r});return;}
    if(data.type==="logout"){if(marker()?.active===false||!marker()){if(record){erase();announce();}}return;}
    if(data.type!=="session"||!valid(data.record)||!data.record.session.generation)return;
    const m=marker();if(m&&(!m.active||m.generation!==data.record.session.generation))return;
    if(!m)setMarker({generation:data.record.session.generation,active:true});
    const r=read();
    if(r&&r.session.generation===data.record.session.generation&&r.session.token===data.record.session.token)return;
    put(data.record);announce();
   };
  }
 }catch{}
 addEventListener("storage",e=>{if(e.key===MARKER||e.key===null)reconcile();});
 addEventListener("pageshow",reconcile);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)reconcile();});
 me=read()?.account||null;
 renderMe();
 request();
 return {ready:restoreDevice(),read,login,refresh,logout,request,clearLocal:erase,async waitForPeer(){
  if(read()||!marker()?.active||!channel)return;
  request();
  await new Promise(resolve=>{let timeout;const finish=()=>{clearTimeout(timeout);document.removeEventListener('ca-shared-session-change',finish);resolve()};document.addEventListener('ca-shared-session-change',finish);timeout=setTimeout(finish,450)});
 }};
})();
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const currentPage=document.body.dataset.page;
function updateNavigation(){
 document.querySelectorAll('header .resources-menu').forEach(menu=>menu.classList.remove('is-current'));
 document.querySelectorAll('header nav a[data-p]').forEach(a=>{
 const practice=new URLSearchParams(location.search).get('mode')==='practice';
 const active=a.dataset.p===(currentPage==='post'?'blog':currentPage)&&
   (currentPage!=='puzzles'||new URL(a.href).searchParams.has('mode')===practice);
 a.classList.toggle('on',active);
 a.removeAttribute('aria-current');
 if(active)a.setAttribute('aria-current','page');
 if(active)a.closest('details')?.classList.add('is-current');
});
}
document.querySelectorAll('a[href="puzzles.html"]').forEach(a=>{if(/^daily puzzle$/i.test(a.textContent.trim())){a.textContent="Puzzle Arena";a.href="puzzles.html?mode=practice";if(a.closest(".resources-dropdown"))a.removeAttribute("data-p");}});
updateNavigation();
if(currentPage==='home')document.querySelector('header .brand')?.setAttribute('aria-current','page');

