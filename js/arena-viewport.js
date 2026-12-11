/* Move existing controls, preserving listeners and mobile DOM order. */
(function(){
 const workspace=document.getElementById('ca-workspace');
 if(!workspace)return;
 const panel=workspace.querySelector('.puzzle-board-panel'),side=workspace.querySelector('.side');
 const review=document.getElementById('puzzle-review'),drawing=workspace.querySelector('.board-drawing-tools');
 if(!panel||!side||!review||!drawing)return;
 const marker=document.createComment('original board controls position');
 panel.insertBefore(marker,review);
 const media=matchMedia('(min-width:901px) and (hover:hover) and (pointer:fine)');
 function layout(){
  if(media.matches){side.append(review,drawing);}
  else{marker.after(review,drawing);}
 }
 media.addEventListener('change',layout);
 layout();
})();
