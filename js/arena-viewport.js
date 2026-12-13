/* One geometry calculation for both arenas, independent of input device and board content. */
function arenaGeometry(width,height,study,preference=()=>NaN){
 const gap=width>=760?16:8;
 // Desktop layouts should depend on usable horizontal space, not window height.
 // A short or zoomed desktop can fit both rails without shrinking its height-limited board.
 const mode=width>=1100?'wide':width>=760?'split':'stack';
 const rail=mode==='wide'?Math.min(290,Math.max(230,Math.floor(width*.19))):Math.min(340,Math.max(250,Math.floor(width*.31)));
 const chapter=study&&mode!=='wide'?30:0;
 const available=width-(mode==='wide'?2*(rail+gap):mode==='split'?rail+gap:0);
 const limit=Math.max(1,Math.floor(Math.min(available,mode==='stack'?available:Math.max(320,height-chapter),960)));
 const preferred=preference(mode);
 const size=Number.isFinite(preferred)?Math.max(Math.min(320,limit),Math.round(limit*Math.max(.35,Math.min(1,preferred)))):limit;
 // Only lock the page when the desktop has space for a playable board.
 const fit=mode==='wide'&&height>=320+chapter;
 return {mode,gap,rail,limit,size,fit,railHeight:Math.max(0,height-chapter)};
}
(function(){
 const w=document.getElementById('ca-workspace'),panel=w?.querySelector('.puzzle-board-panel'),side=w?.querySelector('.side'),frame=panel?.querySelector('.board-frame'),review=document.getElementById('puzzle-review'),drawing=w?.querySelector('.board-drawing-tools');
 if(!frame||!side||!review||!drawing)return;
 const main=w.closest('main'),header=document.querySelector('header'),account=w.querySelector('.ca-puzzle-account');
 const titleRow=w.parentElement.querySelector('.ca-arena-header'),chapter=document.getElementById('study-chapter-name'),isStudy=document.body.dataset.page==='study';
 // Controls always stay in the same logical order, including touch screens.
 side.append(review,drawing);
 let raf=0;
 function layout(){
  if(panel.hidden||!w.getClientRects().length){delete w.dataset.caLayout;delete w.dataset.caFit;for(const rail of [account,side])rail?.removeAttribute('tabindex');return;}
  const width=Math.floor(w.parentElement.clientWidth);
  if(!width)return;
  // In wide study layouts, the chapter shares the title row instead of using
  // a second row above the board. Measure only after that row is compacted.
  const nextMode=arenaGeometry(width,0,isStudy).mode;
  w.dataset.caLayout=nextMode;
  if(chapter&&titleRow){
   const target=nextMode==='wide'?titleRow:panel;
   if(chapter.parentElement!==target){
    if(nextMode==='wide')titleRow.append(chapter);else panel.insertBefore(chapter,frame);
   }
  }
  const height=Math.floor(innerHeight-(w.getBoundingClientRect().top+window.scrollY)-16);
  const {mode,gap,rail,limit,size,fit,railHeight}=arenaGeometry(width,height,isStudy,mode=>{try{return Number(localStorage.getItem('caArenaBoardRatio:'+mode)||NaN)}catch{return NaN}});
  const enteringFit=fit&&w.dataset.caFit!=='true';
  if(isStudy&&titleRow)titleRow.style.setProperty('--ca-header-width',mode==='wide'?(size+2*(rail+gap))+'px':'100%');
  if(fit)w.dataset.caFit='true';else delete w.dataset.caFit;
  for(const panel of [account,side])if(panel){if(fit)panel.tabIndex=0;else panel.removeAttribute('tabindex');}
  const set=(k,v)=>w.style.setProperty(k,v);
  set('--ca-gap',gap+'px');set('--ca-board-limit',limit+'px');set('--ca-board-size',size+'px');set('--ca-rail',rail+'px');set('--ca-rail-height',railHeight+'px');
  if(enteringFit&&window.scrollY!==0)window.scrollTo(0,0);
  if(main)main.style.removeProperty('--ca-user-board-width');
 }
 function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(layout);}
 addEventListener('resize',schedule);
 addEventListener('ca-arena-resize',schedule);
 const observer=new ResizeObserver(schedule);observer.observe(w.parentElement);if(header)observer.observe(header);
 new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
 const study=document.getElementById('study-workspace');if(study)new MutationObserver(schedule).observe(study,{attributes:true,attributeFilter:['hidden']});
 layout();
})();
