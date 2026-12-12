const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('js/puzzle-connection.js','utf8');
function setup(){
 let now=0,seq=0;const timers=new Map(),events=new Map(),span={textContent:''},node={hidden:true,dataset:{state:'online'},querySelector:()=>span};
 const navigator={onLine:true};const document={getElementById:()=>node,hidden:false,addEventListener(){},dispatchEvent(){}};
 const ctx={window:{},document,navigator,Map,Event,AbortController,fetch:async()=>({ok:true}),setTimeout:(fn,ms)=>{timers.set(++seq,{fn,at:now+ms});return seq;},clearTimeout:id=>timers.delete(id),addEventListener:(k,f)=>events.set(k,f)};
 vm.runInNewContext(source,ctx);
 function tick(ms){const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();}now=end;}
 return {node,span,navigator,events,report:ctx.window.caPuzzleConnection.report,tick};
}
test('healthy start and short delays never show a warning',()=>{const x=setup();x.report('library','connecting');x.tick(8000);assert.equal(x.node.hidden,true);x.report('library','reconnecting');x.tick(500);x.report('library','online');x.tick(1000);assert.equal(x.node.hidden,true);});
test('real disconnect appears after delay, retains until confirmed, then hides',()=>{const x=setup();x.report('library','reconnecting');x.tick(1199);assert.equal(x.node.hidden,true);x.tick(1);assert.equal(x.span.textContent,'Reconnecting…');assert.equal(x.node.hidden,false);x.report('library','connecting');x.tick(1000);assert.equal(x.span.textContent,'Reconnecting…');x.report('library','online');assert.equal(x.span.textContent,'Connected');x.tick(999);assert.equal(x.node.hidden,false);x.tick(1);assert.equal(x.node.hidden,true);});
test('offline status remains visible until network returns',()=>{const x=setup();x.navigator.onLine=false;x.events.get('offline')();x.tick(1200);assert.equal(x.span.textContent,'Offline');x.tick(4000);assert.equal(x.node.hidden,false);});
