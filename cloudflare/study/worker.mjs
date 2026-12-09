// Private study API. No client-provided username is ever trusted.
const encoder = new TextEncoder();
// The web frontend is hosted separately on GitHub Pages. Only these production
// site origins may make browser requests across origins; no cookies are used.
const siteOrigins=new Set(['https://www.chessanytime.in','https://chessanytime.in']);
const methods=new Set(['GET','POST','DELETE']);
const corsHeaders=new Set(['authorization','content-type']);
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error = (message,status=400)=>json({error:message},status);
const fail = (message,status=400)=>{throw Object.assign(new Error(message),{status});};
const b64 = bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const key = env=>crypto.subtle.importKey('raw',encoder.encode(env.STUDY_SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
async function session(user,env){
 const payload=b64(encoder.encode(JSON.stringify({user,exp:Date.now()+15*60*1000})));
 return payload+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(env),encoder.encode(payload))));
}
async function identity(req,env){
 const token=req.headers.get('Authorization')?.match(/^Bearer ([\w.-]+)$/)?.[1];
 if(!token||token.length>2048)fail('Please log in with Lichess.',401);
 try{
  const [payload,sig,...extra]=token.split('.');
  if(!payload||!sig||extra.length||!await crypto.subtle.verify('HMAC',await key(env),unb64(sig),encoder.encode(payload)))throw Error();
  const claims=JSON.parse(new TextDecoder().decode(unb64(payload)));
  if(!/^[a-z0-9_-]{1,40}$/.test(claims.user)||claims.exp<Date.now())throw Error();
  return claims.user;
 }catch{fail('Study session expired. Please reconnect.',401);}
}
const slug=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]{0,79}$/.test(s);
const assigned=(s,user)=>Array.isArray(s.assigned)&&s.assigned.some(x=>typeof x==='string'&&x.toLowerCase()===user);
const allowed=(s,user)=> s.visibility==='public'||s.visibility==='restricted'&&assigned(s,user);
async function catalog(env){
 const obj=await env.STUDIES.get('catalog.json');
 if(!obj)return [];
 const data=await obj.json();
 if(!Array.isArray(data.studies))fail('Study catalog is invalid.',503);
 const seen=new Set();
 return data.studies.filter(s=>{
  if(!slug(s.id)||seen.has(s.id)||typeof s.title!=='string'||!Number.isInteger(s.total)||s.total<1||s.total>20000)return false;
  seen.add(s.id);return true;
 });
}
// Only named, contiguous, complete ranges are exposed. Puzzle numbers remain immutable.
function studyParts(s){
 const parts=s.parts;
 if(!Array.isArray(parts)||parts.length<1||parts.length>s.total)return [];
 let start=1;
 for(const p of parts){
  if(!p||typeof p.title!=='string'||!p.title.trim()||p.title.length>160||p.start!==start||!Number.isInteger(p.end)||p.end<p.start||p.end>s.total)return [];
  start=p.end+1;
 }
 return start===s.total+1?parts.map(p=>({title:p.title.trim(),start:p.start,end:p.end})):[];
}
function info(s,user){return {id:s.id,title:s.title,description:s.description||'',total:s.total,assigned:assigned(s,user),cover:!!s.cover,parts:studyParts(s),ratingLevel:typeof s.ratingLevel==='string'?s.ratingLevel.trim().slice(0,80):''};}
function integer(n,min,max){if(!Number.isInteger(n)||n<min||n>max)fail('Invalid puzzle or time.');return n;}
async function body(req){if(Number(req.headers.get('Content-Length'))>12000)fail('Request too large.',413);const text=await req.text();if(text.length>12000)fail('Request too large.',413);try{return JSON.parse(text)}catch{fail('Invalid request.');}}
async function getCycles(env,user,id){
 const q=await env.DB.prepare(`SELECT c.*,COUNT(r.puzzle) AS attempted,SUM(CASE WHEN r.status='correct' THEN 1 ELSE 0 END) AS correct,SUM(CASE WHEN r.status='unavailable' THEN 1 ELSE 0 END) AS unavailable FROM study_cycles c LEFT JOIN study_results r ON r.cycle_id=c.id WHERE c.username=? AND c.study_id=? GROUP BY c.id ORDER BY c.number DESC`).bind(user,id).all();
 return q.results;
}
async function ownedCycle(env,user,id,cycleId){
 const c=await env.DB.prepare('SELECT * FROM study_cycles WHERE id=? AND username=? AND study_id=?').bind(cycleId,user,id).first();
 if(!c)fail('Cycle not found.',404);return c;
}
async function state(env,c){
 const rows=await env.DB.prepare('SELECT puzzle,status,seconds FROM study_results WHERE cycle_id=? ORDER BY puzzle').bind(c.id).all();
 return {cycle:c,results:rows.results};
}
const safeSeconds=n=>integer(n,0,86400);
function attemptStatements(env,c,puzzle,data){
 const attempts=Array.isArray(data.attempts)?data.attempts.slice(0,100):[];
 return attempts.filter(a=>a&&typeof a.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(a.id)&&typeof a.fen==='string'&&a.fen.length<=120&&typeof a.uci==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(a.uci)&&typeof a.san==='string'&&a.san.length<=20&&Number.isSafeInteger(a.at)).map(a=>env.DB.prepare('INSERT OR IGNORE INTO study_move_attempts(cycle_id,puzzle,attempt_id,fen,uci,san,correct,recorded_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM study_results WHERE cycle_id=? AND puzzle=?)').bind(c.id,puzzle,a.id,a.fen,a.uci,a.san,a.correct===true?1:0,a.at,c.id,puzzle));
}
async function puzzleData(env,s,puzzle){
 const id=s.id;
  // A single packed object enables direct R2 uploads without thousands of separate files.
  let obj;
  if(s.format==='indexed-v1'){
   const indexObject=await env.STUDIES.get(id+'/index.json');if(!indexObject)fail('Study index is unavailable.',503);
   const index=await indexObject.json(),range=index[puzzle-1];
   if(!Array.isArray(range)||range.length!==2||!Number.isSafeInteger(range[0])||range[0]<0||!Number.isSafeInteger(range[1])||range[1]<1||range[1]>1000000)fail('Invalid study index.',503);
   obj=await env.STUDIES.get(id+'/puzzles.ndjson',{range:{offset:range[0],length:range[1]}});
  }else obj=await env.STUDIES.get(id+'/puzzles/'+puzzle+'.json');
  if(!obj)fail('Puzzle unavailable. The study may not have finished uploading.',503);
  const data=await obj.json();
  if(typeof data.fen!=='string'||!Array.isArray(data.moves))fail('Invalid puzzle data.',503);
  if(!data.moves.length&&!data.unavailable)data.unavailable='no-solution';
  return data;

}
async function handler(req,env){
 const url=new URL(req.url);
 if(!env.DB||!env.STUDIES||!env.STUDY_SESSION_SECRET||env.STUDY_SESSION_SECRET.length<32)return error('Study backend is not configured.',503);
 const path=url.pathname.replace(/^\/study-api\/?/,'').split('/').filter(Boolean);
 if(path.length===1&&path[0]==='health'&&req.method==='GET')return json({service:'chessanytime-study',version:2,revision:'chapter-positions-1'});
 if(path[0]==='session'&&req.method==='POST'){
  const {token}=await body(req);
  if(typeof token!=='string'||!token||token.length>1024)return error('Lichess login required.',401);
  // Manual mode is supported on older Worker compatibility dates too.
  // Never follow redirects carrying the user's Lichess bearer token.
  let r;
  try{
   r=await fetch('https://lichess.org/api/account',{headers:{Authorization:'Bearer '+token,Accept:'application/json','User-Agent':'ChessAnyTime/1.0 (+https://chessanytime.in)'},redirect:'manual'});
  }catch(e){
   console.error('Study auth: upstream fetch failed',e?.name);
   return error('Study login: could not reach Lichess. Please try again.',503);
  }
  if(r.status>=300&&r.status<400)return error('Study login: unexpected Lichess redirect. Please try again.',503);
  if(r.status===401)return error('Lichess session expired. Please log in again.',401);
  if(r.status===429)return error('Lichess is rate limiting requests. Wait a minute and try again.',429);
  if(!r.ok)return error('Study login: Lichess returned HTTP '+r.status+'. Please try again.',503);
  let account;
  try{account=await r.json();}catch{return error('Study login: invalid response from Lichess.',503);}
  const user=String(account?.id||'').toLowerCase();
  if(!/^[a-z0-9_-]{1,40}$/.test(user))return error('Invalid Lichess account.',401);
  try{return json({session:await session(user,env),username:account.username||user});}
  catch(e){console.error('Study auth: session signing failed',e?.name);return error('Study login: session signing failed. Contact Chess AnyTime.',503);}
 }
 const user=await identity(req,env);
 const studies=await catalog(env);

 if(path[0]==='admin'){
  if(user!=='shubham-singh')return error('Forbidden.',403);
  if(path.length===1&&req.method==='GET'){
   const groups=await env.STUDIES.get('admin-groups.json');
   return json({studies,groups:groups?await groups.json():{}});
  }
  if(path[1]==='progress'&&req.method==='GET'){
   const q=await env.DB.prepare("SELECT c.username,c.study_id,c.number,c.total,c.started_at,c.completed_at,COUNT(r.puzzle) attempted,SUM(CASE WHEN r.status='correct' THEN 1 ELSE 0 END) correct,SUM(CASE WHEN r.status='unavailable' THEN 1 ELSE 0 END) unavailable,SUM(r.seconds) seconds FROM study_cycles c LEFT JOIN study_results r ON r.cycle_id=c.id GROUP BY c.id ORDER BY c.started_at DESC LIMIT 2000").all();
   return json({rows:q.results});
  }
  const usernames=a=>{if(!Array.isArray(a)||a.length>500||a.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(x)))fail('Invalid usernames.');return [...new Set(a.map(x=>x.toLowerCase()))];};
  if(path[1]==='groups'&&req.method==='POST'){
   const d=await body(req);if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length>100)fail('Invalid groups.');
   const groups=Object.create(null);for(const [n,a] of Object.entries(d)){if(!/^[a-zA-Z0-9 _-]{1,60}$/.test(n))fail('Invalid group name.');groups[n]=usernames(a);}
   await env.STUDIES.put('admin-groups.json',JSON.stringify(groups));return json({ok:true});
  }
  if(path[1]==='studies'&&req.method==='POST'){
   const d=await body(req);if(!Array.isArray(d.changes)||!d.changes.length||d.changes.length>100)fail('Invalid changes.');
   const obj=await env.STUDIES.get('catalog.json');if(!obj)fail('Catalog missing.',404);
   const raw=await obj.json();
   for(const change of d.changes){
    const s=raw.studies.find(x=>x.id===change.id);if(!s)fail('Unknown study.',404);
    if(change.visibility!==undefined){if(!['public','restricted','draft'].includes(change.visibility))fail('Invalid visibility.');s.visibility=change.visibility;}
    if(change.assigned!==undefined)s.assigned=usernames(change.assigned);
    if(change.addAssigned!==undefined)s.assigned=usernames([...(s.assigned||[]),...usernames(change.addAssigned)]);
    if(change.title!==undefined){if(typeof change.title!=='string'||!change.title.trim()||change.title.length>200)fail('Invalid title.');s.title=change.title.trim();}
    if(change.ratingLevel!==undefined){if(typeof change.ratingLevel!=='string'||change.ratingLevel.length>80)fail('Invalid rating.');s.ratingLevel=change.ratingLevel.trim();}
   }
   const result=await env.STUDIES.put('catalog.json',JSON.stringify(raw,null,2),{onlyIf:{etagMatches:obj.etag}});
   if(!result)fail('Catalog changed. Reload and retry.',409);
   return json({ok:true});
  }
  return error('Unknown admin route.',404);
 }

 if(path.length===0&&req.method==='GET'){
  const visible=studies.filter(s=>allowed(s,user)),features={positionCheckpoint:true};
  // Don't scan player records at all if the catalog is empty or inaccessible.
  if(!visible.length)return json({studies:[],features});
  const q=await env.DB.prepare(`SELECT c.study_id,c.id,c.number,c.total,c.completed_at,c.current_puzzle,COUNT(r.puzzle) AS attempted,SUM(CASE WHEN r.status='correct' THEN 1 ELSE 0 END) AS correct,SUM(CASE WHEN r.status='unavailable' THEN 1 ELSE 0 END) AS unavailable FROM study_cycles c LEFT JOIN study_results r ON r.cycle_id=c.id WHERE c.username=? GROUP BY c.id ORDER BY c.number DESC`).bind(user).all();
  const groups=new Map();
  for(const row of q.results){if(!groups.has(row.study_id))groups.set(row.study_id,[]);groups.get(row.study_id).push(row);}
  return json({features,studies:visible.map(s=>({...info(s,user),cycles:groups.get(s.id)||[]}))});
 }
 const [id,action,cycleId,sub,puzzleStr]=path;
 const s=studies.find(x=>x.id===id&&allowed(x,user));
 if(!s)return error('Study not found.',404);
 if(action==='cover'&&req.method==='GET'){
  if(!s.cover||!(/^cover\.(jpg|jpeg|png|webp)$/i.test(s.cover)))return error('Cover not found.',404);
  const image=await env.STUDIES.get(id+'/'+s.cover);if(!image)return error('Cover not found.',404);
  const type=s.cover.endsWith('.png')?'image/png':s.cover.endsWith('.webp')?'image/webp':'image/jpeg';
  return new Response(image.body,{headers:{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(action==='cycles'&&!cycleId){
  if(req.method==='GET')return json({study:info(s,user),cycles:await getCycles(env,user,id)});
  if(req.method==='POST'){
   const newId=crypto.randomUUID();
   await env.DB.prepare(`INSERT INTO study_cycles(id,username,study_id,number,total) SELECT ?,?,?,COALESCE(MAX(number),0)+1,? FROM study_cycles WHERE username=? AND study_id=?`).bind(newId,user,id,s.total,user,id).run();
   const c=await ownedCycle(env,user,id,newId);return json(await state(env,c),201);
  }
  if(req.method==='DELETE'){
   const {confirm}=await body(req);if(confirm!=='RESET')return error('Confirmation required.');
   await env.DB.batch([
    env.DB.prepare('DELETE FROM study_checkpoints WHERE cycle_id IN (SELECT id FROM study_cycles WHERE username=? AND study_id=?)').bind(user,id),
    env.DB.prepare('DELETE FROM study_move_attempts WHERE cycle_id IN (SELECT id FROM study_cycles WHERE username=? AND study_id=?)').bind(user,id),
    env.DB.prepare('DELETE FROM study_results WHERE cycle_id IN (SELECT id FROM study_cycles WHERE username=? AND study_id=?)').bind(user,id),
    env.DB.prepare('DELETE FROM study_cycles WHERE username=? AND study_id=?').bind(user,id)
   ]);return json({ok:true});
  }
 }
 if(action!=='cycles'||!cycleId)return error('Unknown route.',404);
 const c=await ownedCycle(env,user,id,cycleId);
 // Never silently change an existing collection's puzzle numbering.
 if(c.total!==s.total)return error('This study version has changed. Contact Chess AnyTime.',409);
 if(!sub&&req.method==='GET')return json(await state(env,c));
 if(sub==='report'&&req.method==='GET'){
  const data=await state(env,c);
  if(data.results.length!==c.total||!c.completed_at)return error('Complete the entire cycle before viewing the report.',403);
  const comparisonRows=await env.DB.prepare(`SELECT c.number,c.total,c.completed_at,SUM(CASE WHEN r.status='correct' THEN 1 ELSE 0 END) AS correct,SUM(CASE WHEN r.status='unavailable' THEN 1 ELSE 0 END) AS unavailable,SUM(r.seconds) AS seconds
    FROM study_cycles c JOIN study_results r ON r.cycle_id=c.id WHERE c.username=? AND c.study_id=? AND c.completed_at IS NOT NULL GROUP BY c.id ORDER BY c.number`).bind(user,id).all();
  const comparisons=comparisonRows.results;
  const moves=await env.DB.prepare('SELECT puzzle,fen,uci,san,correct,recorded_at FROM study_move_attempts WHERE cycle_id=? ORDER BY recorded_at,attempt_id').bind(c.id).all();
  return json({...data,comparisons,attempts:moves.results});
 }
 const puzzle=integer(Number(puzzleStr),1,c.total);
 if(sub==='puzzle'&&req.method==='GET'){
  const data=await puzzleData(env,s,puzzle);
  const checkpoint=await env.DB.prepare('SELECT wrong,assisted,seconds FROM study_checkpoints WHERE cycle_id=? AND puzzle=?').bind(c.id,puzzle).first();
  // Only the requested puzzle is sent, not the source PGN or other solutions.
  return json({puzzle:data,checkpoint});
 }
 if(sub==='position'&&req.method==='POST'){
  const [,checkpoint]=await Promise.all([
   env.DB.prepare('UPDATE study_cycles SET current_puzzle=? WHERE id=? AND username=?').bind(puzzle,c.id,user).run(),
   env.DB.prepare('SELECT wrong,assisted,seconds FROM study_checkpoints WHERE cycle_id=? AND puzzle=?').bind(c.id,puzzle).first()
  ]);
  return json({ok:true,checkpoint});
 }
 if(sub==='checkpoint'&&req.method==='POST'){
  const data=await body(req),seconds=safeSeconds(data.seconds);
  // Flags and elapsed time cannot be reset by retrying. Existing final rows are immutable.
  await env.DB.batch([...attemptStatements(env,c,puzzle,data),env.DB.prepare(`INSERT INTO study_checkpoints(cycle_id,puzzle,wrong,assisted,seconds)
    SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM study_results WHERE cycle_id=? AND puzzle=?)
    ON CONFLICT(cycle_id,puzzle) DO UPDATE SET wrong=MAX(wrong,excluded.wrong),assisted=MAX(assisted,excluded.assisted),seconds=MAX(seconds,excluded.seconds)`).bind(c.id,puzzle,data.wrong===true?1:0,data.assisted===true?1:0,seconds,c.id,puzzle)]);
  return json({ok:true});
 }
 if(sub==='result'&&req.method==='POST'){
  const data=await body(req),seconds=safeSeconds(data.seconds);
  if(!['correct','incorrect','assisted','unavailable'].includes(data.status))return error('Invalid result.');
  if(data.status==='unavailable'){
   const p=await puzzleData(env,s,puzzle);if(!p.unavailable&&p.moves.length)return error('This puzzle has a recorded solution.');
  }
  await env.DB.batch([
   ...attemptStatements(env,c,puzzle,data),
   env.DB.prepare(`INSERT OR IGNORE INTO study_results(cycle_id,puzzle,status,seconds)
    VALUES(?,?,CASE WHEN ?='unavailable' THEN 'unavailable' WHEN ?='incorrect' OR COALESCE((SELECT wrong FROM study_checkpoints WHERE cycle_id=? AND puzzle=?),0)=1 THEN 'incorrect' WHEN ?='assisted' OR COALESCE((SELECT assisted FROM study_checkpoints WHERE cycle_id=? AND puzzle=?),0)=1 THEN 'assisted' ELSE 'correct' END,MAX(?,COALESCE((SELECT seconds FROM study_checkpoints WHERE cycle_id=? AND puzzle=?),0)))`).bind(c.id,puzzle,data.status,data.status,c.id,puzzle,data.status,c.id,puzzle,seconds,c.id,puzzle),
   env.DB.prepare('DELETE FROM study_checkpoints WHERE cycle_id=? AND puzzle=?').bind(c.id,puzzle),
   env.DB.prepare('UPDATE study_cycles SET completed_at=COALESCE(completed_at,CURRENT_TIMESTAMP) WHERE id=? AND (SELECT COUNT(*) FROM study_results WHERE cycle_id=?)=total').bind(c.id,c.id)
  ]);
  return json(await state(env,await ownedCycle(env,user,id,c.id)));
 }
 return error('Unknown route.',404);
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');
 const permitted=origin===null||origin===new URL(req.url).origin||siteOrigins.has(origin);
 let response;
 if(!permitted)response=error('Cross-origin requests are not allowed.',403);
 else if(req.method==='OPTIONS'){
  const method=req.headers.get('Access-Control-Request-Method');
  const headers=(req.headers.get('Access-Control-Request-Headers')||'').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean);
  if(!origin||!methods.has(method)||headers.some(h=>!corsHeaders.has(h)))response=error('Invalid preflight request.',403);
  else response=new Response(null,{status:204,headers:{'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}});
 }else{
  try{response=await handler(req,env)}catch(e){if(e.status)response=error(e.message,e.status);else{console.error('Study API failure',e?.name);response=error('Study service temporarily unavailable.',503);}}
 }
 response.headers.append('Vary','Origin');
 if(permitted&&origin!==null)response.headers.set('Access-Control-Allow-Origin',origin);
 return response;
}};
