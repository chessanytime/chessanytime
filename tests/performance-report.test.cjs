const test=require('node:test'),assert=require('node:assert/strict');
const {normalize,stats,streaks,themeFocus,dailyStats}=require('../js/performance-report.js');
const user={id:'player',username:'Player',count:{all:100,win:50,draw:10,loss:40},perfs:{blitz:{rating:1800,games:50}}};
const game=(i,result,perf='blitz')=>normalize({id:'abcdefgh',rated:true,perf,speed:'blitz',createdAt:1700000000000+i*1000,players:{white:{user:{id:'player'},rating:1800,ratingDiff:result==='Win'?7:-5},black:{user:{name:'Opponent'},rating:1950}},opening:{name:'English Opening: Variation'},winner:result==='Win'?'white':result==='Loss'?'black':undefined,status:result==='Draw'?'draw':'aborted'},user);
const puzzle={practice_rating:1600,summary:{xp:500,attempted:10,abandoned:1,correct:6,unassisted:4,assisted:2,mistakes:2,gave_up:1,days:[],daily:[{day:'2026-12-01',attempts:4,correct:2},{day:'2026-12-02',attempts:0,correct:0}],themes:[{theme:'fork',correct:2,attempts:5},{theme:'pin',correct:4,attempts:5},{theme:'mateIn1',correct:0,attempts:1}]},rows:[]};
test('normalize keeps variant ratings separate, ignores unrelated players and excludes unfinished results',()=>{
 const records=[game(1,'Win','atomic'),game(2,'Draw'),game(3,'Loss'),game(4,'Other')];
 assert.equal(records[0].format,'atomic');assert.deepEqual(stats(records),{w:1,d:1,l:1,total:3,other:1});
 assert.equal(normalize({players:{}},user),null);
});
test('rated game sample streaks follow chronology and ignore ungraded results',()=>{assert.deepEqual(streaks([game(4,'Win'),game(1,'Win'),game(2,'Win'),game(3,'Loss'),game(5,'Other')]),{current:1,best:2});});
test('tactical recommendations require five attempts and daily counts are from returned records',()=>{
 assert.deepEqual(themeFocus(puzzle.summary.themes).map(x=>x.theme),['fork','pin']);assert.equal(dailyStats(puzzle.summary.daily).active,1);
});
const pdf=require('../js/report-pdf.js');
const raw=bytes=>Buffer.from(bytes).toString('ascii');
test('combined report is a real two-page PDF, individual reports are one page with accurate denominators',()=>{
 const games=[game(1,'Win'),game(2,'Draw'),game(3,'Loss')],doc=raw(pdf.performance(user,puzzle,games,50));
 assert.match(doc,/^%PDF-1.4/);assert.match(doc,/\/Count 2/);assert.match(doc,/44.4%/);assert.match(doc,/66.7%/);assert.match(doc,/Opening repertoire/);assert.match(doc,/Priority themes to practise/);assert.match(doc,/startxref/);
 const p=raw(pdf.performance(user,puzzle,null,50,'puzzles'));assert.match(p,/\/Count 1/);assert.doesNotMatch(p,/Lichess game performance/);
 assert.doesNotMatch(raw(pdf.performance(user,null,games,50,'games')),/Puzzle training performance/);
 assert.match(raw(pdf.performance(user,null,games,50)),/Puzzle data unavailable/);
});
test('study PDF is compact and contains comparison and revision data',()=>{
 const doc=raw(pdf.study(user,'Study title',{cycle:{number:1,total:3,started_at:'2026-12-01',completed_at:'2026-12-02'},results:[{puzzle:1,status:'correct',seconds:10},{puzzle:2,status:'incorrect',seconds:20},{puzzle:3,status:'unavailable',seconds:0}],comparisons:[]}));
 assert.match(doc,/\/Count 1/);assert.match(doc,/50%/);assert.match(doc,/Revision priorities/);assert.match(doc,/1 positions to revisit/);
});
test('PDF literal strings and external links are safe and cross-reference offsets match bytes',()=>{
 const malicious={...game(1,'Win'),id:'javascript:alert(1)',opponent:'Opponent (test) \ backslash'};
 const doc=raw(pdf.performance({...user,username:'Player (name)'},null,[malicious],50,'games'));
 assert.ok(doc.includes(String.raw`Player \(name\)`));assert.doesNotMatch(doc,/\/URI \(https:\/\/lichess.org\/javascript:/);
 const start=Number(doc.match(/startxref\n(\d+)/)[1]);assert.equal(doc.slice(start,start+4),'xref');
 const refs=doc.slice(start).split('\n').slice(3).filter(x=>/^\d{10} 00000 n /.test(x));
 refs.forEach((x,i)=>assert.ok(doc.slice(Number(x.slice(0,10))).startsWith((i+1)+' 0 obj')));
});
