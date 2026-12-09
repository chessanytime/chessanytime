let g,cur,idx=0,sel,last,flip=false,done=false,failed=false,hintSq,themeRevealed=false;
let boardMarks=[],userBoardMarks=[],activeGesture=null,puzzleWaiting=false,puzzleReplyTimer=null,puzzleGeneration=0,dailyRequest=null;
let puzzlePremove=null,puzzleRetrying=false,puzzleRevealing=false,puzzleRevealSan=[];
let puzzleMoveFeedback=null;
let liveReviewFrame=null;
let puzzleHintUsed=false, puzzleReview=null;
const PUZZLE_REVEAL_DELAY=650;
function puzzleCanPremove(){return !!g&&!!cur?.practice&&!done&&puzzleWaiting&&!puzzleRetrying&&!puzzleRevealing&&!window.pgnStudy;}
function puzzleInputPosition(){if(!puzzleCanPremove())return g;const next=new Chess(g.fen()),u=cur.moves[idx];if(!u||!next.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}))return null;return next;}
function puzzleClearPremove(){puzzlePremove=null;}
function puzzleQueuePremove(from,to,promotion){if(!puzzleCanPremove())return false;const pos=puzzleInputPosition();const legal=pos?.moves({square:from,verbose:true}).filter(m=>m.to===to)||[];if(!legal.length)return false;if(!promotion&&legal.some(m=>m.promotion)){requestPromotion(from,to,legal);return true;}if(!legal.some(m=>(m.promotion||undefined)===(promotion||undefined)))return false;puzzlePremove={from,to,promotion,generation:puzzleGeneration};sel=null;draw();return true;}
const today=()=>{const t=localDate();let l=0;PUZZLES.forEach((p,i)=>{if(p.date<=t)l=i});return l};
function load(i){if(!PUZZLES[i])return;cur=PUZZLES[i];startPuzzle()}
function cancelPuzzle(){
 puzzleClearPremove();
 window.caPuzzleTracking?.abandon();
 clearTimeout(puzzleReplyTimer);puzzleReplyTimer=null;puzzleGeneration++;
 dailyRequest?.abort();dailyRequest=null;puzzleWaiting=false;puzzleRetrying=false;puzzleRevealing=false;puzzleRevealSan=[];done=false;
 document.getElementById('promotion-dialog')?.close();
 g=null;cur=null;sel=null;activeGesture=null;boardMarks=[];userBoardMarks=[];clearGhost();resetPuzzleFeedback();
 $('#bd').replaceChildren();
}
function startPuzzle(resume=false){
 puzzleClearPremove();
 window.caPuzzleTracking?.start(cur,resume);
 clearTimeout(puzzleReplyTimer);puzzleReplyTimer=null;puzzleGeneration++;
 document.getElementById('promotion-dialog')?.close();
 g=new Chess(cur.fen);idx=0;sel=null;last=null;done=false;failed=false;hintSq=null;themeRevealed=false;puzzleRevealing=false;puzzleRevealSan=[];
 resetPuzzleFeedback();
 const dailyGiveup=document.getElementById('daily-giveup');if(dailyGiveup)dailyGiveup.hidden=!cur.daily;
 boardMarks=[];userBoardMarks=[];activeGesture=null;puzzleWaiting=false;puzzleRetrying=false;clearGhost();flip=g.turn()==='b';cur.side0=g.turn();
 // The supplied FEN already represents the solver's turn. Never animate between unrelated puzzles.
 if(typeof skipMoveAnimation!=='undefined')skipMoveAnimation=true;
 showSolverTurn();
 draw();
}
async function loadDaily(){
 cancelPuzzle();
 const info=$('#daily-info'),button=$('#daily-load'),request=new AbortController(),generation=puzzleGeneration;
 dailyRequest=request;
 if(info)info.textContent='Loading today’s Lichess puzzle…';
 if(button)button.disabled=true;
 say('Loading puzzle…','','Fetching the daily challenge from Lichess.');
 try{
  const res=await fetch('https://lichess.org/api/puzzle/daily',{headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.any([request.signal,AbortSignal.timeout(30000)])});
  if(!res.ok)throw new Error('Lichess returned '+res.status);
  const data=await res.json(),p=data.puzzle;
  if(!p||!Array.isArray(p.solution)||!p.solution.length||!data.game?.pgn||!Number.isInteger(p.initialPly))throw new Error('Lichess returned incomplete puzzle data');
  const fullGame=new Chess();
  if(!fullGame.load_pgn(data.game.pgn))throw new Error('Could not read the puzzle game PGN');
  const history=fullGame.history({verbose:true});
  if(p.initialPly<0||p.initialPly>=history.length)throw new Error('Invalid puzzle starting ply');
  const position=new Chess();
  for(const move of history.slice(0,p.initialPly+1)){
   if(!position.move({from:move.from,to:move.to,promotion:move.promotion}))throw new Error('Could not reconstruct puzzle position');
  }
  const fen=position.fen();
  for(const uci of p.solution){
   if(typeof uci!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)||!position.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]}))throw new Error('Puzzle solution contains an illegal move');
  }
  if(request.signal.aborted||generation!==puzzleGeneration)return;
  dailyRequest=null;
  cur={fen,moves:p.solution,rating:p.rating||'Daily',theme:(p.themes||[]).join(' ')||'Daily challenge',daily:true,id:p.id,gameId:data.game.id,gamePly:p.initialPly+1};
  startPuzzle();
  if(info)info.textContent='Today’s puzzle · Rating '+cur.rating;
 }catch(error){
  if(request.signal.aborted||generation!==puzzleGeneration)return;
  console.error('Lichess daily puzzle error:',error);
  say('Daily puzzle unavailable','no','Try again, or open the daily puzzle on Lichess.');
  if(info)info.textContent='Could not load the daily puzzle: '+error.message;
 }finally{
  if(dailyRequest===request||dailyRequest===null){if(button)button.disabled=false}
  if(dailyRequest===request)dailyRequest=null;
 }
}
function resetPuzzleFeedback(){
 puzzleHintUsed=false;puzzleReview=null;
 liveReviewFrame=null;
 document.getElementById('review-moves')?.replaceChildren();
 updateReplayButtons(0,0);
 puzzleMoveFeedback=null;
 const themes=document.getElementById('puzzle-themes'),source=document.getElementById('practice-source'),solution=document.getElementById('puzzle-solution'),hint=document.getElementById('bh');
 if(themes){themes.hidden=true;themes.textContent=''}for(const link of [source,document.getElementById('practice-game')]){if(link){link.hidden=true;link.removeAttribute('href')}}if(solution){solution.hidden=true;solution.textContent=''}if(hint)hint.disabled=false;const dailyGiveup=document.getElementById('daily-giveup');if(dailyGiveup){dailyGiveup.hidden=true;dailyGiveup.disabled=false;}
}
function revealPuzzleThemes(){
 themeRevealed=true;const el=document.getElementById('puzzle-themes');if(!el||!cur)return;
 const themes=String(cur.theme||'').split(/[\s,]+/).filter(Boolean).map(x=>x.replace(/([a-z])([A-Z])/g,'$1 $2'));
 el.textContent=themes.length?'Themes: '+themes.join(' · '):'Themes unavailable';el.hidden=false;
}
const puzzleGameLookups=new WeakSet();
async function revealPuzzleAnalysis(){
 const solve=document.getElementById('practice-source');
 if(!cur||!g||!solve||!/^[A-Za-z0-9]{5}$/.test(cur.id||''))return;
 const puzzle=cur;
 solve.href='https://lichess.org/training/'+puzzle.id;
 solve.hidden=false;
 const game=document.getElementById('practice-game');
 if(!game)return;
 if(!puzzle.gameId){
  if(puzzleGameLookups.has(puzzle))return;
  puzzleGameLookups.add(puzzle);
  try{
   const response=await fetch('https://lichess.org/api/puzzle/'+puzzle.id,{signal:AbortSignal.timeout(8000)});
   if(!response.ok)return;
   const data=await response.json();
   if(data.puzzle?.id!==puzzle.id)return;
   puzzle.gameId=data.game?.id;
   if(Number.isInteger(data.puzzle.initialPly))puzzle.gamePly=data.puzzle.initialPly+1;
  }catch{return}
  finally{puzzleGameLookups.delete(puzzle)}
 }
 if(cur!==puzzle||solve.hidden||!/^[A-Za-z0-9]{8}$/.test(puzzle.gameId||''))return;
 game.href='https://lichess.org/'+puzzle.gameId+(puzzle.side0==='b'?'/black':'')+(Number.isInteger(puzzle.gamePly)?'#'+puzzle.gamePly:'');
 game.hidden=false;
}
function finishPuzzle(won){
 puzzleClearPremove();
 if(done)return;
 done=true;puzzleWaiting=false;puzzleRetrying=false;puzzleRevealing=false;sel=null;hintSq=null;boardMarks=[];
 const hint=document.getElementById('bh');if(hint)hint.disabled=true;const dailyGiveup=document.getElementById('daily-giveup');if(dailyGiveup)dailyGiveup.disabled=true;
 setUpPuzzleReview(g.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')));
 showPuzzleResult(won);
 draw();
 document.dispatchEvent(new CustomEvent('puzzle-result',{detail:{won:won&&!failed,solved:won,puzzle:cur}}));
}
function playSolutionSequence(resume=false,san=[]){
 if(!cur||!g||done||puzzleRetrying||puzzleRevealing)return;
 liveReviewFrame=null;
 puzzleClearPremove();
 clearTimeout(puzzleReplyTimer);puzzleReplyTimer=null;
 const generation=++puzzleGeneration,puzzle=cur;
 puzzleWaiting=true;puzzleRevealing=true;failed=true;sel=null;hintSq=null;boardMarks=[];
 puzzleMoveFeedback=null;
 puzzleRevealSan=[...san];
 document.getElementById('promotion-dialog')?.close();
 for(const id of ['bh','practice-giveup','daily-giveup']){const button=document.getElementById(id);if(button)button.disabled=true;}
 const showSan=()=>{
  const line=document.getElementById('puzzle-solution');
  if(!line)return;
  const current=document.createElement('strong');
  current.textContent=puzzleRevealSan.at(-1)||'';
  const previous=puzzleRevealSan.slice(0,-1).join(' ');
  line.replaceChildren(previous?previous+' ':'',current);
  line.hidden=!puzzleRevealSan.length;
 };
 if(!resume)window.caPuzzleTracking?.event('giveup');
 say('Solution replay','','');showSan();draw();puzzleCheckpoint();
 const step=()=>{
  if(generation!==puzzleGeneration||cur!==puzzle||!g||!puzzleRevealing)return;
  puzzleReplyTimer=null;
  if(idx>=cur.moves.length){finishPuzzle(false);return;}
  const u=cur.moves[idx],m=g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
  if(!m){finishPuzzle(false);return;}
  idx++;last=[m.from,m.to];puzzleRevealSan.push(m.san);
  window.boardSound?.(m);showSan();draw();puzzleCheckpoint();
  puzzleReplyTimer=setTimeout(step,PUZZLE_REVEAL_DELAY);
 };
 puzzleReplyTimer=setTimeout(step,resume?PUZZLE_REVEAL_DELAY:180);
}
function giveUpPuzzle(){playSolutionSequence();}
// Place the choice on the destination file, extending inward from the promotion rank.
function positionPromotionChooser(dialog,to){
 const board=document.getElementById('bd'),square=board?.querySelector('.sq[data-s="'+to+'"]');
 if(!square)return false;
 const rect=square.getBoundingClientRect(),bounds=board.getBoundingClientRect(),size=rect.width;
 const fromBottom=rect.top>bounds.top+bounds.height/2;
 dialog.style.setProperty('--promotion-size',size+'px');
 dialog.style.left=rect.left+'px';
 dialog.style.top=(fromBottom?rect.bottom-size*4:rect.top)+'px';
 dialog.classList.toggle('from-bottom',fromBottom);
 return size>0;
}
function requestPromotion(from,to,moves){
 const dialog=document.getElementById('promotion-dialog');
 if(!dialog){say('Promotion required','no','This board is missing its promotion control.');return}
 if(dialog.open)return;
 const generation=puzzleGeneration,color=moves[0]?.color||cur?.side0||g.turn();
 if(!positionPromotionChooser(dialog,to))return;
 dialog.dataset.destination=to;
 const names={q:'Queen',n:'Knight',r:'Rook',b:'Bishop'};
 for(const button of dialog.querySelectorAll('[data-promotion]')){
  const piece=button.dataset.promotion;
  button.disabled=!moves.some(move=>move.promotion===piece);
  const image=document.createElement('img');image.src='https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/'+color+piece.toUpperCase()+'.svg';image.alt='';image.draggable=false;
  button.replaceChildren(image);button.setAttribute('aria-label','Promote to '+names[piece]);button.title=names[piece];
  button.onclick=()=>{
   dialog.close();
   if(generation===puzzleGeneration)play(from,to,piece);
  };
 }
 dialog.showModal();
}
const promotionDialog=document.getElementById('promotion-dialog');
if(promotionDialog){
 promotionDialog.addEventListener('click',event=>{
  if(event.target!==promotionDialog)return;
  const rect=promotionDialog.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom)promotionDialog.close();
 });
 const reposition=()=>{if(promotionDialog.open&&!positionPromotionChooser(promotionDialog,promotionDialog.dataset.destination))promotionDialog.close();};
 addEventListener('resize',reposition);
 addEventListener('scroll',reposition,{capture:true,passive:true});
}
function play(from,to,promotion){
 if(typeof caAnalysisPlay==='function'&&caAnalysisPlay(from,to,promotion))return;
 if(puzzleCanPremove()){puzzleQueuePremove(from,to,promotion);return;}
 if(!g||done||puzzleWaiting||g.turn()!==cur.side0)return;
 const legal=g.moves({square:from,verbose:true}).filter(move=>move.to===to);
 if(!legal.length)return;
 if(!promotion&&legal.some(move=>move.promotion)){requestPromotion(from,to,legal);return}
 if(window.pgnStudy){window.pgnStudy.play(from,to,promotion);return}
 const previousLast=last;
 const move=g.move({from,to,promotion});sel=null;hintSq=null;
 if(!move)return;
 last=[from,to];
 const uci=from+to+(move.promotion||''),expected=cur.moves[idx];
 // Sound and visual feedback apply to every legal player move, including a mistake.
 window.boardSound?.(move);
 window.caPuzzleTracking?.event('move',uci,g.in_checkmate());
 if(uci!==expected&&!g.in_checkmate()){
  puzzleMoveFeedback={square:to,correct:false};
  failed=true;puzzleRetrying=true;puzzleWaiting=true;puzzleClearPremove();
  const controls=['bh','practice-giveup','daily-giveup'].map(id=>document.getElementById(id)).filter(Boolean);
  const priorDisabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
  say('Not quite','no','Taking back the move…');draw();puzzleCheckpoint();
  const generation=puzzleGeneration;
  puzzleReplyTimer=setTimeout(()=>{
   if(generation!==puzzleGeneration||!cur||!g)return;
   puzzleReplyTimer=null;puzzleMoveFeedback=null;g.undo();last=previousLast;sel=null;hintSq=null;puzzleRetrying=false;puzzleWaiting=false;
   controls.forEach((el,i)=>el.disabled=priorDisabled[i]);
   showSolverTurn('Try another move.');draw();
  },500);
  return;
 }
 puzzleMoveFeedback={square:to,correct:true};
 idx++;
 if(idx>=cur.moves.length||g.in_checkmate()){finishPuzzle(true);return}
 puzzleWaiting=true;
 say('Best move!','ok','Your opponent is replying…');draw();puzzleCheckpoint();
 const generation=puzzleGeneration;
 puzzleReplyTimer=setTimeout(()=>{
  if(generation!==puzzleGeneration||!cur)return;
  const reply=cur.moves[idx],result=g.move({from:reply.slice(0,2),to:reply.slice(2,4),promotion:reply[4]});
  if(!result){puzzleClearPremove();done=true;puzzleWaiting=false;say('Invalid puzzle','no','The stored reply is illegal. Please load another puzzle.');draw();return}
  puzzleMoveFeedback=null;
  window.boardSound?.(result);
  idx++;last=[result.from,result.to];puzzleWaiting=false;
  if(idx>=cur.moves.length){finishPuzzle(true);return}
  const queued=puzzlePremove;puzzleClearPremove();
  showSolverTurn();draw();puzzleCheckpoint();
  if(queued&&queued.generation===puzzleGeneration&&g.moves({square:queued.from,verbose:true}).some(m=>m.to===queued.to&&(m.promotion||undefined)===(queued.promotion||undefined)))play(queued.from,queued.to,queued.promotion);
 },320);
}
function showPuzzleHint(){
 if(!g||done||puzzleWaiting)return;
 if(window.pgnStudy){window.pgnStudy.hint();return}
 const expected=cur.moves[idx];
 if(!expected)return;
 liveReviewFrame=null;
 puzzleHintUsed=true;
 window.caPuzzleTracking?.event('hint');
 sel=null;hintSq=expected.slice(0,2);boardMarks=[];
 showSolverTurn();draw();puzzleCheckpoint();
}
function showSolverTurn(message=''){
 const side=cur.side0==='w'?'White':'Black';
 say(side+' to play','',hintSq?'Move the highlighted piece.':message);
}
function showPuzzleResult(solved){
 const title=failed?'Solved after retry':puzzleHintUsed?'Solved with a hint':'Solved first try';
 say(solved?title:'Solution reviewed',solved?'ok':'','');
 revealPuzzleThemes();
 revealPuzzleAnalysis();
}
function setUpPuzzleReview(moves){
 const panel=document.getElementById('puzzle-review');
 if(!panel||!moves.length)return;
 const position=new Chess(cur.fen),frames=[{fen:cur.fen,last:null}];
 const list=document.getElementById('review-moves');list.replaceChildren();
 for(const u of moves){
  const m=position.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
  if(!m)return;
  const ply=frames.length;
  frames.push({fen:position.fen(),last:[m.from,m.to],move:m});
  const button=document.createElement('button');
  button.type='button';button.textContent=m.san;button.setAttribute('aria-label','Review '+m.san);
  button.onclick=()=>reviewPly(ply);list.append(button);
 }
 puzzleReview={moves,frames,ply:moves.length,feedback:puzzleMoveFeedback};
 panel.hidden=false;
 document.getElementById('puzzle-solution').hidden=true;
 reviewPly(moves.length);
}
function reviewPly(ply){
 if(!done||!puzzleReview||!puzzleReview.frames[ply])return;
 const review=puzzleReview,frame=review.frames[ply];
 if(ply!==review.ply){
  const crossedPly=ply<review.ply?ply+1:ply;
  window.boardSound?.(review.frames[crossedPly].move);
 }
 review.ply=ply;g=new Chess(frame.fen);last=frame.last;
 puzzleMoveFeedback=ply===review.moves.length?review.feedback:null;
 Array.from(document.getElementById('review-moves').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===ply)));
 draw();
}
function replayBounds(){
 if(done && puzzleReview)return {ply:puzzleReview.ply,end:puzzleReview.moves.length};
 const end=cur && g && !done && !window.pgnStudy && !puzzleWaiting ? idx : 0;
 return {ply:liveReviewFrame?.ply ?? end,end};
}
function updateReplayButtons(ply,end){
 for(const id of ['first','prev','next','last']){
  const button=document.getElementById('review-'+id);
  if(button)button.disabled=id==='first'||id==='prev'?ply<=0:ply>=end;
 }
}
function navigateReplay(action){
 const {ply,end}=replayBounds();
 const target={first:0,prev:ply-1,next:ply+1,last:end}[action];
 if(target===ply || target<0 || target>end)return;
 if(done){reviewPly(target);return;}
 let frame=null;
 if(target<end){
  const position=new Chess(cur.fen);
  let previous=null;
  for(const u of cur.moves.slice(0,target)){
   const move=position.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
   if(!move)return;
   previous=[move.from,move.to];
  }
  frame={ply:target,position,last:previous};
 }
 const crossedPly=target<ply?target+1:target;
 const move=g.history({verbose:true})[crossedPly-1];
 if(move)window.boardSound?.(move);
 liveReviewFrame=frame;
 sel=null;
 draw();
}
for(const action of ['first','prev','next','last']){
 document.getElementById('review-'+action)?.addEventListener('click',()=>navigateReplay(action));
}
function puzzleCheckpoint(){if(cur?.practice&&!window.pgnStudy)document.dispatchEvent(new CustomEvent('ca-puzzle-checkpoint'));}
function say(text,className,message){
 const card=document.querySelector('.puzzle-status');
 if(card)card.classList.toggle('is-replaying',puzzleRevealing);
 $('#st').textContent=text;$('#st').className=className;$('#mt').textContent=message;
 const icon=document.getElementById('ca-turn-piece');if(icon){const side=cur?.side0||'w';icon.src='https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/'+side+'K.svg';}
}
document.getElementById('bh')?.addEventListener('click',showPuzzleHint);
document.getElementById('daily-giveup')?.addEventListener('click',giveUpPuzzle);
document.getElementById('daily-load')?.addEventListener('click',loadDaily);

