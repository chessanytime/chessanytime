class PuzzleLibrary {
  constructor() {
    this.manifest = null;
    this.fallbackReason = "";
    this.base = "excel/";
    this.cache = new Map();
    this.batchPending = new Map();
    this.rangeCache = new Map();
    this.cacheWrites = 0;
    this.metaCache = new Map();
    this.metaPending = new Map();
    this.filter = {mode:"adaptive"};
    this.preference = {}; this.excludedPositions=new Set();
    this.controller = new AbortController();
  }
  close() {
    this.controller.abort();
    this.cache.clear();
    this.batchPending.clear();
    this.rangeCache.clear();
    this.metaCache.clear();
  }
  async open() {
    const primary = "https://pub-84448f2e546a432c823c8c933dd181a1.r2.dev/";
    try {
      this.base = primary;
      return await this.loadManifest();
    } catch (error) {
      if (this.controller.signal.aborted || navigator.onLine===false) throw error;
      console.warn("Cloudflare puzzle library unavailable; using local backup.", error.message);
      return this.openBackup(error, "index");
    }
  }
  async openBackup(error, stage="batch"){
    const message=String(error?.message||"Unknown error");
    const status=message.match(/\((\d{3})\)/)?.[1];
    const reason=status?"HTTP "+status:error?.name==="TimeoutError"?"9-second timeout":/invalid/i.test(message)?"invalid data":error instanceof TypeError||/failed to fetch|networkerror|load failed|fetch failed/i.test(message)?"network or CORS failure":message.slice(0,120);
    this.fallbackReason=stage+" — "+reason;
    console.warn("Primary puzzle library fallback:",this.fallbackReason,error);
    this.base="excel/";this.manifest=null;this.cache.clear();this.batchPending.clear();this.rangeCache.clear();this.metaCache.clear();this.metaPending.clear();return this.loadManifest();
  }
  validManifest(manifest) {
    return !!manifest && !(manifest.version !== 1 || !Number.isInteger(manifest.total) || manifest.total < 1 ||
        !Array.isArray(manifest.sources) || !manifest.sources.length ||
        !manifest.sources.every(source=>typeof source.name==="string") ||
        !Array.isArray(manifest.chunks) || !manifest.chunks.length ||
        !manifest.chunks.every(chunk => /^[a-f0-9]{16}\/\d{4}-\d+\.json$/.test(chunk.file) &&
          Number.isInteger(chunk.count) && chunk.count > 0 && chunk.count <= 128 &&
          Number.isInteger(chunk.min) && Number.isInteger(chunk.max) && chunk.min>=0 && chunk.max<=4000 && chunk.min <= chunk.max) ||
        manifest.chunks.reduce((sum,chunk)=>sum+chunk.count,0)!==manifest.total);
  }
  async loadManifest() {
    const ttl=300000, base=this.base, url=new URL(base+"manifest.json",location.href).href;
    const key="ca-manifest:"+base;
    let manifest, store;
    // Public index only: Cache Storage supports much larger payloads than sessionStorage.
    try {if(typeof caches!=="undefined")store=await caches.open("ca-puzzle-index-v1");}catch{}
    if(store)try{
      const hit=await store.match(url);
      if(hit){
        const age=Date.now()-Number(hit.headers.get("X-CA-Cached-At"));
        if(age>=0&&age<ttl){const data=await hit.json();if(this.validManifest(data))manifest=data;}
        if(!manifest)await store.delete(url);
      }
    }catch{}
    if(!manifest)try{
      const saved=JSON.parse(sessionStorage.getItem(key)||"null"),age=Date.now()-saved?.time;
      if(age>=0&&age<ttl&&this.validManifest(saved.data))manifest=saved.data;
    }catch{}
    if(!manifest){
      const response=await fetch(url,{cache:"no-cache",signal:AbortSignal.any([this.controller.signal,AbortSignal.timeout(9000)])});
      if(!response.ok)throw Error("Puzzle library unavailable ("+response.status+").");
      manifest=await response.json();
      if(!this.validManifest(manifest))throw Error("The puzzle index is invalid. Rebuild the CSV library.");
      const timestamp=Date.now();
      if(store)void (async()=>{try{
        await store.put(url,new Response(JSON.stringify(manifest),{headers:{"Content-Type":"application/json","X-CA-Cached-At":String(timestamp)}}));
      }catch{try{sessionStorage.setItem(key,JSON.stringify({time:timestamp,data:manifest}));}catch{}}})();
      else try{sessionStorage.setItem(key,JSON.stringify({time:timestamp,data:manifest}));}catch{}
    }
    if(this.controller.signal.aborted||base!==this.base)throw new DOMException("Puzzle loading cancelled","AbortError");
    this.manifest=manifest;
    this.themeIndex=Object.create(null);this.rangeCache.clear();
    return manifest;
  }
  async jsonBatch(path, validate){
    const url=new URL(this.base+path,location.href).href;
    let store=null;
    try{if(typeof caches!=="undefined")store=await caches.open("ca-puzzle-batches-v1");}catch{}
    if(store){try{const hit=await store.match(url);if(hit){const data=await hit.json();if(validate(data))return data;await store.delete(url);}}catch{}}
    const response=await fetch(url,{signal:AbortSignal.any([this.controller.signal,AbortSignal.timeout(9000)])});if(!response.ok)throw Error("Puzzle batch unavailable ("+response.status+").");
    const data=await response.json();if(!validate(data))throw Error("Invalid puzzle batch.");
    if(store)void (async()=>{try{await store.put(url,new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json"}}));if(++this.cacheWrites%8===1){const keys=await store.keys();for(const old of keys.slice(0,Math.max(0,keys.length-96)))await store.delete(old);}}catch{}})();
    return data;
  }
  async read(chunk) {
    if (this.cache.has(chunk.file)) return this.cache.get(chunk.file);
    if(this.batchPending.has(chunk.file))return this.batchPending.get(chunk.file);
    const base=this.base;
    const job=(async()=>{const rows=await this.jsonBatch("library/"+chunk.file,rows=>Array.isArray(rows) && rows.length===chunk.count && rows.every(row =>
      Array.isArray(row) && row.length === 6 && /^[A-Za-z0-9]{5,10}$/.test(row[0]) &&
      typeof row[1] === "string" && typeof row[2] === "string" &&
      Number.isInteger(row[3]) && row[3]>=chunk.min && row[3]<=chunk.max &&
      typeof row[4] === "string" && (row[5]===0||row[5]===1)));
    if(base!==this.base||this.controller.signal.aborted)throw new DOMException("Puzzle loading cancelled","AbortError");
    this.cache.set(chunk.file, rows);
    if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value);
    return rows;})();
    this.batchPending.set(chunk.file,job);
    try{return await job;}finally{if(this.batchPending.get(chunk.file)===job)this.batchPending.delete(chunk.file);}
  }
  async metadata(chunk){
    if(!this.manifest.metadataFields)return null;
    if(this.metaCache.has(chunk.file))return this.metaCache.get(chunk.file);
    if(this.metaPending.has(chunk.file))return this.metaPending.get(chunk.file);
    const job=(async()=>{const rows=await this.jsonBatch("metadata/"+chunk.file,rows=>Array.isArray(rows)&&rows.length===chunk.count&&rows.every(r=>Array.isArray(r)&&r.length===6&&typeof r[0]==="string"&&(typeof r[5]==="string"||Array.isArray(r[5])||r[5]==null)));const map=new Map(rows.map(r=>[r[0],r]));this.metaCache.set(chunk.file,map);if(this.metaCache.size>16)this.metaCache.delete(this.metaCache.keys().next().value);return map;})();
    this.metaPending.set(chunk.file,job);try{return await job;}finally{if(this.metaPending.get(chunk.file)===job)this.metaPending.delete(chunk.file);}
  }
  async loadThemeIndex(theme){
    if(this.themeIndex?.[theme]||!this.manifest?.themeIndex?.[theme])return;
    const path=this.manifest.themeIndex[theme];
    if(typeof path!=="string"||!/^library\/[a-f0-9]{16}\/theme-[A-Za-z0-9_-]{1,80}\.json$/.test(path))return;
    try{const data=await this.jsonBatch(path,x=>Array.isArray(x)&&x.every(f=>typeof f==='string'&&/^[a-f0-9]{16}\/\d{4}-\d+\.json$/.test(f)));this.themeIndex??=Object.create(null);this.themeIndex[theme]=data;}catch{}
  }
  async choose(min, max, excluded = new Set()) {
    if(this.filter.mode==="theme")await this.loadThemeIndex(this.filter.value);
    const range=min+":"+max;
    let chunks=this.rangeCache.get(range);
    if(!chunks){chunks=this.manifest.chunks.filter(chunk=>chunk.max>=min&&chunk.min<=max);this.rangeCache.set(range,chunks);if(this.rangeCache.size>12)this.rangeCache.delete(this.rangeCache.keys().next().value);}
    if (!chunks.length) return null;
    const filter=this.filter, focused=filter.mode!=="adaptive";
    // A generated sidecar maps themes to chunk IDs; old manifests continue working.
    const indexed=focused&&this.themeIndex?.[filter.value];
    const indexes=indexed?new Set(indexed):null;
    const remaining = indexes?chunks.filter(chunk=>indexes.has(chunk.file)):[...chunks];
    let attempts=0;
    while (remaining.length && attempts++ < (focused?32:24)) {
      const weight = remaining.reduce((sum, chunk) => sum + chunk.count, 0);
      let pick = Math.random() * weight, index = 0;
      while (index < remaining.length - 1 && (pick -= remaining[index].count) >= 0) index++;
      // Reuse downloaded rating-compatible batches for some choices; keep random exploration.
      if(!focused&&attempts===1&&Math.random()<0.6){const cached=remaining.map((c,i)=>this.cache.has(c.file)?i:-1).filter(i=>i>=0);if(cached.length)index=cached[Math.floor(Math.random()*cached.length)];}
      const [chunk] = remaining.splice(index, 1);
      let rows=(await this.read(chunk)).filter(row=>row[3]>=min&&row[3]<=max&&!excluded.has(row[0])&&!this.excludedPositions.has(caPuzzleSelection.key(row[1]))&&(filter.mode!=="theme"||row[4].split(/\s+/).includes(filter.value)));
      if(!rows.length)continue;
      let meta=null;
      if(this.manifest.metadataFields){
        // Quality weights are optional for ordinary practice, never block the board on a slow metadata request.
        const pending=this.metadata(chunk).catch(()=>null);
        let timer;try{meta=await Promise.race([pending,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),200)})]);}finally{clearTimeout(timer);}
      }
      if(this.controller.signal.aborted)throw new DOMException("Puzzle loading cancelled","AbortError");
      if(rows.length){const weights=rows.map(row=>caPuzzleSelection.weight(row,min,max,meta,focused?{}:this.preference));let pick=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;while(i<rows.length-1&&(pick-=weights[i])>=0)i++;const row=rows[i];return {id:row[0],fen:row[1],moves:row[2].split(" "),rating:row[3],theme:row[4],chunk:chunk.file,setup:!!row[5],practice:true,unranked:focused};}
    }
    return null;
  }
  async guest(min,max,excluded){
    const puzzle=await this.choose(min,max,excluded);
    if(puzzle)return puzzle;
    if(this.filter.mode!=="adaptive")throw Error("No matching puzzle found at this difficulty in the sampled batches. Try again or select another filter.");
    throw new Error("No fresh puzzles found in the sampled batches. Try again or log in for a wider selection.");
  }
  async near(rating,excluded,widthStart=125){
    for(const width of [widthStart,250,450]){const p=await this.choose(Math.max(0,rating-width),Math.min(4000,rating+width),excluded);if(p)return p;}
    if(this.filter.mode!=="adaptive")throw Error("No matching puzzle found in the sampled batches. Try again or choose a broader filter.");
    return this.next(rating,0,excluded);
  }
  async next(rating, direction, excluded) {
    const ranges = direction > 0 ? [[rating+25,rating+150],[rating+1,Math.min(4000,rating+400)]] :
      direction < 0 ? [[rating-150,rating-25],[Math.max(0,rating-400),rating-1]] :
      [[rating-100,rating+100],[rating-300,rating+300]];
    for (const [min,max] of ranges) {
      const puzzle = await this.choose(Math.max(0,min),Math.min(4000,max),excluded);
      if (puzzle) return puzzle;
    }
    // A library boundary must be visible to the player, not silently treated as a difficulty change.
    const distance = chunk => rating < chunk.min ? chunk.min-rating : rating > chunk.max ? rating-chunk.max : 0;
    const closest = [...this.manifest.chunks].sort((a,b) => distance(a)-distance(b));
    for (const chunk of closest.slice(0,32)) {
      const rows = (await this.read(chunk)).filter(row => !excluded.has(row[0])&&!this.excludedPositions.has(caPuzzleSelection.key(row[1])));
      if (!rows.length) continue;
      rows.sort((a,b) => Math.abs(a[3]-rating)-Math.abs(b[3]-rating));
      const row = rows[0];
      return {id:row[0],fen:row[1],moves:row[2].split(" "),rating:row[3],theme:row[4],chunk:chunk.file,setup:!!row[5],practice:true,boundary:true};
    }
    throw new Error("No eligible puzzles found in the nearby batches. Try again or adjust your difficulty.");
  }
}

