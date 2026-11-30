(()=>{
 const root=document.getElementById("puzzles");if(!root)return;
 const el=id=>document.getElementById(id),list=el("ca-puzzle-moves"),buttons=[...root.querySelectorAll("[data-ca-review]")];
 let reviewed=null,terminal=null,renderedKey="";
 function reset(){reviewed=null;terminal=null;renderedKey="";}
 function positions(){
  if(!cur?.fen||!Array.isArray(cur.moves))return [];
  const pos=new Chess(cur.fen),out=[{fen:pos.fen(),last:null}];
  for(let i=0;i<Math.min(idx,cur.moves.length);i++){
   const u=cur.moves[i],parts=pos.fen().split(" "),m=pos.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
   if(!m)break;out.push({fen:pos.fen(),last:[m.from,m.to],san:m.san,number:parts[5],color:m.color});
  }return out;
 }
 function render(){
  if(!cur||!g){el("ca-puzzle-id").textContent="—";el("ca-puzzle-rating").textContent="hidden";el("ca-puzzle-original").hidden=true;list.replaceChildren();const msg=document.createElement("p");msg.className="ca-no-moves";msg.textContent="Your moves will appear here.";list.append(msg);el("ca-move-count").textContent="0 plies";buttons.forEach(b=>b.disabled=true);return;}
  el("ca-puzzle-id").textContent="#"+cur.id;el("ca-puzzle-rating").textContent=done?String(cur.rating??"—"):"hidden";
  const link=el("ca-puzzle-original");link.hidden=!done||!/^[A-Za-z0-9]{5,10}$/.test(cur.id||"");if(!link.hidden)link.href="https://lichess.org/training/"+encodeURIComponent(cur.id);
  const rows=positions(),end=rows.length-1;if(done&&!terminal)terminal=g.fen();const selected=reviewed??end;
  const key=cur.id+":"+end+":"+selected+":"+done;
  if(key!==renderedKey){renderedKey=key;list.replaceChildren();if(end===0){const msg=document.createElement("p");msg.className="ca-no-moves";msg.textContent="Your moves will appear here.";list.append(msg);}
   let currentRow=null,lastNumber=null;
   for(let i=1;i<rows.length;i++){const m=rows[i];if(m.number!==lastNumber){currentRow=document.createElement("div");currentRow.className="ca-puzzle-move-row";currentRow.setAttribute("role","listitem");const n=document.createElement("span");n.className="ca-move-number";n.textContent=m.number+".";currentRow.append(n);list.append(currentRow);lastNumber=m.number;}
    const cell=document.createElement("button");cell.type="button";cell.className="ca-puzzle-move";cell.dataset.color=m.color;cell.textContent=m.san;cell.disabled=!done;cell.classList.toggle("is-current",i===selected);cell.onclick=()=>review(i);currentRow.append(cell);
   }
   const active=list.querySelector(".is-current");if(active)list.scrollTop=Math.max(0,active.offsetTop-list.offsetTop-list.clientHeight+active.offsetHeight+12);
  }
  el("ca-move-count").textContent=end+" "+(end===1?"ply":"plies");for(const b of buttons)b.disabled=!done||end===0||(["first","prev"].includes(b.dataset.caReview)?selected<=0:selected>=end);
 }
 function review(n){if(!done||!cur||!g)return;const rows=positions();if(rows.length<2)return;const index=Math.max(0,Math.min(rows.length-1,n));if(!terminal)terminal=g.fen();reviewed=index;g=new Chess(rows[index].fen);last=rows[index].last;sel=null;hintSq=null;if(typeof skipMoveAnimation!=="undefined")skipMoveAnimation=true;draw();render();}
 buttons.forEach(b=>b.addEventListener("click",()=>{if(!done)return;const end=positions().length-1,index=reviewed??end;review({first:0,prev:index-1,next:index+1,last:end}[b.dataset.caReview]);}));
 const theme=el("ca-theme"),description=el("ca-theme-description");theme?.addEventListener("change",()=>{description.textContent=theme.value==="mix"?"A mix of tactics. Find the best move, just like in a real game.":"Practise "+theme.selectedOptions[0].textContent.toLowerCase()+" puzzles.";});
 window.caPuzzleLayout={reset,render,finalFen:()=>terminal};
})();
