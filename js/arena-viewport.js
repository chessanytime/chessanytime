(function(){
 const workspace=document.getElementById('ca-workspace');if(!workspace)return;
 const panel=workspace.querySelector('.puzzle-board-panel'),side=workspace.querySelector('.side'),frame=panel?.querySelector('.board-frame'),review=document.getElementById('puzzle-review'),drawing=workspace.querySelector('.board-drawing-tools');
 if(!frame||!side||!review||!drawing)return;
 const marker=document.createComment('original controls');panel.insertBefore(marker,review);
 const desktop=matchMedia('(any-pointer:fine)');let moved=false,raf=0;
 function layout(){
  const beside=desktop.matches&&innerWidth>=360;
  if(beside!==moved){if(beside)side.append(review,drawing);else marker.after(review,drawing);moved=beside;}
  if(desktop.matches&&frame.getClientRects().length){
   workspace.style.setProperty('--ca-measured-board',Math.round(frame.getBoundingClientRect().height)+'px');
   if(beside&&innerWidth>=1120){side.style.setProperty('height',Math.round(frame.getBoundingClientRect().height)+'px','important');side.style.setProperty('min-height','0','important');side.style.setProperty('display','flex','important');side.style.setProperty('flex-direction','column','important');}else for(const prop of ['height','min-height','display','flex-direction'])side.style.removeProperty(prop);
   const top=frame.getBoundingClientRect().top+scrollY;
   workspace.style.setProperty('--ca-fit-board',Math.max(80,Math.floor(innerHeight-top-8))+'px');
  }else {for(const prop of ['height','min-height','display','flex-direction'])side.style.removeProperty(prop);workspace.style.removeProperty('--ca-fit-board');workspace.style.removeProperty('--ca-measured-board');}
 }
 function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(layout);}
 addEventListener('resize',schedule);desktop.addEventListener('change',schedule);
 const observer=new ResizeObserver(schedule);const header=document.querySelector('header');if(header)observer.observe(header);observer.observe(frame);
 const title=document.querySelector('#puzzles .ca-arena-header');if(title)observer.observe(title);
 new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
 const study=document.getElementById('study-workspace');if(study)new MutationObserver(schedule).observe(study,{attributes:true,attributeFilter:['hidden']});
 layout();
})();