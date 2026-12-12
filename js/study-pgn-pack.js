/* Shared PGN parser for the Study Manager and command-line uploader. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./vendor/chess.min.js').Chess);
 else root.CAStudyPack=factory(root.Chess);
})(typeof globalThis!=='undefined'?globalThis:this,function(Chess){
 'use strict';
// Preserve PGN positions even when they cannot be used as a scored puzzle.
function positionIssue(ch){
 const board=ch.board(), kings={w:[],b:[]};
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){
  const p=board[r][f];if(!p)continue;
  if(p.type==='k')kings[p.color].push([r,f]);
  if(p.type==='p'&&(r===0||r===7))return true;
 }
 if(kings.w.length!==1||kings.b.length!==1)return true;
 const [wr,wf]=kings.w[0], [br,bf]=kings.b[0];
 if(Math.max(Math.abs(wr-br),Math.abs(wf-bf))<=1)return true;
 const fields=ch.fen().split(' ');fields[1]=fields[1]==='w'?'b':'w';fields[3]='-';
 return new Chess(fields.join(' ')).in_check();
}
function parsePGN(text,topics=null){
 const games=[];let tags={},root=null,current=null,board=null,stack=[],hasMoves=false,issue='';
 function start(){
  const fen=tags.FEN??new Chess().fen();board=new Chess();
  try{if(!board.load(fen)||board.fen().split(' ')[0]!==fen.trim().split(/\s+/)[0]||positionIssue(board))issue='invalid-position';}catch{issue='invalid-position';}
  root={fen:issue?fen:board.fen(),moves:[]};current=root;stack=[];
 }
 function finish(){
  if(!root&&!Object.keys(tags).length)return;
  if(!root)start();
  if(!issue&&stack.length)issue='invalid-solution';
  if(!issue&&!root.moves.length)issue='no-solution';
  const chapterName=(tags.ChapterName||'').trim();
  games.push({fen:root.fen,moves:issue?[]:root.moves.map(strip),...(chapterName?{chapterName}:{}),...(issue?{unavailable:issue}:{})});
  if(topics)topics.push((tags.Chapter||tags.Topic||'').trim());
  tags={};root=null;current=null;board=null;stack=[];hasMoves=false;issue='';
 }
 const tokens=text.replace(/^\uFEFF/,'').match(/\[(?:[^\]"\\]|"(?:[^"\\]|\\.)*"|\\.)*\]|\{[^}]*\}|;[^\r\n]*|\(|\)|\$\d+|[^\s()[\]{};]+/g)||[];
 for(let t of tokens){
  if(t.startsWith('{')||t.startsWith(';')||t.startsWith('$'))continue;
  if(t.startsWith('[')){
   const m=/^\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]$/.exec(t);
   if(!m)throw Error('Invalid PGN tag: '+t);
   if(hasMoves||Object.hasOwn(tags,m[1]))finish();
   tags[m[1]]=m[2].replace(/\\(["\\])/g,'$1');continue;
  }
  if(/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)){if(!stack.length||issue)finish();continue;}
  if(!root)start();hasMoves=true;
  if(issue)continue;
  if(t==='('){
   if(!current.parent){issue='invalid-solution';continue;}
   stack.push(current);current=current.parent;board=new Chess(current.fen);continue;
  }
  if(t===')'){
   if(!stack.length){issue='invalid-solution';continue;}
   current=stack.pop();board=new Chess(current.fen);continue;
  }
  t=t.replace(/^\d+\.(?:\.\.)?/,'').replace(/^\.\.\./,'').replace(/\$\d+$/,'').replace(/[!?]+$/,'');
  if(!t||/^\.+$/.test(t)||t==='e.p.')continue;
  const move=board.move(t,{sloppy:true});if(!move){issue='invalid-solution';continue;}
  const u=move.from+move.to+(move.promotion||'');let node=current.moves.find(n=>n.uci===u);
  if(!node){node={uci:u,fen:board.fen(),moves:[]};Object.defineProperty(node,'parent',{value:current});current.moves.push(node);}
  current=node;
 }
 finish();if(!games.length)throw Error('No puzzles found');return games;
}
function strip(node){return {uci:node.uci,moves:node.moves.map(strip)};}
function validateParts(parts,total){
 if(!Array.isArray(parts)||parts.length<1||parts.length>total)throw Error('Parts must be an array of at least one range.');
 let start=1;
 const cleaned=parts.map(p=>{
  if(!p||typeof p.title!=='string'||!p.title.trim()||p.title.length>160||p.start!==start||!Number.isInteger(p.end)||p.end<p.start||p.end>total)throw Error('Parts must cover all puzzles in consecutive, non-overlapping ranges.');
  start=p.end+1;return {title:p.title.trim(),start:p.start,end:p.end};
 });
 if(start!==total+1)throw Error('Parts must cover every puzzle.');
 return cleaned;
}
function detectParts(topics){
 if(topics.some(t=>!t))return [];
 const parts=[],seen=new Set();
 for(let i=0;i<topics.length;i++){
  const title=topics[i],last=parts.at(-1);
  if(last?.title===title){last.end=i+1;continue;}
  if(seen.has(title))return []; // Ambiguous non-contiguous groups require explicit ranges.
  seen.add(title);parts.push({title,start:i+1,end:i+1});
 }
 return parts.length?validateParts(parts,topics.length):[];
}

function prepare(text){
 const topics=[],puzzles=parsePGN(text,topics);
 if(puzzles.length>20000)throw Error('Maximum 20,000 puzzles per study.');
 const parts=detectParts(topics), encoder=new TextEncoder(), index=[],lines=[];
 let offset=0,ungraded=0;
 for(const puzzle of puzzles){
  const line=JSON.stringify(puzzle),length=encoder.encode(line).length;
  if(length>1000000)throw Error('A puzzle exceeds the maximum packed size.');
  index.push([offset,length]);offset+=length+1;lines.push(line);
  if(puzzle.unavailable)ungraded++;
 }
 return {total:puzzles.length,ungraded,parts,index,ndjson:lines.join('\n')+'\n'};
}
return {parsePGN,validateParts,detectParts,prepare};
});
