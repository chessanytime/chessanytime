(() => {
  let mode="practice",library=null,queue=[],seen=new Set(),operation=0,nextTimer=null,active=null,loading=false;
  let streak=0, trainingFilter={mode:"adaptive"}, wins=0,losses=0,accountId=null,pendingResult=null,practiceRating=null,recentSolved=new Set();
  const cooldown=30*24*60*60*1000;
  const guestId="__guest__",guestMin=1000,guestMax=1300;
  const identity=()=>me?.id||guestId;
  const signedIn=()=>identity()!==guestId;
  const targetRating=()=>Math.max(100,Math.min(3500,Math.round((practiceRating??1500)+Number(element("practice-difficulty").value||0))));
  function selectionRange(){const target=targetRating();return signedIn()?[Math.max(0,target-125),Math.min(4000,target+125)]:[guestMin,guestMax]}
  function updateLevel(){element("practice-level").textContent=signedIn()?String(Math.round(practiceRating??1500)):"Easy · guest";}
  function updateScore(){element("practice-score").textContent=wins+" solved · "+losses+" missed";element("ca-streak").textContent=String(streak);}
  function localHistory(uid){
    try{const value=JSON.parse(localStorage.getItem("caPuzzleCooldown:"+uid)||"{}");return Object.fromEntries(Object.entries(value||{}).filter(([id,time])=>/^[A-Za-z0-9]{5,10}$/.test(id)&&Number.isFinite(time)&&time>Date.now()-cooldown));}catch{return {}}
  }
  function rememberCorrect(id){
    recentSolved.add(id);
    try{const history=localHistory(identity());history[id]=Date.now();localStorage.setItem("caPuzzleCooldown:"+identity(),JSON.stringify(history));}catch{}
  }
  async function refreshSelection(token){
    const uid=identity(),local=Object.keys(localHistory(uid));
    let profile=null;
    if(signedIn()){
      if(!window.caPuzzleTracking?.selection)throw Error("Puzzle history service unavailable. Please refresh.");
      profile=await window.caPuzzleTracking.selection();
      if(!Array.isArray(profile.excluded))throw Error("Could not verify recent puzzle history. Please retry.");
    }
    if(token!==operation||uid!==identity())return false;
    recentSolved=new Set([...local,...(profile?.excluded||[])]);
    if(Number.isFinite(profile?.practice_rating)){practiceRating=profile.practice_rating;updateLevel();}
    queue=queue.filter(p=>!recentSolved.has(p.id));
    return true;
  }
  async function choosePuzzle(excluded){const blocked=new Set([...excluded,...recentSolved]);if(!signedIn())return library.guest(guestMin,guestMax,blocked);return library.near(targetRating(),blocked);}
  function recordRating(won,rating){if(!signedIn()||!Number.isFinite(practiceRating))return;const expected=1/(1+10**((rating-practiceRating)/400));practiceRating=Math.max(100,Math.min(3500,practiceRating+32*((won?1:0)-expected)));}
  const element=id=>document.getElementById(id);
  function message(text,error=false){
    element("library-status").textContent=text;
    element("library-status").classList.toggle("is-error",error);
  }
  function placeholder(text){
    const board=element("bd"),copy=document.createElement("p");
    copy.textContent=text;board.classList.add("is-empty");board.replaceChildren(copy);
  }
  function renderQueue(){ /* Prefetch is deliberately invisible. */ }
  function prepare(puzzle){
    const position=new Chess(puzzle.fen),moves=[...puzzle.moves];
    if(puzzle.setup){
      const first=moves.shift();
      if(!position.move({from:first.slice(0,2),to:first.slice(2,4),promotion:first[4]}))throw new Error("Puzzle "+puzzle.id+" has an illegal setup move.");
    }
    if(!moves.length||position.game_over())throw new Error("Puzzle "+puzzle.id+" has no playable position.");
    const fen=position.fen();
    for(const move of moves){
      if(!position.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]}))throw new Error("Puzzle "+puzzle.id+" has an illegal solution move.");
    }
    return {...puzzle,fen,moves};
  }
  function activate(puzzle){
    const prepared=prepare(puzzle);
    seen.add(puzzle.id);active=prepared;cur=prepared;
    element("bd").classList.remove("is-empty");
    startPuzzle();
    updateLevel();
    element("practice-giveup").disabled=false;
    element("practice-next").hidden=true;element("practice-next").disabled=false;
    message(puzzle.boundary?"No nearby rating match was available. This is the closest eligible puzzle.":"");
  }
  async function prefetch(token){
    try{
      while(queue.length<(navigator.connection?.saveData?1:trainingFilter.mode==="adaptive"?3:1)&&token===operation&&library&&!document.hidden){
        const excluded=new Set([...seen,...queue.map(puzzle=>puzzle.id)]);
        const puzzle=await choosePuzzle(excluded);
        if(token!==operation)return;
        queue.push(puzzle);renderQueue();
      }
    }catch(error){
      if(token===operation&&error.name!=="AbortError")console.warn("Puzzle prefetch:",error.message);
    }
  }
  async function begin(){
    if(library||loading||mode!=="practice")return;
    loading=true;element("practice-difficulty").disabled=true;const token=++operation;
    if(accountId!==identity()){wins=0;losses=0;streak=0;seen.clear();recentSolved.clear();accountId=identity();practiceRating=Number.isFinite(me?.perfs?.puzzle?.rating)?me.perfs.puzzle.rating:1500;element("practice-difficulty").value="0";}
    updateScore();updateLevel();
    element("practice-retry").hidden=true;
    placeholder("Loading puzzle…");message("");
    say("Loading your challenge…","","");
    const currentLibrary=new PuzzleLibrary();library=currentLibrary;
    try{
      // Library download and authenticated history check are independent: run both at once.
      const [manifest,ready]=await Promise.all([currentLibrary.open(),refreshSelection(token)]);currentLibrary.filter={...trainingFilter};
      if(token!==operation||!ready)return;
      const label=()=>{element("ca-library-label").textContent=currentLibrary.manifest.total.toLocaleString("en-IN")+" puzzles · "+(currentLibrary.base==="excel/"?"Backup library":"Cloudflare library");};label();
      let puzzle;
      try{puzzle=await choosePuzzle(seen);}catch(error){
        if(token!==operation||currentLibrary.controller.signal.aborted)throw error;
        const upstream=/Puzzle batch unavailable|Invalid puzzle batch|Failed to fetch|NetworkError|fetch failed/i.test(error.message)||error.name==="TimeoutError"||error instanceof TypeError;
        if(!upstream||currentLibrary.base==="excel/"||trainingFilter.mode==="opening")throw error;
        await currentLibrary.openBackup();label();puzzle=await choosePuzzle(seen);
      }
      if(token!==operation)return;
      activate(puzzle);
      void prefetch(token);
    }catch(error){
      if(token!==operation||error.name==="AbortError")return;
      currentLibrary.close();library=null;
      message(error.message,true);element("practice-retry").hidden=false;
      placeholder("Puzzle loading stopped. Try again below.");
    }finally{if(token===operation){loading=false;element("practice-difficulty").disabled=false;}}
  }
  function stop(){
    operation++;clearTimeout(nextTimer);nextTimer=null;pendingResult=null;
    library?.close();library=null;queue=[];active=null;loading=false;
    element("practice-giveup").disabled=true;element("practice-difficulty").disabled=false;
    element("practice-next").hidden=true;element("practice-next").disabled=false;
    renderQueue();cancelPuzzle();
  }
  function setMode(){
    stop();mode="practice";
    element("puzzles").classList.add("is-practice");
    element("practice-signin").hidden=!!me;
    element("practice-panel").hidden=false;
    element("practice-difficulty-wrap").hidden=!me;
    element("puzzle-intro").textContent=me?"A fresh challenge, adapted to your level.":"Enjoy easy puzzles without an account.";
    const url=new URL(location.href);url.searchParams.set("mode","practice");history.replaceState(null,"",url);updateNavigation();
    void begin();
  }
  async function advance(token){
      if(token!==operation||!library||!pendingResult||document.hidden||loading)return;
      loading=true;element("practice-next").disabled=true;element("practice-difficulty").disabled=true;
      try{
        if(!await refreshSelection(token))return;
        const [min,max]=selectionRange();
        const eligible=queue.filter(puzzle=>puzzle.rating>=min&&puzzle.rating<=max&&!seen.has(puzzle.id)&&!recentSolved.has(puzzle.id));
        const puzzle=eligible.length?eligible[Math.floor(Math.random()*eligible.length)]:await choosePuzzle(seen);
        if(token!==operation)return;
        queue=eligible.filter(p=>p.id!==puzzle.id);renderQueue();activate(puzzle);pendingResult=null;void prefetch(token);
      }catch(error){
        if(token===operation&&error.name!=="AbortError"){message(error.message,true);element("practice-next").disabled=false}
      }finally{if(token===operation){loading=false;element("practice-difficulty").disabled=false;}}
  }
  document.addEventListener("puzzle-result",event=>{
    if(mode!=="practice"||!library||event.detail.puzzle!==active||pendingResult)return;
    ++operation;const won=event.detail.won;
    pendingResult={won};
    if(won){wins++;streak++;rememberCorrect(active.id);}else{losses++;streak=0;}
    if(!active.unranked&&!window.caPuzzleTracking?.ranked())recordRating(won,active.rating);updateLevel();updateScore();
    element("practice-giveup").disabled=true;
    element("practice-next").hidden=false;element("practice-next").disabled=false;
  });
  element("practice-giveup").addEventListener("click",()=>{if(active&&!done)giveUpPuzzle()});
  element("practice-next").addEventListener("click",async()=>{const token=operation;await window.caPuzzleTracking?.flush();if(token!==operation)return;void advance(token)});
  document.addEventListener('ca-puzzle-rating',e=>{if(signedIn()&&e.detail.id===identity()&&Number.isFinite(e.detail.rating)){practiceRating=e.detail.rating;updateLevel()}});
  element("practice-difficulty").addEventListener("change",()=>{queue=[];++operation;loading=false;element("practice-next").disabled=false;if(library&&active&&!done&&!document.hidden)void prefetch(operation);});
  element("ca-training-mode").addEventListener("change",()=>{const mode=element("ca-training-mode").value;for(const [id,show] of [["ca-theme",mode==="theme"],["ca-opening",mode==="opening"]]){element(id).hidden=!show;element(id+"-label").hidden=!show;}});
  element("ca-apply-filter").addEventListener("click",async()=>{if(active&&!done&&!confirm("Start a new training session? The current puzzle will be abandoned."))return;const mode=element("ca-training-mode").value;trainingFilter={mode,value:mode==="theme"?element("ca-theme").value:mode==="opening"?element("ca-opening").value:""};await window.caPuzzleTracking?.flush();wins=0;losses=0;streak=0;setMode();});
  element("practice-retry").addEventListener("click",()=>{stop();void begin()});
  document.addEventListener("lichess-session-change",()=>{
    if(mode!=="practice")return;
    if(accountId!==identity())setMode("practice");
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&mode==="practice"){
      operation++;clearTimeout(nextTimer);library?.close();loading=false;element("practice-next").disabled=false;element("practice-difficulty").disabled=false;
    }else if(mode==="practice"&&library){
      library.controller=new AbortController();
      if(active&&!done)void prefetch(operation);
      else if(pendingResult){element("practice-next").hidden=false;element("practice-next").disabled=false;}
      else{stop();void begin()}
    }
  });
  addEventListener("pagehide",stop);
  addEventListener("pageshow",event=>{if(event.persisted)setMode(mode)});
  lichessReady.then(()=>setMode());
})();
