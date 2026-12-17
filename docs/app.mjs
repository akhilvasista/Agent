import {dateISO, validDate, dayDifference, statusOf, currency, extractLocal, identify, track, followup, resolve, getScenarios, seed, CATEGORIES} from './engine.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>dateISO();
const prettyDate=v=>validDate(v)?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(v)):'Not established';
const icons={Refund:'↩',Replacement:'▣',Delivery:'▣',Service:'⌁',Warranty:'◇',Cancellation:'⊘',Other:'◈'};
const KEY='promisegap.workspace.v1';
let items=[],activity=[],candidates=[],attachment=null,stream=null,running=false,currentView='overview',lastSource='',lastImage=false,toastTimer;
const steps=[
  ['Ingest evidence','Read the selected input and reference date.','▤'],
  ['Extract commitments','Identify supported promises and source excerpts.','◈'],
  ['Evaluate deadlines','Apply calendar-day policy; flag unknown dates.','◷'],
  ['Prepare review','Show evidence and request your confirmation.','✓']
];
function restore(){
  try {const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&Array.isArray(saved.items)&&Array.isArray(saved.activity)){items=saved.items;activity=saved.activity;return;}}catch{}
  items=seed(today()); activity=[{title:'Sample workspace created',detail:'Four fictional commitments are available for the walkthrough.',at:new Date().toISOString()}];
}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({items,activity}));}catch{notify('Browser storage unavailable. Export before closing.');}}
function log(title,detail){activity.unshift({title,detail,at:new Date().toISOString()});activity=activity.slice(0,200);persist();}
function notify(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3600);}
function status(item){let label=statusOf(item,today());return '<span class="status '+label.toLowerCase().replaceAll(' ','-')+'">'+label+'</span>';}
function remaining(item){const n=dayDifference(item.dueDate,today());if(item.resolution)return 'Confirmed '+prettyDate(item.resolution.date);return n===null?'Deadline unknown':n<0?Math.abs(n)+' day'+(n===-1?'':'s')+' overdue':n===0?'Due today':n+' day'+(n===1?'':'s')+' remaining';}
function sortByDeadline(a,b){return (a.dueDate||'9999').localeCompare(b.dueDate||'9999');}
function navigate(view){currentView=view;document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==view);document.querySelectorAll('.nav[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===view);el.setAttribute('aria-current',el.dataset.view===view?'page':'false');});$('breadcrumb').textContent={overview:'Overview',capture:'Capture evidence',commitments:'Commitments',activity:'Agent activity',about:'How it works'}[view];if(view!=='capture')stopCamera();render();window.scrollTo({top:0,behavior:'instant'});}
function render(){
  $('nav-count').textContent=items.filter(x=>!x.resolution).length;
  $('summary-date').textContent='As of '+prettyDate(today())+' · Fictional examples are included';
  const active=items.filter(x=>!x.resolution),overdue=active.filter(x=>statusOf(x,today())==='Overdue'),soon=active.filter(x=>statusOf(x,today())==='Due soon');
  const stats=[['Active commitments',active.length,'Awaiting closure','◈'],['Overdue',overdue.length,'Deadline passed','◷'],['Due soon',soon.length,'Within 3 days','⌁'],['Resolved',items.length-active.length,'User confirmed','✓']];
  $('stats').innerHTML=stats.map(([label,value,sub,icon])=>'<article class="stat"><div class="stat-head">'+esc(label)+'<span class="stat-icon">'+icon+'</span></div><div class="stat-value">'+value+'</div><p class="stat-sub">'+esc(sub)+'</p></article>').join('');
  const attention=active.filter(x=>['Overdue','Due soon','Needs review'].includes(statusOf(x,today()))).sort(sortByDeadline);
  $('attention-tag').textContent=attention.length+' need review';
  $('attention').innerHTML=attention.length?attention.slice(0,5).map(item=>'<button class="attention-row" style="width:100%;border:none;border-top:1px solid #edf0f4;background:transparent;text-align:left" data-open="'+esc(item.id)+'"><span class="category-icon">'+(icons[item.category]||'◈')+'</span><span class="info"><strong>'+esc(item.merchant)+'</strong><small>'+esc(item.category)+' · '+esc(remaining(item))+'</small></span>'+status(item)+'<span class="arrow">›</span></button>').join(''):'<div class="empty"><div>✓</div><h3>All caught up</h3><p>No urgent commitments right now.</p></div>';
  $('loop-preview').innerHTML=steps.map(([title,description,icon])=>'<div class="loop-step"><b>'+icon+'</b><div><strong>'+title+'</strong><small>'+description+'</small></div></div>').join('');
  renderList();renderActivity();
}
function renderList(){
  const query=$('search').value.toLowerCase().trim(),filter=$('filter').value;
  const list=items.filter(i=>(filter==='All statuses'||statusOf(i,today())===filter)&&[i.merchant,i.title,i.category,i.evidence].join(' ').toLowerCase().includes(query)).sort(sortByDeadline);
  $('commitment-list').innerHTML=list.length?list.map(item=>'<article class="commitment-card"><span class="category-icon">'+(icons[item.category]||'◈')+'</span><div><h3>'+esc(item.merchant)+'</h3><span class="meta">'+esc(item.title)+' · '+esc(item.category)+'</span></div><div class="date-cell"><span class="data-label">Deadline</span><span class="data-value">'+esc(prettyDate(item.dueDate))+'</span></div><div class="amount-cell"><span class="data-label">Amount mentioned</span><span class="data-value">'+esc(currency(item.amount,item.currency))+'</span></div><div>'+status(item)+' <button class="btn outline" data-open="'+esc(item.id)+'">Inspect →</button></div></article>').join(''):'<section class="panel empty"><div>◇</div><h3>No commitments match</h3><p>Try another filter or capture evidence.</p></section>';
}
function renderActivity(){
  $('activity-list').innerHTML=activity.length?activity.map(event=>'<div class="activity-item"><span class="category-icon">⌁</span><div><strong>'+esc(event.title)+'</strong><p>'+esc(event.detail)+'</p><time>'+esc(new Date(event.at).toLocaleString())+'</time></div></div>').join(''):'<div class="empty"><h3>No events yet</h3></div>';
}
function loadScenario(key){
  const selected=getScenarios(today()).find(s=>s.key===key);if(!selected)return;
  $('source-date').value=selected.date;$('source-text').value=selected.source;clearImage();$('engine-mode').value='local';updateMode();document.querySelectorAll('.scenario').forEach(s=>s.classList.toggle('selected',s.dataset.scenario===key));
  $('capture-message').textContent='Fictional example loaded. Analyze to investigate.';
}
function drawPipeline(index=-1,done=false){
  $('pipeline').innerHTML=steps.map(([title,description],i)=>'<div class="pipeline-step '+(done||i<index?'complete':i===index?'running':'')+'"><span class="number">'+(done||i<index?'✓':i+1)+'</span><div class="step-copy"><strong>'+title+'</strong><p>'+description+'</p></div></div>').join('');
}
const wait=ms=>new Promise(r=>setTimeout(r,matchMedia('(prefers-reduced-motion: reduce)').matches?0:ms));
function setRunning(value){running=value;$('analyze').disabled=value;$('hero-demo').disabled=value;$('analyze').textContent=value?'Investigating…':'◈ Analyze evidence';$('run-status').textContent=value?'RUNNING':'READY';document.querySelectorAll('.scenario,#file,#camera-button,#source-date,#source-text,#engine-mode,#remove-image,#take-photo,#reset').forEach(el=>el.disabled=value);}
async function run(){
  if(running)return;
  const source=$('source-text').value.trim(),sourceDate=$('source-date').value,mode=$('engine-mode').value;
  if(!validDate(sourceDate)){notify('Choose a valid conversation date.');return;}
  if(!source&&!attachment){notify('Add text or attach an image first.');return;}
  if(attachment&&mode==='local'){notify('Images require live AI. Choose Live AI or paste a transcription.');return;}
  setRunning(true);candidates=[];lastSource=source;lastImage=Boolean(attachment);$('capture-message').textContent='';$('results').innerHTML='<div class="empty"><div>◈</div><h3>Reading evidence…</h3><p>Running '+(mode==='local'?'local parsing':'live AI extraction')+'.</p></div>';
  try{
    drawPipeline(0);await wait(300);
    drawPipeline(1);
    if(mode==='local'){candidates=extractLocal(source,sourceDate);await wait(360);}
    else{
      const res=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source,sourceDate,image:attachment?.data||null}),signal:AbortSignal.timeout(60000)});
      if(!res.ok){const error=await res.json().catch(()=>({error:'Live AI unavailable. Start the included Node server with an API key.'}));throw Error(error.error||'Live AI unavailable.');}
      const payload=await res.json();if(!Array.isArray(payload.candidates))throw Error('Unexpected server response.');candidates=payload.candidates;
    }
    drawPipeline(2);await wait(300);
    candidates=candidates.map(candidate=>({...candidate,status:statusOf(candidate,today())}));
    drawPipeline(3);await wait(250);
    drawPipeline(4,true);
    log('Evidence analyzed',candidates.length+' candidate commitment'+(candidates.length===1?'':'s')+' found using '+(mode==='local'?'local rules.':'live AI.'));
    drawResults();
    if(!candidates.length)$('capture-message').textContent='No supported commitment was found. Try adding the provider, a promised action and an explicit date.';
    else $('capture-message').textContent='Check the extracted fields and evidence before tracking.';
  }catch(error){drawPipeline();$('results').innerHTML='<div class="empty"><div>!</div><h3>Analysis could not complete</h3><p>'+esc(error.message)+'</p></div>';$('capture-message').textContent='Try local text mode or check your server configuration.';log('Analysis failed','No candidate was saved.');}
  finally{setRunning(false);$('run-status').textContent=candidates.length?'REVIEW':'READY';render();}
}
function drawResults(){
  if(!candidates.length){$('results').innerHTML='<div class="empty"><div>◇</div><h3>No clear promises found</h3><p>Try a message containing a concrete commitment, or use live AI for more complex evidence.</p></div>';return;}
  $('results').innerHTML=candidates.map((candidate,i)=>'<article class="result-card"><div>'+status(candidate)+' <span class="tag">'+esc(candidate.category)+'</span></div><h3>'+esc(candidate.title)+'</h3><p class="meta">'+esc(candidate.evidenceType)+'</p><div class="quote">'+esc(candidate.evidence)+'</div><label for="merchant-'+i+'">Provider</label><input id="merchant-'+i+'" maxlength="120" value="'+esc(candidate.merchant)+'"><div class="result-grid"><div><label for="date-'+i+'">Promised deadline</label><input type="date" id="date-'+i+'" value="'+esc(candidate.dueDate||'')+'"></div><div><label>Amount mentioned</label><p class="meta" style="padding:12px 0">'+esc(currency(candidate.amount,candidate.currency))+'</p></div></div><p class="fine">'+(candidate.reviewRequired?'Review required: confirm the evidence and deadline.':'Confirm the fields are correct before tracking.')+'</p><button class="btn primary wide" data-track="'+i+'">✓ Confirm & track</button></article>').join('');
}
function saveCandidate(i){
  const candidate=candidates[i];if(!candidate)return;
  const merchant=$('merchant-'+i).value.trim(),dueDate=$('date-'+i).value;
  if(!merchant){notify('Enter the provider name.');return;}
  if(dueDate&&!validDate(dueDate)){notify('Enter a valid deadline.');return;}
  const item={...candidate,merchant,dueDate:dueDate||null,reviewRequired:false,sourceType:lastImage?'image':'text',userReviewed:true};
  delete item.status;
  const before=items;items=track(items,item);
  if(items===before){notify('This commitment is already tracked.');}
  else{log('Commitment tracked',item.merchant+' · '+item.category);notify('Commitment saved.');}
  render();openDetail(identify(item));
}
function openDetail(id){
  const item=items.find(x=>x.id===id);if(!item)return;
  $('detail-content').innerHTML='<div class="dialog-top"><div>'+status(item)+'<h2>'+esc(item.merchant)+'</h2><p class="meta">'+esc(item.title)+'</p></div><button class="close" id="detail-close" aria-label="Close">×</button></div><div class="detail-data"><div><small>Promise date</small><strong>'+esc(prettyDate(item.promisedDate))+'</strong></div><div><small>Deadline</small><strong>'+esc(prettyDate(item.dueDate))+'</strong></div><div><small>Amount mentioned</small><strong>'+esc(currency(item.amount,item.currency))+'</strong></div><div><small>Time status</small><strong>'+esc(remaining(item))+'</strong></div></div><div class="dialog-label">Source evidence · '+esc(item.evidenceType)+'</div><div class="quote">'+esc(item.evidence)+'</div>'+(item.resolution?'<div class="dialog-label">Resolution (user confirmed)</div><div class="quote">'+esc(item.resolution.evidence)+'</div><p class="fine">Recorded '+esc(prettyDate(item.resolution.date))+'. Not independently verified.</p>':'<button class="btn primary wide" id="draft">Prepare follow-up</button><div id="draft-area" hidden><label for="draft-text">Review or edit the draft</label><textarea id="draft-text" rows="8"></textarea><button class="btn outline wide" id="copy-draft">Copy reviewed draft</button><p class="fine">Nothing is sent automatically.</p></div><label for="resolve-text">Resolution confirmation</label><textarea id="resolve-text" rows="3" maxlength="1000" placeholder="Example: received replacement, tracking reference…"></textarea><button class="btn outline wide" id="resolve-button" style="margin-top:9px">✓ Mark resolved</button>')+'<div class="detail-actions"><button class="text-btn" id="delete-item">Remove commitment</button></div>';
  if(!$('detail').open)$('detail').showModal();
  $('detail-close').onclick=()=>$('detail').close();
  if(!item.resolution){
    $('draft').onclick=()=>{$('draft-text').value=followup(item,today());$('draft-area').hidden=false;log('Follow-up drafted',item.merchant+' · Awaiting manual review.');$('draft-text').focus();};
    $('copy-draft').onclick=async()=>{try{await navigator.clipboard.writeText($('draft-text').value);notify('Draft copied — no message sent.');log('Reviewed draft copied',item.merchant+' · No external message sent.');}catch{$('draft-text').select();notify('Select and copy the draft manually.');}};
    $('resolve-button').onclick=()=>{try{items=items.map(x=>x.id===id?resolve(x,$('resolve-text').value,today()):x);log('Resolution recorded',item.merchant+' · User confirmation.');render();openDetail(id);notify('Resolution recorded.');}catch(error){notify(error.message);}};
  }
  $('delete-item').onclick=()=>{if(confirm('Remove this commitment from this browser?')){items=items.filter(x=>x.id!==id);log('Commitment removed','A tracked commitment was removed.');$('detail').close();render();}};
}
function updateMode(){const live=$('engine-mode').value==='live';$('mode-label').textContent=live?'Live AI selected':'Local demo';$('mode-detail').textContent=live?'Server AI':'Offline rules';}
function clearImage(){attachment=null;$('attachment').hidden=true;$('image-preview').removeAttribute('src');$('file').value='';}
function setImage(data,name){attachment={data,name};$('image-preview').src=data;$('attachment-name').textContent=name;$('attachment').hidden=false;$('engine-mode').value='live';updateMode();}
function stopCamera(){if(stream){stream.getTracks().forEach(track=>track.stop());stream=null;}$('video').srcObject=null;$('camera-box').hidden=true;}
$('file').addEventListener('change',async()=>{
  const file=$('file').files[0];if(!file)return;
  if(file.size>4_000_000){notify('Choose a file under 4 MB.');$('file').value='';return;}
  if(['image/png','image/jpeg','image/webp'].includes(file.type)){const reader=new FileReader();reader.onload=()=>setImage(reader.result,file.name);reader.onerror=()=>notify('Could not read the image.');reader.readAsDataURL(file);}
  else if(file.type.startsWith('text/')||/\.(txt|md|csv)$/i.test(file.name)){clearImage();$('source-text').value=(await file.text()).slice(0,16000);$('capture-message').textContent='Text loaded from '+file.name+'.';}
  else notify('Use a text file or PNG, JPEG or WebP image.');
});
$('camera-button').onclick=async()=>{try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access requires HTTPS or localhost.');stopCamera();stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});if(currentView!=='capture'){stopCamera();return;}$('video').srcObject=stream;$('camera-box').hidden=false;}catch(error){notify('Camera unavailable. '+error.message);}};
$('take-photo').onclick=()=>{const video=$('video');if(!video.videoWidth){notify('Wait for the camera to start.');return;}const canvas=document.createElement('canvas'),scale=Math.min(1,1280/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);setImage(canvas.toDataURL('image/jpeg',.8),'Webcam capture');stopCamera();};
$('close-camera').onclick=stopCamera;
$('remove-image').onclick=clearImage;
$('engine-mode').onchange=updateMode;
$('analyze').onclick=run;
$('header-add').onclick=()=>navigate('capture');
$('hero-demo').onclick=()=>{navigate('capture');loadScenario('refund');$('source-text').value=$('source-text').value.replace('Northstar Electronics','Meridian Audio').replace('₹2,499','₹3,199');run();};
$('search').oninput=renderList;$('filter').onchange=renderList;
$('reset').onclick=()=>{if(confirm('Replace local tracked commitments and activity with four fictional samples?')){items=seed(today());activity=[];log('Workspace reset','Fictional sample commitments restored.');candidates=[];drawResults();drawPipeline();$('detail').close();render();notify('Sample workspace restored.');}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),items,activity},null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='promisegap-export.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);notify('Export generated.');};
document.addEventListener('click',event=>{const target=event.target.closest('[data-view],[data-jump],[data-scenario],[data-open],[data-track]');if(!target)return;if(target.dataset.view)navigate(target.dataset.view);else if(target.dataset.jump)navigate(target.dataset.jump);else if(target.dataset.scenario&&!running)loadScenario(target.dataset.scenario);else if(target.dataset.open)openDetail(target.dataset.open);else if(target.dataset.track!==undefined)saveCandidate(Number(target.dataset.track));});
window.addEventListener('pagehide',stopCamera);
$('detail').addEventListener('click',event=>{if(event.target===$('detail'))$('detail').close();});
restore();persist();$('source-date').value=today();
$('scenarios').innerHTML=getScenarios(today()).map(s=>'<button class="scenario" data-scenario="'+s.key+'"><span>'+s.icon+'</span>'+s.label+'</button>').join('');
drawPipeline();render();setInterval(render,60000);
// Same-origin server capability. Never send personal evidence until Analyze is clicked.
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))fetch('/api/health',{signal:AbortSignal.timeout(2000)}).then(r=>r.ok?r.json():null).then(data=>{if(data?.liveAI){$('mode-detail').textContent='Live AI available';}}).catch(()=>{});
