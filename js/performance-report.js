/* Private, on-demand reports. No external chart library, tracking or stored tokens. */
(()=>{"use strict";
const num=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const count=v=>Math.max(0,num(v)||0);
const fmt=v=>num(v)===null?'—':Number(v).toLocaleString('en-IN');
const pct=(a,b)=>b>0?Math.round(a/b*100)+'%':'—';
const signed=v=>v>0?'+'+v:String(v);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pretty=v=>String(v??'Unknown').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
const day=v=>Number.isFinite(v)?new Date(v).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—';
const duration=v=>num(v)===null?'—':v>=3600?(v/3600).toFixed(1)+' h':v>=60?(v/60).toFixed(1)+' min':Math.round(v)+' s';
function normalize(g,user){
 const uid=String(user.id||user.username).toLowerCase(),color=['white','black'].find(c=>String(g.players?.[c]?.user?.id||g.players?.[c]?.user?.name||'').toLowerCase()===uid);
 if(!color)return null;
 const self=g.players[color],opp=g.players[color==='white'?'black':'white']||{};
 return {id:/^[A-Za-z0-9]{8}$/.test(g.id||'')?g.id:null,color,format:g.perf||g.speed||'Unknown',opening:g.opening?.name||'Unclassified',result:g.winner?g.winner===color?'Win':'Loss':['draw','stalemate'].includes(g.status)?'Draw':'Other',rated:!!g.rated,rating:num(self.rating),opponentRating:num(opp.rating),opponent:opp.user?.name||opp.user?.id||(opp.aiLevel?'Stockfish '+opp.aiLevel:'Anonymous'),ratingDiff:g.rated?num(self.ratingDiff):null,date:num(g.createdAt)};
}
function stats(rows){const w=rows.filter(x=>x.result==='Win').length,d=rows.filter(x=>x.result==='Draw').length,l=rows.filter(x=>x.result==='Loss').length;return {w,d,l,total:w+d+l,other:rows.length-w-d-l};}
function groups(rows,by){const map=new Map();for(const x of rows){const k=by(x);if(!map.has(k))map.set(k,[]);map.get(k).push(x)}return [...map].sort((a,b)=>b[1].length-a[1].length);}
function streaks(rows){let current=0,best=0;for(const x of [...rows].sort((a,b)=>(a.date??0)-(b.date??0))){if(x.result==='Other')continue;current=x.result==='Win'?current+1:0;best=Math.max(best,current)}return {current,best};}
function themeFocus(themes){return themes.filter(t=>t.attempts>=5).sort((a,b)=>a.correct/a.attempts-b.correct/b.attempts||b.attempts-a.attempts).slice(0,3);}
function dailyStats(rows){const days=rows.filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.day)).sort((a,b)=>a.day.localeCompare(b.day));return {days,active:days.filter(r=>count(r.attempts)>0).length,attempts:days.reduce((s,r)=>s+count(r.attempts),0)};}
async function run(button){
 const status=document.querySelector('[data-report-status]'),set=t=>{if(status)status.textContent=t};
 const buttons=[...document.querySelectorAll('[data-performance-report]')];buttons.forEach(b=>b.disabled=true);
 try{
  await lichessReady;if(!me||!lichessToken)throw Error('Log in with Lichess first.');
  const user=me,uid=user.id,token=lichessToken,scope=button.dataset.performanceReport||'all';set('Preparing your private report…');
  const selected=Number(document.getElementById('dash-sample')?.value||200),sample=[50,200,500,1000].includes(selected)?selected:200;
  const cached=()=>window.caPlayerDashboard?.reportGames?.(uid,sample);
  const training=scope==='games'?Promise.resolve(null):window.caPuzzleTracking.report();
  const gameData=scope==='puzzles'?Promise.resolve(null):(async()=>{
   // Request a single enriched export, not a separate request per game.
   set('Downloading recent games and available Lichess analysis…');
   try{
    // Do not overlap the existing Lichess dashboard export with the report.
    const waitUntil=Date.now()+35000;
    while(typeof lichessBusy!=='undefined'&&lichessBusy&&Date.now()<waitUntil){
     await new Promise(resolve=>setTimeout(resolve,250));
     if(me?.id!==uid||lichessToken!==token)throw Error('Account changed. Try again.');
    }
    if(typeof lichessBusy!=='undefined'&&lichessBusy)throw Error('Lichess dashboard is still loading. Retry shortly.');
    const params=new URLSearchParams({max:String(sample),opening:'true',moves:'true',evals:'true',accuracy:'true',division:'true',clocks:'true',ongoing:'false',finished:'true'});
    const result=await lichessRequest('/api/games/user/'+encodeURIComponent(user.username)+'?'+params,{headers:{Accept:'application/x-ndjson'},signal:AbortSignal.timeout(90000)},token);
    return (await result.text()).split(/\r?\n/).filter(x=>x.trim()).map(x=>JSON.parse(x));
   }catch(e){const previous=cached();if(Array.isArray(previous))return previous;throw e;}
  })();
  const [p,g]=await Promise.allSettled([training,gameData]);
  if(me?.id!==uid||lichessToken!==token)throw Error('Account changed. Try again.');
  const puzzle=p.status==='fulfilled'?p.value:null,raw=g.status==='fulfilled'&&Array.isArray(g.value)?g.value:null;
  const pairs=raw?.map(x=>({raw:x,record:normalize(x,user)})).filter(x=>x.record);
  const games=pairs?pairs.map(x=>x.record):null;
  if(!puzzle?.summary&&games===null)throw Error('Report data is unavailable. Please retry.');
  const file='ChessAnyTime-'+user.username.replace(/[^A-Za-z0-9_-]/g,'_')+'-'+scope+'-'+new Date().toISOString().slice(0,10)+'.pdf';
  if(!window.caReportPDF)throw Error('PDF engine unavailable. Refresh this page.');
  set('Preparing coaching recommendations and PDF…');
  await import('./coaching-analysis.js?v=1');
  if(me?.id!==uid||lichessToken!==token)throw Error('Account changed. Try again.');
  const coach=window.caCoachingAnalysis;
  const coaching={games:pairs?coach.gameReport(pairs.map(x=>x.raw),games):null,puzzle:puzzle?.summary?coach.puzzleReport(puzzle):null};
  window.caReportPDF.download(window.caReportPDF.performance(user,puzzle,games,sample,scope,coaching),file);
  set('PDF downloaded.');setTimeout(()=>{if(status?.textContent==='PDF downloaded.')set('')},3500);
 }catch(e){set(e.message||'Report could not be generated.');}finally{buttons.forEach(b=>b.disabled=false)}
}
if(typeof document!=='undefined')document.querySelectorAll('[data-performance-report]').forEach(b=>b.addEventListener('click',()=>void run(b)));
if(typeof module!=='undefined')module.exports={normalize,stats,groups,streaks,themeFocus,dailyStats};
})();
