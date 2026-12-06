import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../study/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../js/study-arena.js',import.meta.url),'utf8');
test('Study UI retains required controls and four filters',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const m of js.matchAll(/(?:byId|text|show|getElementById)\('([^']+)'/g))assert.ok(ids.includes(m[1]),m[1]);
 assert.deepEqual([...html.matchAll(/data-filter="([^"]+)"/g)].map(m=>m[1]),['all','assigned','progress','completed']);
 assert.deepEqual([...html.matchAll(/data-count="([^"]+)"/g)].map(m=>m[1]),['all','assigned','progress','completed']);
});
test('bookshelf filters include all qualifying cycles rather than just latest cycle',()=>{
 const start=js.indexOf('function matches('),end=js.indexOf('function renderBooks()',start);
 const c=vm.createContext({filter:'all'});vm.runInContext(js.slice(start,end),c);
 const book={assigned:true,cycles:[{completed_at:null},{completed_at:'yesterday'}]};
 assert.equal(c.matches(book,'all'),true);
 assert.equal(c.matches(book,'assigned'),true);
 assert.equal(c.matches(book,'progress'),true);
 assert.equal(c.matches(book,'completed'),true);
 assert.equal(c.matches({assigned:false,cycles:[]},'assigned'),false);
 assert.equal(c.matches({cycles:[]},'progress'),false);
});
