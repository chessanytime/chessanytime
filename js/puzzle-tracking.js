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
 const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(20000)});
 const data=await response.json();if(!response.ok||data.error)throw Error(data.error||"Puzzle service unavailable");return data;
}
const status=t=>{if(el("ca-track-status"))el("ca-track-status").textContent=t};
function enqueue(a,body,after){
 pending=pending.catch(()=>{}).then(async()=>{
  if(a.error)return;
  try{let result;for(let i=0;i<2;i++){try{result=await api(body,a.token);break}catch(e){if(i===1)throw e}}
   if(after)after(result);
  }catch(e){a.error=true;if(current===a)status("Progress could not be saved. This puzzle is unranked; please reload before continuing.");}
 });
 return pending;
}
function abandon(){const a=current;if(a&&!a.finished){a.finished=true;enqueue(a,{action:"event",attempt_id:a.id,event_id:crypto.randomUUID(),event:"abandon"});}current=null;}
function start(p){
 abandon();const token=session(),id=identity();if(!token||!id||!p?.id){status("Guest practice · log in to earn XP");return}
 const a={id:crypto.randomUUID(),token,user:id,finished:false,error:false};current=a;status("Connecting puzzle to your account…");
 enqueue(a,{action:"start",attempt_id:a.id,puzzle_id:p.id,mode:p.daily?"daily":"practice",chunk:p.chunk,fen:p.fen},()=>{if(current===a)status("Ranked puzzle · 100 XP available");});
}
function event(type,uci){
 const a=current;if(!a||a.finished)return;if(type==="giveup")a.finished=true;
 enqueue(a,{action:"event",attempt_id:a.id,event_id:crypto.randomUUID(),event:type,uci},r=>{
 if(r.status!=="active"){a.finished=true;if(current===a)status(r.xp?"Saved · +"+r.xp+" XP":"Saved · 0 XP");if(Number.isFinite(r.rating))document.dispatchEvent(new CustomEvent("ca-puzzle-rating",{detail:{rating:r.rating,id:a.user}}));void loadRank();}
 else if(type==="hint"&&current===a)status("Hint used · maximum 50 XP");
 });
}
window.caPuzzleTracking={start,event,abandon,ranked:()=>!!current,flush:()=>pending,profile:()=>api({action:"profile"})};
function td(tr,value){const d=document.createElement("td");d.textContent=String(value??"—");tr.append(d);return d}
function row(parent){const tr=document.createElement("tr");parent.append(tr);return tr}
function msg(id,t){if(el(id))el(id).textContent=t}
async function loadRank(){
 const target=el("ca-rank-rows");if(!target)return;const v=++rankVersion;msg("ca-rank-message","Loading rankings…");
 try{const d=await api({action:"leaderboard",period},null);if(v!==rankVersion)return;target.replaceChildren();for(const p of d.rows){const tr=row(target);td(tr,p.rank);const c=td(tr,"");const a=document.createElement("a");a.textContent=p.username;a.href="https://lichess.org/@/"+encodeURIComponent(p.username);a.target="_blank";a.rel="noopener noreferrer";c.append(a);td(tr,p.solved);td(tr,p.xp)}msg("ca-rank-message",d.rows.length?"":"No ranked players yet. Be the first!");}catch{if(v===rankVersion)msg("ca-rank-message","Leaderboard unavailable. Select a period to retry.")}
}
document.querySelectorAll("[data-ca-period]").forEach(b=>b.addEventListener("click",()=>{period=b.dataset.caPeriod;document.querySelectorAll("[data-ca-period]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));void loadRank()}));
function metric(parent,label,val){const d=document.createElement("div");d.className="ca-metric";const s=document.createElement("strong");s.textContent=String(val);const l=document.createElement("span");l.textContent=label;d.append(s,l);parent.append(d)}
function bars(id,rows,label){const parent=el(id);parent.replaceChildren();for(const r of rows){const div=document.createElement("div");div.className="ca-bar";const t=document.createElement("span");t.textContent=r[label];const p=document.createElement("progress");p.max=Math.max(1,r.attempts);p.value=r.correct;const s=document.createElement("span");s.textContent=r.correct+"/"+r.attempts;div.append(t,p,s);parent.append(div)}if(!rows.length)parent.textContent="No recorded activity yet."}
async function loadHistory(){
 if(!el("ca-history-rows")||!identity())return;const v=++historyVersion,uid=identity();msg("ca-history-status","Loading puzzle history…");
 try{const d=await api({action:"history",page});if(v!==historyVersion||uid!==identity())return;const s=d.summary,m=el("ca-history-metrics");m.replaceChildren();const total=s.attempted-s.abandoned;for(const [l,x] of [["Total XP",s.xp],["Attempts",s.attempted],["Accuracy",total?Math.round(s.correct/total*100)+"%":"—"],["Practice rating",d.practice_rating],["Without hint",s.unassisted],["With hint",s.assisted],["Solved after mistake",s.mistakes],["Gave up",s.gave_up],["Abandoned",s.abandoned]])metric(m,l,x);bars("ca-activity",s.daily,"day");bars("ca-themes",s.themes,"theme");const target=el("ca-history-rows");target.replaceChildren();
 for(const p of d.rows){const tr=row(target);td(tr,new Date(p.started_at).toLocaleString());const cell=td(tr,"");const a=document.createElement("a");a.textContent=p.puzzle_id;a.href="https://lichess.org/training/"+encodeURIComponent(p.puzzle_id);a.target="_blank";a.rel="noopener noreferrer";cell.append(a);td(tr,p.puzzle_rating);td(tr,p.status.replaceAll("_"," "));td(tr,p.hints);td(tr,p.mistakes);td(tr,p.finished_at?Math.max(0,Math.round((new Date(p.finished_at)-new Date(p.started_at))/1000))+" s":"—");td(tr,(Array.isArray(p.ca_xp_transactions)?p.ca_xp_transactions[0]:p.ca_xp_transactions)?.xp||0);const c=td(tr,""),b=document.createElement("button");b.type="button";b.textContent="Moves";b.onclick=async()=>{try{const r=await api({action:"moves",attempt_id:p.id});if(uid!==identity())return;msg("ca-moves",p.puzzle_id+" · "+p.themes.join(", ")+"\n"+(r.rows.map(x=>x.uci+(x.correct?" ✓":" ✗")).join(" · ")||"No moves played"));}catch{msg("ca-moves","Unable to load moves")}};c.append(b)}
 el("ca-prev").disabled=page===0;el("ca-next").disabled=d.rows.length<30;msg("ca-history-status",d.rows.length?"Page "+(page+1):"No puzzle attempts yet.");el("ca-rank-opt").checked=d.leaderboard_opt_in;
 }catch{if(v===historyVersion)msg("ca-history-status","Unable to load puzzle history. Refresh to retry.")}
}
el("ca-prev")?.addEventListener("click",()=>{page=Math.max(0,page-1);void loadHistory()});el("ca-next")?.addEventListener("click",()=>{page++;void loadHistory()});el("ca-refresh")?.addEventListener("click",()=>void loadHistory());
async function sync(){const opt=el("ca-rank-opt"),uid=identity();if(el("ca-rank-profile"))el("ca-rank-profile").hidden=!uid;if(!uid){if(current)abandon();historyVersion++;for(const id of ["ca-history-metrics","ca-history-rows","ca-activity","ca-themes","ca-moves"])el(id)?.replaceChildren();return}
 if(opt){opt.disabled=true;try{const p=await api({action:"profile"});if(uid!==identity())return;opt.checked=p.leaderboard_opt_in;opt.disabled=false;}catch{status("Unable to connect puzzle profile.");}}
 if(uid===identity())void loadHistory();
}
el("ca-rank-opt")?.addEventListener("change",async e=>{const opt=e.target;opt.disabled=true;try{await api({action:"visibility",enabled:opt.checked});void loadRank()}catch{opt.checked=!opt.checked;status("Could not update leaderboard privacy.");msg("ca-history-status","Could not update leaderboard privacy.")}finally{opt.disabled=false}});
document.addEventListener("lichess-session-change",()=>{if(current&&current.user!==identity())abandon();page=0;void sync()});
if(typeof lichessReady!=="undefined")lichessReady.then(sync);void loadRank();
})();