(()=>{
"use strict";
const $=id=>document.getElementById(id),header=document.querySelector("body[data-page='tournaments']>header");
const panels=[...document.querySelectorAll("#tournaments .ca-event-panel")];
if(header&&panels.length){
 let frame=0;
 function theme(){frame=0;const y=header.getBoundingClientRect().bottom+2;let current=panels[0];for(const p of panels){if(p.getBoundingClientRect().top>y)break;current=p;}header.dataset.homeTheme=current.classList.contains("ca-event-light")?"light":"dark";}
 function schedule(){if(!frame)frame=requestAnimationFrame(theme);}
 addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});addEventListener("pageshow",schedule);addEventListener("load",schedule,{once:true});
 if("ResizeObserver" in window){const observer=new ResizeObserver(schedule);observer.observe(header);observer.observe($("tournaments"));}
 theme();
}
const filter=$("ca-event-filter"),archive=$("ca-event-grid");
if(filter&&archive)filter.addEventListener("change",()=>{for(const card of archive.querySelectorAll("article"))card.hidden=filter.value!=="all"&&filter.value!==card.dataset.eventType;});
const up=$("ca-event-upcoming-grid"),completed=$("ca-event-completed-grid"),upStatus=$("ca-event-live-status"),pastStatus=$("ca-event-results-status"),more=$("ca-event-more");
if(!up||!completed||!upStatus||!pastStatus||!more)return;
const origin="https://lichess.org",team="chess-any-time",known=["oy5PXh5p","vkvkxww6","vkruej27"];
const idOK=id=>typeof id==="string"&&/^[A-Za-z0-9]{8}$/.test(id);
const dateFmt=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
let chain=Promise.resolve(),blockedUntil=0;
function request(path){
 const task=chain.then(async()=>{
   if(Date.now()<blockedUntil)throw Error("Lichess rate limit; try again later.");
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
   try{
     const response=await fetch(origin+path,{headers:{Accept:"application/x-ndjson"},signal:controller.signal,cache:"no-store"});
     if(response.status===429){blockedUntil=Date.now()+60000;throw Error("Lichess rate limit; try again later.");}
     if(!response.ok)throw Error("Lichess HTTP "+response.status);
     const raw=(await response.text()).trim();if(!raw)return [];
     if(raw.startsWith("[")){const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error("Invalid response");return rows;}
     return raw.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
   }finally{clearTimeout(timer);}
 });
 chain=task.catch(()=>{});return task;
}
function el(tag,cls,txt){const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node;}
function link(label,url){const a=el("a","",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;}
function normalize(x,kind){
 if(!x||!idOK(x.id))return null;
 const start=typeof x.startsAt==="number"?x.startsAt:Date.parse(x.startsAt);
 if(!Number.isFinite(start))return null;
 const status=String(x.status??"").toLowerCase();
 const state=status==="30"||status==="finished"?"finished":status==="20"||status==="started"?"started":status==="10"||status==="created"?"created":null;
 if(!state)return null;
 const name=x.name||x.fullName||"Chess AnyTime tournament";
 const clock=x.clock&&Number.isFinite(x.clock.limit)&&Number.isFinite(x.clock.increment)?(x.clock.limit/60)+"+"+x.clock.increment:null;
 return {id:x.id,kind,start,state,name:String(name),clock,rounds:x.nbRounds,minutes:x.minutes,players:x.nbPlayers,rated:x.rated,winner:x.winner?.name||x.winner?.id};
}
const url=t=>origin+"/"+(t.kind==="swiss"?"swiss":"tournament")+"/"+t.id;
function card(t){
 const a=el("article","ca-event-live-card");
 const state=t.state==="finished"?"Completed":t.state==="started"?"In progress":"Upcoming";
 a.append(el("span","ca-event-meta",state+" · "+(t.kind==="swiss"?"Swiss":"Arena")),el("h3","",t.name));
 a.append(el("p","",dateFmt.format(t.start)+" IST"));
 const details=[t.clock,Number.isFinite(t.rounds)?t.rounds+" rounds":Number.isFinite(t.minutes)?t.minutes+" min":null,Number.isFinite(t.players)?t.players+" players":null,typeof t.rated==="boolean"?(t.rated?"Rated":"Casual"):null].filter(Boolean);
 if(details.length)a.append(el("p","",details.join(" · ")));
 const actions=el("div","hub-actions");actions.append(link(t.state==="created"?"Join on Lichess ↗":t.state==="started"?"Watch / join ↗":"Full standings ↗",url(t)));
 if(t.state==="finished"){
  const result=el("div","ca-event-result");const note=el("p","ca-event-result-note",t.winner?"Winner: "+t.winner+" · Loading podium when visible…":"Podium loads when visible…");result.append(note);a.append(result);
  const load=async()=>{if(result.dataset.loaded)return;result.dataset.loaded="1";try{
    const rows=await request("/api/"+(t.kind==="swiss"?"swiss":"tournament")+"/"+t.id+"/results?nb=3");
    const podium=el("div","ca-event-podium");podium.setAttribute("aria-label","Final top three");
    const ranks=new Set();
    for(const p of rows){const rank=Number(p.rank),name=p.username;if(![1,2,3].includes(rank)||ranks.has(rank)||typeof name!=="string"||!name)continue;ranks.add(rank);
      const place=el("div","ca-event-place");place.dataset.rank=rank;const player=link((p.title?p.title+" ":"")+name,origin+"/@/"+encodeURIComponent(name));const score=p.points??p.score;
      place.append(player,el("small","",Number.isFinite(score)?score+" pts":""),el("span","ca-event-step",String(rank)));podium.append(place);}
    if(ranks.size)result.replaceChildren(podium);else note.textContent=t.winner?"Winner: "+t.winner:"No final standings available.";
   }catch{note.textContent=(t.winner?"Winner: "+t.winner+" · ":"")+"Podium unavailable; see full standings.";}
  };
  if("IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void load();}},{rootMargin:"120px"});observer.observe(a);}else void load();
 }
 a.append(actions);return a;
}
let past=[],shown=0;
function showMore(){for(const t of past.slice(shown,shown+6))completed.append(card(t));shown=Math.min(shown+6,past.length);more.hidden=shown>=past.length;}
more.addEventListener("click",showMore);
async function load(){
 const all=new Map();let failures=0;
 // Sequential requests respect Lichess API rate-limit guidance.
 for(const kind of ["swiss","arena"]){try{const rows=await request("/api/team/"+team+"/"+kind+"?max=50");for(const row of rows){const t=normalize(row,kind);if(t)all.set(kind+":"+t.id,t);}}catch{failures++;}}
 const events=[...all.values()];
 const active=events.filter(t=>t.state!=="finished").sort((a,b)=>(a.state==="started"?0:1)-(b.state==="started"?0:1)||a.start-b.start);
 up.replaceChildren(...active.map(card));
 upStatus.textContent=failures===2?"Unable to reach Lichess. Check the team tournament page for current events.":active.length?(failures?"One tournament feed is unavailable; showing available events.":""):failures?"No events in the available feed. Check Lichess for other events.":"No upcoming or ongoing team tournaments are currently listed on Lichess.";
 past=events.filter(t=>t.state==="finished").sort((a,b)=>b.start-a.start);
 // Preserve the manually curated WCC archive; links remain available even when the live feed fails.
 pastStatus.textContent=failures===2?"Live results unavailable. The event archive below is still available.":past.length?(failures?"Showing results from the available feed.":"Recent Lichess team tournaments · final standings"):failures?"No completed events in the available feed.":"No completed tournaments returned by Lichess.";
 completed.replaceChildren();shown=0;showMore();
}
void load();
})();