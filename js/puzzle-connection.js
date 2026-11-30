(()=>{
 const node=document.getElementById("ca-network-status");if(!node)return;
 const flags=new Map([["library","connecting"],["heartbeat","connecting"]]);
 let timer=null, controller=null, generation=0, failed=false;
 const heartbeatDelay=15000, retryDelay=3500, timeout=9000;
 function render(){
  const state=navigator.onLine===false?"offline":[...flags.values()].includes("reconnecting")?"reconnecting":[...flags.values()].includes("connecting")?"connecting":"online";
  const labels={offline:"Offline",reconnecting:"Reconnecting…",connecting:"Connecting…",online:"Connected"};
  if(node.dataset.state!==state||node.querySelector("span").textContent!==labels[state]){
   node.dataset.state=state;node.querySelector("span").textContent=labels[state];
  }
 }
 function report(channel,state){if(state==="online")flags.delete(channel);else flags.set(channel,state);render();}
 function transient(e){
  if(navigator.onLine===false)return true;
  if(e?.name==="AbortError")return false;
  return e?.name==="TimeoutError"||e instanceof TypeError||[408,425,429].includes(e?.status)||(e?.status>=500&&e?.status<=599)||/timed?\s*out|timeout|failed to fetch|networkerror|network request|load failed|fetch failed|signal timed out|temporarily unavailable|service unavailable|connection (?:lost|failed|reset)|\((?:408|425|429|5\d\d)\)/i.test(String(e?.message||""));
 }
 function cancel(){generation++;clearTimeout(timer);timer=null;controller?.abort();controller=null;}
 function schedule(delay){clearTimeout(timer);if(!document.hidden&&navigator.onLine!==false)timer=setTimeout(probe,delay);}
 async function probe(){
  if(controller||document.hidden||navigator.onLine===false)return;
  clearTimeout(timer);timer=null;
  const token=++generation, ctl=new AbortController();controller=ctl;
  const limit=setTimeout(()=>ctl.abort(),timeout);
  try{
   const response=await fetch("header-logo-favicon.svg",{cache:"no-store",signal:ctl.signal});
   if(!response.ok)throw Error("Heartbeat HTTP "+response.status);
   if(token!==generation)return;
   const recovered=failed;failed=false;report("heartbeat","online");
   if(recovered)document.dispatchEvent(new Event("ca-network-recovered"));
  }catch(error){
   if(token!==generation)return;
   failed=true;report("heartbeat","reconnecting");
  }finally{
   clearTimeout(limit);
   if(token===generation){controller=null;schedule(failed?retryDelay:heartbeatDelay);}
  }
 }
 function offline(){cancel();failed=true;report("heartbeat","reconnecting");}
 function online(){cancel();failed=true;report("heartbeat","reconnecting");void probe();}
 window.caPuzzleConnection={report,transient};
 addEventListener("offline",offline);addEventListener("online",online);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();else void probe();});
 addEventListener("pageshow",event=>{if(event.persisted)void probe();});
 render();void probe();
})();
