const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sel=fs.readFileSync('js/puzzle-selection.js','utf8');const c=vm.createContext({});vm.runInContext(sel+';globalThis.sel=caPuzzleSelection',c);const s=c.sel;
test('difficulty ranges target expected offsets without overlap at 1800',()=>{
 assert.deepEqual([...s.range(1800,-300)],[1400,1600]);
 assert.deepEqual([...s.range(1800,0)],[1675,1925]);
 assert.deepEqual([...s.range(1800,300)],[2000,2200]);
});
test('weakness training prioritizes mistakes with enough history; no generic tags',()=>{
 const p=s.preference([{theme:'fork',attempts:10,correct:0},{theme:'pin',attempts:10,correct:10},{theme:'middlegame',attempts:10,correct:0},{theme:'skewer',attempts:1,correct:0}],[],()=>.6);
 assert.equal(p.kind,'weak');assert.equal(p.weak[0].theme,'fork');assert.equal(p.weak.length,2);
 const f=['abcde','8/8/8/8/8/8/3K4/7k w - - 0 1','d2d3',1800,'fork',0],pinned=[...f];pinned[4]='pin';
 assert.ok(s.weight(f,1675,1925,null,p)>s.weight(pinned,1675,1925,null,p));
});
test('variety, colour and challenge preferences alter candidate weights without rejecting valid puzzles',()=>{
 const p=s.preference([],Array(4).fill({theme:'fork',side:'w'}),()=>.8);
 assert.equal(p.kind,'variety');assert.equal(p.side,'b');
 let a=['abcde','8/8/8/8/8/8/3K4/7k w - - 0 1','d2d3',1800,'fork',0],b=[...a];b[1]=b[1].replace(' w ',' b ');b[4]='pin';
 assert.ok(s.weight(b,1675,1925,null,p)>s.weight(a,1675,1925,null,p));
 assert.equal(s.key(a[1]),s.key(a[1].replace('0 1','15 42')));
});
test('library selects only unused positional candidates and respects optional theme index',async()=>{
 const chunks=[{file:'aaaaaaaaaaaaaaaa/1800-0000.json',min:1800,max:1800,count:2},{file:'aaaaaaaaaaaaaaaa/1800-0001.json',min:1800,max:1800,count:1}];
 const a=['Aaaaa','8/8/8/8/8/8/3K4/7k w - - 0 1','d2d3',1800,'fork',0],b=['Bbbbb','8/8/8/8/8/8/3K4/7k w - - 3 14','d2d3',1800,'fork',0],d=['Ccccc','8/8/8/8/8/4K3/8/7k w - - 0 1','e3d3',1800,'pin',0];
 const ctx=vm.createContext({AbortController,AbortSignal,Set,Map,console});vm.runInContext(sel+'\n'+fs.readFileSync('js/puzzle-library.js','utf8')+';globalThis.Lib=PuzzleLibrary',ctx);
 const lib=new ctx.Lib();lib.manifest={chunks};lib.read=async ch=>ch===chunks[0]?[a,b]:[d];lib.excludedPositions.add(s.key(a[1]));assert.equal((await lib.choose(1700,1900)).id,'Ccccc');
 lib.filter={mode:'theme',value:'pin'};lib.themeIndex={pin:[chunks[1].file]};assert.equal((await lib.choose(1700,1900)).id,'Ccccc');
});
test('ranked and scheduled revision routes are whitelisted without admitting arbitrary redirects',()=>{
 const code=fs.readFileSync('js/main.js','utf8'),ctx=vm.createContext({URLSearchParams});vm.runInContext(code.slice(code.indexOf('function caLoginDestination'),code.indexOf('function caStudyLoginHref')),ctx);
 assert.equal(ctx.caLoginDestination('puzzles.html?mode=revision'),'puzzles.html?mode=revision');
 assert.equal(ctx.caLoginDestination('puzzles.html?mode=revision&next=https://example.com'),'account.html');
});
