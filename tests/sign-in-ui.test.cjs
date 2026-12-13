const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('login has the original active Lichess handler and a disabled Chess.com option with local logos',()=>{
 const html=read('login.html'),account=read('account.html');
 for(const page of [html,account]){
  assert.match(page,/css\/sign-in\.css\?v=1/);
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
