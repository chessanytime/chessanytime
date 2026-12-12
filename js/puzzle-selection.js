/* Pure candidate scoring & training preferences; server remains authoritative for XP. */
const caPuzzleSelection = (() => {
 const generic=new Set(['short','long','veryLong','oneMove','crushing','advantage','equality','opening','middlegame','endgame','master','masterVsMaster','superGM','healthyMix','defensiveMove','quietMove']);
 const tags=value=>String(value||'').split(/\s+/).filter(x=>x&&!generic.has(x));
 const key=fen=>String(fen||'').trim().split(/\s+/).slice(0,4).join(' ');
 function target(base,offset){return Math.max(100,Math.min(3500,Math.round(base+offset)));}
 function range(base,offset){const center=target(base,offset),width=offset?100:125;return [Math.max(0,center-width),Math.min(4000,center+width)];}
 function weaknesses(rows){return (Array.isArray(rows)?rows:[]).filter(t=>typeof t.theme==='string'&&!generic.has(t.theme)&&Number(t.attempts)>=3).map(t=>({theme:t.theme,score:Math.max(0,1-(Number(t.correct)+2)/(Number(t.attempts)+4))})).sort((a,b)=>b.score-a.score).slice(0,8);}
 function preference(rows,recent=[],random=Math.random){
  const weak=weaknesses(rows),p=random(),last=recent.slice(-6),themes=last.flatMap(v=>tags(v.theme)),white=last.filter(v=>v.side==='w').length;
  const kind=p<.5?'matched':p<.75&&weak.length?'weak':p<.9?'variety':'challenge';
  return {kind,weak,avoid:new Set(themes),side:last.length>=3?(white/last.length>.66?'b':white/last.length<.34?'w':null):null};
 }
 function weight(row,min,max,meta,pref={}){
  const center=(min+max)/2,theme=tags(row[4]),m=meta?.get(row[0]);
  let w=(Number.isFinite(m?.[2])?Math.max(.35,Math.min(1.8,1+m[2]/100)):1)*(Number.isFinite(m?.[1])?1+Math.min(1,Math.log10(1+Math.max(0,m[1]))/5):1)*(Number.isFinite(m?.[3])?Math.max(.5,Math.min(1.5,100/Math.max(40,m[3]))):1)/(1+Math.abs(row[3]-center)/175);
  if(pref.kind==='weak'){const score=Math.max(0,...(pref.weak||[]).filter(x=>theme.includes(x.theme)).map(x=>x.score));w*=score?1+5*score:.35;}
  if(pref.kind==='variety')w*=theme.some(t=>pref.avoid?.has(t))?.35:2;
  if(pref.kind==='challenge')w*=1+2*Math.max(0,(row[3]-min)/Math.max(1,max-min));
  const raw=String(row[1]).split(' ')[1],side=row[5]?(raw==='w'?'b':'w'):raw;
  if(pref.side&&side===pref.side)w*=1.65;
  return w;
 }
 return {key,tags,target,range,weaknesses,preference,weight};
})();
