const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"..","js","puzzle-tracking.js"),"utf8");

async function setup({signedIn=true,visible=false,fail=false}={}){
  const requests=[],errors=[],status={textContent:""};
  const context={
    me:signedIn?{id:"tester"}:null,lichessToken:signedIn?"test-session":null,
    lichessReady:Promise.resolve(),window:{},AbortSignal,crypto:require("node:crypto").webcrypto,
    document:{
      getElementById:id=>id==="ca-track-status"?status:null,
      querySelectorAll:()=>[],addEventListener:()=>{}
    },
    console:{error:(...args)=>errors.push(args)},
    fetch:async(url,options)=>{
      const body=JSON.parse(options.body);
      requests.push({body,token:options.headers["x-lichess-token"],url,headers:options.headers});
      const failed=fail&&body.action==="visibility";
      return {ok:!failed,json:async()=>failed?{error:"Registration unavailable"}:body.action==="profile"?{leaderboard_opt_in:visible}:{}};
    }
  };
  vm.runInNewContext(source,context);
  await new Promise(resolve=>setImmediate(resolve));
  return {requests,errors,status};
}

test("logged-in puzzle players register their Lichess identity automatically",async()=>{
  const {requests}=await setup();
  assert.deepEqual(requests.map(r=>r.body),[{action:"profile"},{action:"visibility",enabled:true}]);
  assert(requests.every(r=>r.token==="test-session"));
  assert(requests.every(r=>r.url==="https://chessanytime-puzzles.sos-shubham.workers.dev"&&!Object.hasOwn(r.headers,"apikey")));
});
test("already-visible players and guests do not change visibility",async()=>{
  const active=await setup({visible:true});
  assert.deepEqual(active.requests.map(r=>r.body),[{action:"profile"}]);
  const guest=await setup({signedIn:false});
  assert.equal(guest.requests.length,0);
});
test("registration failures are shown rather than reported as success",async()=>{
  const {errors,status}=await setup({fail:true});
  assert.equal(errors.length,1);
  assert.match(status.textContent,/Unable to register/);
});
