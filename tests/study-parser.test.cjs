const test=require('node:test'),assert=require('node:assert/strict');
const {parsePGN}=require('../tools/prepare_study.cjs');
test('original order, nested alternatives, and black-to-move FEN',()=>{
 const games=parsePGN('[Event "One"]\n1. e4 (1. d4 d5 (1... Nf6)) e5 2. Nf3 (2. Bc4) *\n[Event "Two"]\n[SetUp "1"]\n[FEN "7k/8/8/8/8/8/6p1/K7 b - - 0 1"]\n1... g1=Q+ (1... g1=R+) *');
 assert.equal(games.length,2);assert.deepEqual(games[0].moves.map(x=>x.uci),['e2e4','d2d4']);
 assert.deepEqual(games[0].moves[1].moves.map(x=>x.uci),['d7d5','g8f6']);
 assert.deepEqual(games[1].moves.map(x=>x.uci),['g2g1q','g2g1r']);
});
test('chapter names are optional, and unavailable positions stay in sequence',()=>{
 const illegal='8/8/8/8/8/8/8/K7 w - - 0 1';
 const games=parsePGN('[ChapterName "Italian Main line 1"]\n1. e4 *\n[Event "No solution"]\n*\n[FEN "'+illegal+'"]\n*\n[Event "Illegal move"]\n1. e5 *\n[Event "Final"]\n1. d4 *');
 assert.equal(games.length,5);assert.equal(games[0].chapterName,'Italian Main line 1');assert.equal(games[1].chapterName,undefined);
 assert.equal(games[1].unavailable,'no-solution');assert.equal(games[2].unavailable,'invalid-position');assert.equal(games[2].fen,illegal);
 assert.equal(games[3].unavailable,'invalid-solution');assert.equal(games[4].moves[0].uci,'d2d4');
});
test('duplicate kings are not silently removed and incomplete PGNs keep their order',()=>{
 const fen='k7/8/8/8/8/8/8/K6K w - - 0 1';
 const games=parsePGN('[Event "A"]\n[FEN "'+fen+'"]\n[Event "B"]\n1. e4 *');
 assert.equal(games.length,2);assert.equal(games[0].fen,fen);assert.equal(games[0].unavailable,'invalid-position');
});
test('explicit topic tags preserve PGN order and generate contiguous ranges',()=>{
 const {detectParts,validateParts}=require('../tools/prepare_study.cjs');
 const topics=[];
 const games=parsePGN('[Topic "Rook mates"]\n1. e4 *\n[Topic "Rook mates"]\n1. d4 *\n[Chapter "Knight mates"]\n1. Nf3 *',topics);
 assert.equal(games.length,3);
 assert.deepEqual(detectParts(topics),[{title:'Rook mates',start:1,end:2},{title:'Knight mates',start:3,end:3}]);
 assert.deepEqual(detectParts(['a','b','a']),[]);
 assert.deepEqual(detectParts(['a','b','c']),[{title:'a',start:1,end:1},{title:'b',start:2,end:2},{title:'c',start:3,end:3}]);
 assert.deepEqual(detectParts(Array(1200).fill('Mate in two')),[{title:'Mate in two',start:1,end:1200}]);
 assert.deepEqual(detectParts(['a','','b']),[]);
 assert.throws(()=>validateParts([{title:'A',start:1,end:1},{title:'B',start:3,end:3}],3),/consecutive/);
 assert.throws(()=>validateParts([{title:'A',start:1,end:1},{title:'B',start:2,end:2}],3),/every puzzle/);
});
