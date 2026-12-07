(()=>{"use strict";
 function nextSunday(now=Date.now()){const d=new Date(now);const candidate=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+(7-d.getUTCDay())%7,14,0,0);return candidate>now?candidate:candidate+7*86400000;}
 window.caNextSundaySwiss=nextSunday;
 const target=document.getElementById("home-sunday-date");if(target){const paint=()=>{target.textContent="Next: "+new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(nextSunday())+".";};paint();setInterval(paint,60000);}
})();