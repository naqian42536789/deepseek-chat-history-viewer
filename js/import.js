

const RS=/["\\]/g,RO=/["{}\[\]:]/g;

async function importJsonBlobStream(blob,name,ctx){
  ctx.streamItems=0;
  const waiters=[],wake=()=>waiters.splice(0).forEach(r=>r());
  const got=ctx.got,flush=ctx.flush;
  let P=null,inflight=0,queue=[];
  try{
    const N=Math.min(Math.max((navigator.hardwareConcurrency||4)-1,2),6);
    const url=URL.createObjectURL(new Blob([WS()],{type:'text/javascript'}));
    P={ws:[],url};
    for(let k=0;k<N;k++){
      const w=new Worker(url);w.q=0;w.jobs=[];
      w.onmessage=e=>{w.q--;inflight--;w.jobs.shift();if(e.data.t&&ctx.noteT)ctx.noteT(e.data.t);got(e.data.r);wake()};
      w.onerror=e=>{e.preventDefault();P.dead=1;for(const a of w.jobs.splice(0)){const r=procBatch(a);if(ctx.noteT)ctx.noteT(procBatch.t);got(r);w.q--;inflight--}wake()};
      P.ws.push(w);
    }
  }catch(e){P=null}
  const dispatch=async a=>{
    if(!P||P.dead){const r=procBatch(a);if(ctx.noteT)ctx.noteT(procBatch.t);got(r);return}
    for(;;){
      const w=P.ws.reduce((x,y)=>y.q<x.q?y:x);
      if(w.q<2){w.q++;inflight++;w.jobs.push(a);w.postMessage({a});return}
      await new Promise(r=>waiters.push(r));
      if(P.dead){got(procBatch(a));return}
    }
  };
  const dec=new TextDecoder();
  let opfsMode=null;

  const handleItem=async it=>{
    const head=headText(it.chunks,it.len,4096);
    if(opfsMode===null){
      let ok=false;
      if(isConvHead(head)&&opfsOK()&&ctx.opfsEnable)ok=await ctx.opfsEnable();
      opfsMode=ok;
    }
    if(opfsMode){

      if(!isConvHead(head)){queue.push(dec.decode(concatBytes(it.chunks,it.len)));return}
      ctx.opfsItemBytes(it.chunks,it.len,head);
      if(ctx.opfsPendBytes()>=2e6)await ctx.opfsFlushBuf();
      return;
    }
    queue.push(dec.decode(concatBytes(it.chunks,it.len)));
  };
  const drain=async()=>{
    let i=0;
    while(i<queue.length){
      const a=[];let sz=0;
      while(i<queue.length&&sz<1.5e6&&a.length<60){sz+=queue[i].length;a.push(queue[i++])}
      await dispatch(a);
    }
    queue=[];
  };
  const scanner=makeScanner();
  const t0=Date.now();let read=0;
  try{
    const reader=blob.stream().getReader();
    try{
      for(;;){
        const _r0=performance.now();
        const {value,done}=await reader.read();
        const _r1=performance.now();
        if(ctx.noteT)ctx.noteT({rd:_r1-_r0});
        if(done)break;
        read+=value.length;
        const _s0=performance.now();
        const items=scanner.push(value);
        const _s1=performance.now();
        if(ctx.noteT)ctx.noteT({s:_s1-_s0});
        for(const it of items){ctx.streamItems++;await handleItem(it)}
        const _w0=performance.now();
        await drain();
        if(ctx.noteT)ctx.noteT({wt:performance.now()-_w0});
        ctx.onProgress(read,blob.size,name,P&&!P.dead?P.ws.length:1,t0);
        if(ctx.batchCount()>=80||ctx.batchBytes()>=8e6)await flush();
      }
    }finally{
      try{await reader.cancel()}catch(e){}
    }
    const tail=scanner.tail();
    if(tail&&tail.len){
      if(!opfsMode){
        const t=dec.decode(concatBytes(tail.chunks,tail.len));
        if(t.trim())got([{k:'b',d:t.slice(0,30000),e:'文件结束时对象未闭合（可能是截断的导出）',h:t.slice(0,150),t:t.slice(-60)}]);
      }

    }
    if(opfsMode&&ctx.opfsFlushBuf)await ctx.opfsFlushBuf();
    const _w1=performance.now();
    while(inflight)await new Promise(r=>waiters.push(r));
    if(ctx.noteT)ctx.noteT({wt:performance.now()-_w1});
    ctx.flushFlat();
    await flush();
  }finally{
    if(P){for(const w of P.ws)try{w.terminate()}catch(e){};try{URL.revokeObjectURL(P.url)}catch(e){}}
  }
}


async function importJsonBlob(blob,name,ctx){
  if(typeof blob.stream==='function'){
    try{await importJsonBlobStream(blob,name,ctx);return}
    catch(e){

      if(ctx.streamItems>0||typeof blob.slice!=='function')throw e;
      console.warn('[import] byte stream failed, fallback to string path',e);
    }
  }
  await importJsonBlobLegacy(blob,name,ctx);
}

async function importJsonBlobLegacy(blob,name,ctx){
  let mode=null,itemDepth=0,depth=0,inS=false,esc_=false,col=false,buf='',ps=0,queue=[],inflight=0,P=null;
  let kBuf='',inKey=false,lastKey='',lastKeyDepth=0,pendingKey='',pendingDepth=0,oKeys=0;
  const waiters=[],wake=()=>waiters.splice(0).forEach(r=>r());
  const push=ctx.push,got=ctx.got,flush=ctx.flush;

  try{
    const N=Math.min(Math.max((navigator.hardwareConcurrency||4)-1,2),6);
    const url=URL.createObjectURL(new Blob([WS()],{type:'text/javascript'}));
    P={ws:[],url};
    for(let k=0;k<N;k++){
      const w=new Worker(url);w.q=0;w.jobs=[];
      w.onmessage=e=>{w.q--;inflight--;w.jobs.shift();if(e.data.t&&ctx.noteT)ctx.noteT(e.data.t);got(e.data.r);wake()};
      w.onerror=e=>{e.preventDefault();P.dead=1;for(const a of w.jobs.splice(0)){const r=procBatch(a);if(ctx.noteT)ctx.noteT(procBatch.t);got(r);w.q--;inflight--}wake()};
      P.ws.push(w);
    }
  }catch(e){P=null}

  const dispatch=async a=>{
    if(!P||P.dead){const r=procBatch(a);if(ctx.noteT)ctx.noteT(procBatch.t);got(r);return}
    for(;;){
      const w=P.ws.reduce((x,y)=>y.q<x.q?y:x);
      if(w.q<2){w.q++;inflight++;w.jobs.push(a);w.postMessage({a});return}
      await new Promise(r=>waiters.push(r));
      if(P.dead){got(procBatch(a));return}
    }
  };

  let opfsMode=null;

  const drain=async()=>{
    if(opfsMode===null&&queue.length){
      let ok=false;
      if(isConvHead(queue[0].slice(0,4096))&&opfsOK()&&ctx.opfsEnable)ok=await ctx.opfsEnable();
      opfsMode=ok;
    }
    if(opfsMode){
      const rest=[];
      for(const it of queue.splice(0)){if(isConvHead(it.slice(0,4096)))ctx.opfsItem(it);else rest.push(it)}
      queue.push(...rest);
      if(ctx.opfsPendBytes()>=2e6)await ctx.opfsFlushBuf();
      return;
    }
    let i=0;
    while(i<queue.length){
      const a=[];let sz=0;
      while(i<queue.length&&sz<1.5e6&&a.length<60){sz+=queue[i].length;a.push(queue[i++])}
      await dispatch(a);
    }
    queue=[];
  };

  const scan=text=>{
    ps=0;let i=0;const n=text.length;
    while(i<n){
      if(inS){
        if(esc_){esc_=false;i++;continue}
        RS.lastIndex=i;const m=RS.exec(text);
        if(!m){if(inKey&&kBuf.length<64)kBuf+=text.slice(i,i+64-kBuf.length);i=n;break}
        if(inKey&&kBuf.length<64)kBuf+=text.slice(i,Math.min(m.index,i+64-kBuf.length));
        i=m.index+1;
        if(m[0]==='\\')esc_=true;
        else{inS=false;if(inKey){pendingKey=kBuf.length>=64?'':kBuf;pendingDepth=depth;inKey=false}}
        continue;
      }
      RO.lastIndex=i;const m=RO.exec(text);
      if(!m){i=n;break}
      const p=m.index,c=text.charCodeAt(p);i=p+1;
      if(c===34){inS=true;inKey=true;kBuf='';continue}
      if(c===58){if(pendingKey){lastKey=pendingKey;lastKeyDepth=pendingDepth;pendingKey='';if(mode==='o'&&pendingDepth===1)oKeys++}continue}
      if(c===123||c===91){
        if(!mode){mode=c===91?'a':'o';itemDepth=c===91?2:1}
        depth++;
        if(c===91&&mode==='o'&&WRAP_KEYS.has(lastKey)&&depth===lastKeyDepth+1&&oKeys<=1){
          itemDepth=depth+1;mode='w';col=false;buf='';
        }
        if(c===123&&depth===itemDepth&&!col){col=true;ps=p;buf=''}
      }else{
        if(c===125&&col&&depth===itemDepth){queue.push(buf+text.slice(ps,p+1));col=false;buf=''}
        depth--;
        if(depth<0)depth=0;
        if(depth===0&&!col){mode=null;itemDepth=0;lastKey='';pendingKey='';oKeys=0}
      }
    }
    if(col)buf+=text.slice(ps);
  };


  const sc=t=>{const s0=performance.now();scan(t);const d=performance.now()-s0;if(ctx.noteT)ctx.noteT({s:d})};
  try{
    const dec=new TextDecoder(),CH=2097152,t0=Date.now();let off=0;
    for(;;){
      const done=off>=blob.size;
      if(done)sc(dec.decode());
      else{


        const _r0=performance.now();
        const v=new Uint8Array(await blob.slice(off,off+CH).arrayBuffer());
        const _r1=performance.now();
        off+=CH;
        const _d0=performance.now();const _txt=dec.decode(v,{stream:true});const _d1=performance.now();
        if(ctx.noteT)ctx.noteT({rd:_r1-_r0,dc:_d1-_d0});
        sc(_txt);
      }
      const _w0=performance.now();
      await drain();
      if(ctx.noteT)ctx.noteT({wt:performance.now()-_w0});
      const rd=Math.min(off,blob.size);
      ctx.onProgress(rd,blob.size,name,P&&!P.dead?P.ws.length:1,t0);

      if(ctx.batchCount()>=80||ctx.batchBytes()>=8e6||done)await flush();
      if(done)break;
    }
    if(col&&buf.trim()){

      if(!opfsMode)got([{k:'b',d:buf.slice(0,30000),e:'文件结束时对象未闭合（可能是截断的导出）',h:buf.slice(0,150),t:buf.slice(-60)}]);
      col=false;buf='';
    }
    if(opfsMode&&ctx.opfsFlushBuf)await ctx.opfsFlushBuf();
    const _w1=performance.now();
    while(inflight)await new Promise(r=>waiters.push(r));
    if(ctx.noteT)ctx.noteT({wt:performance.now()-_w1});
    ctx.flushFlat();
    await flush();
  }finally{
    if(P){P.ws.forEach(w=>w.terminate());URL.revokeObjectURL(P.url)}
  }
}


let pendingImport=null;
let importing=false;

async function localDataCount(){
  let n=0,unknown=false;
  try{
    if(!db)db=await openDB();
    n+=await R(db.transaction('meta').objectStore('meta').count());
  }catch(_){unknown=true}
  try{
    if(opfsOK()){
      const idx=await Promise.race([opfsReadIndex(),new Promise(a=>setTimeout(()=>a(null),3000))]);
      if(idx==null)unknown=true; else n+=idx.length;
    }
  }catch(_){unknown=true}
  return {n,unknown};
}

async function isZipFile(f){
  try{
    if(!f||f.size<4)return false;
    const h=new Uint8Array(await f.slice(0,4).arrayBuffer());
    return h[0]===0x50&&h[1]===0x4b&&h[2]===0x03&&h[3]===0x04;
  }catch(e){return false}
}
async function handleImportFiles(fileList){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  if(importing){$('#st').textContent='正在导入，请稍候…';return}
  const files=[...fileList].filter(Boolean);
  if(!files.length)return;
  $('#st').textContent='正在准备导入…';
  const {n,unknown}=await localDataCount();
  if(n>0||unknown){
    pendingImport=files;
    $('#imp-msg').textContent=(n>0?`本地已有 ${n} 个对话`:`本地可能已有对话`)+`，如何导入选中的 ${files.length} 个文件？`;
    $('#impm').classList.add('open');
  }else{
    runImport(files,false);
  }
}
$('#imx').onclick=()=>{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#impm').classList.remove('open');pendingImport=null};
$('#imp-rep').onclick=()=>{const f=pendingImport;pendingImport=null;$('#impm').classList.remove('open');if(f)runImport(f,false)};
$('#imp-app').onclick=async()=>{const f=pendingImport;pendingImport=null;$('#impm').classList.remove('open');if(!f)return;if(!dbLoaded)await loadLibrary(); runImport(f,true)};

async function runImport(files,append){
  if(importing){$('#st').textContent='正在导入，请稍候…';return}
  importing=true;
  const imp=$('#imp'),clr=$('#clr');
  if(imp)imp.disabled=true;if(clr)clr.disabled=true;

  let wake=null;
  try{if(navigator.wakeLock&&navigator.wakeLock.request)wake=await navigator.wakeLock.request('screen')}catch(_){wake=null}
  try{await runImportInner(files,append);dbLoaded=true}
  finally{importing=false;if(imp)imp.disabled=false;if(clr)clr.disabled=false;if(wake){try{await wake.release()}catch(_){}} }
}
async function runImportInner(files,append){
  let msg='',dbg='';

  const tm={scan:0,parse:0,norm:0,flush:0,zip:0,uncomp:0,read:0,dec:0,wait:0,enc:0},tAll0=performance.now();
  await opfsProbe();
  if(!append)await clearAll(true);
  let id=meta.reduce((m,x)=>Math.max(m,x.id),0);
  let batch=[],flat=[],bad=0,skipped=0,fileBatch=[],batchBytes=0,lastPct=-1;
  const prog=$('#prog'),bar=prog.firstChild;prog.style.display='block';bar.style.width='0%';

  const push=c=>{
    const cid=++id;
    const len=c.len!=null?c.len:c.msgs.reduce((s,m)=>s+msgCharLen(m),0);
    const mdl=c.model!=null?c.model:convStats(c).model;
    const m={id:cid,title:c.title,time:c.time,n:c.n||c.msgs.length,len,model:mdl};
    batch.push({c:{id:cid,msgs:c.tree?null:c.msgs,tree:c.tree||null},m});
    batchBytes+=len;
    meta.push(prepMeta(m));
  };
  const got=a=>{
    for(const r of a){
      if(r.k==='c')push(r.c);
      else if(r.k==='x'){}
      else if(r.k==='s'){skipped++;if(!dbg)dbg=r.s||'会话无效已跳过';}
      else if(r.k==='f'){
        flat.push(r.o);
        if(flat.length>=200){const _m0=performance.now();const ms=mk(flat.splice(0));tm.norm+=performance.now()-_m0;if(ms.length)push({title:'消息段 '+(id+1),time:ms[0].ts||0,msgs:ms})}
      }else{
        bad++;
        if(!dbg)dbg=r.k==='b'?'解析失败：'+r.e+' ｜开头：'+r.h:'无法归类：'+r.s;
        push({title:(r.k==='b'?'无法解析的条目 ':'未识别条目 ')+bad,time:0,msgs:[{r:'other',t:r.d,ts:null}]});
      }
    }
  };
  const flush=async()=>{
    if(!batch.length&&!fileBatch.length)return;
    batchBytes=0;
    const t0=performance.now();
    const t=db.transaction(['convs','meta','files'],'readwrite');
    for(const x of batch.splice(0)){t.objectStore('convs').put(x.c);t.objectStore('meta').put(x.m)}
    for(const f of fileBatch.splice(0))t.objectStore('files').put(f);
    await T(t);
    tm.flush+=performance.now()-t0;
  };

  const opfsEnc=new TextEncoder();
  let opfsW=null,opfsOff=0,opfsPend=[],opfsPendBytes=0;
  const opfsOpen=async()=>{
    if(opfsW)return;
    await opfsReadIndex();
    const d=await opfsDir();
    const dh=await d.getFileHandle('data.bin',{create:true});
    opfsW=await dh.createWritable({keepExistingData:true});
    opfsOff=await opfsDataSize();
    await opfsW.seek(opfsOff);
  };
  const opfsItem=text=>{
    const tt=opfsTitleTime(text.slice(0,4096));
    const sidm=/"id"\s*:\s*("(?:[^"\\]|\\.)*"|\d+)/.exec(text.slice(0,4096));
    let sid=null;
    if(sidm){try{sid=JSON.parse(sidm[1])}catch(e){sid=sidm[1]}sid=String(sid)}
    const _e0=performance.now();
    const bytes=opfsEnc.encode(text);
    tm.enc+=performance.now()-_e0;
    const cid=++id;
    const title=tt.title||sid||('会话 '+cid);
    opfsIndex.push({id:cid,title,time:tt.time,off:opfsOff+opfsPendBytes,len:bytes.length,n:0,sid:sid||String(cid)});
    meta.push(prepMeta({id:cid,title,time:tt.time,n:0,len:bytes.length,model:null,src:'opfs'}));
    opfsPend.push(bytes);opfsPendBytes+=bytes.length;
  };

  const opfsItemBytes=(chunks,len,head)=>{
    const tt=opfsTitleTime(head);
    const sidm=/"id"\s*:\s*("(?:[^"\\]|\\.)*"|\d+)/.exec(head);
    let sid=null;
    if(sidm){try{sid=JSON.parse(sidm[1])}catch(e){sid=sidm[1]}sid=String(sid)}
    const cid=++id;
    const title=tt.title||sid||('会话 '+cid);
    opfsIndex.push({id:cid,title,time:tt.time,off:opfsOff+opfsPendBytes,len,n:0,sid:sid||String(cid)});
    meta.push(prepMeta({id:cid,title,time:tt.time,n:0,len,model:null,src:'opfs'}));
    for(const c of chunks)opfsPend.push(c);
    opfsPendBytes+=len;
  };
  const opfsFlushBuf=async()=>{
    if(!opfsPend.length)return;
    const batch=opfsPend,bytes=opfsPendBytes;
    opfsPend=[];opfsPendBytes=0;
    const t0=performance.now();
    await opfsW.write(new Blob(batch));
    opfsOff+=bytes;
    tm.flush+=performance.now()-t0;
  };
  const opfsFinish=async()=>{
    if(!opfsW)return;
    try{await opfsFlushBuf();await opfsW.close();await opfsWriteIndex()}catch(e){}
    opfsW=null;
  };
  const ctx={
    push,got,flush,
    opfsEnable:async()=>{try{await opfsOpen();return true}catch(e){opfsBad=true;return false}},
    opfsItem,
    opfsItemBytes,
    opfsFlushBuf,
    opfsPendBytes:()=>opfsPendBytes,
    batchCount:()=>batch.length,
    batchBytes:()=>batchBytes,
    noteT:t=>{if(!t)return;if(t.s)tm.scan+=t.s;if(t.p)tm.parse+=t.p;if(t.n)tm.norm+=t.n;if(t.rd)tm.read+=t.rd;if(t.dc)tm.dec+=t.dc;if(t.wt)tm.wait+=t.wt;},
    flushFlat:()=>{if(flat.length){const _m0=performance.now();const ms=mk(flat.splice(0));tm.norm+=performance.now()-_m0;if(ms.length)push({title:'消息段 '+(id+1),time:ms[0].ts||0,msgs:ms})}},
    onProgress:(rd,tot,nm,thr,t0)=>{
      const pct=tot?rd/tot*100:0;

      const ip=Math.floor(pct);
      if(ip===lastPct&&rd<tot)return;
      lastPct=ip;
      bar.style.width=pct+'%';
      $('#st').textContent=`解析 ${nm} ${(rd/1048576).toFixed(1)}/${(tot/1048576).toFixed(1)} MB · ${meta.length} 个对话（${thr>1?thr+' 线程':'单线程'}，${((Date.now()-t0)/1000).toFixed(0)}s）`;
    }
  };

  try{
    for(let fi=0;fi<files.length;fi++){
      const f=files[fi];
      if(await isZipFile(f)){
        $('#st').textContent=`正在读取 ZIP 目录：${f.name}…`;
        const _z0=performance.now();
        const entries=await readZipDirectory(f);
        tm.zip+=performance.now()-_z0;
        const zb=async e=>{const _b0=performance.now();const bytes=await readZipEntryBytes(f,e);tm.zip+=performance.now()-_b0;return new Blob([bytes])};
        const jsonEnts=entries.filter(e=>/\.jsonl?$/i.test(e.name)&&!/^(manifest|user|settings|account|index|chat_session_index)\.json$/i.test(e.name.split('/').pop()));
        const imgEnts=entries.filter(e=>/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(e.name));
        for(let i=0;i<imgEnts.length;i++){
          const e=imgEnts[i];
          try{
            const b=await zb(e);
            fileBatch.push({path:e.name,blob:b});
            if(fileBatch.length>=15)await flush();
          }catch(_){}
        }

        const hasSessions=jsonEnts.some(e=>/(^|\/)chat_sessions\//i.test(e.name));
        const convTargets=hasSessions?jsonEnts.filter(e=>/(^|\/)chat_sessions\//i.test(e.name)):jsonEnts;

        tm.uncomp+=convTargets.reduce((a,e)=>a+(e.uncompSize||0),0);
        if(hasSessions&&opfsOK()){

          const _o0=performance.now();
          const idx=await opfsReadIndex();
          const d=await opfsDir();
          const dh=await d.getFileHandle('data.bin',{create:true});

          if(opfsW)await opfsFlushBuf();
          const w=await dh.createWritable({keepExistingData:true});
          let off=await opfsDataSize();
          await w.seek(off);
          const dec=new TextDecoder();
          try{
            for(let i=0;i<convTargets.length;i++){
              const e=convTargets[i];
              const b=await zb(e);
              const bytes=new Uint8Array(await b.arrayBuffer());
              const tt=opfsTitleTime(dec.decode(bytes.subarray(0,4096)));
              const cid=++id;
              const sid=e.name.split('/').pop().replace(/\.json$/i,'');
              idx.push({id:cid,title:tt.title||sid,time:tt.time,off,len:bytes.length,n:0,sid});
              meta.push(prepMeta({id:cid,title:tt.title||sid,time:tt.time,n:0,len:bytes.length,model:null,src:'opfs'}));
              await w.write(bytes);
              off+=bytes.length;
              const _zp=Math.floor((i+1)/Math.max(convTargets.length,1)*100);
              if(_zp!==lastPct||i===convTargets.length-1){lastPct=_zp;bar.style.width=_zp+'%';$('#st').textContent=`导入 ZIP ${i+1}/${convTargets.length} · 已识别 ${meta.length} 个对话`}
            }
          }finally{
            await w.close();
          }
          await opfsWriteIndex();

          if(opfsW){opfsOff=await opfsDataSize();await opfsW.seek(opfsOff)}
          await flush();
          tm.flush+=performance.now()-_o0;
        }else{

          const smallBuf=[];const tdec=new TextDecoder();
          const flushSmall=async()=>{
            if(!smallBuf.length)return;
            const _r=procBatch(smallBuf.splice(0));ctx.noteT(procBatch.t);got(_r);
            if(batch.length>=80)await flush();
          };
          for(let i=0;i<convTargets.length;i++){
            const e=convTargets[i];
            const isSess=/(^|\/)chat_sessions\//i.test(e.name);
            if(e.uncompSize>4*1024*1024){
              await flushSmall();
              await importJsonBlob({size:e.uncompSize,stream:()=>readZipEntryStream(f,e)},e.name,ctx);
            }else if(isSess){
              smallBuf.push(tdec.decode(await readZipEntryBytes(f,e)));
              if(smallBuf.length>=40)await flushSmall();
            }else{
              await flushSmall();
              const b=await zb(e);
              await importJsonBlob(b,e.name,ctx);
            }
            const _zp=Math.floor((i+1)/Math.max(convTargets.length,1)*100);
            if(_zp!==lastPct||i===convTargets.length-1){lastPct=_zp;bar.style.width=_zp+'%';$('#st').textContent=`导入 ZIP ${i+1}/${convTargets.length} · 已识别 ${meta.length} 个对话`}
          }
          await flushSmall();
          await flush();
        }
      }else{
        $('#st').textContent=`正在读取 ${f.name}（${(f.size/1048576).toFixed(1)} MB）…`;
        await importJsonBlob(f,f.name,ctx);
      }
    }
  }catch(e){
    msg='导入出错：'+(e&&e.message||e);
  }
  await opfsFinish();
  prog.style.display='none';
  if(skipped)msg=(msg?msg+' ':'')+'已跳过 '+skipped+' 个无效会话（空消息 / 重复 id / parent 缺失 / 有环）。';
  if(!meta.length)msg=msg||'没有识别出有效对话（跳过 '+bad+' 个条目）。';
  contentHits=null;render();
  if(dbg&&!msg)msg='注意：'+dbg;

  const wall=(performance.now()-tAll0)/1000;
  const tmLine=`导入用时 ${wall.toFixed(1)}s（扫描 ${(tm.scan/1000).toFixed(1)}s · 解析 ${(tm.parse/1000).toFixed(1)}s · 归一化 ${(tm.norm/1000).toFixed(1)}s · 落盘 ${(tm.flush/1000).toFixed(1)}s · ZIP 解压 ${(tm.zip/1000).toFixed(1)}s${tm.read?` · 读盘 ${(tm.read/1000).toFixed(1)}s`:''}${tm.dec?` · 解码 ${(tm.dec/1000).toFixed(1)}s`:''}${tm.wait?` · 等 Worker ${(tm.wait/1000).toFixed(1)}s`:''}${tm.enc?` · 编码 ${(tm.enc/1000).toFixed(1)}s`:''}${tm.uncomp?` · 解压后 ${(tm.uncomp/1048576).toFixed(0)} MB`:''}；各阶段有重叠）`;
  console.log('[import timing]',{wall:+wall.toFixed(2),scan:+(tm.scan/1000).toFixed(2),parse:+(tm.parse/1000).toFixed(2),norm:+(tm.norm/1000).toFixed(2),flush:+(tm.flush/1000).toFixed(2),zip:+(tm.zip/1000).toFixed(2),read:+(tm.read/1000).toFixed(2),dec:+(tm.dec/1000).toFixed(2),wait:+(tm.wait/1000).toFixed(2),enc:+(tm.enc/1000).toFixed(2),convs:meta.length});
  const prevSt=$('#st').textContent;
  const tmText=(msg?msg+' · ':'')+tmLine;
  $('#st').textContent=tmText;

  setTimeout(()=>{if(!msg&&$('#st').textContent===tmText)$('#st').textContent=prevSt},6000);
}

async function clearAll(silent){
  if(!db)db=await openDB();
  const t=db.transaction(['convs','meta','files'],'readwrite');
  t.objectStore('convs').clear();t.objectStore('meta').clear();t.objectStore('files').clear();
  await T(t);
  if(opfsOK())await opfsClear();
  clearLast();
  meta=[];contentHits=null;curId=null;curRec=null;curMsgs=[];
  imgUrlCache.forEach(u=>URL.revokeObjectURL(u));imgUrlCache.clear();
  hist=[];hi=-1;updateHistBtns();
  closeDrawer();render();
  if(!silent){
    $('#ct').textContent='选择一个对话';$('#c-mdl').textContent='';$('#flt-nav').hidden=true;
    $('#msgs').innerHTML=`<div class="chat-col"><div class="empty"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.8 11.4c-.6-.4-1.5-.3-2.2.2-.5.4-.9.9-1.2 1.4-.3-2.6-2-5-4.7-6.2-2.7-1.2-6-1-8.5.6-.7.4-1.3.9-1.8 1.5-.3-.5-.8-1-1.4-1.2-.5-.2-.9.1-.8.6.2.8.7 1.6 1.3 2.2-.4 1-.6 2.1-.4 3.2.4 2.8 2.6 5.2 5.7 6.1 2.9.8 6.4.4 8.7-1.4 1-.8 1.8-1.9 2.2-3.1.8-.4 1.6-1 2.3-1.8.4-.5.4-1.6-.2-2.1z"/></svg><h2>已清空本地聊天记录</h2><p>随时导入或拖入新的 JSON / ZIP 文件。</p><button class="btn" onclick="$('#file').click()">选择文件导入</button></div></div>`;
  }
}

