export default String.raw`
let workbookId=null, cloudBusy=false, cloudDirty=false;
const pendingReviews=new Map();
const rememberWorkbook=id=>{try{if(id)localStorage.setItem('chutney-workbook',id);else localStorage.removeItem('chutney-workbook');}catch{}};
const cloudBox=document.createElement('div');
cloudBox.className='card upload';
cloudBox.innerHTML='<label for="cloudSheets">Saved workbooks</label><select id="cloudSheets"><option value="">Choose a saved workbook</option></select><button class="btn" id="cloudRefresh">Refresh list</button><button class="btn" id="cloudRetry">Save workbook to cloud</button><span id="cloudMessage" class="small" role="status"></span>';
el('drop').after(cloudBox);
const cloudMessage=(text,error=false)=>{el('cloudMessage').textContent=text;el('cloudMessage').className=error?'small error':'small success';};
function cloudLock(value){cloudBusy=value;for(const id of ['file','clear','cloudSheets','cloudRefresh','cloudRetry','save'])el(id).disabled=value;}
async function cloudRequest(path='',options={}){
  const response=await fetch('/api/workbooks'+path,{...options,headers:{'content-type':'application/json'},cache:'no-store'});
  let result;try{result=await response.json();}catch{throw Error('Sign-in expired or server unavailable. Reload and try again.');}
  if(!response.ok)throw Error(result.error||'Cloud request failed.');
  return result;
}
async function listWorkbooks(){
  const sheets=await cloudRequest();
  el('cloudSheets').innerHTML='<option value="">Choose a saved workbook (latest 100)</option>'+sheets.map(s=>'<option value="'+h(s.id)+'">'+h(s.name)+' — '+h(new Date(s.updated_at).toLocaleString())+'</option>').join('');
  el('cloudSheets').value=workbookId||'';
  return sheets;
}
async function openWorkbook(id){
  if(!id)return;
  if(cloudDirty&&!confirm('There are unsaved changes. Open another workbook anyway?')){el('cloudSheets').value=workbookId||'';return;}
  const saved=await cloudRequest('?id='+encodeURIComponent(id));
  session++;rev++;data=saved.records;headers=saved.headers;current=null;page=0;workbookId=saved.id;cloudDirty=false;pendingReviews.clear();
  el('filename').textContent=saved.name;el('fileinfo').textContent=data.length.toLocaleString()+' records restored from Supabase';
  el('clear').classList.remove('hide');el('export').disabled=false;el('search').value='';el('filter').value='all';el('fileerror').classList.add('hide');
  el('cloudSheets').value=workbookId;render();renderPanel();cloudMessage('Saved workbook restored.');
  rememberWorkbook(workbookId);
}
async function saveWorkbook(){
  if(!data.length)throw Error('Upload a workbook first.');
  const result=await cloudRequest('',{method:'POST',body:JSON.stringify({name:el('filename').textContent,headers,records:data})});
  workbookId=result.id;cloudDirty=false;pendingReviews.clear();rememberWorkbook(workbookId);
  cloudMessage('Workbook saved to Supabase.');
  try{await listWorkbooks();}catch{cloudMessage('Workbook saved. Could not refresh the list.',true);}
}
const originalLoadFile=loadFile;
loadFile=async file=>{
  if(cloudBusy)return;
  if(cloudDirty&&!confirm('There are unsaved changes. Upload another workbook anyway?'))return;
  cloudLock(true);
  const previous=data;
  try{
    await originalLoadFile(file);
    if(data!==previous&&data.length){workbookId=null;cloudDirty=true;pendingReviews.clear();await saveWorkbook();}
  }catch(e){cloudMessage(e.message+' Your loaded records remain available; retry saving.',true);}
  finally{cloudLock(false);}
};
el('save').onclick=async()=>{
  if(!current||cloudBusy)return;
  const row=current, selectedSession=session;
  row.status=el('status').value;row.notes=el('notes').value;cloudDirty=true;pendingReviews.set(row.id,{row:row.id,status:row.status,notes:row.notes});render();cloudLock(true);
  el('saved').textContent='Saving…';
  try{
    if(!workbookId)await saveWorkbook();
    else for(const [id,review] of pendingReviews){await cloudRequest('?id='+encodeURIComponent(workbookId),{method:'PATCH',body:JSON.stringify(review)});pendingReviews.delete(id);}
    cloudDirty=false;cloudMessage('Review saved to Supabase.');
    if(session===selectedSession&&current===row)el('saved').textContent='Review saved to Supabase.';
  }catch(e){cloudMessage(e.message,true);if(current===row)el('saved').textContent='Not saved to cloud. Retry Save review.';}
  finally{cloudLock(false);}
};
const originalClear=clearAll;
el('clear').textContent='Close workbook';
el('clear').onclick=()=>{if(cloudBusy)return;if(cloudDirty&&!confirm('Close without saving changes?'))return;originalClear();workbookId=null;cloudDirty=false;pendingReviews.clear();rememberWorkbook(null);el('cloudSheets').value='';cloudMessage('Workbook closed. Saved workbooks remain in Supabase.');};
el('cloudSheets').onchange=async()=>{if(cloudBusy)return;cloudLock(true);try{await openWorkbook(el('cloudSheets').value);}catch(e){cloudMessage(e.message,true);}finally{cloudLock(false);}};
el('cloudRefresh').onclick=async()=>{cloudLock(true);try{await listWorkbooks();cloudMessage('Workbook list refreshed.');}catch(e){cloudMessage(e.message,true);}finally{cloudLock(false);}};
el('cloudRetry').onclick=async()=>{if(cloudBusy)return;cloudLock(true);try{if(workbookId)throw Error('Use Save review for changes to the selected record.');await saveWorkbook();}catch(e){cloudMessage(e.message,true);}finally{cloudLock(false);}};
window.addEventListener('beforeunload',event=>{if(cloudDirty||cloudBusy){event.preventDefault();event.returnValue='';}});
cloudLock(true);
(async()=>{try{const sheets=await listWorkbooks();let last;try{last=localStorage.getItem('chutney-workbook');}catch{}const id=sheets.find(s=>s.id===last)?.id||sheets[0]?.id;if(id)await openWorkbook(id);else cloudMessage('Upload a workbook to save your work.');}catch(e){cloudMessage(e.message,true);}finally{cloudLock(false);}})();
`;
