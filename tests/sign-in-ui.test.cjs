const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('login has the original active Lichess handler and a disabled Chess.com option with local logos',()=>{
 const html=read('login.html'),account=read('account.html');
 for(const page of [html,account]){
  assert.match(page,/css\/sign-in\.css\?v=2/);
  assert.match(page,/images\/lichess-brand\.svg/);
  assert.match(page,/images\/chesscom-brand\.svg/);
  assert.match(page,/<button[^>]+ca-provider-upcoming[^>]+disabled[^>]*>/);
  assert.match(page,/Coming soon/);
  assert.match(page,/js\/lichess-login\.js\?v=9/);
 }
 assert.equal((html.match(/id="lichess-login"/g)||[]).length,1);
 assert.match(html,/<button[^>]+id="lichess-login"[^>]+type="button"/);
 assert.ok(html.indexOf('id="lichess-login"')<html.indexOf('How sign-in works'));
 assert.doesNotMatch(html,/dash-login-intro|academy-footer|whatsapp-floater/);
 assert.match(account,/#lichess-account-signin a/);
 assert.match(account,/classList.add\('ca-oauth-return'\)/);
 assert.match(account,/report-pdf\.js\?v=2/);
 assert.match(read('images/lichess-brand.svg'),/<title>Lichess<\/title>/);
 assert.match(read('images/chesscom-brand.svg'),/<title>Chess\.com<\/title>/);
});
test('sign-in styles are local, mobile-first and preserve hidden account state',()=>{
 const css=read('css/sign-in.css');
 assert.match(css,/\.ca-signin-card\[hidden\]\{display:none!important\}/);
 assert.match(css,/min-height:58px/);
 assert.match(css,/@media\(max-width:680px\)/);
 assert.match(css,/@media\(max-height:520px\)/);
 assert.match(css,/\.ca-provider-upcoming:disabled/);
 assert.doesNotMatch(css,/https?:\/\//);
});


test('Lichess primary style wins against legacy ID rule and has accessible contrast',()=>{
 const css=read('css/sign-in.css'),login=read('login.html');
 assert.doesNotMatch(login,/css\/player-dashboard\.css/);
 assert.match(css,/#login #lichess-login\.ca-provider-primary,[\s\S]*?background:#e9b77f!important;color:#17283b!important/);
 assert.match(css,/#login #lichess-login\.ca-provider-primary:hover:not\(:disabled\),[\s\S]*?background:#dfaa70!important;color:#17283b!important/);
 const luminance=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 for(const bg of ['#e9b77f','#dfaa70'])assert.ok((luminance(bg)+.05)/(luminance('#17283b')+.05)>7);
});
