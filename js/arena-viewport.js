(function(){
 const w=document.getElementById('ca-workspace'),panel=w?.querySelector('.puzzle-board-panel'),side=w?.querySelector('.side'),frame=panel?.querySelector('.board-frame'),review=document.getElementById('puzzle-review'),drawing=w?.querySelector('.board-drawing-tools');
 if(!frame||!side||!review||!drawing)return;
 const marker=document.createComment('original controls');review.before(marker);
 const desktop=matchMedia('(any-pointer:fine)');let moved=false,raf=0;
 function layout(){
 const active=desktop.matches&&!!frame.getClientRects().length&&!panel.hidden;
 if(active!==moved){if(active)side.append(review,drawing);else marker.after(review,drawing);moved=active;}
 if(!active){delete w.dataset.caLayout;return;}
 const chapter=document.getElementById('study-chapter-name');if(chapter&&chapter.parentElement!==panel)panel.prepend(chapter);
 const width=Math.floor(w.parentElement.clientWidth),height=Math.max(80,Math.floor(innerHeight-frame.getBoundingClientRect().top-10));
 const gap=width>=1000?16:8,rail=Math.min(320,Math.max(190,Math.floor(width*.23)));
 const mode=width>=1000?'wide':width>=440?'split':'stack';
 const available=width-(mode==='wide'?2*(rail+gap):mode==='split'?rail+gap:0);
 const size=Math.max(80,Math.floor(Math.min(height-24,available,mode==='wide'?width*.46:available)));
 const set=(k,v)=>w.style.setProperty(k,v);
 w.dataset.caLayout=mode;
 set('--ca-gap',gap+'px');set('--ca-board-size',size+'px');
 set('--ca-columns',mode==='wide'?rail+'px '+size+'px '+rail+'px':mode==='split'?size+'px '+rail+'px':size+'px');
 set('--ca-board-area',mode==='wide'?'1 / 2':'1 / 1');
 set('--ca-side-area',mode==='wide'?'1 / 3':mode==='split'?'1 / 2':'2 / 1');
 set('--ca-account-area',mode==='wide'?'1 / 1':mode==='split'?'2 / 1 / 3 / 3':'3 / 1');
 }
 function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(layout);}
 addEventListener('resize',schedule);desktop.addEventListener('change',schedule);
 const observer=new ResizeObserver(schedule);observer.observe(w.parentElement);observer.observe(frame);const header=document.querySelector('header');if(header)observer.observe(header);
 new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
 const study=document.getElementById('study-workspace');if(study)new MutationObserver(schedule).observe(study,{attributes:true,attributeFilter:['hidden']});
 layout();
})();