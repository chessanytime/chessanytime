(()=>{
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 const install=document.querySelector('#install-app'),help=document.querySelector('#install-help');
 if(installed){
  if(help)help.hidden=true;
  const brand=document.querySelector('header a.brand');
  if(brand)brand.href='/train.html';
  const menu=document.querySelector('#primary-navigation');
  if(menu)menu.innerHTML='<a class="l" href="/train.html">Training</a><a class="l" href="/puzzles.html?mode=practice">Puzzles</a><a class="l" href="/study/">Studies</a><a class="l" href="/puzzle-dashboard.html">Progress</a><a class="l" href="/puzzle-leaderboard.html">Rankings</a>';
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