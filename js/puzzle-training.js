(() => {
  if(new URLSearchParams(location.search).get("mode")==="missed"){
    let queue=[],index=0;
    const button=document.getElementById("practice-next");
    const giveup=document.getElementById("practice-giveup");
    const status=document.getElementById("puzzles");
    status.classList.add("is-practice");
    document.querySelector(".ca-puzzle-account").hidden=true;
    status.querySelector("h1").textContent="Practise missed puzzles";
    function advanceReview(){
      const row=queue[index++];
      if(!row){location.assign("account.html#puzzles");return;}
      cur={id:row.puzzle_id,fen:row.fen,moves:row.solution,theme:row.themes.join(" "),rating:row.puzzle_rating,practice:true,unranked:true};
      startPuzzle();button.hidden=true;giveup.disabled=false;
    }
    document.addEventListener("puzzle-result",()=>{button.hidden=false;button.textContent=index===queue.length?"Back to dashboard":"Next missed puzzle →";});
    button.addEventListener("click",advanceReview);
    giveup.addEventListener("click",giveUpPuzzle);
    lichessReady.then(async()=>{
      if(!me){location.replace("login.html?next="+encodeURIComponent("puzzles.html?mode=missed"));return;}
      try{
        queue=(await window.caPuzzleTracking.missed()).rows;
        if(queue.length)advanceReview();
        else {say("No missed puzzles","","");button.textContent="Back to dashboard";button.hidden=false;}
      }catch{say("Could not load missed puzzles","","Refresh to try again.");button.textContent="Back to dashboard";button.hidden=false;}
    });
    return;
  }
  let mode="practice",library=null,queue=[],seen=new Set(),operation=0,nextTimer=null,active=null,loading=false;
  let streak=0, trainingFilter={mode:"adaptive"}, wins=0,losses=0,accountId=null,pendingResult=null,practiceRating=null,recentSolved=new Set();
  const cooldown=30*24*60*60*1000;
  const guestId="__guest__";let appliedDifficulty=0,loginReady=false,prefetching=null;
  let reconnectTimer=null,reconnectDelay=1500,wantsNext=false,recoveryBusy=false,nextBusy=false;
  const conn=()=>window.caPuzzleConnection;
  function clearReconnect(){clearTimeout(reconnectTimer);reconnectTimer=null;}
  function scheduleReconnect(){clearReconnect();if(navigator.onLine===false||document.hidden)return;reconnectTimer=setTimeout(()=>{reconnectTimer=null;void reconnect();},reconnectDelay);reconnectDelay=Math.min(30000,reconnectDelay*2);}
  function networkFailure(error){if(!conn()?.transient(error))return false;conn().report("library","reconnecting");message("Connection interrupted. Reconnecting automatically…");scheduleReconnect();return true;}
  function connected(){reconnectDelay=1500;clearReconnect();conn()?.report("library","online");}
  async function reconnect(){if(!loginReady||document.hidden||navigator.onLine===false)return;if(recoveryBusy||loading||nextBusy){scheduleReconnect();return;}recoveryBusy=true;try{if(!library){await begin();if(!library)return;}if(wantsNext&&pendingResult)await requestNext();else await reconnectOnline();}finally{recoveryBusy=false;if(wantsNext&&pendingResult&&navigator.onLine!==false)scheduleReconnect();}}
  addEventListener("offline",()=>{saveState();clearReconnect();conn()?.report("library","reconnecting");});
  function wakeConnection(){reconnectDelay=1500;clearReconnect();conn()?.report("library","reconnecting");void reconnect();}
   addEventListener("online",wakeConnection);
   document.addEventListener("ca-network-recovered",wakeConnection);
  async function reconnectOnline(){if(!loginReady)return; if(library&&!wantsNext&&!loading){const token=operation;try{if(await refreshSelection(token)){if(token!==operation)return;connected();if(/^(Connection interrupted|Offline\.|Waiting to save)/.test(element("library-status").textContent))message("");void prefetch(token);}}catch(error){if(token===operation){if(!networkFailure(error)){conn()?.report("library","online");message(error.message,true);}}}}else if(wantsNext&&pendingResult)scheduleReconnect();}
  const guestRange=()=>appliedDifficulty<0?[1000,1300]:appliedDifficulty>0?[1600,1900]:[1300,1600];
  const identity=()=>me?.id||guestId;
  const signedIn=()=>identity()!==guestId;
  const storageKey=uid=>"caPuzzleActive:v1:"+uid;
  const handoffKey = "caPuzzleGuestLogin:v1";
  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[href]");
    if (!link || signedIn() || new URL(link.href).pathname.split("/").pop() !== "login.html") return;
    try {
      sessionStorage.removeItem(handoffKey);
      if (!active || done) return;
      saveState();
      const snapshot = JSON.parse(sessionStorage.getItem(storageKey(guestId)) || "null");
      if (snapshot?.puzzle?.id === active.id)
        sessionStorage.setItem(handoffKey, JSON.stringify({time: Date.now(), snapshot}));
    } catch {}
  }, true);
  function readLoginHandoff() {
    if (!signedIn()) return null;
    try {
      const raw = sessionStorage.getItem(handoffKey);
      sessionStorage.removeItem(handoffKey);
      if (!raw) return null;
      const {time, snapshot} = JSON.parse(raw);
      if (Date.now()-time > 15*60*1000 || snapshot?.uid !== guestId || !Array.isArray(snapshot.puzzle?.moves)) return null;
      return {...snapshot, uid: identity(), rating: practiceRating, puzzle: {...snapshot.puzzle, unranked:true}};
    } catch { return null; }
  }
  function readSaved(){try{const s=JSON.parse(sessionStorage.getItem(storageKey(identity()))||"null");return s?.puzzle?.id&&Array.isArray(s.puzzle.moves)&&s.uid===identity()?s:null;}catch{return null;}}
  function clearSaved(){try{sessionStorage.removeItem(storageKey(identity()));}catch{}}
  function saveState(){if(!active||active!==cur||!g||accountId!==identity())return;try{sessionStorage.setItem(storageKey(accountId),JSON.stringify({uid:accountId,puzzle:{...active,setup:false},idx,failed,done,hintUsed:puzzleHintUsed,reviewMoves:puzzleReview?.moves,revealing:puzzleRevealing,revealSan:puzzleRevealSan,hintSq,themeRevealed,flip,fen:done?(puzzleReview?.frames.at(-1).fen||g.fen()):null,result:pendingResult,solution:element("puzzle-solution")?.hidden?null:element("puzzle-solution")?.textContent,filter:trainingFilter,difficulty:appliedDifficulty,wins,losses,streak,seen:[...seen].slice(-500),rating:practiceRating}));}catch{}}
  document.addEventListener("ca-puzzle-checkpoint",saveState);
  const targetRating=()=>Math.max(100,Math.min(3500,Math.round((practiceRating??1500)+appliedDifficulty)));
  function selectionRange(){const target=targetRating();return signedIn()?[Math.max(0,target-125),Math.min(4000,target+125)]:guestRange()}
  function updateLevel(){element("practice-level").textContent=signedIn()?String(Math.round(practiceRating??1500)):"Guest";}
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
  async function choosePuzzle(excluded){const blocked=new Set([...excluded,...recentSolved]);if(!signedIn())return library.guest(...guestRange(),blocked);return library.near(targetRating(),blocked);}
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
  function activate(puzzle,saved=null){
    const prepared=saved?{...puzzle,setup:false}:prepare(puzzle);
    seen.add(puzzle.id);active=prepared;cur=prepared;
    element("bd").classList.remove("is-empty");
    startPuzzle(!!saved);
    if(saved){
      const count=Math.max(0,Math.min(prepared.moves.length,Number(saved.idx)||0));
      for(let i=0;i<count;i++){const u=prepared.moves[i],m=g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)throw Error("Could not restore the saved puzzle position.");last=[m.from,m.to];idx++;}
      if(!saved.done&&!saved.revealing&&g.turn()!==prepared.side0&&idx<prepared.moves.length){const u=prepared.moves[idx],m=g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(m){last=[m.from,m.to];idx++;}}
      puzzleHintUsed=!!(saved.hintUsed??(saved.hintSq||(!saved.done&&saved.themeRevealed)));failed=!!saved.failed;flip=!!saved.flip;hintSq=saved.hintSq||null;done=!!saved.done||(!saved.revealing&&idx>=prepared.moves.length);
      if(done&&saved.fen){const terminal=new Chess(saved.fen);g=terminal;}
      if(done&&saved.solution){const node=element("puzzle-solution");node.textContent=saved.solution;node.hidden=false;}
      if(done){pendingResult=saved.result||{won:!failed};element("bh").disabled=true;setUpPuzzleReview(saved.reviewMoves||prepared.moves.slice(0,count));showPuzzleResult(pendingResult.solved??!(saved.solution||saved.revealSan?.length));}
      else showSolverTurn(failed?"Try another move.":"");
      draw();
    }
    updateLevel();
    element("practice-giveup").disabled=done||!!saved?.revealing;
    element("practice-next").hidden=!done;element("practice-next").disabled=false;
    if(saved?.revealing&&!done)playSolutionSequence(true,Array.isArray(saved.revealSan)?saved.revealSan:[]);
    message(puzzle.boundary?"No nearby rating match was available. This is the closest eligible puzzle.":"");saveState();
  }
  async function prefetch(token){
    if(prefetching===token||!library?.manifest)return;
    prefetching=token;
    try{
      while(queue.length<(navigator.connection?.saveData?1:trainingFilter.mode==="adaptive"?3:1)&&token===operation&&library&&!document.hidden){
        const excluded=new Set([...seen,...queue.map(puzzle=>puzzle.id)]);
        const puzzle=await choosePuzzle(excluded);
        if(token!==operation)return;
        queue.push(puzzle);renderQueue();
      }
    }catch(error){
      if(token===operation&&error.name!=="AbortError"){console.warn("Puzzle prefetch:",error.message);if(!queue.length)networkFailure(error);}
    }finally{if(prefetching===token)prefetching=null;}
  }
  async function begin(){
    if(library||loading||mode!=="practice")return;
    conn()?.report("library","connecting");
    loading=true;element("practice-difficulty").disabled=true;const token=++operation;
    if(accountId!==identity()){wins=0;losses=0;streak=0;seen.clear();recentSolved.clear();accountId=identity();practiceRating=Number.isFinite(me?.perfs?.puzzle?.rating)?me.perfs.puzzle.rating:1500;appliedDifficulty=signedIn()?0:-300;element("practice-difficulty").value=String(appliedDifficulty);}
    const saved=active?null:(readLoginHandoff() || readSaved());
    if(saved){trainingFilter=saved.filter||{mode:"adaptive",value:"mix"};appliedDifficulty=Number(saved.difficulty)||0;element("practice-difficulty").value=String(appliedDifficulty);element("ca-theme").value=trainingFilter.value||"mix";element("ca-filter-note").hidden=trainingFilter.mode==="adaptive";wins=Number(saved.wins)||0;losses=Number(saved.losses)||0;streak=Number(saved.streak)||0;seen=new Set(saved.seen||[]);if(Number.isFinite(saved.rating))practiceRating=saved.rating;}
    updateScore();updateLevel();
    element("practice-retry").hidden=true;
    if(!active){placeholder("Loading puzzle…");say("Loading your challenge…","","");}message("");
    const currentLibrary=new PuzzleLibrary();library=currentLibrary;
    try{
      if(saved)activate(saved.puzzle,saved);
      if(navigator.onLine===false)throw new TypeError("Network offline");
      // Library download and authenticated history check are independent: run both at once.
      const [manifest,ready]=await Promise.all([currentLibrary.open(),refreshSelection(token)]);currentLibrary.filter={...trainingFilter};
      if(token!==operation||!ready)return;
      const label=()=>{const node=element("ca-library-label");node.hidden=currentLibrary.base!=="excel/";node.textContent=node.hidden?"":"Backup library active ("+currentLibrary.fallbackReason+")";node.title=node.hidden?"":"Primary Cloudflare library failed. Reload to retry the primary connection.";};label();
      connected();
      if(active){if(!done)void prefetch(token);return;}
      let puzzle;
      try{puzzle=await choosePuzzle(seen);}catch(error){
        if(token!==operation||currentLibrary.controller.signal.aborted)throw error;
        const upstream=/Puzzle batch unavailable|Invalid puzzle batch|Failed to fetch|NetworkError|fetch failed/i.test(error.message)||error.name==="TimeoutError"||error instanceof TypeError;
        if(!upstream||currentLibrary.base==="excel/"||navigator.onLine===false)throw error;
        await currentLibrary.openBackup(error,"batch");label();puzzle=await choosePuzzle(seen);
      }
      if(token!==operation)return;
      activate(puzzle);connected();
      void prefetch(token);
    }catch(error){
      if(token!==operation||error.name==="AbortError")return;
      currentLibrary.close();library=null;
      if(networkFailure(error)){if(!active)placeholder("Waiting for connection…");}else{wantsNext=false;conn()?.report("library","online");message(error.message,true);element("practice-retry").hidden=false;if(!active)placeholder("Puzzle loading stopped. Try again below.");}
    }finally{if(token===operation){loading=false;element("practice-difficulty").disabled=false;}}
  }
  function stop(){
    clearReconnect();wantsNext=false;operation++;prefetching=null;clearTimeout(nextTimer);nextTimer=null;pendingResult=null;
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
    element("practice-difficulty-wrap").hidden=false;
    element("puzzle-intro").textContent=me?"A fresh challenge, adapted to your level.":"Enjoy easy puzzles without an account.";
    const url=new URL(location.href);url.searchParams.set("mode","practice");history.replaceState(null,"",url);updateNavigation();
    void begin();
  }
  async function advance(token){
      if(token!==operation||!library||!pendingResult||document.hidden)return;
      if(loading){message("Connecting to the puzzle library. Please try Next Puzzle again shortly.");return;}
      loading=true;element("practice-next").disabled=true;element("practice-difficulty").disabled=true;
      try{
        if(!await refreshSelection(token))return;
        const [min,max]=selectionRange();
        const eligible=queue.filter(puzzle=>puzzle.rating>=min&&puzzle.rating<=max&&!seen.has(puzzle.id)&&!recentSolved.has(puzzle.id));
        const puzzle=eligible.length?eligible[Math.floor(Math.random()*eligible.length)]:await choosePuzzle(seen);
        if(token!==operation)return;
        queue=eligible.filter(p=>p.id!==puzzle.id);renderQueue();pendingResult=null;wantsNext=false;activate(puzzle);connected();void prefetch(token);
      }catch(error){
        if(token===operation&&error.name!=="AbortError"){if(!networkFailure(error)){wantsNext=false;message(error.message,true);}element("practice-next").disabled=false}
      }finally{if(token===operation){loading=false;element("practice-difficulty").disabled=false;}}
  }
  document.addEventListener("puzzle-result",event=>{
    if(mode!=="practice"||event.detail.puzzle!==active||pendingResult)return;
    const won=event.detail.won;
    pendingResult={won,solved:event.detail.solved};
    if(won){wins++;streak++;rememberCorrect(active.id);}else{losses++;streak=0;}
    if(!active.unranked&&!window.caPuzzleTracking?.ranked())recordRating(won,active.rating);updateLevel();updateScore();
    element("practice-giveup").disabled=true;
    element("practice-next").hidden=false;element("practice-next").disabled=false;saveState();
  });
  element("practice-giveup").addEventListener("click",()=>{if(active&&!done)giveUpPuzzle()});
  async function requestNext(){
    if(!pendingResult)return;
    wantsNext=true;if(loading||nextBusy){scheduleReconnect();return;}const token=operation;
    if(navigator.onLine===false){conn()?.report("library","reconnecting");message("Offline. Next puzzle will load when connected.");return;}
    nextBusy=true;try{
    element("practice-next").disabled=true;
    const synced=await window.caPuzzleTracking?.flush();
    if(token!==operation)return;
    if(synced===false){element("practice-next").disabled=false;message("Waiting to save your progress…");scheduleReconnect();return;}
    if(!library)await begin();
    if(!library){element("practice-next").disabled=false;scheduleReconnect();return;}
    await advance(operation);
    }finally{nextBusy=false;}
  }
  element("practice-next").addEventListener("click",()=>void requestNext());
  document.addEventListener('ca-puzzle-rating',e=>{if(signedIn()&&e.detail.id===identity()&&Number.isFinite(e.detail.rating)){practiceRating=e.detail.rating;updateLevel();saveState()}});
  element("ca-theme").addEventListener("change",()=>{element("ca-filter-note").hidden=element("ca-theme").value==="mix";});
  element("ca-apply-filter").addEventListener("click",async()=>{if(loading)return;if(puzzleRevealing)return;if(active&&!done&&!confirm("Start a new training session? The current puzzle will be abandoned."))return;const value=element("ca-theme").value;trainingFilter={mode:value==="mix"?"adaptive":"theme",value};appliedDifficulty=Number(element("practice-difficulty").value);element("ca-apply-filter").disabled=true;try{if(await window.caPuzzleTracking?.flush()===false){message("Please reconnect before starting a new session.");return;}wins=0;losses=0;streak=0;clearSaved();setMode();}finally{element("ca-apply-filter").disabled=false;}});
  element("practice-retry").addEventListener("click",()=>{saveState();operation++;prefetching=null;library?.close();library=null;loading=false;void begin()});
  document.addEventListener("lichess-session-change",()=>{
    if(!loginReady||mode!=="practice")return;
    if(accountId!==identity())setMode("practice");
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){saveState();return;}
    if(!library||wantsNext||reconnectTimer!==null||document.getElementById("ca-network-status")?.dataset.state==="reconnecting")void reconnect();else if(active&&!done&&library?.manifest)void prefetch(operation);
  });
  addEventListener("pagehide",()=>saveState());
  addEventListener("pageshow",event=>{if(event.persisted&&active&&!done&&library?.manifest)void prefetch(operation);});
  lichessReady.then(()=>{loginReady=true;setMode();});
})();
