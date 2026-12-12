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
const origin="https://lichess.org",team="chess-anytime",MAX_COMPLETED=29;
const idOK=id=>typeof id==="string"&&/^[A-Za-z0-9]{8}$/.test(id);
const dateFmt=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
let chain=Promise.resolve(),blockedUntil=0;
const publicCacheKey="ca-event-api-v1";
let publicCache={};
try{publicCache=JSON.parse(sessionStorage.getItem(publicCacheKey)||"{}")||{};}catch{}
function storePublic(path,rows){publicCache[path]={time:Date.now(),rows};const keys=Object.keys(publicCache).sort((a,b)=>publicCache[b].time-publicCache[a].time);for(const key of keys.slice(40))delete publicCache[key];try{sessionStorage.setItem(publicCacheKey,JSON.stringify(publicCache));}catch{}}
function cachedPublic(path){const entry=publicCache[path],age=path.includes("/results?")?86400000:120000;return entry&&Date.now()-entry.time<age&&Array.isArray(entry.rows)?entry.rows:null;}

function request(path){
 const cached=cachedPublic(path);if(cached)return Promise.resolve(cached);
 const task=chain.then(async()=>{
   if(Date.now()<blockedUntil)throw Error("Lichess rate limit; try again later.");
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
   try{
     const response=await fetch(origin+path,{headers:{Accept:"application/x-ndjson"},signal:controller.signal,cache:"no-store"});
     if(response.status===429){blockedUntil=Date.now()+60000;throw Error("Lichess rate limit; try again later.");}
     if(!response.ok)throw Error("Lichess HTTP "+response.status);
     const raw=(await response.text()).trim();const rows=!raw?[]:raw.startsWith("[")?JSON.parse(raw):raw.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));if(!Array.isArray(rows))throw Error("Invalid response");storePublic(path,rows);return rows;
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
 const seconds=x.clock?Number(x.clock.limit)+40*Number(x.clock.increment):NaN;
 const speed=Number.isFinite(seconds)?seconds<180?"bullet":seconds<480?"blitz":seconds<1500?"rapid":"classical":"other";
 return {id:x.id,kind,start,state,name:String(name),clock,speed,rounds:x.nbRounds,minutes:x.minutes,players:x.nbPlayers,rated:x.rated,winner:(typeof x.winner==="string"?x.winner:x.winner?.name||x.winner?.id)};
}
const url=t=>origin+"/"+(t.kind==="swiss"?"swiss":"tournament")+"/"+t.id;
const resultCache=new Map();
function standings(t){const k=t.kind+":"+t.id;if(!resultCache.has(k)){resultCache.set(k,request("/api/"+(t.kind==="swiss"?"swiss":"tournament")+"/"+t.id+"/results?nb=3").catch(err=>{resultCache.delete(k);throw err;}));}return resultCache.get(k);}
function countdown(start){const s=Math.max(0,Math.ceil((start-Date.now())/1000));return [Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60];}
function updateClocks(){for(const n of document.querySelectorAll("[data-countdown-start]")){const start=Number(n.dataset.countdownStart),d=countdown(start).map(v=>String(v).padStart(2,"0"));if(n.classList.contains("ca-countdown")){[...n.querySelectorAll("b")].forEach((b,i)=>b.textContent=d[i]);}else n.textContent=start<=Date.now()?"Scheduled start reached · check Lichess":"Starts in "+d[0]+"d "+d[1]+"h "+d[2]+"m "+d[3]+"s";}}
setInterval(()=>{if(!document.hidden)updateClocks();},1000);
function card(t){
 const a=el("article","ca-event-live-card");
 const state=t.state==="finished"?"Completed":t.state==="started"?"In progress":"Upcoming";
 a.append(el("span","ca-event-meta",state+" · "+(t.kind==="swiss"?"Swiss":"Arena")),el("h3","",t.name));
 a.append(el("p","",dateFmt.format(t.start)+" IST"));if(t.state==="created"){const timer=el("p","ca-card-countdown");timer.dataset.countdownStart=t.start;a.append(timer);}
 const details=[t.clock,Number.isFinite(t.rounds)?t.rounds+" rounds":Number.isFinite(t.minutes)?t.minutes+" min":null,Number.isFinite(t.players)?t.players+" players":null,typeof t.rated==="boolean"?(t.rated?"Rated":"Casual"):null].filter(Boolean);
 if(details.length)a.append(el("p","",details.join(" · ")));
 const actions=el("div","hub-actions");actions.append(link(t.state==="created"?"Join on Lichess ↗":t.state==="started"?"Watch / join ↗":"Full standings ↗",url(t)));
 if(t.state!=="finished"){const share=link("Share on WhatsApp ↗","https://wa.me/?text="+encodeURIComponent("♟️ "+t.name+"\n"+dateFmt.format(t.start)+" IST"+(t.clock?" · "+t.clock:"")+"\n"+url(t)));actions.append(share);}
 if(t.state==="finished"){
  const disclosure=el("details","ca-event-result");const summary=el("summary","",t.winner?"Winner: "+t.winner+" · View top three":"View top three");const result=el("div","ca-event-podium-content");const note=el("p","ca-event-result-note","Loading final standings…");result.append(note);disclosure.append(summary,result);a.append(disclosure);
  const load=async()=>{if(result.dataset.loaded)return;result.dataset.loaded="1";try{
    const rows=await standings(t);
    const podium=el("div","ca-event-podium");podium.setAttribute("aria-label","Final top three");
    const ranks=new Set();
    for(const p of rows){const rank=Number(p.rank),name=p.username||p.user?.name||p.user?.id;if(![1,2,3].includes(rank)||ranks.has(rank)||typeof name!=="string"||!name)continue;ranks.add(rank);
      const place=el("div","ca-event-place");place.dataset.rank=rank;const player=link((p.title?p.title+" ":"")+name,origin+"/@/"+encodeURIComponent(name));const score=p.points??p.score;
      place.append(player,el("small","",Number.isFinite(score)?score+" pts":""),el("span","ca-event-step",String(rank)));podium.append(place);}
    if(ranks.size)result.replaceChildren(podium);else note.textContent=t.winner?"Winner: "+t.winner:"No final standings available.";
   }catch{note.textContent=(t.winner?"Winner: "+t.winner+" · ":"")+"Podium unavailable; see full standings.";}
  };
  disclosure.addEventListener("toggle",()=>{if(disclosure.open)void load();});
 }
 a.append(actions);return a;
}
let past=[],shown=0,allEvents=[],failures=0,loading=false,lastSync=0,signature="",hallKey="",hallGeneration=0;
const format=$("ca-live-format"),speed=$("ca-live-speed"),refresh=$("ca-event-refresh"),sync=$("ca-event-sync"),next=$("ca-event-next");
const matches=t=>(format.value==="all"||t.kind===format.value)&&(speed.value==="all"||t.speed===speed.value);
function showMore(){for(const t of past.slice(shown,shown+5))completed.append(card(t));shown=Math.min(shown+5,past.length);more.hidden=shown>=past.length;}
more.addEventListener("click",showMore);
function isSundaySwiss(t){return t.kind==="swiss"&&t.clock==="15+10"&&t.rounds===4&&new Date(t.start).getUTCDay()===0&&new Date(t.start).getUTCHours()===14&&new Date(t.start).getUTCMinutes()===0;}
function plannedCard(){
 const start=window.caNextSundaySwiss();
 const a=el("article","ca-event-live-card");
 a.append(el("span","ca-event-meta","Weekly schedule · Swiss"),el("h3","","Chess AnyTime Sunday Swiss"),el("p","",dateFmt.format(start)+" IST"),el("p","","15+10 rapid · 4 rounds · Rated"));
 const timer=el("p","ca-card-countdown");timer.dataset.countdownStart=start;a.append(timer);
 a.append(el("p","ca-event-result-note","Registration is not confirmed yet. The direct Lichess link appears when the tournament is created."));
 const actions=el("div","hub-actions");actions.append(link("Visit Lichess team ↗",origin+"/team/"+team));a.append(actions);return a;
}
function render(){
 const active=allEvents.filter(t=>isSundaySwiss(t)&&(t.state==="created"&&t.start>Date.now()||t.state==="started"&&Date.now()-t.start<6*3600000)).sort((a,b)=>a.start-b.start).slice(0,1);
 const filteredPast=allEvents.filter(t=>t.state==="finished").sort((a,b)=>b.start-a.start).slice(0,MAX_COMPLETED).filter(matches);
 const sig=JSON.stringify([active,filteredPast,format.value,speed.value,window.caNextSundaySwiss()]);if(sig!==signature){signature=sig;up.replaceChildren(active.length?card(active[0]):plannedCard());past=filteredPast;completed.replaceChildren();shown=0;showMore();}
 next.hidden=true;
 upStatus.textContent=active.length?"":failures?"The weekly schedule is shown; live confirmation is temporarily unavailable.":"The next tournament is scheduled weekly; awaiting a confirmed Lichess listing.";
 pastStatus.textContent=failures===6&&!allEvents.length?"Live results unavailable. The archive below is still available.":filteredPast.length?(failures?"Showing last available results.":"Recent Lichess team tournaments · final standings"):"No matching completed online tournaments.";
 updateClocks();void renderHall();
}
format.addEventListener("change",render);speed.addEventListener("change",render);
const feeds=new Map();let lastAttempt=0;
async function load(){if(loading)return;loading=true;lastAttempt=Date.now();refresh.disabled=true;sync.textContent="Updating tournaments…";failures=0;
for(const kind of ["swiss","arena"]){for(const state of ["created","started","finished"]){const k=kind+":"+state;try{const rows=await request("/api/team/"+team+"/"+kind+"?status="+state+"&max="+(state==="finished"?MAX_COMPLETED:30));feeds.set(k,rows.map(x=>normalize(x,kind)).filter(Boolean));}catch{failures++;}}}
const map=new Map(),order={created:0,started:1,finished:2};for(const group of feeds.values())for(const t of group){const k=t.kind+":"+t.id,old=map.get(k);if(!old||order[t.state]>=order[old.state])map.set(k,t);}
allEvents=[...map.values()];if(!failures)lastSync=Date.now();sync.textContent=failures?(lastSync?"Some feeds unavailable · last full update "+dateFmt.format(lastSync)+" IST":"Some Lichess feeds unavailable"):"Updated "+dateFmt.format(lastSync)+" IST · auto-refresh every 2 min";loading=false;refresh.disabled=false;render();}
refresh.addEventListener("click",()=>{for(const path of Object.keys(publicCache))if(path.startsWith("/api/team/"))delete publicCache[path];void load();});
setInterval(()=>{if(!document.hidden&&navigator.onLine)void load();},120000);addEventListener("online",()=>void load());document.addEventListener("visibilitychange",()=>{if(!document.hidden&&navigator.onLine&&Date.now()-lastAttempt>120000)void load();});
let hallVisible=false,hallBusy=false;
async function renderHall(){if(!hallVisible||hallBusy)return;const root=$("ca-hall-online"),status=$("ca-hall-status"),latest=allEvents.filter(t=>t.state==="finished").sort((a,b)=>b.start-a.start).slice(0,6),key=latest.map(t=>t.kind+":"+t.id).join(",");if(key===hallKey&&root.childElementCount)return;hallBusy=true;hallKey=key;root.replaceChildren();status.textContent=latest.length?"Loading recent champions…":"No recent online results available yet.";let count=0;
for(const t of latest){let name=t.winner;try{const rows=await standings(t);name=(()=>{const top=rows.find(r=>Number(r.rank)===1);return top?.username||top?.user?.name||top?.user?.id||name})();}catch{}if(!name)continue;const a=el("article","ca-hall-card"),photo=el("div","ca-hall-portrait","♛");photo.setAttribute("aria-hidden","true");const title=el("h3");title.append(link(name,origin+"/@/"+encodeURIComponent(name)));a.append(photo,el("span","ca-event-meta","Tournament winner"),title,el("p","",t.name),link("View results ↗",url(t)));root.append(a);count++;}status.textContent=count?"Recent champions from available Lichess results.":"No champion names available. See full standings.";hallBusy=false;const current=allEvents.filter(t=>t.state==="finished").sort((a,b)=>b.start-a.start).slice(0,6).map(t=>t.kind+":"+t.id).join(",");if(current!==hallKey)void renderHall();}
if("IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){hallVisible=true;observer.disconnect();void renderHall();}},{rootMargin:"100px"});observer.observe($("event-hall"));}else hallVisible=true;
void load();
})();
