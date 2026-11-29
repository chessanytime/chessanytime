(() => {
  const target=document.getElementById("home-rank-rows"),status=document.getElementById("home-rank-status"),table=document.getElementById("home-rank-table");
  if(!target||!status||!table)return;
  const controller=new AbortController();
  addEventListener("pagehide",()=>controller.abort(),{once:true});
  async function load(){
    try{
      const res=await fetch("https://yzirykhrobvkonbisius.supabase.co/functions/v1/chessanytime-puzzles",{
        method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_EVTJw42KQrKY7_XmpC8zyw_e2dG9Fv4"},
        body:JSON.stringify({action:"leaderboard",period:"weekly"}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),cache:"no-store"
      });
      if(!res.ok)throw Error("Rankings request returned "+res.status);
      const data=await res.json();
      if(!Array.isArray(data.rows))throw Error("Invalid rankings response");
      const rows=data.rows.slice(0,5);
      if(!rows.length){status.textContent="The week is just getting started. Solve a puzzle to join the rankings.";return}
      const elements=rows.map(player=>{
        const rank=Number(player.rank),xp=Number(player.xp);
        if(typeof player.username!=="string"||!player.username.trim()||!Number.isInteger(rank)||rank<1||!Number.isFinite(xp)||xp<0)throw Error("Invalid ranked player");
        const row=document.createElement("tr");row.dataset.rank=String(rank);
        const rankCell=document.createElement("td"),number=document.createElement("span");
        number.className="ca-rank-number";number.textContent=rank;rankCell.append(number);
        const playerCell=document.createElement("td"),link=document.createElement("a");
        link.href="https://lichess.org/@/"+encodeURIComponent(player.username);
        link.target="_blank";link.rel="noopener noreferrer";link.textContent=player.username;link.title=player.username;
        playerCell.append(link);
        const points=document.createElement("td");points.textContent=xp.toLocaleString();
        row.append(rankCell,playerCell,points);return row;
      });
      target.replaceChildren(...elements);table.hidden=false;
      status.textContent="Weekly rankings loaded.";status.classList.add("ca-rank-sr");
    }catch(error){
      if(controller.signal.aborted)return;
      console.error("Homepage leaderboard:",error);
      status.textContent="Rankings are temporarily unavailable. Use the full leaderboard to try again.";
    }
  }
  void load();
})();
