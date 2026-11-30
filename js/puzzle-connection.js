(()=>{
 const node=document.getElementById("ca-network-status");if(!node)return;
 const flags=new Map([["library","connecting"]]);let timer=null;
 function render(){
  const offline=navigator.onLine===false;
  const reconnecting=[...flags.values()].some(x=>x==="reconnecting");
  const connecting=[...flags.values()].some(x=>x==="connecting");
  const state=offline?"offline":reconnecting?"reconnecting":connecting?"connecting":"online";
  const labels={offline:"Offline",reconnecting:"Reconnecting…",connecting:"Connecting…",online:"Connected"};
  node.dataset.state=state;node.querySelector("span").textContent=labels[state];
 }
 function report(channel,state){if(state==="online")flags.delete(channel);else flags.set(channel,state);render();}
 function transient(e){
  if(navigator.onLine===false)return true;
  if(e?.name==="AbortError")return false;
  return e?.name==="TimeoutError"||e instanceof TypeError||[408,425,429].includes(e?.status)||(e?.status>=500&&e?.status<=599)||/timed?\s*out|timeout|failed to fetch|networkerror|network request|load failed|fetch failed|signal timed out|temporarily unavailable|service unavailable|connection (?:lost|failed|reset)|\((?:408|425|429|5\d\d)\)/i.test(String(e?.message||""));
 }
 window.caPuzzleConnection={report,transient};
 addEventListener("offline",render);addEventListener("online",render);render();
})();