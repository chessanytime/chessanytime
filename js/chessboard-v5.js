// Board interactions: click-to-move, drag-and-drop, coloured arrows and square marks.
const puzzleBoard=$('#bd');
let annotationPosition=null;
let dragGhost=null, previousBoard=null, boardOrientation=null, skipMoveAnimation=false;
let showLegalMoves=true;
try{
 const saved=localStorage.getItem('caShowLegalMoves');
 if(saved==='true'||saved==='false')showLegalMoves=saved==='true';
 else if(saved!==null)console.warn('Invalid saved legal-move display preference.');
}catch(error){console.warn('Could not restore the legal-move display preference:',error)}
const markColours={g:'#15781b',r:'#882020',b:'#003088',y:'#e68f00'};
let drawMode=false,selectedBrush='g';
function syncDrawingControls(){
 document.querySelectorAll('[data-board-draw-mode]').forEach(b=>{
  b.setAttribute('aria-pressed',String(drawMode));
  b.textContent=drawMode?'Draw: on':'Draw: off';
 });
 document.querySelectorAll('[data-board-brush]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.boardBrush===selectedBrush)));
 puzzleBoard.classList.toggle('drawing-mode',drawMode);
}
function setDrawMode(value){drawMode=value;syncDrawingControls();}

function squareAtPoint(e){
 const r=puzzleBoard.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 if(x<0||y<0||x>=r.width||y>=r.height)return null;
 let file=Math.min(7,Math.floor(x/r.width*8)),rank=Math.min(7,Math.floor(y/r.height*8));
 if(flip){file=7-file;rank=7-rank}
 return 'abcdefgh'[file]+(8-rank);
}
// Annotation revision 5: independent geometry and render validation.
function isArrowGeometry(from,to){
 if(!/^[a-h][1-8]$/.test(from)||!/^[a-h][1-8]$/.test(to))return false;
 const dx=Math.abs(from.charCodeAt(0)-to.charCodeAt(0)),dy=Math.abs(Number(from[1])-Number(to[1]));
 return dx===0||dy===0||dx===dy||(dx===1&&dy===2)||(dx===2&&dy===1);
}
// Snap drawings to the closest rank, file, diagonal or knight-jump square.
function snappedArrowSquare(from,e){
 const r=puzzleBoard.getBoundingClientRect();
 const x=(e.clientX-r.left)*8/r.width,y=(e.clientY-r.top)*8/r.height;
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=8||y>=8)return null;
 if(!/^[a-h][1-8]$/.test(from))return null;
 let best=from,dist=Infinity;
 for(let f=0;f<8;f++)for(let rank=0;rank<8;rank++){
  if(!isArrowGeometry(from,'abcdefgh'[f]+(rank+1)))continue;
  const cx=(flip?7-f:f)+.5,cy=(flip?rank:7-rank)+.5;
  const d=(cx-x)**2+(cy-y)**2;
  if(d<dist){dist=d;best='abcdefgh'[f]+(rank+1)}
 }
 return best;
}
function gestureColour(e){
 const blue=e.altKey||e.metaKey,red=e.ctrlKey||(e.button===2&&e.shiftKey);
 return red&&blue?'y':red?'r':blue?'b':drawMode?selectedBrush:'g';
}
function clearGhost(){
 puzzleBoard.classList.remove('is-marking');document.body.classList.remove('ca-board-marking');
 if(dragGhost){dragGhost.remove();dragGhost=null}
 puzzleBoard.classList.remove('is-grabbing');document.body.classList.remove('ca-board-grabbing');
 puzzleBoard.querySelectorAll('.drag-source').forEach(x=>x.classList.remove('drag-source'));
}
function moveGhost(e){
 if(!dragGhost)return;
 const r=puzzleBoard.getBoundingClientRect();
 dragGhost.style.left=(e.clientX-r.left)+'px';
 dragGhost.style.top=(e.clientY-r.top)+'px';
}
function paintMarks(){
 puzzleBoard.querySelector('.marks')?.remove();
 const svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg');
 svg.setAttribute('class','marks');svg.style.zIndex='20';svg.setAttribute('viewBox','0 0 8 8');svg.setAttribute('aria-hidden','true');
 const xy=sq=>{let x='abcdefgh'.indexOf(sq[0]),y=8-Number(sq[1]);if(flip){x=7-x;y=7-y}return [x+.5,y+.5]};
 const preview=activeGesture?.mode==='mark'&&activeGesture.to?{from:activeGesture.from,to:activeGesture.to,col:activeGesture.col,preview:true}:null;
 const matches=(a,b)=>a.from===b.from&&a.to===b.to;
 const marks=[...boardMarks.filter(mark=>!userBoardMarks.some(user=>matches(user,mark))),...userBoardMarks].filter(m=>!preview||!matches(m,preview));
 if(preview)marks.push(preview);
 marks.forEach(m=>{
  if(!isArrowGeometry(m.from,m.to))return;
  const group=document.createElementNS(svgNS,'g');
  group.setAttribute('opacity',m.preview?'.54':'.60');
  svg.appendChild(group);
  const [x1,y1]=xy(m.from),[x2,y2]=xy(m.to),color=markColours[m.col]||markColours.g;
  if(m.from===m.to){
   const c=document.createElementNS(svgNS,'circle');c.setAttribute('cx',x1);c.setAttribute('cy',y1);c.setAttribute('r','.46875');if(m.preview)c.setAttribute('data-preview','true');
   c.setAttribute('fill','none');c.setAttribute('stroke',color);group.appendChild(c);
  }else{
   // One continuous silhouette avoids a visible seam or doubled opacity
   // between the shaft and the arrowhead. Dimensions are in square units.
   const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,nx=-uy,ny=ux;
   const width=m.preview?.1328:.15625,half=width/2;
   const headHalf=width*1.85,headLength=width*2.9;
   const crowded=marks.some(other=>{
    if(other===m||other.from===other.to||other.to!==m.to)return false;
    const [ox,oy]=xy(other.from),vx=x2-ox,vy=y2-oy;
    return (vx*ux+vy*uy)/Math.hypot(vx,vy)>.707;
   });
   const tipDistance=len-(crowded&&!m.preview?.15625:0);
   const neck=tipDistance-headLength;
   const point=(along,across)=>[x1+ux*along+nx*across,y1+uy*along+ny*across].map(v=>v.toFixed(5)).join(' ');
   const p=document.createElementNS(svgNS,'path');
   p.setAttribute('d','M '+point(0,-half)+' L '+point(neck,-half)+' L '+point(neck,-headHalf)+' L '+point(tipDistance,0)+' L '+point(neck,headHalf)+' L '+point(neck,half)+' L '+point(0,half)+' A '+half+' '+half+' 0 0 1 '+point(0,-half)+' Z');
   p.setAttribute('fill',color);group.appendChild(p);
  }
 });
 puzzleBoard.appendChild(svg);
}
function createDragGhost(sq,e){
 const im=puzzleBoard.querySelector('.sq[data-s="'+sq+'"] .pc');
 if(!im||dragGhost)return;
 dragGhost=document.createElement('div');dragGhost.className='drag-ghost';
 const clone=document.createElement('img');clone.src=im.src;clone.alt='';dragGhost.appendChild(clone);puzzleBoard.appendChild(dragGhost);
 im.parentElement.classList.add('drag-source');puzzleBoard.classList.add('is-grabbing');document.body.classList.add('ca-board-grabbing');moveGhost(e);
}

 // Lichess-inspired view mode: legal moves extend a tree at the current node.
 // Original solution is inserted first; analysis never changes solver state.
 let caVariation=null;
 const caAnalysisReady=()=>!!(done&&g&&cur&&!puzzleWaiting&&!window.pgnStudy);
 const caNavIds={first:['review-first','study-first'],prev:['review-prev','study-prev-move'],next:['review-next','study-next-move'],last:['review-last','study-last']};
 const caNav=document.getElementById('review-last')||document.getElementById('study-last');
 const caTreePanel=document.createElement('div');caTreePanel.className='ca-analysis-tree';caTreePanel.hidden=true;
 if(caNav)caNav.parentElement.insertAdjacentElement('afterend',caTreePanel);
 function caNode(position,parent=null,move=null){return {position,parent,move,last:move?[move.from,move.to]:null,children:[],main:false};}
 function caSyncVariation(){
  if(!caAnalysisReady()){caVariation=null;return;}
  if(caVariation?.owner===cur)return;
  const isStudy=typeof played!=='undefined'&&typeof initialFen!=='undefined';
  const source=isStudy?played:(typeof puzzleReview!=='undefined'?puzzleReview?.moves:null);
  if(!Array.isArray(source))return;
  const root=caNode(new Chess(isStudy?initialFen:cur.fen));root.main=true;
  let node=root;const main=[root];
  for(const u of source){const pos=new Chess(node.position.fen());const move=pos.move(typeof u==='string'?{from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}:{from:u.from,to:u.to,promotion:u.promotion});if(!move)break;const child=caNode(pos,node,move);child.main=true;node.children.push(child);node=child;main.push(node);}
  const ply=isStudy?reviewIndex:puzzleReview.ply;
  caVariation={owner:cur,root,node:main[ply]||node,main};
 }
 function caDisplayedPosition(){caSyncVariation();return caVariation?caVariation.node.position:(typeof liveReviewFrame!=='undefined'&&liveReviewFrame?liveReviewFrame.position:g);}
 function caJump(node,sound=true){if(!caVariation||!node||node===caVariation.node)return;const old=caVariation.node;caVariation.node=node;sel=null;userBoardMarks=[];boardMarks=[];if(sound)window.boardSound?.(node===old.parent?old.move:node.move);draw();}
 function caAnalysisPlay(from,to,promotion){
  if(!caAnalysisReady())return false;
  caSyncVariation();if(!caVariation)return true;
  const node=caVariation.node,pos=node.position,legal=pos.moves({square:from,verbose:true}).filter(m=>m.to===to);
  if(!legal.length)return true;
  if(!promotion&&legal.some(m=>m.promotion)){if(typeof requestStudyPromotion==='function')requestStudyPromotion(from,to,legal);else requestPromotion(from,to,legal);return true;}
  const next=new Chess(pos.fen()),move=next.move({from,to,promotion});if(!move)return true;
  let child=node.children.find(n=>n.move.from===from&&n.move.to===to&&(n.move.promotion||'')===(move.promotion||''));
  if(!child){child=caNode(next,node,move);node.children.push(child);}
  caJump(child);return true;
 }
 function caVariationControls(){
  caTreePanel.hidden=!caVariation;if(!caVariation){const original=document.getElementById('review-moves');if(original)original.style.removeProperty('display');return;}
  const v=caVariation,n=v.node;
  for(const [action,ids] of Object.entries(caNavIds))for(const id of ids){const b=document.getElementById(id);if(b)b.disabled=action==='first'||action==='prev'?!n.parent:!n.children.length;}
  caTreePanel.replaceChildren();
  for(const child of v.main.slice(1)){const parent=child.parent,btn=document.createElement('button');btn.type='button';btn.textContent=parent.position.fen().split(' ')[5]+(parent.position.turn()==='w'?'. ':'... ')+child.move.san;btn.setAttribute('aria-pressed',String(child===n));btn.className='ca-analysis-move';btn.onclick=()=>caJump(child);caTreePanel.append(btn);}

  const original=document.getElementById('review-moves');if(original)original.style.display='none';
 }
 document.addEventListener('click',e=>{caSyncVariation();if(!caVariation)return;const b=e.target.closest('button');if(!b)return;const action=Object.keys(caNavIds).find(k=>caNavIds[k].includes(b.id));if(!action)return;e.preventDefault();e.stopImmediatePropagation();const v=caVariation;let n=v.node;if(action==='first')n=v.root;else if(action==='prev')n=n.parent;else if(action==='next')n=n.children[0];else while(n.children.length)n=n.children[0];caJump(n);},true);
function caInputPosition(){if(caAnalysisReady())return caDisplayedPosition();return typeof puzzleInputPosition==='function'?puzzleInputPosition():g;}
function caCanInput(){return caAnalysisReady()||!done&&(!puzzleWaiting||(typeof puzzleCanPremove==='function'&&puzzleCanPremove()));}
function caLegalFrom(sq){return caInputPosition()?.moves({square:sq,verbose:true})||[];}
// Puzzle glyphs from lichess-org/chessground, src/glyph.ts (GPL-3.0-or-later).
// First annotation in the stack, as used by lila/ui/puzzle/src/autoShape.ts.
const puzzleVerdictSvg = {
 correct: '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="ca-verdict-shadow"><feDropShadow dx="4" dy="7" flood-opacity=".5" stdDeviation="5"/></filter></defs><g transform="matrix(.4 0 0 .4 71 -12)"><circle cx="50" cy="50" r="50" fill="#22ac38" filter="url(#ca-verdict-shadow)"/><path fill="#fff" d="M87 32.8q0 2-1.4 3.2L51 70.6 44.6 77q-1.7 1.3-3.4 1.3-1.8 0-3.1-1.3L14.3 53.3Q13 52 13 50q0-2 1.3-3.2l6.4-6.5Q22.4 39 24 39q1.9 0 3.2 1.3l14 14L72.7 23q1.3-1.3 3.2-1.3 1.6 0 3.3 1.3l6.4 6.5q1.3 1.4 1.3 3.4z"/></g></svg>',
 wrong: '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="ca-verdict-shadow"><feDropShadow dx="4" dy="7" flood-opacity=".5" stdDeviation="5"/></filter></defs><g transform="matrix(.4 0 0 .4 71 -12)"><circle cx="50" cy="50" r="50" fill="#df5353" filter="url(#ca-verdict-shadow)"/><path fill="#fff" d="M79.4 68q0 1.8-1.4 3.2l-6.7 6.7q-1.4 1.4-3.5 1.4-1.9 0-3.3-1.4L50 63.4 35.5 78q-1.4 1.4-3.3 1.4-2 0-3.5-1.4L22 71.2q-1.4-1.4-1.4-3.3 0-1.7 1.4-3.5L36.5 50 22 35.4Q20.6 34 20.6 32q0-1.7 1.4-3.5l6.7-6.5q1.2-1.4 3.5-1.4 2 0 3.3 1.4L50 36.6 64.5 22q1.2-1.4 3.3-1.4 2.3 0 3.5 1.4l6.7 6.5q1.4 1.8 1.4 3.5 0 2-1.4 3.3L63.5 49.9 78 64.4q1.4 1.8 1.4 3.5z"/></g></svg>'
};

function draw(){
 caSyncVariation();
 const frame=caVariation?caVariation.node:(typeof liveReviewFrame==='undefined'?null:liveReviewFrame);
 if(typeof replayBounds==='function'){
  const {ply,end}=replayBounds();
  updateReplayButtons(ply,end);
 }
 puzzleBoard.inert=!!frame&&!caAnalysisReady();
 const feedback=frame||typeof puzzleMoveFeedback==='undefined'?null:puzzleMoveFeedback;
 renderPuzzleBoard(frame?frame.position:g,frame?frame.last:last,feedback,frame?null:hintSq);caVariationControls();
}
function renderPuzzleBoard(g,last,puzzleMoveFeedback,hintSq){
 const bd=puzzleBoard;
 if(!g){bd.replaceChildren();previousBoard=null;boardOrientation=null;annotationPosition=null;return}
 const nextAnnotationPosition=g.fen();
 if(annotationPosition!==null&&annotationPosition!==nextAnnotationPosition){userBoardMarks=[];if(activeGesture?.mode==='mark'){activeGesture=null;clearGhost();}}
 annotationPosition=nextAnnotationPosition;
 const bo=g.board(),targets={},position={};
 if(sel&&showLegalMoves&&!puzzleWaiting)g.moves({square:sel,verbose:true}).forEach(m=>targets[m.to]=m.captured?'cap':'dot');
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=bo[r][f];if(p)position['abcdefgh'[f]+(8-r)]=p.color+p.type;}
 const sameOrientation=boardOrientation===flip,existing=[...bd.querySelectorAll(':scope > .sq')],old=sameOrientation&&existing.length===64?previousBoard:null;
 if(!sameOrientation||existing.length!==64){
  bd.replaceChildren();for(let i=0;i<64;i++){const d=document.createElement('div');d.setAttribute('role','button');d.tabIndex=i===0?0:-1;bd.append(d);}
 }
 const squares=[...bd.children].slice(0,64);
 const coords=sq=>{let f='abcdefgh'.indexOf(sq[0]),r=8-Number(sq[1]);return flip?[7-f,7-r]:[f,r]};
 const changed=old?Array.from(new Set([...Object.keys(old),...Object.keys(position)])).filter(s=>old[s]!==position[s]):[];
 const departures=changed.filter(s=>old[s]),used=new Set(),animate=!!old&&changed.length<=6&&!skipMoveAnimation&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 skipMoveAnimation=false;
 let checkSquare=null;if(g.in_check())checkSquare=Object.keys(position).find(s=>position[s]===g.turn()+'k');
 for(let v=0;v<64;v++){
  let r=Math.floor(v/8),f=v%8;if(flip){r=7-r;f=7-f}
  const sq='abcdefgh'[f]+(8-r),pc=bo[r][f],d=squares[v],sameSquare=d.dataset.s===sq;
  d.className='sq '+((r+f)%2?'d':'l');d.dataset.s=sq;
  if(!sameSquare){d.replaceChildren();d.tabIndex=v===0?0:-1;}
  d.setAttribute('aria-label',sq+(pc?' '+(pc.color==='w'?'white':'black')+' '+({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}[pc.type]):' empty')+(targets[sq]?(targets[sq]==='cap'?', legal capture':', legal move'):''));
  d.setAttribute('aria-pressed',String(sel===sq));
  const feedback=typeof puzzleMoveFeedback!=='undefined' && puzzleMoveFeedback?.square===sq ? puzzleMoveFeedback : null;
  let badge=d.querySelector('.move-verdict');
  if(feedback){
   if(!badge){
    badge=document.createElement('span');
    badge.className='move-verdict';
    badge.setAttribute('aria-hidden','true');
    d.appendChild(badge);
   }
   const verdict=feedback.correct?'correct':'wrong';
   if(badge.dataset.verdict!==verdict){
    badge.innerHTML=puzzleVerdictSvg[verdict];
    badge.dataset.verdict=verdict;
   }
   d.setAttribute('aria-label',d.getAttribute('aria-label')+(feedback.correct?', correct move':', wrong move'));
  }else if(badge)badge.remove();
  if(last?.includes(sq))d.classList.add('last');
  if(typeof puzzlePremove!=='undefined'&&puzzlePremove&&(puzzlePremove.from===sq||puzzlePremove.to===sq))d.classList.add('ca-premove');
  if(sel===sq)d.classList.add('sel');if(hintSq===sq)d.classList.add('hint');if(targets[sq])d.classList.add(targets[sq]);
  if(checkSquare===sq)d.classList.add('in-check');
  if(pc&&!bd.inert&&caCanInput()&&(caAnalysisReady()?pc.color===g.turn():pc.color===cur?.side0&&(!puzzleWaiting?pc.color===g.turn():true)))d.classList.add('can-grab');
  if(activeGesture?.mode==='piece'&&activeGesture.moved&&activeGesture.from===sq)d.classList.add('drag-source');
  let im=d.querySelector('.pc');
  if(im&&(!pc||im.dataset.piece!==position[sq])){im.remove();im=null}
  if(pc&&!im){
   im=document.createElement('img');im.className='pc';im.alt='';im.draggable=false;im.dataset.piece=position[sq];
   im.src='https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/'+pc.color+pc.type.toUpperCase()+'.svg';d.prepend(im);
   if(animate&&old[sq]!==position[sq]){
    const [x,y]=coords(sq);const candidates=departures.filter(s=>!used.has(s)&&old[s]===position[sq]&&s!==sq);
    candidates.sort((a,b)=>{const [ax,ay]=coords(a),[bx,by]=coords(b);return Math.hypot(ax-x,ay-y)-Math.hypot(bx-x,by-y)});
    if(candidates.length){const from=candidates[0];used.add(from);const [fx,fy]=coords(from);im.animate?.([{transform:'translate('+((fx-x)*100)+'%,'+((fy-y)*100)+'%)',zIndex:6},{transform:'translate(0,0)',zIndex:6}],{duration:200,easing:'cubic-bezier(.2,.7,.25,1)'});}
   }
  }
  if(!sameSquare){
   if(v%8===(bd.closest('#puzzles') ? 7 : 0)){const c=document.createElement('i');c.className='co r';c.textContent=8-r;d.appendChild(c)}
   if(v>55){const c=document.createElement('i');c.className='co f';c.textContent='abcdefgh'[f];d.appendChild(c)}
  }
 }
 previousBoard=position;boardOrientation=flip;paintMarks();
}
function toggleMark(from,to,col){
 if(!isArrowGeometry(from,to))return;
 const same=m=>m.from===from&&m.to===to;
 const existing=userBoardMarks.find(same);
 userBoardMarks=userBoardMarks.filter(m=>!same(m));
 if(!existing||existing.col!==col)userBoardMarks.push({from,to,col});
 boardMarks=boardMarks.filter(m=>!same(m));
}
function clearBoardMarks(){
 const hadMarks=boardMarks.length>0||userBoardMarks.length>0||!!hintSq;
 boardMarks=[];userBoardMarks=[];hintSq=null;
 return hadMarks;
}
puzzleBoard.addEventListener('pointerdown',e=>{
 const sq=squareAtPoint(e);if(!sq||!g)return;
 if(activeGesture||(!e.isPrimary&&e.isPrimary!==undefined)||(e.button!==0&&e.button!==2))return;
 e.preventDefault();try{puzzleBoard.setPointerCapture(e.pointerId)}catch(_){}
 const colour=gestureColour(e);
 if(e.button===2||(e.button===0&&(drawMode||e.shiftKey))){
  sel=null;hintSq=null;boardMarks=[];
  activeGesture={mode:'mark',from:sq,to:sq,pointerId:e.pointerId,col:colour};
  puzzleBoard.classList.add('is-marking');document.body.classList.add('ca-board-marking');
  draw();
  return;
 }
 const hadMarks=clearBoardMarks();
 if(hadMarks)paintMarks();
 if(!caCanInput()){if(hadMarks)draw();return}
 const pos=caInputPosition(),p=pos.get(sq);
 if(p&&(caAnalysisReady()?p.color===pos.turn():p.color===cur.side0&&(!puzzleWaiting?p.color===g.turn():true))){
  if(typeof puzzleClearPremove==='function')puzzleClearPremove();
  const wasSelected=sel===sq;
  sel=sq;hintSq=null;
  activeGesture={mode:'piece',from:sq,to:sq,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false,wasSelected};
  draw();
  // Show the held piece immediately; retain the movement threshold for click vs drag.
  createDragGhost(sq,e);
 }else{
  activeGesture={mode:'click',from:sq,to:sq,pointerId:e.pointerId};
 }
});
puzzleBoard.addEventListener('pointermove',e=>{
 if(!activeGesture||activeGesture.pointerId!==e.pointerId)return;
 const to=squareAtPoint(e);
 if(activeGesture.mode==='mark'){
  const snapped=snappedArrowSquare(activeGesture.from,e);
  if(activeGesture.to!==snapped){activeGesture.to=snapped;paintMarks();}
  return;
 }
 if(to)activeGesture.to=to;
 if(activeGesture.mode==='piece'){
  if(Math.hypot(e.clientX-activeGesture.startX,e.clientY-activeGesture.startY)>5)activeGesture.moved=true;
  if(activeGesture.moved){createDragGhost(activeGesture.from,e);moveGhost(e);}
 }
});
puzzleBoard.addEventListener('pointerup',e=>{
 if(!activeGesture||activeGesture.pointerId!==e.pointerId)return;
 e.preventDefault();const a=activeGesture;activeGesture=null;
 const end=squareAtPoint(e),to=end||a.to;clearGhost();
 if(a.mode==='mark'){
  const snapped=snappedArrowSquare(a.from,e);
  if(snapped)toggleMark(a.from,snapped,a.col);
  paintMarks();return;
 }
 if(a.mode==='piece'){
  if(!g||!caCanInput()){draw();return}
  if(a.moved&&end&&end!==a.from&&caLegalFrom(a.from).some(m=>m.to===end)){
   boardMarks=[];skipMoveAnimation=true;play(a.from,end);skipMoveAnimation=false;return;
  }
  if(a.moved){sel=null;draw();return}
  if(to===a.from){if(a.wasSelected)sel=null;draw();return}
  if(to&&sel===a.from&&caLegalFrom(a.from).some(m=>m.to===to)){boardMarks=[];play(a.from,to);return}
 }
 if(a.mode==='click'&&to){click(to);if(caCanInput())draw();}
});
function cancelBoardGesture(e){
 if(!activeGesture||activeGesture.pointerId!==e.pointerId)return;
 activeGesture=null;clearGhost();draw();
}
puzzleBoard.addEventListener('pointercancel',cancelBoardGesture);
puzzleBoard.addEventListener('lostpointercapture',cancelBoardGesture);
puzzleBoard.addEventListener('contextmenu',e=>e.preventDefault());
function click(sq){
 if(!g)return;
 const hadMarks=clearBoardMarks();if(hadMarks)sel=null;
 if(!caCanInput()){if(hadMarks)draw();return}
 const pos=caInputPosition(),p=pos.get(sq);
 if(sel&&sel!==sq&&caLegalFrom(sel).some(m=>m.to===sq)){boardMarks=[];play(sel,sq);return}
 if(typeof puzzleClearPremove==='function')puzzleClearPremove();
 if(p&&(caAnalysisReady()?p.color===pos.turn():p.color===cur.side0&&(!puzzleWaiting?p.color===g.turn():true))){sel=sel===sq?null:sq;draw();return}
 sel=null;draw();
}
puzzleBoard.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&g){event.preventDefault();activeGesture=null;clearGhost();clearBoardMarks();if(typeof puzzleClearPremove==='function')puzzleClearPremove();setDrawMode(false);draw();return;}
 const square=event.target.closest('.sq');if(!square||!g)return;
 const squares=[...puzzleBoard.querySelectorAll('.sq')],index=squares.indexOf(square);
 const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8};
 if(Object.hasOwn(offsets,event.key)){
  event.preventDefault();const next=Math.max(0,Math.min(63,index+offsets[event.key]));
  squares.forEach(item=>item.tabIndex=-1);squares[next].tabIndex=0;squares[next].focus();
 }else if(event.key==='Enter'||event.key===' '){
  event.preventDefault();const coordinate=square.dataset.s;if(drawMode){toggleMark(coordinate,coordinate,selectedBrush);paintMarks();return;}click(coordinate);
  const target=puzzleBoard.querySelector('[data-s="'+coordinate+'"]');if(target){target.tabIndex=0;target.focus()}
 }
});
document.querySelectorAll('[data-board-legal-moves]').forEach(input=>{
 input.checked=showLegalMoves;
 input.addEventListener('change',()=>{
  showLegalMoves=input.checked;
  document.querySelectorAll('[data-board-legal-moves]').forEach(control=>control.checked=showLegalMoves);
  try{localStorage.setItem('caShowLegalMoves',String(showLegalMoves))}
  catch(error){console.warn('Could not save the legal-move display preference:',error)}
  draw();
 });
});
document.querySelectorAll('[data-board-clear-marks]').forEach(button=>{
 button.addEventListener('click',()=>{activeGesture=null;clearGhost();clearBoardMarks();draw()});
});

document.querySelectorAll('[data-board-draw-mode]').forEach(button=>button.addEventListener('click',()=>setDrawMode(!drawMode)));
document.querySelectorAll('[data-board-brush]').forEach(button=>button.addEventListener('click',()=>{
 selectedBrush=button.dataset.boardBrush;setDrawMode(true);
}));
syncDrawingControls();


// Square board resize handle: independent of move/draw gestures.
(()=>{
 const frame=puzzleBoard.closest('.board-frame'),main=puzzleBoard.closest('main');if(!frame||!main)return;
 frame.classList.add('ca-resizable-board');
 const handle=frame.querySelector('.ca-board-resize')||document.createElement('button');handle.type='button';handle.className='ca-board-resize';handle.setAttribute('aria-label','Resize chessboard with arrow keys or drag');handle.title='Resize board';if(!handle.parentElement)frame.append(handle);handle.dataset.ready='true';
 const root=main.querySelector('.pz')||frame.parentElement;
 const clamp=n=>{const limit=max(),minimum=main.id==='puzzles'&&root.classList.contains('ca-workspace-split')?360:240;return Math.max(Math.min(minimum,limit),Math.min(limit,n));};
 function max(){if(main.id==='puzzles'&&innerWidth>900){
  if(root.classList.contains('ca-workspace-split')){
   const gap=parseFloat(getComputedStyle(root).columnGap)||16;
   const available=root.clientWidth-(innerWidth>=1120?500+2*gap:300+gap);
   return Math.max(1,Math.min(720,Math.floor(available)));
  }
  return Math.max(1,root.clientWidth-300-34);
 }if(main.id==='pgn'){const layout=main.querySelector('.pgn-layout'),focused=main.classList.contains('pgn-focused');return Math.max(1,layout.clientWidth-(focused?0:innerWidth>900?328:innerWidth>700?174:0))}return Math.max(1,root.clientWidth)}
 function setWidth(n){
  const arena=frame.closest('#ca-workspace'),mode=arena?.dataset.caLayout;
  if(mode){const limit=parseFloat(arena.style.getPropertyValue('--ca-board-limit'));if(limit>0){const width=Math.min(limit,Math.max(Math.min(320,limit),Math.round(n)));try{localStorage.setItem('caArenaBoardRatio:'+mode,String(width/limit))}catch{} arena.style.setProperty('--ca-board-size',width+'px');return width;}}
  const width=Math.round(clamp(n));if(main.id==='pgn'){main.dispatchEvent(new CustomEvent('ca-board-resize',{detail:{width}}));}else main.style.setProperty('--ca-user-board-width',width+'px');return width}
 let resize=null;
 handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();resize={x:e.clientX,y:e.clientY,size:puzzleBoard.getBoundingClientRect().width,id:e.pointerId};handle.setPointerCapture(e.pointerId);document.body.classList.add('ca-board-resizing')});
 handle.addEventListener('pointermove',e=>{if(!resize||resize.id!==e.pointerId)return;setWidth(resize.size+((e.clientX-resize.x)+(e.clientY-resize.y))/2)});
 function stop(e){if(resize&&resize.id===e.pointerId){resize=null;document.body.classList.remove('ca-board-resizing')}}
 handle.addEventListener('pointerup',stop);handle.addEventListener('pointercancel',stop);handle.addEventListener('lostpointercapture',stop);
 handle.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home')reset();else setWidth(puzzleBoard.getBoundingClientRect().width+(['ArrowRight','ArrowDown'].includes(e.key)?24:-24))});
 function reset(){const mode=frame.closest('#ca-workspace')?.dataset.caLayout;if(mode){try{localStorage.removeItem('caArenaBoardRatio:'+mode)}catch{} window.dispatchEvent(new Event('ca-arena-resize'));}main.style.removeProperty('--ca-user-board-width');if(main.id==='pgn')main.dispatchEvent(new CustomEvent('ca-board-resize',{detail:{reset:true}}))}
 handle.addEventListener('dblclick',reset);
 addEventListener('resize',()=>{const n=parseFloat(main.style.getPropertyValue('--ca-user-board-width'));if(Number.isFinite(n))setWidth(n)});
})();

