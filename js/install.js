(()=>{
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 const install=document.querySelector('#install-app'),help=document.querySelector('#install-help');
 const paths={
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
  knight:'M5 21h15M6 18c0-4 5-4 6-9l-6 4-3-3 6-6V2c8 1 11 8 10 16ZM9 7h.1',
  book:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  chart:'M3 3v18h18M7 16v-4m5 4V8m5 8V4',
  cup:'M6 3h12v5a6 6 0 0 1-12 0ZM6 5H2c0 5 2 7 6 7m10-7h4c0 5-2 7-6 7m-4 2v4m-4 3h8m-6 0 2-3 2 3',
  arrow:'M4 12h16m-7-7 7 7-7 7',chevron:'m9 5 7 7-7 7',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
 };
 const icon=k=>'<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
 const home=document.body.dataset.page==='training';
 if(home){
  document.querySelectorAll('[data-symbol]').forEach(el=>el.innerHTML=icon(el.dataset.symbol));
  function personalize(){
   const uid=me?.id||'__guest__',key='caPuzzleActive:v2:'+uid;
   let saved;try{saved=JSON.parse(sessionStorage.getItem(key)||localStorage.getItem(key)||'null');}catch{}
   const resume=saved?.uid===uid&&saved.puzzle?.id&&Array.isArray(saved.puzzle.moves)&&!saved.done&&!saved.revealing;
   document.getElementById('puzzle-action').textContent=resume?'Resume puzzle':'Start solving';
   const account=document.querySelector('#tl a');
   if(account&&me)account.textContent=me.username;
  }
  personalize();document.addEventListener('lichess-session-change',personalize);
  addEventListener('pageshow',personalize);
 }
 if(installed||home){
  document.documentElement.classList.add('ca-app');
  if(installed&&help)help.hidden=true;
  const brand=document.querySelector('header a.brand');
  if(brand){brand.href='/train.html';const logo=brand.querySelector('img');if(logo)logo.src='/images/app-white-192.png';}
  const links=[['training','Home','/train.html','home'],['puzzles','Puzzles','/puzzles.html?mode=practice','knight'],['study','Studies','/study/','book'],['portal','Progress','/puzzle-dashboard.html','chart'],['puzzle-leaderboard','Rankings','/puzzle-leaderboard.html','cup']];
  const dock=document.createElement('div');dock.setAttribute('role','navigation');dock.id='ca-dock';dock.setAttribute('aria-label','Training navigation');
  for(const [key,label,url,symbol] of links){
   const a=document.createElement('a');a.href=url;a.setAttribute('aria-label',label);a.title=label;
   a.innerHTML=icon(symbol)+'<span>'+label+'</span>';
   if(document.body.dataset.page===key)a.setAttribute('aria-current','page');
   dock.append(a);
  }
  const layout=matchMedia('(min-width:1000px), (orientation:landscape) and (min-width:540px) and (max-height:540px)');
  const position=()=>{
   const anchor=home?document.querySelector('.app-name'):brand;
   if(layout.matches&&anchor)anchor.after(dock);
   else document.body.append(dock);
  };
  position();layout.addEventListener('change',position);
 }
 addEventListener('beforeinstallprompt',e=>{
  // Suppress automatic promotion on every page, not just the launcher.
  e.preventDefault();
  if(!install||installed)return;
  install.hidden=false;help.hidden=true;
  install.onclick=async()=>{
   install.hidden=true;
   try{await e.prompt();if((await e.userChoice).outcome!=='accepted')help.hidden=false;}
   catch{help.hidden=false;}
  };
 });
 if(!install||installed)return;
 addEventListener('appinstalled',()=>{install.hidden=true;help.hidden=true;});
})();