// Network-first navigations only. Never cache API requests, callbacks, or training data.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==self.location.origin||
    url.searchParams.has('code')||url.searchParams.has('state')||url.searchParams.has('error'))return;
 event.respondWith(fetch(req).catch(()=>new Response(
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chess AnyTime</title><body style="background:#142238;color:white;font:18px system-ui;text-align:center;padding:15vh 16px"><h1>Chess AnyTime</h1><p>Reconnect to continue training.</p><button style="padding:12px 22px;font:inherit" onclick="location.reload()">Try again</button>',
  {status:503,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));
});
