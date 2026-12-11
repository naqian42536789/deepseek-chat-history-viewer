

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];

const R=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error)});

const T=t=>new Promise((a,b)=>{t.oncomplete=a;t.onerror=t.onabort=()=>b(t.error)});


function openDB(){
  return new Promise((a,b)=>{
    const r=indexedDB.open('chatviewer',2);
    r.onupgradeneeded=()=>{
      const d=r.result;
      if(!d.objectStoreNames.contains('convs'))d.createObjectStore('convs',{keyPath:'id'});
      if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'id'});
      if(!d.objectStoreNames.contains('files'))d.createObjectStore('files',{keyPath:'path'});
    };
    r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error);

    r.onblocked=()=>b(new Error('本地数据库被占用（旧页面未关闭），请彻底关闭应用再试'));
  });
}


let opfsDirP=null,opfsIndex=null,opfsBad=false;
function opfsOK(){return !opfsBad&&typeof navigator!=='undefined'&&navigator.storage&&typeof navigator.storage.getDirectory==='function'&&typeof FileSystemFileHandle!=='undefined'&&typeof FileSystemFileHandle.prototype.createWritable==='function'}

async function opfsProbe(){
  if(!opfsOK())return false;
  try{
    const d=await opfsDir();
    const h=await d.getFileHandle('data.bin',{create:true});
    const w=await h.createWritable({keepExistingData:true});
    await w.close();
    return true;
  }catch(e){opfsBad=true;return false}
}
function opfsDir(){
  if(!opfsDirP)opfsDirP=navigator.storage.getDirectory().then(r=>r.getDirectoryHandle('chatviewer',{create:true}));
  return opfsDirP;
}
async function opfsReadIndex(){
  if(opfsIndex)return opfsIndex;
  try{
    const d=await opfsDir();
    const h=await d.getFileHandle('index.json');
    opfsIndex=JSON.parse(await (await h.getFile()).text());
    if(!Array.isArray(opfsIndex))opfsIndex=[];
  }catch(e){opfsIndex=[]}
  return opfsIndex;
}
async function opfsWriteIndex(){
  const d=await opfsDir();
  const h=await d.getFileHandle('index.json',{create:true});
  const w=await h.createWritable();
  await w.write(new Blob([JSON.stringify(opfsIndex)],{type:'application/json'}));
  await w.close();
}
async function opfsDataSize(){
  try{const d=await opfsDir();const h=await d.getFileHandle('data.bin');return (await h.getFile()).size}catch(e){return 0}
}
async function opfsClear(){
  opfsIndex=[];opfsDirP=null;
  try{const r=await navigator.storage.getDirectory();await r.removeEntry('chatviewer',{recursive:true})}catch(e){}
}
function opfsTitleTime(head){

  let title=null,tm=null,m;
  m=/"title"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(head);
  if(m){try{title=JSON.parse(m[1])}catch(e){}}
  m=/"(?:inserted_at|create_time|created_at|timestamp)"\s*:\s*(\d{10,13})(?:\.\d+)?/.exec(head);
  if(m){tm=+m[1];if(tm<1e12)tm*=1000}
  else{
    m=/"(?:inserted_at|create_time|created_at|timestamp)"\s*:\s*"(\d{4}-\d\d-\d\d[T ][^\"]*)"/.exec(head);
    if(m){const d=Date.parse(m[1]);if(!isNaN(d))tm=d}
  }
  return{title,time:tm||0};
}


let lastSaveT=0;
function saveLast(){
  if(!curId||!curRec)return;
  LS.set('ds_viewer_last',JSON.stringify({id:curId,title:$('#ct').textContent||'',model:$('#c-mdl').textContent||'',src:curSrc,off:curOff,len:curLen,viewOffset,scrollTop:($('#msgs')||{scrollTop:0}).scrollTop||0,curSel}));
}
function saveLastSoon(){const n=Date.now();if(n-lastSaveT<800)return;lastSaveT=n;saveLast()}
function clearLast(){LS.del('ds_viewer_last')}
async function restoreLast(){
  let last=null;
  try{last=JSON.parse(LS.get('ds_viewer_last')||'null')}catch(_){}
  if(!last||!last.id)return false;
  try{
    db=await openDB();
    let rec;
    if(last.src==='opfs'&&last.off!=null&&last.len!=null){
      const d=await opfsDir();
      const dh=await d.getFileHandle('data.bin');
      const slice=(await dh.getFile()).slice(last.off,last.off+last.len);
      const r0=procBatch([await slice.text()]);
      if(!r0.length||r0[0].k!=='c'){clearLast();return false}
      const c=r0[0].c;
      rec={id:last.id,msgs:c.tree?null:c.msgs,tree:c.tree||null};
      curSrc='opfs';curOff=last.off;curLen=last.len;
    }else{
      rec=await R(db.transaction('convs').objectStore('convs').get(last.id));
      if(!rec){clearLast();return false}
      curSrc='';curOff=null;curLen=null;
    }
    curId=last.id;curRec=rec;curSel=last.curSel||{};
    curMsgs=rec.tree?pathMsgs(rec.tree,curSel):rec.msgs;
    if(curMsgs.length>300&&last.viewOffset!=null)viewOffset=Math.max(0,Math.min(last.viewOffset,curMsgs.length-300));
    else if(curMsgs.length>300){viewOffset=curMsgs.length-300;pendingBottom=true}
    else{viewOffset=0;pendingAnchor={nid:'',i:'',off:0,top:0}}
    limit=300;
    $('#ct').textContent=last.title||'未命名对话';
    $('#c-mdl').textContent=last.model||'';
    $('#app').classList.add('open');
    $('#flt-nav').hidden=false;
    closeDrawer();
    drawChat(false);
    const st=last.scrollTop||0;

    requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const m=$('#msgs');if(m)m.scrollTop=st})));
    return true;
  }catch(_){return false}
}

async function loadLibrary(){
  if(dbLoaded||dbLoading||importing)return;
  dbLoading=true;
  $('#st').textContent='正在读取本地数据库…';
  render();
  const timeout=ms=>new Promise((_,rej)=>setTimeout(()=>rej(new Error('加载超时')),ms));
  try{
    db=await openDB();
    const loaded=await R(db.transaction('meta').objectStore('meta').getAll());
    if(importing){dbLoading=false;return}
    meta=loaded;
    meta.forEach(prepMeta);
    dbLoaded=true;dbLoading=false;
    if(meta.length)render();

    if(opfsOK()){
      try{
        const idx=await Promise.race([opfsReadIndex(),timeout(8000)]);
        if(importing)return;
        for(const e of idx)meta.push(prepMeta({id:e.id,title:e.title,time:e.time,n:e.n||0,len:e.len,model:null,src:'opfs'}));
        if(idx.length||!meta.length)render();
      }catch(e){
        if(!meta.length)render();
        $('#st').textContent='OPFS 索引加载失败/超时，仅显示 IndexedDB 数据';
      }
    }else if(!meta.length)render();
  }catch(e){

    dbLoading=false;
    render();
    $('#st').textContent='此浏览器无法使用本地数据库：'+e.message;
  }
}
