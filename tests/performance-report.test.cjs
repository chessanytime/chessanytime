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

const coaching=require('../js/coaching-analysis.js');
function evaluated(id,color,opening,format='rapid'){
 const opponent={user:{id:'opponent'},rating:1700},self={user:{id:'player'},rating:1800,analysis:{accuracy:81}};
 const evals=[10,0,10,0,20,0,100,0,200,0,300,0,200,0,400,400,-300,0,0,0,0,0,0,0,300,0,0,0,200,0,0,0,100,0,0,0];
 const sign=color==='white'?1:-1;
 return {id,variant:'standard',rated:true,perf:format,status:'mate',winner:color,players:{white:color==='white'?self:opponent,black:color==='black'?self:opponent},opening:{name:opening},moves:evals.map(()=> 'Nf3').join(' '),division:{middle:10,end:24},analysis:evals.map(e=>({eval:e*sign})),clocks:evals.map((_,i)=>5000-i*100),clock:{increment:0}};
}
test('coaching phase and color data are derived from contiguous evaluations, not unanalysed games',()=>{
 const raw=[evaluated('abcde123','white','Italian Game: Giuoco Piano'),evaluated('abcde124','black','Caro-Kann Defense'),{...evaluated('abcde125','white','Italian Game'),analysis:undefined,players:{white:{user:{id:'player'}},black:{user:{id:'opp'}}}},{...evaluated('abcde126','white','Italian Game'),variant:'atomic'}];
 const rows=raw.map(g=>normalize(g,user)),model=coaching.gameReport(raw,rows);
 assert.equal(model.eligible,3);assert.equal(model.evaluated,2);assert.equal(model.official,2);assert.equal(model.officialAccuracy,81);
 assert.equal(model.repertoire.white.list[0].games,2);assert.equal(model.repertoire.white.list[0].analysedGames,1);assert.equal(model.repertoire.black.list[0].opening,'Caro-Kann Defense');
 assert.ok(model.phaseRows.every(x=>x.white.moves&&x.black.moves));
 assert.equal(model.formats[0].sampleGames,3);assert.equal(model.formats[0].gameAccuracy,81);
 assert.ok(model.critical.every(m=>m.id&&m.ply>1));
 assert.equal(model.weak,null);
 const missing=coaching.analyseGame({...raw[0],analysis:[{eval:0},{},{eval:300}]},rows[0]);assert.equal(missing.moves.length,0);
 assert.equal(coaching.phaseAt({},15),null);assert.equal(coaching.phaseAt({middle:12,end:32},32),'Endgame');
 assert.ok(coaching.chances({mate:-3})===0&&coaching.chances({mate:3})===100);
 const black=coaching.analyseGame(raw[1],rows[1]);assert.ok(black.moves.every(x=>x.ply%2===0));
});
test('recent puzzle coaching excludes abandoned attempts and does not invent timings or strengths',()=>{
 const rows=[{puzzle_id:'abcde',puzzle_rating:1400,status:'correct',hints:0,mistakes:0,started_at:'2026-12-01T00:00:00Z',finished_at:'2026-12-01T00:00:12Z',themes:['fork']},{puzzle_id:'abcdf',puzzle_rating:1700,status:'solved_after_mistake',hints:0,mistakes:1,themes:['pin']},{puzzle_id:'abcdg',status:'abandoned',hints:0,mistakes:0}];
 const m=coaching.puzzleReport({...puzzle,rows});assert.equal(m.rows.attempts,2);assert.equal(m.rows.clean,1);assert.equal(m.rows.median,12);assert.equal(m.weak[0].theme,'fork');assert.equal(m.strong[0].theme,'pin');assert.equal(m.revision.length,1);assert.equal(m.recentHalf,null);
});
test('coaching pages have real PDF review links, no study changes, and handle missing analysis',()=>{
 const g=evaluated('abcde123','white','Italian Game'),rec=normalize(g,user),gameModel=coaching.gameReport([g],[rec]),puzzleModel=coaching.puzzleReport(puzzle);
 const doc=raw(pdf.performance(user,puzzle,[rec],50,'all',{games:gameModel,puzzle:puzzleModel}));
 assert.match(doc,/\/Count 5/);assert.match(doc,/Game coaching analysis/);assert.match(doc,/Opening and critical positions/);assert.match(doc,/Puzzle coaching plan/);assert.match(doc,/Mean move accuracy/);assert.match(doc,/lichess.org\/abcde123\/white#\d+/);
 const absent=coaching.gameReport([{...g,analysis:undefined,players:{white:{user:{id:'player'}},black:{user:{id:'opponent'}}}}],[rec]);assert.equal(absent.total.moves,0);assert.equal(absent.officialAccuracy,null);
 const no=raw(pdf.performance(user,null,[rec],50,'games',{games:absent}));assert.match(no,/More analysed games are needed/);assert.match(no,/N\/A/);
 const crypto=require('node:crypto');const study=pdf.study({username:'Study test'},'Test',{cycle:{number:1,total:2,completed_at:'2026-12-01'},results:[{puzzle:1,status:'correct',seconds:11},{puzzle:2,status:'incorrect',seconds:20}]});assert.equal(crypto.createHash('sha256').update(study).digest('hex'),'30e63d336ce133875a2b7ed204beae29415253780b9743038957bd1cc9b8bb7e');
});
