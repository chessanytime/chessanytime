const $=s=>document.querySelector(s),G={w:'♚♛♜♝♞♟'};
const GL={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
let me=null,solved={};
const LICHESS_SESSION_KEY="caLichessSession",LICHESS_ACCOUNT_KEY="caLichessAccount";
function renderMe(){
 const header=document.getElementById('tl');if(!header)return;
 const link=document.createElement('a');link.href=me?'account.html':'login.html';
 const puzzlePage=document.body.dataset.page==='puzzles';
 if (!me && puzzlePage) link.href = 'login.html?next=puzzles.html%3Fmode%3Dpractice';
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
 const admins=new Set(['chess-anytime','shubham-singh','sahilchauhan','timeisdead']);
 if(me&&admins.has(String(me.id).toLowerCase())&&document.body.dataset.page!=='community-admin'){
  const admin=document.createElement('a');admin.href='community-admin.html';admin.textContent='Control Centre';admin.title='Community Control Centre';admin.className='ca-admin-link';header.append(admin);
 }
 if(me&&document.querySelector('header .nav-toggle')){
  const menu=document.createElement('details');menu.className='ca-mobile-account';
  const summary=document.createElement('summary');
  summary.setAttribute('aria-label',me.username+' — account menu');
  const name=document.createElement('span');name.textContent=me.username;
  summary.append(name);
  const panel=document.createElement('div');panel.className='ca-mobile-account-panel';
  const account=document.createElement('a');account.href='account.html';account.textContent='My account';panel.append(account);
  if(admins.has(String(me.id).toLowerCase())&&document.body.dataset.page!=='community-admin'){
   const adminLink=document.createElement('a');adminLink.href='community-admin.html';adminLink.textContent='Control Centre';panel.append(adminLink);
  }
  const out=document.createElement('button');out.type='button';out.textContent='Log out';
  out.addEventListener('click',async()=>{
   if(typeof logoutLichess!=='function'){location.href='account.html';return;}
   menu.open=false;out.disabled=true;
   try{await logoutLichess();}finally{if(out.isConnected)out.disabled=false;}
  });
  panel.append(out);menu.append(summary,panel);header.append(menu);
 }
}
try{
 const session=JSON.parse(sessionStorage.getItem(LICHESS_SESSION_KEY)||'null');
 const account=JSON.parse(sessionStorage.getItem(LICHESS_ACCOUNT_KEY)||'null');
 if(session&&typeof session.token==='string'&&(!Number.isFinite(session.providerExpiresAt)||session.providerExpiresAt>Date.now())&&
    account&&typeof account.id==='string'&&account.id&&typeof account.username==='string'&&account.username)me=account;
 else{sessionStorage.removeItem(LICHESS_SESSION_KEY);sessionStorage.removeItem(LICHESS_ACCOUNT_KEY)}
}catch(error){console.error('Could not restore the tab account:',error)}
renderMe();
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
