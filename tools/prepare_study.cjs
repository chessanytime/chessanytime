// Prepare legal sequential PGN puzzles, including recursive PGN variations, for private R2.
const fs=require('node:fs'),path=require('node:path');
const {Chess}=require('../js/vendor/chess.min.js');
function parsePGN(text,topics=null){
 const games=[];let tags={},root=null,current=null,board=null,stack=[],hasMoves=false;
 function start(){const fen=tags.FEN||new Chess().fen();const ch=new Chess();if(!ch.load(fen))throw Error('Invalid FEN');root={fen:ch.fen(),moves:[]};current=root;board=ch;stack=[];hasMoves=false;}
 function finish(){if(!root&&!Object.keys(tags).length)return;if(stack.length)throw Error('Unclosed variation');if(!root||!root.moves.length)throw Error('Puzzle '+(games.length+1)+' has no solution');games.push(root);if(topics)topics.push((tags.Chapter||tags.Topic||'').trim());tags={};root=null;current=null;board=null;hasMoves=false;}
 // The tokenizer consumes comments, tags, variations, NAGs and moves in sequence.
 const tokens=text.replace(/^\uFEFF/,'').match(/\[(?:[^\]"\\]|"(?:[^"\\]|\\.)*"|\\.)*\]|\{[^}]*\}|;[^\r\n]*|\(|\)|\$\d+|[^\s()[\]{};]+/g)||[];
 for(let t of tokens){
  if(t.startsWith('{')||t.startsWith(';')||t.startsWith('$'))continue;
  if(t.startsWith('[')){
   if(hasMoves)finish();
   const m=/^\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]$/.exec(t);
   if(!m)throw Error('Invalid PGN tag: '+t);tags[m[1]]=m[2].replace(/\\(["\\])/g,'$1');continue;
  }
  if(/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)){if(!stack.length)finish();continue;}
  if(!root)start();
  if(t==='('){
   if(!current.parent)throw Error('Variation without previous move');
   stack.push(current);current=current.parent;board=new Chess(current.fen);continue;
  }
  if(t===')'){
   if(!stack.length)throw Error('Unexpected variation end');
   current=stack.pop();board=new Chess(current.fen);continue;
  }
  t=t.replace(/^\d+\.(?:\.\.)?/,'').replace(/^\.\.\./,'').replace(/\$\d+$/,'').replace(/[!?]+$/,'');
  if(!t||/^\.+$/.test(t)||t==='e.p.')continue;
  const move=board.move(t,{sloppy:true});if(!move)throw Error('Puzzle '+(games.length+1)+': illegal move '+t);
  const u=move.from+move.to+(move.promotion||'');
  let node=current.moves.find(n=>n.uci===u);
  if(!node){node={uci:u,fen:board.fen(),moves:[]};Object.defineProperty(node,'parent',{value:current});current.moves.push(node);}
  current=node;hasMoves=true;
 }
 finish();
 if(!games.length)throw Error('No puzzles found');
 return games.map(game=>({fen:game.fen,moves:game.moves.map(strip)}));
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
if(require.main===module){
 const [pgn,cover,slug,title,visibility='draft',...assigned]=process.argv.slice(2);
 let partsFile=null;const flag=assigned.indexOf('--parts');
 if(flag!==-1){partsFile=assigned[flag+1];if(!partsFile)throw Error('--parts requires a JSON file');assigned.splice(flag,2);}
 let ratingLevel='';const ratingFlag=assigned.indexOf('--rating-level');
 if(ratingFlag!==-1){ratingLevel=(assigned[ratingFlag+1]||'').trim();if(!ratingLevel||ratingLevel.length>80||ratingLevel.startsWith('--'))throw Error('--rating-level requires a level of 1–80 characters');assigned.splice(ratingFlag,2);}
 if(!pgn||!cover||!slug||!title||!(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug))||!['draft','public','restricted'].includes(visibility)){console.error('Usage: node tools/prepare_study.cjs input.pgn cover.webp study-slug "Title" draft|public|restricted [username ...] [--parts parts.json] [--rating-level "1200–1600"]');process.exit(1);}
 const topics=[],puzzles=parsePGN(fs.readFileSync(pgn,'utf8'),topics),ext=path.extname(cover).toLowerCase();
 const parts=partsFile?validateParts(JSON.parse(fs.readFileSync(partsFile,'utf8')),puzzles.length):detectParts(topics);
 if(!['.webp','.png','.jpg','.jpeg'].includes(ext))throw Error('Cover must be PNG, JPEG or WebP');
 const out=path.resolve('study-upload'),dir=path.join(out,slug);
 fs.mkdirSync(dir,{recursive:true});
 const catalogPath=path.join(out,'catalog.json'),catalog=fs.existsSync(catalogPath)?JSON.parse(fs.readFileSync(catalogPath,'utf8')):{studies:[]};
 if(catalog.studies.some(s=>s.id===slug))throw Error('Study slug already exists; use a new version slug to avoid corrupting progress.');
 fs.copyFileSync(pgn,path.join(dir,'puzzles.pgn'));fs.copyFileSync(cover,path.join(dir,'cover'+ext));
 const lines=[],index=[];let offset=0;
 for(const p of puzzles){const line=JSON.stringify(p),len=Buffer.byteLength(line);index.push([offset,len]);lines.push(line);offset+=len+1;}
 fs.writeFileSync(path.join(dir,'puzzles.ndjson'),lines.join('\n')+'\n');fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(index));
 catalog.studies.push({id:slug,title,description:'',total:puzzles.length,format:'indexed-v1',cover:'cover'+ext,visibility,assigned:assigned.map(x=>x.toLowerCase()),...(parts.length?{parts}:{}),...(ratingLevel?{ratingLevel}:{})});
 fs.writeFileSync(catalogPath,JSON.stringify(catalog,null,2)+'\n');
 console.log('Prepared '+puzzles.length+' puzzles. Upload '+dir+' to private R2, then catalog.json last.');
}
module.exports={parsePGN,validateParts,detectParts};
