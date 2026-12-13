(()=>{
"use strict";
const url="https://yzirykhrobvkonbisius.supabase.co/functions/v1/chessanytime-puzzles";
const key="sb_publishable_EVTJw42KQrKY7_XmpC8zyw_e2dG9Fv4";
const el=id=>document.getElementById(id);
let current=null, pending=Promise.resolve(), period="weekly", page=0, rankVersion=0, historyVersion=0;
const identity=()=>typeof me!=="undefined"?me?.id:null;
const session=()=>typeof lichessToken!=="undefined"?lichessToken:null;
async function api(body,token=session()){
 const headers={"Content-Type":"application/json",apikey:key};if(token)headers["x-lichess-token"]=token;
 const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),cache:"no-store",keepalive:body.action==="start"||body.action==="event",signal:AbortSignal.timeout(20000)});
 let data;try{data=await response.json();}catch(e){if(response.ok)throw e;data={};}
 if(!response.ok||data.error){const err=Error(data.error||"Puzzle service unavailable ("+response.status+")");err.status=response.status;throw err;}return data;
}
const status=t=>{if(el("ca-track-status"))el("ca-track-status").textContent=t;const value=el("ca-reward-value");if(value){const match=t.match(/\+(\d+) XP/);value.textContent=match?"+"+match[1]+" XP":t.includes("0 XP")?"0 XP":t.includes("50 XP")?"50 XP":t.includes("Guest")||t.includes("Log in")?"Play & learn":t.includes("could not")?"Not saved":"100 XP";}};
const jobs=[];let draining=false,retryTimer=null,retryDelay=1500;
 const connection=()=>window.caPuzzleConnection;
 function scheduleDrain(){
  clearTimeout(retryTimer);retryTimer=null;
  if(!connection()||navigator.onLine===false||!jobs.length)return;
  retryTimer=setTimeout(()=>{retryTimer=null;void drain();},retryDelay);
  retryDelay=Math.min(30000,retryDelay*2);
 }
 function drain(){
  if(draining)return pending;
  if(!jobs.length)return Promise.resolve(true);
  if(navigator.onLine===false){connection()?.report("tracking","reconnecting");return Promise.resolve(false);}
  clearTimeout(retryTimer);retryTimer=null;draining=true;
  pending=(async()=>{
   while(jobs.length){
    const job=jobs[0],a=job.a;
    if(a.user!==identity()||a.token!==session()){jobs.shift();continue;}
    try{
     const result=await api(job.body,a.token);
     jobs.shift();a.error=false;retryDelay=1500;
     if(job.after)job.after(result);
    }catch(e){
     if(connection()?.transient(e)){
      connection().report("tracking","reconnecting");
      if(current===a){const n=el("ca-track-status");if(n)n.textContent="Progress pending · will sync when connected";const v=el("ca-reward-value");if(v)v.textContent="Pending";}
      scheduleDrain();return false;
     }
     // A real authorization or validation rejection must not be retried forever.
     a.error=true;jobs.shift();
     while(jobs.length&&jobs[0].a===a)jobs.shift();
     if(current===a)status("Progress could not be saved. This attempt is unranked.");
    }
   }
   connection()?.report("tracking","online");return true;
  })().finally(()=>{draining=false;if(jobs.length&&retryTimer===null&&navigator.onLine!==false)scheduleDrain();});
  return pending;
 }
 function enqueue(a,body,after){
  if(a.error)return pending;
  jobs.push({a,body,after});return drain();
 }
 if(window.caPuzzleConnection){
  function wakeDrain(){retryDelay=1500;void drain();}
   addEventListener("online",wakeDrain);
   document.addEventListener("ca-network-recovered",wakeDrain);
  addEventListener("offline",()=>{clearTimeout(retryTimer);retryTimer=null;});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&jobs.length)void drain();});
 }
const journalKey=uid=>"caPuzzleAttempt:v1:"+uid;
const durableJournal=(uid,puzzle)=>journalKey(uid)+":"+puzzle;
function journal(a){try{const data=JSON.stringify({id:a.id,puzzle:a.puzzle,requests:a.requests,finished:a.finished});sessionStorage.setItem(journalKey(a.user),data);localStorage.setItem(durableJournal(a.user,a.puzzle),data);}catch{}}
function clearJournal(a){try{const saved=JSON.parse(sessionStorage.getItem(journalKey(a.user))||"null");if(saved?.id===a.id)sessionStorage.removeItem(journalKey(a.user));const durable=JSON.parse(localStorage.getItem(durableJournal(a.user,a.puzzle))||"null");if(durable?.id===a.id)localStorage.removeItem(durableJournal(a.user,a.puzzle));}catch{}}
function abandon(){const a=current;if(a&&!a.finished){a.finished=true;const body={action:"event",attempt_id:a.id,event_id:crypto.randomUUID(),event:"abandon"};a.requests.push(body);journal(a);enqueue(a,body,()=>clearJournal(a));}else if(a)clearJournal(a);current=null;}
function acceptResult(a,r,type){
 if(r.status!=="active"){a.finished=true;if(current===a){journal(a);status(r.xp?"Saved · +"+r.xp+" XP":"Saved · 0 XP");}if(Number.isFinite(r.rating)&&current===a)document.dispatchEvent(new CustomEvent("ca-puzzle-rating",{detail:{rating:r.rating,id:a.user}}));void loadRank();}
 else if(type==="hint"&&current===a)status("Hint used · maximum 50 XP");
}
function start(p,resume=false){
 if(resume)current=null;else abandon();
 if(p?.unranked){status("Focused training · 0 XP");return;}
 const token=session(),id=identity();if(!token||!id||!p?.id){status("Guest practice · log in to earn XP");return;}
 let saved=null;try{saved=JSON.parse(sessionStorage.getItem(journalKey(id))||"null");}catch{}
 if(resume){
  if(saved?.puzzle!==p.id){try{saved=JSON.parse(localStorage.getItem(durableJournal(id,p.id))||"null");}catch{}}
  if(saved?.puzzle!==p.id||!Array.isArray(saved.requests)||!saved.requests.length){status("Progress could not be restored. This puzzle is unranked.");return;}
  const a={id:saved.id,token,user:id,puzzle:p.id,requests:saved.requests,finished:!!saved.finished,error:false};current=a;
  status("Restoring saved attempt…");
  for(const body of a.requests)enqueue(a,body,r=>{if(body.action==="start"){if(current===a)status("Ranked puzzle · 100 XP available");}else acceptResult(a,r,body.event);});
  return;
 }
 const a={id:crypto.randomUUID(),token,user:id,puzzle:p.id,requests:[],finished:false,error:false};current=a;
 status("Connecting puzzle to your account…");
 const body={action:"start",attempt_id:a.id,puzzle_id:p.id,mode:p.daily?"daily":"practice",chunk:p.chunk,fen:p.fen};
 a.requests.push(body);journal(a);enqueue(a,body,()=>{if(current===a)status("Ranked puzzle · 100 XP available");});
}
function event(type,uci,mate=false){
 const a=current;if(!a||a.finished)return;if(type==="giveup")a.finished=true;
 const body={action:"event",attempt_id:a.id,event_id:crypto.randomUUID(),event:type,uci,...(mate?{mate:true}:{})};
 a.requests.push(body);journal(a);enqueue(a,body,r=>acceptResult(a,r,type));
}
window.caPuzzleTracking={start,event,abandon,ranked:()=>!!current,flush:()=>drain(),missed:()=>api({action:"missed"}),revision:()=>api({action:"revision"}),revisionResult:(puzzle_id,source_attempt,clean)=>api({action:"revision_result",puzzle_id,source_attempt,clean}),profile:()=>api({action:"profile"}),selection:()=>api({action:"selection"}),report:()=>api({action:"history",page:0})};
function td(tr,value){const d=document.createElement("td");d.textContent=String(value??"—");tr.append(d);return d}
function row(parent){const tr=document.createElement("tr");parent.append(tr);return tr}
function msg(id,t){if(el(id))el(id).textContent=t}
function playerLink(p){const a=document.createElement("a");a.textContent=p.username;a.href="https://lichess.org/@/"+encodeURIComponent(p.username);a.target="_blank";a.rel="noopener noreferrer";return a}
function podium(rows){
 const target=el("ca-podium");if(!target)return;target.replaceChildren();target.hidden=!rows.length;
 const top=rows.slice(0,3);target.dataset.count=String(top.length);
 const trophies=["lichess-massive.svg","lichess-silver-1.svg","lichess-bronze-2.svg"];
 for(const i of [1,0,2]){
  const p=top[i];if(!p)continue;const place=String(i+1),card=document.createElement("article");card.className="ca-podium-card";card.dataset.place=place;
  const trophy=document.createElement("img");trophy.className="ca-podium-trophy";trophy.src="images/leaderboard/"+trophies[i];trophy.alt=["Gold trophy","Silver trophy","Bronze trophy"][i];trophy.decoding="async";
  const copy=document.createElement("div");copy.className="ca-podium-copy";
  const stats=document.createElement("dl");stats.className="ca-podium-stats";
  for(const [label,value] of [["XP",Number(p.xp).toLocaleString()],["Solved",String(p.solved)]]){
   const term=document.createElement("dt"),detail=document.createElement("dd");term.textContent=label;detail.textContent=value;stats.append(term,detail);
  }
  copy.append(playerLink(p),stats);card.append(trophy,copy);target.append(card);
 }
}
async function loadRank(){
 const target=el("ca-rank-rows");if(!target)return;const v=++rankVersion;msg("ca-rank-message","Loading rankings…");
 try{const d=await api({action:"leaderboard",period},null);if(v!==rankVersion)return;target.replaceChildren();podium(d.rows);for(const p of d.rows){const tr=row(target);td(tr,"#"+p.rank);const c=td(tr,"");c.append(playerLink(p));if(identity()&&p.username.toLowerCase()===identity().toLowerCase()){tr.className="ca-my-row";const you=document.createElement("span");you.className="ca-you";you.textContent="You";c.append(you)}td(tr,p.solved);td(tr,Number(p.xp).toLocaleString())}msg("ca-rank-message",d.rows.length?"":"No ranked players yet. Be the first!");}catch{if(v===rankVersion){target.replaceChildren();podium([]);msg("ca-rank-message","Leaderboard unavailable. Select a period to retry.")}}
}
document.querySelectorAll("[data-ca-period]").forEach(b=>b.addEventListener("click",()=>{period=b.dataset.caPeriod;document.querySelectorAll("[data-ca-period]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));void loadRank()}));
function metric(parent,label,val){const d=document.createElement("div");d.className="ca-metric";const s=document.createElement("strong");s.textContent=typeof val==="number"?val.toLocaleString():String(val);const l=document.createElement("span");l.textContent=label;d.append(l,s);parent.append(d)}
function bars(id,rows,label){const parent=el(id);parent.replaceChildren();for(const r of rows){const div=document.createElement("div");div.className="ca-bar";const t=document.createElement("span");t.textContent=String(r[label]).replace(/([a-z])([A-Z])/g,"$1 $2");const p=document.createElement("progress");p.max=Math.max(1,r.attempts);p.value=r.correct;const s=document.createElement("span");s.textContent=r.correct+"/"+r.attempts;div.append(t,p,s);parent.append(div)}if(!rows.length)parent.textContent="No recorded activity yet."}
function activity(rows){const target=el("ca-activity");target.replaceChildren();const map=new Map(rows.map(r=>[r.day,r]));const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const val=t=>today.find(x=>x.type===t).value;const end=Date.UTC(Number(val("year")),Number(val("month"))-1,Number(val("day")));const first=end-89*86400000;const grid=document.createElement("div");grid.className="ca-heat-grid";grid.setAttribute("role","group");grid.setAttribute("aria-label","Daily attempts over 90 days");for(let i=0;i<90;i++){const date=new Date(first+i*86400000).toISOString().slice(0,10);const r=map.get(date);const n=Number(r?.attempts||0);const cell=document.createElement("span");cell.className="ca-heat-cell";cell.dataset.level=n===0?0:n<=2?1:n<=5?2:n<=10?3:4;cell.title=date+" · "+n+" attempts · "+(r?.correct||0)+" correct";cell.setAttribute("aria-label",cell.title);grid.append(cell)}target.append(grid)}
function results(s){const target=el("ca-results");target.replaceChildren();const parts=[["Without hint",s.unassisted,"#39835d"],["With hint",s.assisted,"#d9a34d"],["After mistake",s.mistakes,"#bb6e54"],["Gave up",s.gave_up,"#bc5353"],["Abandoned",s.abandoned,"#a0afbd"]];const total=parts.reduce((n,p)=>n+Number(p[1]||0),0);let pos=0;const segments=parts.filter(p=>p[1]>0).map(p=>{const start=pos;pos+=p[1]/total*100;return p[2]+" "+start+"% "+pos+"%"});const ring=document.createElement("div");ring.className="ca-result-ring";ring.style.background=total?"conic-gradient("+segments.join(",")+")":"#e6edf2";const number=document.createElement("strong");number.textContent=total.toLocaleString();ring.append(number);const legend=document.createElement("div");legend.className="ca-result-legend";for(const [label,n,color] of parts){const item=document.createElement("div");item.className="ca-result-item";const dot=document.createElement("i");dot.style.background=color;const text=document.createElement("span");text.textContent=label;const count=document.createElement("strong");count.textContent=n;item.append(dot,text,count);legend.append(item)}target.append(ring,legend)}
let reportThemes=[];
function renderThemeReport(){
 const input=el("ca-theme-search"),sort=el("ca-theme-sort"),key=input?.value.trim().toLowerCase()||"";
 const rows=reportThemes.filter(r=>String(r.theme).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase().includes(key)).sort((a,b)=>sort?.value==="weak"?a.correct/a.attempts-b.correct/b.attempts:sort?.value==="strong"?b.correct/b.attempts-a.correct/a.attempts:b.attempts-a.attempts);
 if(el("ca-themes"))bars("ca-themes",rows,"theme");
}
function themeReport(themes){
 reportThemes=(Array.isArray(themes)?themes:[]).filter(r=>r.attempts>0);
 const focus=el("ca-puzzle-focus");if(focus){const weak=reportThemes.filter(r=>r.attempts>=5).sort((a,b)=>a.correct/a.attempts-b.correct/b.attempts).slice(0,3);focus.replaceChildren();
 const title=document.createElement("strong");title.textContent="Practice next";const detail=document.createElement("p");detail.textContent=weak.length?weak.map(r=>String(r.theme).replace(/([a-z])([A-Z])/g,"$1 $2")+" · "+Math.round(r.correct/r.attempts*100)+"% ("+r.correct+"/"+r.attempts+")").join("   |   "):"Keep training until at least five attempts per theme are available.";focus.append(title,detail);
 }renderThemeReport();
}
el("ca-theme-search")?.addEventListener("input",renderThemeReport);el("ca-theme-sort")?.addEventListener("change",renderThemeReport);
async function loadHistory(){
 if(!el("ca-history-rows")||!identity())return;const v=++historyVersion,uid=identity();msg("ca-history-status","Loading puzzle history…");
 try{const d=await api({action:"history",page});if(v!==historyVersion||uid!==identity())return;const s=d.summary,m=el("ca-history-metrics");m.replaceChildren();const total=s.attempted-s.abandoned;for(const [l,x] of [["Total XP",s.xp],["Attempts",s.attempted],["Accuracy",total?Math.round(s.correct/total*100)+"%":"—"],["Unassisted accuracy",total?Math.round(s.unassisted/total*100)+"%":"—"],["Practice rating",d.practice_rating],["Correct solves",s.correct],["Without hint",s.unassisted],["With hint",s.assisted],["Mistakes / given up",s.mistakes+s.gave_up]])metric(m,l,x);activity(s.daily);results(s);themeReport(s.themes);const target=el("ca-history-rows");target.replaceChildren();
 for(const p of d.rows){const tr=row(target);td(tr,new Date(p.started_at).toLocaleString());const cell=td(tr,"");const a=document.createElement("a");a.textContent=p.puzzle_id;a.href="https://lichess.org/training/"+encodeURIComponent(p.puzzle_id);a.target="_blank";a.rel="noopener noreferrer";cell.append(a);td(tr,p.puzzle_rating);const resultCell=td(tr,"");const resultTag=document.createElement("span");resultTag.className="ca-result-tag";resultTag.dataset.result=p.status==="correct"&&p.hints?"assisted":p.status;resultTag.textContent=({correct:p.hints?"With hint":"Correct",solved_after_mistake:"After mistake",gave_up:"Gave up",abandoned:"Abandoned",active:"In progress"})[p.status]||p.status;resultCell.append(resultTag);td(tr,p.hints);td(tr,p.mistakes);td(tr,p.finished_at?Math.max(0,Math.round((new Date(p.finished_at)-new Date(p.started_at))/1000))+" s":"—");td(tr,(Array.isArray(p.ca_xp_transactions)?p.ca_xp_transactions[0]:p.ca_xp_transactions)?.xp||0);const c=td(tr,""),b=document.createElement("button");b.type="button";b.textContent="Moves";b.onclick=async()=>{try{const r=await api({action:"moves",attempt_id:p.id});if(uid!==identity())return;msg("ca-moves",p.puzzle_id+" · "+p.themes.join(", ")+"\n"+(r.rows.map(x=>x.uci+(x.correct?" ✓":" ✗")).join(" · ")||"No moves played"));}catch{msg("ca-moves","Unable to load moves")}};c.append(b)}
 el("ca-prev").disabled=page===0;el("ca-next").disabled=d.rows.length<30;msg("ca-history-status",d.rows.length?"Your saved training activity":"No puzzle attempts yet. Start training to build your record.");msg("ca-page-label","Page "+(page+1));if(!d.rows.length){const empty=row(target);const cell=td(empty,"No attempts to display.");cell.colSpan=9;}
 }catch{if(v===historyVersion)msg("ca-history-status","Unable to load puzzle history. Refresh to retry.")}
}
el("ca-prev")?.addEventListener("click",()=>{page=Math.max(0,page-1);void loadHistory()});el("ca-next")?.addEventListener("click",()=>{page++;void loadHistory()});el("ca-refresh")?.addEventListener("click",()=>void loadHistory());
async function sync(){const uid=identity(),token=session();if(!uid){if(current)abandon();historyVersion++;reportThemes=[];el("ca-puzzle-focus")?.replaceChildren();for(const id of ["ca-history-metrics","ca-history-rows","ca-activity","ca-themes","ca-moves","ca-results"])el(id)?.replaceChildren();return}
 try{
  const p=await api({action:"profile"},token);if(uid!==identity()||token!==session())return;
  if(p.leaderboard_opt_in!==true){await api({action:"visibility",enabled:true},token);if(uid!==identity()||token!==session())return;void loadRank();}
 }catch(error){console.error("Automatic leaderboard registration:",error);status("Unable to register your Lichess username for rankings. Reload to retry.");msg("ca-history-status","Unable to register your Lichess username for rankings. Reload to retry.");return}
 if(uid===identity())void loadHistory();
}
document.addEventListener("lichess-session-change",()=>{if(current&&current.user!==identity())abandon();page=0;void sync()});
if(typeof lichessReady!=="undefined")lichessReady.then(sync);void loadRank();
})();
