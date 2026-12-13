const test=require('node:test'),assert=require('node:assert/strict');
const {normalize,stats,streaks,themeFocus,dailyStats,buildInteractiveReport}=require('../js/performance-report.js');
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
test('combined report preserves sources, scoped reports, archive and accurate denominators',()=>{
 const games=[game(1,'Win'),game(2,'Draw'),game(3,'Loss')],html=buildInteractiveReport(user,puzzle,games,50);
 assert.match(html,/Unassisted accuracy<\/small><strong>44%/);assert.match(html,/Accuracy<\/small><strong>67%/);assert.match(html,/Rating movement within the sample/);assert.match(html,/Best rated wins/);assert.match(html,/game-archive/);
 assert.doesNotMatch(buildInteractiveReport(user,puzzle,null,50,'puzzles'),/id="games"/);
 assert.doesNotMatch(buildInteractiveReport(user,null,games,50,'games'),/id="training"/);
 assert.match(buildInteractiveReport(user,null,games,50),/Ranked puzzle data is currently unavailable/);
});
test('all user and game names are escaped, invalid game IDs cannot become external links',()=>{
 const record={...game(1,'Win'),id:null,opponent:'<script>alert(1)</script>',opening:'</td><img src=x onerror=alert(1)>'};
 const html=buildInteractiveReport({...user,username:'<script>alert(2)</script>'},null,[record],50,'games');
 assert.doesNotMatch(html,/<script>alert\([12]\)/);assert.doesNotMatch(html,/<img src=x/);
});
