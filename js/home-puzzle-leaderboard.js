(() => {
  const target=document.getElementById("home-rank-rows"),status=document.getElementById("home-rank-status"),table=document.getElementById("home-rank-table"),podium=document.getElementById("home-rank-podium");
  if(!target||!status||!table||!podium)return;
  const controller=new AbortController();
  addEventListener("pagehide",()=>controller.abort(),{once:true});
  const cacheKey="ca-home-leaderboard-v1",maxAge=120000;
  function readCache(){try{const v=JSON.parse(sessionStorage.getItem(cacheKey)||"null");if(v&&Date.now()-v.time<maxAge&&Array.isArray(v.rows))return v.rows;}catch{}return null;}
  async function load(){
    try{
      let rows=readCache();
      if(!rows){
      const res=await fetch("https://yzirykhrobvkonbisius.supabase.co/functions/v1/chessanytime-puzzles",{
        method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_EVTJw42KQrKY7_XmpC8zyw_e2dG9Fv4"},
        body:JSON.stringify({action:"leaderboard",period:"weekly"}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),cache:"no-store"
      });
      if(!res.ok)throw Error("Rankings request returned "+res.status);
      const data=await res.json();
      if(!Array.isArray(data.rows))throw Error("Invalid rankings response");
      rows=data.rows.slice(0,5);
      try{sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows}));}catch{}
      }
      if(!rows.length){status.textContent="No ranked players in the last 7 days. Solve a puzzle to join the rankings.";return}
      const players=rows.map(player=>{
        const rank=Number(player.rank),xp=Number(player.xp);
        if(typeof player.username!=="string"||!player.username.trim()||!Number.isInteger(rank)||rank<1||!Number.isFinite(xp)||xp<0)throw Error("Invalid ranked player");
        return {username:player.username,rank,xp};
      }).sort((a,b)=>a.rank-b.rank);
      function playerLink(player){
        const link=document.createElement("a");
        link.href="https://lichess.org/@/"+encodeURIComponent(player.username);
        link.target="_blank";link.rel="noopener noreferrer";link.textContent=player.username;link.title=player.username;
        return link;
      }
      const occupied=new Set(),winners=[],remaining=[];
      for(const player of players){
        if(player.rank<=3&&!occupied.has(player.rank)){occupied.add(player.rank);winners.push(player);}
        else remaining.push(player);
      }
      const podiumCards=winners.map(player=>{
        const place=document.createElement("div");place.className="ca-podium-place";place.dataset.rank=String(player.rank);place.setAttribute("role","listitem");
        const medal=document.createElement("span");medal.className="ca-podium-medal";medal.textContent=player.rank===1?"♛":"♞";medal.setAttribute("aria-hidden","true");
        const name=playerLink(player);name.className="ca-podium-player";
        const xp=document.createElement("span");xp.className="ca-podium-xp";xp.textContent=player.xp.toLocaleString()+" XP";
        const step=document.createElement("span");step.className="ca-podium-step";step.textContent=String(player.rank);step.setAttribute("aria-label","Rank "+player.rank);
        place.append(medal,name,xp,step);return place;
      });
      const elements=remaining.map(player=>{
        const {rank,xp}=player;
        const row=document.createElement("tr");row.dataset.rank=String(rank);
        const rankCell=document.createElement("td"),number=document.createElement("span");
        number.className="ca-rank-number";number.textContent=rank;rankCell.append(number);
        const playerCell=document.createElement("td");playerCell.append(playerLink(player));
        const points=document.createElement("td");points.textContent=xp.toLocaleString();
        row.append(rankCell,playerCell,points);return row;
      });
      podium.replaceChildren(...podiumCards);podium.hidden=!podiumCards.length;
      target.replaceChildren(...elements);table.hidden=!elements.length;
      status.textContent="Last 7 days rankings loaded.";status.classList.add("ca-rank-sr");
    }catch(error){
      if(controller.signal.aborted)return;
      console.error("Homepage leaderboard:",error);
      status.textContent="Rankings are temporarily unavailable. Use the full leaderboard to try again.";
    }
  }
  if(readCache()||!("IntersectionObserver" in window)){void load();}else{const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void load();}},{rootMargin:"500px"});observer.observe(status);}
})();
