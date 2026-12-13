/* Lightweight, browser-only A4 PDF writer. No remote services, dependencies or images. */
(function(root){
'use strict';
const W=595.28,H=841.89,M=36,R=W-M,WIDTH=R-M;
const C={ink:'#172b42',muted:'#536579',line:'#dce3ea',pale:'#f2f5f8',navy:'#162d45',gold:'#c6955c',green:'#347c5e',red:'#b94f45',gray:'#a7b5c4',amber:'#c89548',white:'#ffffff'};
const numeric=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const n=v=>Math.max(0,numeric(v)||0),f=v=>numeric(v)===null?'N/A':Number(v).toLocaleString('en-IN'),pct=(a,b)=>b>0?(100*a/b).toFixed(1).replace(/\.0$/,'')+'%':'N/A',signed=v=>v>0?'+'+v:String(v);
const pretty=v=>String(v??'Unknown').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,x=>x.toUpperCase());
const date=v=>{const d=new Date(v);return v!==null&&v!==undefined&&Number.isFinite(d.getTime())?d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'N/A'};
const time=v=>{v=numeric(v);if(v===null||v<0)return 'N/A';v=Math.round(v);return v>=3600?Math.floor(v/3600)+'h '+Math.floor(v%3600/60)+'m':v>=60?Math.floor(v/60)+'m '+v%60+'s':v+'s'};
const ascii=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[–—−]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x20-\x7e]/g,'?');
const literal=v=>ascii(v).replace(/[\\()]/g,'\\$&');
const width=(s,size,bold=false)=>[...ascii(s)].reduce((a,c)=>a+('ilI.,:;|! '.includes(c)?.28:'MW@%'.includes(c)?.89:'ABCDEFGHKNOPQRSTUVXYZ'.includes(c)?.67:'0123456789'.includes(c)?.56:.52),0)*size*(bold?1.06:1);
const fit=(s,max,size,bold)=>{s=ascii(s);if(width(s,size,bold)<=max)return s;while(s.length&&width(s+'...',size,bold)>max)s=s.slice(0,-1);return s+'...'};
const rgb=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(3)).join(' ');
function page(title,player,subtitle){
 const ops=[],links=[];
 const rect=(x,y,w,h,color)=>ops.push(rgb(color)+' rg '+x.toFixed(2)+' '+(H-y-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');
 const text=(x,y,s,size=10,bold=false,color=C.ink,max=R-x)=>{s=fit(s,max,size,bold);ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x.toFixed(2)+' '+(H-y).toFixed(2)+' Tm ('+literal(s)+') Tj ET');};
 const rule=(x,y,w=WIDTH)=>rect(x,y,w,.6,C.line);
 const link=(x,y,w,h,url)=>{if(/^https:\/\/lichess\.org\/[A-Za-z0-9/_-]+(?:#\d+)?$/.test(url))links.push({x,y,w,h,url});};
 const section=(y,label,x=M)=>text(x,y,label,12,true);
 const note=(y,label,x=M,max=R-x)=>text(x,y,label,8,false,C.muted,max);
 const metrics=(y,items)=>{const gap=8,w=(WIDTH-gap*(items.length-1))/items.length;items.forEach(([label,val,detail],i)=>{const x=M+i*(w+gap);rect(x,y,w,60,C.pale);rect(x,y,3,60,i===0?C.gold:C.line);text(x+10,y+15,label,9,true,C.muted,w-18);text(x+10,y+37,val,20,true,C.ink,w-18);if(detail)text(x+10,y+51,detail,8,false,C.muted,w-18);});};
 const table=(x,y,cols,rows,opt={})=>{
  const w=cols.reduce((a,b)=>a+b[1],0),rh=opt.rowHeight||19;
  rect(x,y,w,18,C.pale);let off=x;
  cols.forEach(([heading,cw])=>{text(off+5,y+12,heading,8.5,true,C.muted,cw-10);off+=cw;});
  rows.forEach((row,i)=>{const top=y+18+i*rh;if(i%2===1)rect(x,top,w,rh,'#f8fafb');let off=x;
   cols.forEach(([,cw],j)=>{const cell=row[j],label=typeof cell==='object'&&cell!==null?cell.text:cell;const url=typeof cell==='object'&&cell!==null?cell.url:null;text(off+5,top+rh-6,label,9,false,url?'#245782':C.ink,cw-10);if(url)link(off+4,top+2,cw-8,rh-3,url);off+=cw;});rule(x,top+rh,w);});
  if(!rows.length)note(y+32,'No recorded data.',x,w);
  return y+18+Math.max(rows.length,1)*rh;
 };
 const strip=(x,y,w,parts)=>{const total=parts.reduce((a,p)=>a+n(p[0]),0);rect(x,y,w,9,C.line);let o=x;if(total)for(const [val,color] of parts){const dw=w*n(val)/total;if(dw>0)rect(o,y,dw,9,color);o+=dw;}};
 rect(0,0,W,8,C.navy);text(M,31,'CHESS ANYTIME',10,true,C.navy);text(M,58,title,25,true);text(M,77,player,12,true);text(M,92,subtitle,9,false,C.muted);
 const finish=(i,total)=>{rule(M,798);note(814,'Private performance report | chessanytime.in');text(R-65,814,'Page '+i+' of '+total,8,false,C.muted,65);return {content:ops.join('\n')+'\n',links};};
 return {rect,text,rule,link,section,note,metrics,table,strip,finish};
}
function results(rows){const w=rows.filter(r=>r.result==='Win').length,d=rows.filter(r=>r.result==='Draw').length,l=rows.filter(r=>r.result==='Loss').length;return {w,d,l,total:w+d+l,score:pct(w+d/2,w+d+l)};}
function by(rows,key){const map=new Map();for(const r of rows){const k=key(r);if(!map.has(k))map.set(k,[]);map.get(k).push(r);}return [...map].sort((a,b)=>b[1].length-a[1].length);}
const wdl=q=>q.w+' / '+q.d+' / '+q.l;
function gamePage(user,games,sample,hasCoaching=false){
 const p=page('Lichess game performance',user.username,'Generated '+date(Date.now())+' | Recent sample: up to '+sample+' games');
 const {metrics,section,note,table,strip}=p;
 if(games===null){section(127,'Game data unavailable');note(145,'Retry the report when Lichess is available. No figures have been estimated.');return p;}
 const q=results(games),dates=games.map(g=>g.date).filter(Number.isFinite),rated=games.filter(g=>g.rated&&g.rating!==null&&g.opponentRating!==null);
 metrics(106,[['Decided games',f(q.total),'Sample results'],['Win rate',pct(q.w,q.total),'Wins / decided'],['Score',q.score,'Draw = half point'],['Lifetime games',f(user.count?.all),'Lichess profile']]);
 section(186,'Results and rating by format');note(198,(dates.length?date(Math.min(...dates))+' to '+date(Math.max(...dates))+' | ':'')+games.length+' returned; '+(games.length-q.total)+' ungraded results excluded.');
 const formats=by(games,g=>g.format),formatRows=formats.slice(0,7).map(([k,rows])=>{const s=results(rows),diff=rows.filter(g=>g.ratingDiff!==null);return [pretty(k),f(s.total),wdl(s),s.score,f(user.perfs?.[k]?.rating),diff.length?signed(diff.reduce((a,g)=>a+g.ratingDiff,0)):'N/A'];});
 let y=table(M,205,[['Format',110],['Games',55],['W / D / L',91],['Score',65],['Rating now',98],['Net change',104]],formatRows,{rowHeight:17});
 if(formats.length>7)note(y+12,'Top 7 formats by sample volume; more in the online dashboard.');
 y=Math.max(y+28,306);section(y,'Colour and opponent strength');const sides=['white','black'].map(c=>{const s=results(games.filter(g=>g.color===c));return [pretty(c),wdl(s),s.score]});
 table(M,y+9,[['Colour',85],['W / D / L',100],['Score',66]],sides,{rowHeight:17});
 const bins=[['Stronger (+100)',g=>g.opponentRating-g.rating>=100],['Similar (+/-99)',g=>Math.abs(g.opponentRating-g.rating)<100],['Lower (-100)',g=>g.rating-g.opponentRating>=100]];
 table(M+271,y+9,[['Rated opponents',114],['Games',66],['Score',72]],bins.map(([k,fn])=>{const s=results(rated.filter(fn));return [k,f(s.total),s.score]}),{rowHeight:17});
 y+=100;section(y,'Opening repertoire');const openingRows=c=>by(games.filter(g=>g.color===c&&g.opening!=='Unclassified'),g=>g.opening.split(':')[0]).slice(0,4).map(([k,rows])=>{const s=results(rows);return [k,s.total,s.score]});
 table(M,y+10,[['As White',161],['Games',44],['Score',46]],openingRows('white'),{rowHeight:17});table(M+271,y+10,[['As Black',162],['Games',44],['Score',46]],openingRows('black'),{rowHeight:17});
 y+=112;section(y,'Games worth reviewing');const best=rated.filter(g=>g.result==='Win').sort((a,b)=>b.opponentRating-a.opponentRating).slice(0,2),loss=rated.filter(g=>g.result==='Loss'&&g.rating-g.opponentRating>=100).sort((a,b)=>b.date-a.date).slice(0,2);
 const selected=[...best.map(g=>['Best win',g]),...loss.map(g=>['Lower-rated loss',g])];const afterReview=table(M,y+9,[['Reason',111],['Opponent',147],['Rating',60],['Date',100],['Review',105]],selected.map(([reason,g])=>[reason,g.opponent,f(g.opponentRating),date(g.date),g.id?{text:'Open '+g.id,url:'https://lichess.org/'+g.id+'/'+g.color}:'N/A']),{rowHeight:17});
 let current=0,longest=0;for(const g of [...games].sort((a,b)=>(a.date||0)-(b.date||0))){if(g.result==='Other')continue;current=g.result==='Win'?current+1:0;longest=Math.max(longest,current);}
 const insightY=Math.min(727,afterReview+22);section(insightY,'Results at a glance');note(insightY+14,'Sample: '+wdl(q)+' W / D / L | Longest winning streak: '+longest+' | Current sample streak: '+current);
 note(insightY+27,'Lifetime: '+f(user.count?.win)+' wins, '+f(user.count?.draw)+' draws, '+f(user.count?.loss)+' losses.');
 note(770,hasCoaching?'Sample statistics. See the coaching pages for available engine-based analysis.':'Sample statistics only. Rating changes are separate by format; no engine-based move accuracy.');
 note(784,'Full game archive, ratings and opening details are available on your online dashboard.');return p;
}
function puzzlePage(user,puzzle){
 const p=page('Puzzle training performance',user.username,'Generated '+date(Date.now())+' | Ranked Chess AnyTime attempts');
 const {metrics,section,note,table,strip}=p;
 if(!puzzle?.summary){section(127,'Puzzle data unavailable');note(145,'Retry when training data is available. No figures have been estimated.');return p;}
 const s=puzzle.summary,graded=Math.max(0,n(s.attempted)-n(s.abandoned));
 metrics(106,[['Practice rating',f(puzzle.practice_rating),'Chess AnyTime'],['Accuracy',pct(n(s.correct),graded),'Correct / graded'],['Clean accuracy',pct(n(s.unassisted),graded),'No hints'],['Total XP',f(s.xp),'Ranked training']]);
 section(187,'Quality of attempts');const parts=[['Without hint',n(s.unassisted),C.green],['With hint',n(s.assisted),C.amber],['After mistake',n(s.mistakes),C.red],['Gave up',n(s.gave_up),'#82483f'],['Abandoned',n(s.abandoned),C.gray]];
 const total=parts.reduce((a,b)=>a+b[1],0);strip(M,199,WIDTH,parts.map(x=>[x[1],x[2]]));
 table(M,217,[['Result',220],['Attempts',144],['Share of outcomes',159]],parts.map(([k,v])=>[k,f(v),pct(v,total)]),{rowHeight:17});note(334,f(s.attempted)+' ranked attempts | '+f(graded)+' graded; abandoned excluded from accuracy.');
 const daily=Array.isArray(s.daily)?s.daily:[],active=daily.filter(x=>n(x.attempts)>0).length;
 section(360,'Training consistency');note(374,active+' active days | '+f(daily.reduce((a,b)=>a+n(b.attempts),0))+' attempts in returned daily history.');
 const themes=(Array.isArray(s.themes)?s.themes:[]).filter(t=>n(t.attempts)>0).map(t=>({...t,attempts:n(t.attempts),correct:Math.min(n(t.correct),n(t.attempts))}));
 const weak=themes.filter(t=>t.attempts>=5).sort((a,b)=>a.correct/a.attempts-b.correct/b.attempts||b.attempts-a.attempts).slice(0,3);
 section(400,'Priority themes to practise');table(M,410,[['Theme',227],['Correct',90],['Attempts',90],['Accuracy',116]],weak.map(t=>[pretty(t.theme),f(t.correct),f(t.attempts),pct(t.correct,t.attempts)]),{rowHeight:18});
 note(490,weak.length?'Lowest reported accuracy among themes with at least five attempts.':'At least five attempts per theme are needed for reliable comparisons.');
 section(516,'Most practised themes');table(M,526,[['Theme',227],['Correct',90],['Attempts',90],['Accuracy',116]],[...themes].sort((a,b)=>b.attempts-a.attempts).slice(0,4).map(t=>[pretty(t.theme),f(t.correct),f(t.attempts),pct(t.correct,t.attempts)]),{rowHeight:17});
 section(632,'Recent puzzles to revise');const missed=(puzzle.rows||[]).filter(r=>r.status==='gave_up'||r.status==='solved_after_mistake'||(r.status==='correct'&&n(r.hints)>0)).slice(0,3);
 table(M,641,[['Puzzle',103],['Rating',75],['Result',150],['Review',195]],missed.map(r=>[r.puzzle_id,f(r.puzzle_rating),r.status==='correct'?'With hint':r.status==='gave_up'?'Gave up':'After mistake',/^[A-Za-z0-9]+$/.test(r.puzzle_id||'')?{text:'Open on Lichess',url:'https://lichess.org/training/'+r.puzzle_id}:'N/A']),{rowHeight:17});
 note(728,'Revisit priority themes and use missed-puzzle practice on Chess AnyTime.');
 note(770,'Theme memberships overlap. Daily history is limited to returned dates. No guest or unranked attempts.');note(784,'All attempt records, move details and puzzle links remain available online.');return p;
}

const accuracy=v=>numeric(v)===null?'N/A':Number(v).toFixed(1)+'%';
const lossRate=r=>pct(r.large,r.moves);
function gameCoachingPage(user,c,sample){
 const p=page('Game coaching analysis',user.username,'Recent sample: up to '+sample+' completed games | Standard chess only');
 const {metrics,section,note,table}=p;
 metrics(106,[['Analysed games',f(c.evaluated),f(c.eligible)+' eligible'],['Lichess accuracy',accuracy(c.officialAccuracy),f(c.official)+' games'],['Evaluated moves',f(c.total.moves),'Your moves only'],['Large errors',f(c.total.large),'20+ pp loss']]);
 note(180,'Coverage: '+c.returned+' returned; '+c.eligible+' eligible standard games; '+c.evaluated+' with usable consecutive evaluations.');
 section(207,'Accuracy by game phase');table(M,216,[['Phase',100],['Moves',55],['Games',55],['Mean move',82],['White',80],['Black',80],['Large errors',71]],c.phaseRows.map(q=>[q.phase,f(q.moves),f(q.games),accuracy(q.accuracy),accuracy(q.white.accuracy),accuracy(q.black.accuracy),q.moves?f(q.large):'N/A']),{rowHeight:19});
 note(300,'Mean move accuracy is an estimate from win-chance changes; not official Lichess game accuracy.');
 section(325,'Time controls');table(M,334,[['Format',112],['Sample',76],['Accuracy games',98],['Lichess mean',111],['Large errors / moves',126]],c.formats.slice(0,5).map(q=>[pretty(q.format),q.sampleGames,q.officialGames,accuracy(q.gameAccuracy),q.moves?f(q.large)+' / '+f(q.moves):'N/A']),{rowHeight:18});
 note(453,Object.keys(c.annotations||{}).length?'Lichess annotations: '+(c.annotations.inaccuracy||0)+' inaccuracies, '+(c.annotations.mistake||0)+' mistakes, '+(c.annotations.blunder||0)+' blunders.':c.total.moves?'Evaluation losses: '+c.total.small+' small (5-9.9 pp), '+c.total.medium+' medium (10-19.9), '+c.total.large+' large (20+).':'No move-level evaluations available.');
 section(471,'Recurring error indicators');table(M,480,[['Observed pattern',320],['Occurrences',203]],c.patterns.map(([label,value])=>[label,c.total.moves?f(value):'N/A']),{rowHeight:17});
 note(596,'Patterns can overlap. Counts describe detected evaluation events, not confirmed positional causes.');
 section(621,'Time pressure and conversion');table(M,630,[['Metric',250],['Sample',129],['Result',144]],[['Large errors at <=15s remaining',c.clock.low.moves+' moves',lossRate(c.clock.low)],['Large errors above 15s',c.clock.normal.moves+' moves',lossRate(c.clock.normal)],['Won after reaching 85% win chance',c.conversion.games+' games',pct(c.conversion.wins,c.conversion.games)]],{rowHeight:17});
 section(717,'Coaching priorities');
 note(731,c.strong?'Strongest supported phase: '+c.strong.phase+' ('+accuracy(c.strong.accuracy)+', '+c.strong.games+' games).':'More analysed games are needed to identify reliable phase strengths.');
 note(744,c.weak?'Focus next: '+c.weak.phase+' ('+accuracy(c.weak.accuracy)+'). Review recurring errors from this phase.':'Analyse more recent games on Lichess, then generate this report again.');
 const lowRate=c.clock.low.moves?c.clock.low.large/c.clock.low.moves:0,normalRate=c.clock.normal.moves?c.clock.normal.large/c.clock.normal.moves:0;
 note(758,c.clock.low.moves>=10&&c.clock.normal.moves>=10&&lowRate-normalRate>=.1?'Time pressure: practise longer games and preserve clock time for critical positions.':c.patterns[0][1]>=3?'Calculation: review missed opportunities after opponent errors, then practise mixed tactics.':c.conversion.dropped>=3?'Conversion: revisit dropped advantages and practise simplifying with a clear purpose.':'Review critical moves and build a larger analysed sample.');
 note(770,'Evaluation gaps and unsupported variants excluded. Phase data requires Lichess division information.');
 note(784,'At least 5 games and 30 evaluated moves required for a phase recommendation.');return p;
}
function repertoireCoachingPage(user,c){
 const p=page('Opening and critical positions',user.username,'Opening repertoire by colour | Recent completed standard games');
 const {section,note,table}=p;
 const cols=[['Opening family',213],['Games',57],['Score',60],['Eval games',84],['Opening acc.',109]];
 for(const [color,y] of [['white',125],['black',316]]){
  section(y,'As '+pretty(color));const r=c.repertoire[color];let shown=r.list.slice(0,5);
  if(r.priority&&!shown.includes(r.priority))shown=[...shown.slice(0,4),r.priority];
  table(M,y+10,cols,shown.map(x=>[x.opening,x.games,accuracy(x.score),x.analysedGames,accuracy(x.accuracy)]),{rowHeight:21});
  note(y+144,r.priority?'Priority: '+r.priority.opening+' ('+accuracy(r.priority.accuracy)+', '+r.priority.analysedGames+' analysed games).':'No sufficiently supported low-accuracy opening identified.');
  note(y+158,r.priority?.variation?'Review: '+r.priority.variation:'Revisit the early evaluation swings rather than judging openings by wins alone.');
 }
 section(513,'Critical moves to review');const reason=m=>m.missedMate?'Lost forced mate':m.allowedMate?'Allowed forced mate':m.droppedAdvantage?'Dropped advantage':m.missedOpportunity?'Missed opportunity':m.judgment||'Evaluation swing';
 table(M,525,[['Move',68],['Phase',86],['Loss (pp)',60],['Reason',133],['Best (UCI)',82],['Review',94]],c.critical.map(m=>[(Math.ceil(m.ply/2))+(m.color==='black'?'... ':'. ')+m.san,m.phase||'Unknown',m.loss.toFixed(1),reason(m),m.best||'N/A',{text:'Open game',url:'https://lichess.org/'+m.id+'/'+m.color+'#'+m.ply}]),{rowHeight:22});
 note(674,'One critical move per game. Loss = winning-chance drop (pp). Engine alternative if exported.');
 section(711,'Training recommendation');
 note(727,'Opening: replay the priority lines as both colours and check the first serious evaluation drop.');
 note(741,'Calculation: replay the critical moves without the engine, then compare with Lichess analysis.');
 note(770,'Opening priorities: >=5 analysed games, >=30 opening moves and <85% mean accuracy. Mixed formats.');
 note(784,'Opening accuracy is a move-level estimate. Score is wins plus half of draws / decided games.');return p;
}
function puzzleCoachingPage(user,c){
 const p=page('Puzzle coaching plan',user.username,'Ranked puzzle history | Theme totals and up to 30 recent attempts');
 const {section,note,table,metrics}=p,r=c.rows;
 metrics(106,[['Recent graded',f(r.attempts),'Returned attempts'],['Clean solves',pct(r.clean,r.attempts),'No hint or mistake'],['With mistakes',pct(r.mistakes,r.attempts),'Any recorded error'],['Median elapsed',time(r.median),'Includes pauses']]);
 section(191,'Strengths and improvement priorities'); const themeCols=heading=>[[heading,155],['Tries',48],['Acc.',51]];
 table(M,202,themeCols('Strength'),c.strong.map(t=>[pretty(t.theme),t.attempts,accuracy(t.accuracy)]),{rowHeight:19});
 table(M+269,202,themeCols('Priority'),c.weak.map(t=>[pretty(t.theme),t.attempts,accuracy(t.accuracy)]),{rowHeight:19});
 note(327,'Left: strongest (>=80%). Right: priority (<80%). Both need at least 5 theme attempts.');
 section(351,'Difficulty and clean accuracy');table(M,362,[['Puzzle rating',130],['Attempts',83],['Clean',90],['Correct',95],['Median elapsed',125]],c.bands.map(b=>[b.band,b.attempts,pct(b.clean,b.attempts),pct(b.correct,b.attempts),time(b.median)]),{rowHeight:18});
 note(460,'Rating bands use recent graded records only; fewer than five attempts is preliminary.');
 section(487,'Recent habits and progress');
 note(503,r.hinted+' attempts used hints | '+r.mistakes+' contained mistakes | '+r.gaveUp+' were given up.');
 note(518,c.recentHalf?'Clean accuracy: last 10 '+pct(c.recentHalf.clean,10)+' vs previous 10 '+pct(c.priorHalf.clean,10)+'.':'At least 20 recent graded attempts required for a 10 vs 10 comparison.');
 section(546,'Positions for revision');table(M,558,[['Puzzle',90],['Theme(s)',204],['Result',95],['Review',134]],c.revision.slice(0,5).map(x=>[x.id,x.themes.map(pretty).join(', '),x.result,/^[A-Za-z0-9]+$/.test(x.id||'')?{text:'Open puzzle',url:'https://lichess.org/training/'+x.id}:'N/A']),{rowHeight:20});
 section(699,'Recommended training');
 note(715,c.weak.length?'Prioritise '+c.weak.slice(0,2).map(t=>pretty(t.theme)).join(' and ')+': practise in focused theme mode.':'Complete more ranked theme practice to establish dependable weaknesses.');
 note(730,'Re-solve missed puzzles without hints; then use mixed practice to test transfer.');
 note(744,r.hinted||r.mistakes?'Before moving, check opponent threats and calculate the full continuation.':'Build consistency by recording more attempts across themes and difficulty bands.');
 note(770,'Theme totals may overlap; recent timing is elapsed wall time, not active thinking time.');
 note(784,'Use Puzzle Arena theme filters and missed-puzzle revision; recorded scores are unchanged.');return p;
}
function studyPage(user,title,data){
 const c=data.cycle||{},rows=Array.isArray(data.results)?data.results:[],stats={correct:0,incorrect:0,assisted:0,unavailable:0};for(const r of rows)if(Object.hasOwn(stats,r.status))stats[r.status]++;
 const graded=stats.correct+stats.incorrect+stats.assisted,times=rows.filter(r=>['correct','incorrect','assisted'].includes(r.status)&&numeric(r.seconds)!==null&&r.seconds>=0).map(r=>Number(r.seconds)).sort((a,b)=>a-b),sum=rows.reduce((a,r)=>a+n(r.seconds),0);
 const p=page('Study performance',user.username,ascii(title)+' | Cycle '+c.number+' | Completed '+date(c.completed_at));const {metrics,section,note,table,strip}=p;
 metrics(106,[['Accuracy',pct(stats.correct,graded),'First attempt'],['Correct',f(stats.correct),f(graded)+' graded'],['Total time',time(sum),'Recorded time'],['Average time',time(times.length?times.reduce((a,b)=>a+b,0)/times.length:null),'Graded positions']]);
 section(187,'First-attempt outcomes');strip(M,199,WIDTH,[[stats.correct,C.green],[stats.incorrect,C.red],[stats.assisted,C.amber],[stats.unavailable,C.gray]]);
 table(M,217,[['Correct',130],['Incorrect',130],['Assisted',130],['Ungraded',133]],[[stats.correct,stats.incorrect,stats.assisted,stats.unavailable]],{rowHeight:20});
 note(271,'Total puzzles: '+f(c.total)+' | Started: '+date(c.started_at)+' | Ungraded positions excluded from accuracy.');
 section(304,'Cycle comparison');const comparisons=[{number:c.number,total:graded+stats.unavailable,correct:stats.correct,unavailable:stats.unavailable,seconds:sum},...(data.comparisons||[]).filter(r=>r.number!==c.number)].sort((a,b)=>b.number-a.number).slice(0,7);table(M,314,[['Cycle',126],['Accuracy',132],['Correct / graded',143],['Solving time',122]],comparisons.map(r=>{const g=n(r.total)-n(r.unavailable);return [r.number,numeric(r.correct)===null?'N/A':pct(n(r.correct),g),numeric(r.correct)===null?'N/A':f(r.correct)+' / '+f(g),time(r.seconds)]}),{rowHeight:18});
 const missed=rows.filter(r=>['incorrect','assisted'].includes(r.status)).sort((a,b)=>a.puzzle-b.puzzle);
 section(486,'Revision priorities');note(500,missed.length+' positions to revisit | Revision does not change official cycle results.');
 const revisionEnd=table(M,510,[['Puzzle',133],['First result',230],['Time',160]],missed.slice(0,9).map(r=>[r.puzzle,pretty(r.status),time(r.seconds)]),{rowHeight:18});
 if(missed.length>9)note(revisionEnd+13,'Showing first 9 of '+missed.length+' revision positions. Review the full list in Study Arena.');
 const next=Math.min(733,revisionEnd+(missed.length>9?34:22));section(next,'Next step');note(next+15,missed.length?'Revise incorrect and assisted puzzles before starting the next cycle.':'Continue to the next cycle or study.');
 note(784,'Complete results and solutions remain available online.');return p;
}
function serialize(pages){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'],kids=[];
 for(const [i,page] of pages.entries()){const {content,links}=page.finish(i+1,pages.length);const contentRef=objects.push('<< /Length '+content.length+' >>\nstream\n'+content+'endstream');const annots=links.map(l=>objects.push('<< /Type /Annot /Subtype /Link /Rect ['+[l.x,H-l.y-l.h,l.x+l.w,H-l.y].map(v=>v.toFixed(2)).join(' ')+'] /Border [0 0 0] /A << /S /URI /URI ('+literal(l.url)+') >> >>'));const pageRef=objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+contentRef+' 0 R'+(annots.length?' /Annots ['+annots.map(a=>a+' 0 R').join(' ')+']':'')+' >>');kids.push(pageRef+' 0 R');}
 objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const start=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return new TextEncoder().encode(pdf);
}
function performance(user,puzzle,games,sample,scope='all',coaching=null){const pages=[];if(scope!=='puzzles'){pages.push(gamePage(user,games,sample,!!coaching?.games));if(coaching?.games)pages.push(gameCoachingPage(user,coaching.games,sample),repertoireCoachingPage(user,coaching.games));}if(scope!=='games'){pages.push(puzzlePage(user,puzzle));if(coaching?.puzzle)pages.push(puzzleCoachingPage(user,coaching.puzzle));}return serialize(pages);}
function study(user,title,data){return serialize([studyPage(user,title,data)]);}
function download(bytes,filename){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=filename.replace(/[^A-Za-z0-9._-]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
const api={performance,study,download};if(typeof module!=='undefined')module.exports=api;else root.caReportPDF=api;
})(globalThis);
