const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('terms page covers platform rules, linked policies and section navigation',()=>{
 const s=read('terms.html');
 assert.match(s,/<title>Terms &amp; Conditions \| Chess AnyTime<\/title>/);
 assert.match(s,/rel="canonical" href="https:\/\/chessanytime\.in\/terms\.html"/);
 for (const id of ['use','accounts','fair-play','learning','coaching','events','content','providers','privacy','access','legal','contact']){
  assert.match(s,new RegExp('href="#'+id+'"'));assert.match(s,new RegExp('<section id="'+id+'"'));
 }
 assert.match(s,/href="privacy.html"/);assert.match(s,/href="data-deletion.html"/);
 assert.match(s,/https:\/\/lichess\.org\/page\/fair-play/);
 assert.match(s,/Nothing here removes any refund/);
});
test('sign in, public footers and existing legal pages link to terms without changing authentication',()=>{
 for(const p of ['index','academy','community','events','blog','article','videos','curriculum','contact','demo','puzzle-leaderboard','account','login','privacy','data-deletion'])
  assert.match(read(p+'.html'),/href="terms\.html"/,p);
 const login=read('login.html'),account=read('account.html');
 for(const p of [login,account]){
  assert.match(p,/By continuing, you agree to our <a href="terms.html"/);
  assert.match(p,/js\/lichess-login\.js\?v=9/);
 }
 assert.match(login,/id="lichess-login" type="button"/);
 assert.match(account,/id="lichess-account-signin"/);
 assert.match(read('sitemap.xml'),/<loc>https:\/\/chessanytime\.in\/terms\.html<\/loc>/);
});
