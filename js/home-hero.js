(() => {
const root=document.getElementById("home-hero-photos");if(!root)return;
const photos=["handshake","cafe-play","focused-play","group-analysis","indoor-game","park-game","presentation","table-game","thinking","trophy-group","wooden-board","wooden-endgame"];
const reduced=matchMedia("(prefers-reduced-motion: reduce)"),incoming=new Image();
incoming.alt="";incoming.width=800;incoming.height=600;incoming.decoding="async";root.insertBefore(incoming,root.firstElementChild.nextSibling);
let current=root.firstElementChild,next=incoming,index=0,target=-1,ready=false,timer=null,prepareTimer=null,visible=false,paused=reduced.matches,disposed=false,serial=0;
const count=root.querySelector("[data-photo-count]"),pause=root.querySelector("[data-photo-pause]");
function stop(){clearTimeout(timer);timer=null;}
function update(){count.textContent=(index+1)+" / "+photos.length;pause.textContent=paused?"▶":"Ⅱ";pause.setAttribute("aria-label",paused?"Play slideshow":"Pause slideshow");pause.setAttribute("aria-pressed",String(paused));}
function schedule(){stop();if(!disposed&&visible&&!document.hidden&&!paused)timer=setTimeout(()=>show((index+1)%photos.length),4000);}
function preload(i,manual=false){clearTimeout(prepareTimer);const request=++serial;target=i;ready=false;next.onload=()=>{if(request!==serial||disposed)return;ready=true;if(manual)commit();};next.onerror=()=>{if(request!==serial)return;ready=false;target=-1;schedule();};next.removeAttribute("srcset");next.removeAttribute("sizes");prepareTimer=setTimeout(()=>{if(!disposed&&request===serial){next.src="images/academy/"+photos[i]+".webp";if(next.complete&&next.naturalWidth)next.onload();}},500);}
function commit(){if(!ready||disposed)return;current.classList.remove("is-active");next.classList.add("is-active");[current,next]=[next,current];index=target;ready=false;target=-1;update();preload((index+1)%photos.length);schedule();}
function show(i){stop();if(i===index){schedule();return;}if(i===target&&ready)commit();else preload(i,true);}
root.querySelector("[data-photo-prev]").addEventListener("click",()=>show((index+photos.length-1)%photos.length));
root.querySelector("[data-photo-next]").addEventListener("click",()=>show((index+1)%photos.length));
pause.addEventListener("click",()=>{paused=!paused;update();schedule();});
const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible&&target<0)preload((index+1)%photos.length);schedule();});observer.observe(root);
document.addEventListener("visibilitychange",schedule);
reduced.addEventListener("change",()=>{if(reduced.matches){paused=true;update();schedule();}});
addEventListener("pagehide",()=>{disposed=true;serial++;stop();clearTimeout(prepareTimer);observer.disconnect();});
addEventListener("pageshow",e=>{if(e.persisted){disposed=false;target=-1;observer.observe(root);preload((index+1)%photos.length);schedule();}});update();
})();