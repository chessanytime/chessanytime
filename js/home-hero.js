(() => {
  const container=document.getElementById("home-hero-photos");
  if(!container)return;
  const photos=["handshake","cafe-play","focused-play","group-analysis","indoor-game","park-game","presentation","table-game","thinking","trophy-group","wooden-board","wooden-endgame"];
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const incoming=new Image();
  incoming.alt="";incoming.width=800;incoming.height=600;incoming.decoding="async";
  container.insertBefore(incoming,container.firstElementChild.nextSibling);
  let current=container.firstElementChild,next=incoming,index=0,loaded=false,timer=null,prepareTimer=null,visible=false,disposed=false;
  function stop(){clearInterval(timer);timer=null}
  function start(){
    stop();
    if(disposed||!visible||document.hidden||reducedMotion.matches)return;
    timer=setInterval(()=>{
      if(!loaded)return;
      current.classList.remove("is-active");next.classList.add("is-active");
      [current,next]=[next,current];index=(index+1)%photos.length;
      prepare();
    },2000);
  }
  function prepare(){
    clearTimeout(prepareTimer);
    loaded=false;
    const name=photos[(index+1)%photos.length];
    next.onload=()=>{loaded=true};
    next.onerror=()=>{console.error("Could not load homepage hero photo:",name);stop()};
    next.removeAttribute("srcset");next.removeAttribute("sizes");
    // Let the outgoing image finish fading before reusing its element.
    prepareTimer=setTimeout(()=>{if(!disposed)next.src="images/academy/"+name+".webp"},500);
  }
  const observer=new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible&&!next.getAttribute("src"))prepare();
    start();
  });
  observer.observe(container);
  document.addEventListener("visibilitychange",start);
  reducedMotion.addEventListener("change",start);
  addEventListener("pagehide",()=>{disposed=true;stop();clearTimeout(prepareTimer);observer.disconnect()});
  addEventListener("pageshow",event=>{if(event.persisted){disposed=false;observer.observe(container);prepare();start()}});
})();
