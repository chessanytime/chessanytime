/* On-demand, deterministic coaching metrics. No engine or network calls. */
(function(root){
'use strict';
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length?(a.length%2?a[i]:(a[i-1]+a[i])/2):null};
const ratio=(a,b)=>b?100*a/b:null;
const phases=['Opening','Middlegame','Endgame'];
const styles=['bullet','blitz','rapid','classical','correspondence','ultraBullet'];
const score=rows=>{const valid=rows.filter(r=>['Win','Draw','Loss'].includes(r.result));return ratio(valid.reduce((s,r)=>s+(r.result==='Win'?1:r.result==='Draw'?.5:0),0),valid.length)};
function chances(e){
 if(!e)return null;
 const cp=number(e.eval),mate=number(e.mate);
 if(mate!==null&&mate!==0)return mate>0?100:0;
 if(cp===null)return null;
 return 100/(1+Math.exp(-0.00368208*Math.max(-10000,Math.min(10000,cp))));
}
const moveAccuracy=loss=>Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*Math.max(0,loss))-3.1669));
function phaseAt(division,ply){
 const middle=number(division?.middle),end=number(division?.end);
 if(!division||(!Number.isInteger(middle)&&!Number.isInteger(end)))return null;
 if(Number.isInteger(end)&&end>0&&ply>=end)return 'Endgame';
 if(Number.isInteger(middle)&&middle>0&&ply>=middle)return 'Middlegame';
 return 'Opening';
}
function group(rows,key){const m=new Map();for(const r of rows){const k=key(r);if(k==null)continue;if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return [...m];}
function aggregateMoves(rows){return {moves:rows.length,games:new Set(rows.map(x=>x.gameKey)).size,accuracy:mean(rows.map(x=>x.accuracy)),large:rows.filter(x=>x.loss>=20).length,medium:rows.filter(x=>x.loss>=10&&x.loss<20).length,small:rows.filter(x=>x.loss>=5&&x.loss<10).length};}
function analyseGame(raw,record,index=0){
 if(!record)return null;
 const standard=raw.variant==='standard'||(!raw.variant&&styles.includes(record.format));
 if(!standard||!['Win','Draw','Loss'].includes(record.result)||raw.initialFen&&raw.initialFen!=='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')return null;
 const san=typeof raw.moves==='string'?raw.moves.trim().split(/\s+/).filter(Boolean):[],analysis=Array.isArray(raw.analysis)?raw.analysis:[],clock=Array.isArray(raw.clocks)?raw.clocks:[];
 const official=number(raw.players?.[record.color]?.analysis?.accuracy),accuracy=official!==null&&official>=0&&official<=100?official:null;
 const moves=[],all=[];const ownWhite=record.color==='white',pov=v=>ownWhite?v:100-v;
 let opportunity=false,missed=false,winning=false,dropped=false;
 // Export analysis[i] describes the position after move i+1. Do not invent
 // the initial position evaluation or bridge gaps in the analysis.
 if(san.length&&analysis.length<=san.length)for(let i=1;i<analysis.length;i++){
  const prev=chances(analysis[i-1]),after=chances(analysis[i]);if(prev===null||after===null)continue;
  const before=pov(prev),next=pov(after),own=(i%2===0)===ownWhite,loss=Math.max(0,before-next);
  const favoredMate=e=>{const v=number(e?.mate);return v!==null&&(ownWhite?v>0:v<0)};
  const opposingMate=e=>{const v=number(e?.mate);return v!==null&&(ownWhite?v<0:v>0)};
  if(before>=85||next>=85)winning=true;
  if(!own){if(next-before>=15)opportunity=true;continue;}
  if(before>=85&&next<65)dropped=true;
  const opp=chances(analysis[i-2]),miss=opp!==null&&before-pov(opp)>=15&&loss>=10;
  if(miss)missed=true;
  const remaining=number(clock[i-2]),afterClock=number(clock[i]);
  // Lichess clocks represent remaining centiseconds after each move.
  const m={gameKey:record.id||index,id:record.id,color:record.color,format:record.format,opening:record.opening,ply:i+1,san:san[i],best:typeof analysis[i]?.best==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(analysis[i].best)?analysis[i].best:null,phase:phaseAt(raw.division,i+1),loss,accuracy:moveAccuracy(loss),before,next,lowClock:remaining!==null&&remaining>=0&&remaining<=1500,clockKnown:remaining!==null&&remaining>=0,remaining:remaining===null?null:remaining/100,missedOpportunity:miss,missedMate:favoredMate(analysis[i-1])&&!favoredMate(analysis[i]),allowedMate:!opposingMate(analysis[i-1])&&opposingMate(analysis[i]),droppedAdvantage:before>=85&&next<65,judgment:typeof analysis[i]?.judgment?.name==='string'?analysis[i].judgment.name:null};
  if(afterClock!==null&&remaining!==null&&Number.isFinite(raw.clock?.increment))m.thinkingSeconds=Math.max(0,(remaining-afterClock)/100+raw.clock.increment);
  moves.push(m);
 }
 return {...record,accuracy,moves,winning,dropped,opportunity,missed};
}
function gameReport(raw,records){
 const analysed=raw.map((g,i)=>analyseGame(g,records[i],i)).filter(Boolean),moves=analysed.flatMap(g=>g.moves),official=analysed.filter(g=>g.accuracy!==null),evaluated=analysed.filter(g=>g.moves.length>0);
 const phaseRows=phases.map(phase=>({phase,...aggregateMoves(moves.filter(m=>m.phase===phase)),white:aggregateMoves(moves.filter(m=>m.phase===phase&&m.color==='white')),black:aggregateMoves(moves.filter(m=>m.phase===phase&&m.color==='black'))}));
 const formats=group(analysed,g=>g.format).map(([format,rows])=>({format,sampleGames:rows.length,officialGames:rows.filter(g=>g.accuracy!==null).length,accuracy:mean(rows.filter(g=>g.accuracy!==null).map(g=>g.accuracy)),...aggregateMoves(rows.flatMap(g=>g.moves))})).sort((a,b)=>b.sampleGames-a.sampleGames);
 // Distinguish per-game Lichess accuracy from the mean move approximation.
 for(const f of formats){const rows=analysed.filter(g=>g.format===f.format&&g.accuracy!==null);f.gameAccuracy=mean(rows.map(g=>g.accuracy));}
 const repertoire={};for(const color of ['white','black']){
  const list=group(analysed.filter(g=>g.color===color&&g.opening&&g.opening!=='Unclassified'),g=>g.opening.split(':')[0]).map(([opening,rows])=>{const openingMoves=rows.flatMap(g=>g.moves.filter(m=>m.phase==='Opening')),a=aggregateMoves(openingMoves);return {opening,games:rows.length,score:score(rows),analysedGames:a.games,accuracy:a.accuracy,moves:a.moves,large:a.large,variation:group(rows,g=>g.opening).map(([name,gs])=>({name,...aggregateMoves(gs.flatMap(g=>g.moves.filter(m=>m.phase==='Opening')))})).filter(v=>v.games>=3&&v.moves>=20).sort((x,y)=>x.accuracy-y.accuracy)[0]?.name};}).sort((a,b)=>b.games-a.games);
  const priority=list.filter(x=>x.analysedGames>=5&&x.moves>=30&&x.accuracy<85).sort((a,b)=>a.accuracy-b.accuracy)[0]||null;
  repertoire[color]={list,priority};
 }
 const qualified=phaseRows.filter(x=>x.games>=5&&x.moves>=30).sort((a,b)=>b.accuracy-a.accuracy);
 const severe=moves.filter(m=>m.loss>=20),clockMoves=moves.filter(m=>m.clockKnown),low=clockMoves.filter(m=>m.lowClock),normal=clockMoves.filter(m=>!m.lowClock);
 const winning=evaluated.filter(g=>g.winning),converted=winning.filter(g=>g.result==='Win').length;
 const patterns=[['Missed opponent opportunities',moves.filter(m=>m.missedOpportunity).length],['Lost a forced mate',moves.filter(m=>m.missedMate).length],['Allowed a forced mate',moves.filter(m=>m.allowedMate).length],['Dropped a winning advantage',moves.filter(m=>m.droppedAdvantage).length],['Large loss with <=15s left',severe.filter(m=>m.lowClock).length]];
 const critical=[...moves].filter(m=>m.id&&m.loss>=15).sort((a,b)=>b.loss-a.loss).filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i).slice(0,5);
 const annotations={};for(const m of moves){const name=m.judgment?.toLowerCase();if(['inaccuracy','mistake','blunder'].includes(name))annotations[name]=(annotations[name]||0)+1;}
 return {annotations,eligible:analysed.length,returned:records.length,evaluated:evaluated.length,official:official.length,officialAccuracy:mean(official.map(x=>x.accuracy)),total:aggregateMoves(moves),phaseRows,formats,repertoire,strong:qualified[0]||null,weak:qualified.length>1?qualified[qualified.length-1]:null,patterns,critical,clock:{low:aggregateMoves(low),normal:aggregateMoves(normal)},conversion:{games:winning.length,wins:converted,dropped:winning.filter(g=>g.dropped).length}};
}
const graded=r=>['correct','solved_after_mistake','gave_up'].includes(r.status);
const clean=r=>r.status==='correct'&&number(r.hints)===0&&number(r.mistakes)===0;
function puzzleReport(puzzle){
 const summary=puzzle?.summary||{},themes=(Array.isArray(summary.themes)?summary.themes:[]).filter(t=>number(t.attempts)>0&&number(t.correct)!==null).map(t=>({theme:t.theme,attempts:Number(t.attempts),accuracy:ratio(Math.max(0,Math.min(Number(t.correct),Number(t.attempts))),Number(t.attempts))}));
 const qualified=themes.filter(t=>t.attempts>=5),weak=qualified.filter(t=>t.accuracy<80).sort((a,b)=>a.accuracy-b.accuracy||b.attempts-a.attempts).slice(0,5),strong=qualified.filter(t=>t.accuracy>=80).sort((a,b)=>b.accuracy-a.accuracy||b.attempts-a.attempts).slice(0,4);
 const rows=(Array.isArray(puzzle?.rows)?puzzle.rows:[]).filter(graded),elapsed=r=>{const a=Date.parse(r.started_at),b=Date.parse(r.finished_at);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?(b-a)/1000:null};
 const rowStats=rs=>({attempts:rs.length,clean:rs.filter(clean).length,correct:rs.filter(r=>r.status==='correct').length,hinted:rs.filter(r=>number(r.hints)>0).length,mistakes:rs.filter(r=>number(r.mistakes)>0||r.status==='solved_after_mistake').length,gaveUp:rs.filter(r=>r.status==='gave_up').length,median:median(rs.map(elapsed).filter(x=>x!==null))});
 const bands=[['Below 1200',v=>v<1200],['1200-1599',v=>v>=1200&&v<1600],['1600-1999',v=>v>=1600&&v<2000],['2000+',v=>v>=2000]].map(([band,check])=>({band,...rowStats(rows.filter(r=>number(r.puzzle_rating)!==null&&check(Number(r.puzzle_rating))))}));
 const modes=group(rows,r=>r.mode||'Unknown').map(([mode,rs])=>({mode,...rowStats(rs)})).sort((a,b)=>b.attempts-a.attempts);
 const revision=rows.filter(r=>r.status!=='correct'||number(r.hints)>0||number(r.mistakes)>0).map(r=>({id:r.puzzle_id,rating:number(r.puzzle_rating),result:r.status==='gave_up'?'Gave up':r.status==='solved_after_mistake'||number(r.mistakes)>0?'Mistake':'Hint',themes:Array.isArray(r.themes)?r.themes:[],elapsed:elapsed(r)}));
 const recent=rowStats(rows),sorted=[...rows].sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
 const recentHalf=sorted.length>=20?rowStats(sorted.slice(0,10)):null,priorHalf=sorted.length>=20?rowStats(sorted.slice(10,20)):null;
 return {weak,strong,qualified:qualified.length,rows:recent,bands,modes,revision,recentHalf,priorHalf};
}
const api={chances,moveAccuracy,phaseAt,analyseGame,gameReport,puzzleReport};
if(typeof module!=='undefined')module.exports=api;else root.caCoachingAnalysis=api;
})(globalThis);
