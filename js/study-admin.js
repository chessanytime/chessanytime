(()=>{'use strict';
const $=id=>document.getElementById(id), base='https://chessanytime-study.sos-shubham.workers.dev/study-api/';
let books=[],assignedUsers=[],rows=[],selected=new Set(),owner=null,session=null,features={},busy=false,packed=null,parser=null,confirmJob=null,progressLoaded=false,uploadParts=null,editParts=null;
const msg=(text,error=false)=>{
 if(!$('uploadForm').closest('[data-manager-view]').hidden){
  $('uploadStatus').textContent=text;$('uploadStatus').dataset.error=String(error);
 }
 $('message').textContent=text;$('message').dataset.error=String(error);};
const names=t=>[...new Set(t.split(/[\s,;]+/).filter(Boolean).map(x=>x.toLowerCase()))];
const validNames=t=>{const a=names(t);if(a.length>500||a.some(x=>!/^[a-z0-9_-]{1,40}$/.test(x)))throw Error('Enter valid Lichess usernames (up to 500).');return a;};
const slug=t=>t.replace(/_/g,'-').normalize('NFKD').toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
function current(){if(!owner||owner!==lichessToken)throw Error('Login changed. Reload the manager.');}
async function api(path,data){current();for(let attempt=0;attempt<2;attempt++){
 if(!session){const r=await fetch(base+'session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:owner}),redirect:'error'});const v=await r.json();if(!r.ok||!v.session)throw Error(v.error||'Login verification failed');current();session=v.session;}
 const multipart=data instanceof FormData,r=await fetch(base+'admin'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+session,...(data&&!multipart?{'Content-Type':'application/json'}:{})},body:data?(multipart?data:JSON.stringify(data)):undefined,redirect:'error',cache:'no-store'});
 if(r.status===401&&attempt===0){session=null;continue;}const v=await r.json();if(!r.ok)throw Error(v.error||'Request failed');current();return v;
 }throw Error('Login expired. Please log in again.');
}
const opt=(v,t)=>new Option(t,v), active=()=>books.filter(b=>!b.archived), visible=()=>books.filter(b=>($('filter').value==='archived'?b.archived:!b.archived&&(!$('filter').value||b.visibility===$('filter').value))&&[b.title,b.id,...(b.assigned||[])].join(' ').toLowerCase().includes($('search').value.trim().toLowerCase()));
const element=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
function oneStudent(value){
 const a=validNames(value);if(a.length>1)throw Error('Enter one username at a time.');return a;
}
function chips(){
 $('chips').replaceChildren(...assignedUsers.map(name=>{
  const button=element('button','secondary',name+' ×');button.type='button';
  button.setAttribute('aria-label','Remove '+name);
  button.onclick=()=>{assignedUsers=assignedUsers.filter(n=>n!==name);chips();};
  return button;
 }));
}
function highlight(){
 for(const row of $('list').querySelectorAll('.study-row'))row.classList.toggle('current',row.dataset.id===$('edit').value);
}
function updateSelection(){$('quick').hidden=!selected.size;$('selectionCount').textContent=selected.size+' selected';for(const id of ['assign','publish','draft','none'])$(id).disabled=busy||!selected.size;$('all').disabled=busy||!visible().some(b=>!b.archived);}
function setButtons(){updateSelection();$('saveGrouping').disabled=busy||!features.partGrouping||!$('edit').value||$('editGrouping').value==='keep'||editParts===null;$('save').disabled=busy||!$('edit').value;$('archive').disabled=busy||!features.archive||!$('edit').value;uploadState();for(const id of ['refresh','progress','newStudy'])$(id).disabled=busy;for(const el of $('list').querySelectorAll('button,input'))el.disabled=busy||(el.dataset.restore==='true'&&!features.archive);}
function render(){const l=$('list'),list=visible();l.replaceChildren();$('count').textContent=list.length+' of '+($('filter').value==='archived'?books.filter(b=>b.archived).length:active().length)+' studies';
 if(!list.length)l.append(element('p','sub','No matching studies.'));
 for(const b of list){const row=element('div','study-row'),c=document.createElement('input');row.dataset.id=b.id;c.type='checkbox';c.checked=selected.has(b.id);c.setAttribute('aria-label','Select '+b.title);c.onchange=()=>{c.checked?selected.add(b.id):selected.delete(b.id);updateSelection();};
  const detail=element('div','study-details');detail.append(element('div','study-name',b.title),element('div','study-info',b.id+' · '+b.total+' puzzles'+(b.parts?.length?' · '+b.parts.length+' parts':'')+(b.ratingLevel?' · '+b.ratingLevel:'')+' · '+(b.assigned||[]).length+' assigned'));
  const badge=element('span','study-status',b.archived?'Deleted':b.visibility);badge.dataset.status=b.archived?'archived':b.visibility;
  const btn=element('button','secondary',b.archived?'Restore':'Edit');btn.type='button';
  if(b.archived){btn.dataset.restore='true';btn.onclick=()=>confirmStudy(b,'restore');}else{btn.onclick=()=>{$('edit').value=b.id;edit();$('title').focus();};row.append(c);}
  row.append(detail,badge,btn);l.append(row);
 }highlight();setButtons();
}
function groupingOptions(prefix,total,source,current){
 const mode=$(prefix+'Grouping').value,size=Number($(prefix+'PartSize').value);
 $(prefix+'PartSizeField').hidden=mode!=='count';
 const preview=$(prefix+'PartsPreview');preview.replaceChildren();preview.dataset.error='false';
 if(!total){preview.append(element('p','sub','Select a study or PGN to preview part sizes.'));return null;}
 try{
  const parts=mode==='keep'?(current||[]):CAStudyPartition.chooseParts(mode,total,source,size);
  preview.append(element('strong','',parts.length?parts.length+' parts · '+total+' puzzles':'One collection · '+total+' puzzles'));
  if(parts.length){
   const list=element('div','part-ranges');const shown=parts.length>10?[...parts.slice(0,9),null,parts.at(-1)]:parts;
   for(const part of shown)list.append(element('span','',part?part.title+' · '+part.start+'–'+part.end+' ('+(part.end-part.start+1)+')':'… '+(parts.length-10)+' more parts'));
   preview.append(list);
  }return parts;
 }catch(e){preview.dataset.error='true';preview.append(element('p','',e.message));return null;}
}
function refreshEditGrouping(){const b=active().find(b=>b.id===$('edit').value);editParts=groupingOptions('edit',b?.total,b?.originalParts??b?.parts,b?.parts);setButtons();}
function refreshUploadGrouping(){uploadParts=groupingOptions('new',packed?.total,packed?.parts);if(packed&&$('newGrouping').value!=='original'&&packed.parts.length&&!features.partGrouping)$('newPartsPreview').append(element('p','sub','The current API can save these ranges, but restoring detected topics later requires the updated API.'));setButtons();}
$('editGrouping').onchange=$('editPartSize').oninput=refreshEditGrouping;
$('newGrouping').onchange=$('newPartSize').oninput=refreshUploadGrouping;
function edit(){highlight();const b=active().find(b=>b.id===$('edit').value);$('editFields').hidden=!b;if(b){$('title').value=b.title;$('description').value=b.description||'';$('description').disabled=!features.description;$('rating').value=b.ratingLevel||'';$('visibility').value=b.visibility;$('users').value='';assignedUsers=[...(b.assigned||[])];chips();$('currentGrouping').textContent=b.parts?.length?b.parts.length+' current parts · '+b.total+' puzzles':'One collection · '+b.total+' puzzles';$('editGrouping').value='keep';$('editPartSize').value=b.partGrouping?.size||100;$('groupingUnavailable').hidden=!!features.partGrouping;$('editGrouping').disabled=!features.partGrouping;$('editPartSize').disabled=!features.partGrouping;}refreshEditGrouping();}
$('saveGrouping').onclick=runGrouping;
function runGrouping(){
 const b=active().find(b=>b.id===$('edit').value),mode=$('editGrouping').value;
 if(!b||!features.partGrouping||mode==='keep'||editParts===null||busy)return;
 const partGrouping=mode==='count'?{mode,size:Number($('editPartSize').value)}:{mode};
 if(!confirm('Apply '+(editParts.length?editParts.length+' parts':'one collection')+' to “'+b.title+'”? All puzzle numbers and saved student progress stay unchanged.'))return;
 return run(()=>change([{id:b.id,partGrouping}]),'Study grouping updated. Existing progress retained.')();
}
function renderStats(){const a=active();$('stats').replaceChildren(...[['Active studies',a.length],['Total puzzles',a.reduce((s,b)=>s+b.total,0)],['Restricted',a.filter(b=>b.visibility==='restricted').length],['Drafts',a.filter(b=>b.visibility==='draft').length]].map(([n,v])=>{const box=element('div','stat');box.append(element('strong','',v.toLocaleString()),element('span','',n));return box;}));}
async function load(){const d=await api('');books=d.studies;features=d.features||{};const old=$('edit').value;selected=new Set([...selected].filter(id=>active().some(b=>b.id===id)));$('edit').replaceChildren(opt('','Select a study'),...active().map(b=>opt(b.id,b.title)));if(active().some(b=>b.id===old))$('edit').value=old;else if(active().length)$('edit').value=active()[0].id;
 $('students').replaceChildren(...[...new Set([...books.flatMap(b=>b.assigned||[]),...rows.map(r=>r.username)])].sort().map(n=>opt(n,n)));
 $('uploadUnavailable').hidden=!!features.upload;renderStats();render();edit();
}
const clock=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
function ist(value){
 if(!value)return '—';
 const d=new Date(value.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/i.test(value)?'':'Z'));
 return isNaN(d)?'—':clock.format(d);
}
function progress(){const q=$('student').value.trim().toLowerCase();$('rows').replaceChildren();let count=0;for(const r of rows){const title=books.find(b=>b.id===r.study_id)?.title||r.study_id;if(!(r.username+' '+title).toLowerCase().includes(q))continue;const tr=document.createElement('tr'),graded=r.attempted-(r.unavailable||0);for(const v of [r.username,r.last_result_at?ist(r.last_result_at):graded?'Not recorded':'—',title,r.number,r.attempted+'/'+r.total,graded?Math.round(100*r.correct/graded)+'%':'—',Math.floor((r.seconds||0)/60)+'m '+((r.seconds||0)%60)+'s',r.completed_at?ist(r.completed_at):'In progress'])tr.append(element('td','',v));$('rows').append(tr);count++;}$('progressEmpty').textContent=count?'':progressLoaded?'No matching training cycles.':'Refresh progress to view training activity.';}
const run=(fn,success='Ready.')=>async()=>{if(busy)return;busy=true;setButtons();try{msg('Working…');await fn();msg(success);}catch(e){msg(e.message,true);}finally{busy=false;setButtons();}};
async function change(changes){await api('/studies',{changes});await load();}
function bulk(fields){if(!selected.size)throw Error('Select studies first.');if(selected.size>100)throw Error('Select at most 100 studies per update.');return change([...selected].map(id=>({id,...fields})));}
function switchTab(name){for(const el of document.querySelectorAll('[data-manager-tab]'))el.setAttribute('aria-pressed',String(el.dataset.managerTab===name));for(const el of document.querySelectorAll('[data-manager-view]'))el.hidden=el.dataset.managerView!==name;if(name==='progress'&&!busy)$('progress').click();}
for(const el of document.querySelectorAll('[data-manager-tab]'))el.onclick=()=>switchTab(el.dataset.managerTab);
$('newStudy').onclick=()=>switchTab('upload');$('cancelUpload').onclick=()=>switchTab('library');$('refresh').onclick=run(load,'Study library refreshed.');
$('search').oninput=$('filter').onchange=()=>{selected.clear();render();};$('edit').onchange=edit;$('student').oninput=progress;$('all').onclick=()=>{visible().filter(b=>!b.archived).forEach(b=>selected.add(b.id));render();};$('none').onclick=()=>{selected.clear();render();};
$('assign').onclick=run(async()=>{
 const [user]=oneStudent($('bulk').value);
 if(!user)throw Error('Enter a Lichess username.');
 if(confirm('Restrict '+selected.size+' studies and add '+user+'? Existing students keep access.')){
  await bulk({visibility:'restricted',addAssigned:[user]});$('bulk').value='';selected.clear();render();
 }
});
$('publish').onclick=run(()=>bulk({visibility:'public'}),'Selected studies published.');$('draft').onclick=run(()=>bulk({visibility:'draft'}),'Selected studies unpublished.');
$('save').onclick=run(()=>{const assigned=[...new Set([...assignedUsers,...oneStudent($('users').value)])];if($('visibility').value==='restricted'&&!assigned.length)throw Error('Assign at least one username to a restricted study.');return change([{id:$('edit').value,title:$('title').value,...(features.description?{description:$('description').value}:{}),ratingLevel:$('rating').value,visibility:$('visibility').value,assigned}]);},'Study saved.');
function confirmStudy(book,action){if(!features.archive||busy)return;confirmJob={book,action};$('confirmTitle').textContent=action==='archive'?'Delete study?':'Restore study?';$('confirmText').textContent=action==='archive'?'“'+book.title+'” will disappear from every player’s bookshelf immediately. Its files and student progress are retained; you can restore it to draft later.':'“'+book.title+'” will return as a draft, with its recorded progress and assignments preserved.';$('confirmId').textContent=book.id;$('confirmInput').value='';$('confirmAction').disabled=true;$('confirmAction').textContent=action==='archive'?'Delete study':'Restore to draft';$('confirmDialog').showModal();}
$('archive').onclick=()=>{const b=active().find(b=>b.id===$('edit').value);if(b)confirmStudy(b,'archive');};
$('confirmInput').oninput=()=>{$('confirmAction').disabled=$('confirmInput').value!==confirmJob?.book.id;};$('confirmCancel').onclick=()=>$('confirmDialog').close();
$('confirmForm').onsubmit=e=>{e.preventDefault();const job=confirmJob;if(!job||$('confirmInput').value!==job.book.id)return;$('confirmDialog').close();run(async()=>{await api('/'+job.action,{id:job.book.id,confirm:job.book.id});await load();},job.action==='archive'?'Study deleted from bookshelf. You can restore it from the Deleted filter.':'Study restored as draft.')();};
$('progress').onclick=run(async()=>{rows=(await api('/progress')).rows;progressLoaded=true;progress();},'Progress refreshed.');
function uploadIssue(){
 const cover=$('cover').files[0],id=$('newId').value;
 if(!features.upload)return 'The Study API needs updating before uploads are available.';
 if(!$('pgn').files.length)return 'Choose a PGN file.';
 if(!packed)return $('uploadPreview').textContent||'Reading PGN…';
 if(uploadParts===null)return $('newPartsPreview').textContent||'Check study parts.';
 if(!cover)return 'Choose a cover image.';
 if(!cover.size||cover.size>2097152||!['image/png','image/jpeg','image/webp'].includes(cover.type))return 'Choose a PNG, JPEG or WebP cover up to 2 MiB.';
 if(!$('newTitle').value.trim())return 'Enter a study title.';
 if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id))return 'Start the ID with a lowercase letter or digit. Use only lowercase letters, numbers, - or _.';
 if(books.some(b=>b.id===id))return 'That ID is in use. Choose another ID.';
 try{if(!oneStudent($('newUsers').value).length&&$('newVisibility').value==='restricted')return 'Enter a Lichess username for restricted access.';}
 catch(e){return e.message;}
 return $('rights').checked?'':'Confirm you have permission to share the study and cover.';
}
function uploadState(){
 const issue=uploadIssue();
 $('ready').textContent=busy?'':issue||'Ready to upload · '+packed.total+(packed.total===1?' puzzle':' puzzles');
 $('upload').disabled=busy||!!issue;
 $('upload').textContent=busy&&$('uploadStatus').textContent.startsWith('Uploading')?'Uploading…':'Upload study';
 $('newPartSize').disabled=$('newGrouping').value!=='count';
}
function setPreview(text){$('uploadPreview').textContent=text;uploadState();}
function updateForm(){if(!busy)$('uploadStatus').textContent='';uploadState();}
$('uploadForm').oninput=$('uploadForm').onchange=updateForm;
$('pgn').onchange=()=>{packed=null;refreshUploadGrouping();parser?.terminate();parser=null;setButtons();const file=$('pgn').files[0];if(!file){setPreview('Select a PGN to preview its puzzles and topics.');return;}if(!/\.pgn$/i.test(file.name)||file.size>5*1024*1024||file.size===0){setPreview('Select a non-empty PGN file under 5 MiB.');return;}
 if(!$('newTitle').value.trim())$('newTitle').value=file.name.replace(/\.pgn$/i,'').replace(/[_-]/g,' ');
 if(!$('newId').value.trim())$('newId').value=slug($('newTitle').value);
 if(!features.upload){setPreview('The updated Study API is required for upload.');return;}
 setPreview('Reading positions and legal solution variations…');
 const job={terminate:()=>worker?.terminate()};
 let worker;parser=job;
 function finish(data){
  if(parser!==job)return;
  job.terminate();parser=null;
  if(data.error){setPreview(data.error);return;}
  const p=data.packed;
  if(new Blob([p.ndjson]).size>12*1024*1024){setPreview('Packed puzzles exceed 12 MiB. Split the PGN into smaller books.');return;}
  packed=p;
  setPreview(p.total+' puzzles · '+p.ungraded+' ungraded diagrams · '+(p.parts.length?p.parts.length+' named topics detected':'no named topics detected'));
  refreshUploadGrouping();
 }
 async function fallback(){
  if(parser!==job)return;
  job.terminate();
  try{finish({packed:CAStudyPack.prepare(await file.text())});}
  catch(e){finish({error:'PGN reader: '+e.message});}
 }
 try{
  worker=new Worker(new URL('js/study-pack-worker.js?v=2',document.baseURI));
  worker.onmessage=e=>finish(e.data);
  worker.onerror=e=>{e.preventDefault();fallback();};
  worker.onmessageerror=fallback;
  worker.postMessage({file});
 }catch{fallback();}
};
$('newTitle').oninput=()=>{if(!$('newId').dataset.manual)$('newId').value=slug($('newTitle').value);};$('newId').oninput=()=>{$('newId').dataset.manual='true';};$('cover').onchange=setButtons;
$('uploadForm').onsubmit=e=>{e.preventDefault();run(async()=>{const issue=uploadIssue();if(issue)throw Error(issue);const cover=$('cover').files[0],pgn=$('pgn').files[0];if(!cover||cover.size<1||cover.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(cover.type))throw Error('Choose a PNG, JPEG or WebP cover under 2 MiB.');
 if(!features.partGrouping&&$('newGrouping').value!=='original'&&packed.parts.length&&!confirm('The current API can save these parts, but cannot separately retain the detected named ranges for later restoration. Continue?'))throw Error('Upload cancelled.');
 const id=$('newId').value.trim(),assigned=oneStudent($('newUsers').value);if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id)||books.some(b=>b.id===id))throw Error('Choose a new, unused study ID.');if($('newVisibility').value==='restricted'&&!assigned.length)throw Error('Add at least one assigned username.');
 const form=new FormData();for(const [key,value] of Object.entries({id,title:$('newTitle').value,description:$('newDescription').value,ratingLevel:$('newRating').value,visibility:$('newVisibility').value,assigned:JSON.stringify(assigned),parts:JSON.stringify(uploadParts)}))form.append(key,value);
 if(features.partGrouping){const mode=$('newGrouping').value;form.append('originalParts',JSON.stringify(packed.parts));form.append('partGrouping',JSON.stringify(mode==='count'?{mode,size:Number($('newPartSize').value)}:{mode}));}
 form.append('pgn',pgn);form.append('cover',cover);form.append('packed',new Blob([packed.ndjson],{type:'application/x-ndjson'}),'puzzles.ndjson');form.append('index',new Blob([JSON.stringify(packed.index)],{type:'application/json'}),'index.json');
 msg('Uploading '+packed.total+' puzzles and cover to private storage…');uploadState();await api('/upload',form);$('uploadStatus').textContent='';packed=null;$('uploadForm').reset();delete $('newId').dataset.manual;setPreview('Select a PGN to preview its puzzles and topics.');refreshUploadGrouping();await load();$('filter').value='';$('search').value='';render();$('edit').value=id;edit();switchTab('library');
 },'Study uploaded successfully.')();};
async function init(){await lichessReady;if(!me||!lichessToken){$('login').hidden=false;msg('Please log in as administrator.');return;}owner=lichessToken;await load();$('panel').hidden=false;$('refresh').hidden=false;msg('');}
document.addEventListener('ca-shared-session-change',()=>{$('panel').hidden=true;location.reload();});init().catch(e=>msg(e.message,true));
})();
