


const allm=r=>r.tree?Object.values(r.tree.nodes).flatMap(n=>n.m):r.msgs;
function msgSearchText(m){
  let s=m.t||'';
  if(m.tmpl)s+='\n'+m.tmpl;
  if(m.steps)for(const st of m.steps){if(st.t)s+='\n'+st.t;if(st.qs&&st.qs.length)s+='\n'+st.qs.join(' ')}
  return s;
}

async function contentSearch(q){
  const my=++contentToken,tk=q.toLowerCase().split(/\s+/).filter(Boolean),res=new Map(),mm=new Map(meta.map(m=>[m.id,m]));
  if(!tk.length){contentHits=null;render();return}
  $('#st').textContent='全文搜索中…';
  const tx=db.transaction('convs','readonly'),cur=tx.objectStore('convs').openCursor();let n=0;
  await new Promise(a=>{
    cur.onsuccess=()=>{
      const c=cur.result;if(!c||my!==contentToken){a();return}
      const fd=tk.map(()=>0);let h=0,sn='';
      const tl=((mm.get(c.value.id)||{}).title||'').toLowerCase();tk.forEach((t,i)=>{if(tl.includes(t)){fd[i]=1;h+=5}});

      for(const m of allm(c.value)){
        if(fd.every(Boolean)&&sn)break;
        const raw=msgSearchText(m),l=raw.toLowerCase();
        tk.forEach((t,i)=>{
          if(fd[i])return;
          const p=l.indexOf(t);
          if(p>=0){
            fd[i]=1;h++;
            if(!sn)sn=(p>28?'…':'')+raw.slice(Math.max(0,p-28),p+86).replace(/\s+/g,' ');
          }
        });
      }
      if(fd.every(Boolean))res.set(c.value.id,{h,sn});
      if(++n%200===0)$('#st').textContent=`搜索中 ${n}/${meta.length}，命中 ${res.size}`;
      c.continue();
    };
    cur.onerror=()=>a();
  });
  if(my!==contentToken)return;

  if(opfsOK()){
    try{
      const idx=await opfsReadIndex();
      const d=await opfsDir();const fh=await d.getFileHandle('data.bin');const f=await fh.getFile();
      const escTk=tk.map(t=>[...t].map(c=>{const cp=c.codePointAt(0);return cp>127?'\\u'+cp.toString(16).padStart(4,'0'):c}).join(''));
      const unesc=s=>s.replace(/\\u([0-9a-fA-F]{4})/g,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/\\[nrt]/g,' ').replace(/\\"/g,'"');
      for(const e of idx){
        if(my!==contentToken)return;
        const m=mm.get(e.id);if(!m||res.has(e.id))continue;
        const fd=tk.map(()=>0);let h=0,sn='';
        const tl=(m.title||'').toLowerCase();tk.forEach((t,i)=>{if(tl.includes(t)){fd[i]=1;h+=5}});
        if(fd.every(Boolean)){res.set(e.id,{h,sn:''});continue}
        let txt='';
        try{txt=await f.slice(e.off,e.off+e.len).text()}catch(_){continue}
        const l=txt.toLowerCase();
        for(let i=0;i<tk.length;i++){
          if(fd[i])continue;
          let p=l.indexOf(tk[i]);
          if(p<0&&escTk[i]!==tk[i])p=l.indexOf(escTk[i]);
          if(p>=0){
            fd[i]=1;h++;
            if(!sn)sn=unesc((p>28?'…':'')+txt.slice(Math.max(0,p-28),p+86)).replace(/\s+/g,' ');
          }
        }
        if(fd.every(Boolean))res.set(e.id,{h,sn});
        if(++n%200===0)$('#st').textContent=`搜索中 ${n}/${meta.length}，命中 ${res.size}`;
      }
    }catch(_){}
  }
  if(my!==contentToken)return;contentHits=res;render();
}


function dsOf(m){return m._ds??(m._ds=m.time?new Date(m.time).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'无时间')}
const mlab=k=>{const[y,m]=k.split('-');return y+'年'+(+m)+'月'};
const qre=q=>q.split(/\s+/).filter(Boolean).map(x=>reEsc(esc(x))).join('|');
const hl=(h,q)=>q?h.replace(new RegExp(qre(q),'gi'),x=>'<mark>'+x+'</mark>'):h;

function timeGroupLabel(t,now0,yest0,d7,d30){
  if(!t)return'无时间记录';
  if(t>=now0)return'今天';
  if(t>=yest0)return'昨天';
  if(t>=d7)return'7 天内';
  if(t>=d30)return'30 天内';
  const d=new Date(t);return d.getFullYear()+'年'+(d.getMonth()+1)+'月';
}
function updateFilterDot(){
  const active=$('#sort').value!=='tn'||monthFilter!=='';
  $('#flt-btn').classList.toggle('active',active);
}
function render(){
  if(!dbLoaded&&!importing&&!meta.length){

    $('#st').textContent=dbLoading?'正在读取本地数据库…':'本地对话尚未加载';
    $('#list').innerHTML='<div class="empty" style="padding:32px 14px"><p>'+(dbLoading?'正在读取本地数据库…':'本地对话尚未加载')+'</p><button class="btn" id="load-lib"'+(dbLoading?' disabled':'')+'>'+(dbLoading?'加载中…':'加载本地对话')+'</button></div>';
    return;
  }
  updateFilterDot();
  if(meta.length&&meta[0]._low===undefined)meta.forEach(prepMeta);
  const q=$('#q').value.trim().toLowerCase(),so=$('#sort').value;
  $('#qwrap').classList.toggle('has',Boolean($('#q').value));
  let a=meta;
  const tks=q.split(/\s+/).filter(Boolean);

  if(q){
    if(qmode==='t')a=a.filter(m=>tks.every(t=>m._low.includes(t)));
    else if(contentHits)a=a.filter(m=>contentHits.has(m.id));
  }
  if(monthFilter)a=a.filter(m=>m._mk===monthFilter);
  $('#mclr').hidden=!monthFilter;$('#mclr').textContent=monthFilter?mlab(monthFilter)+' ✕':'';
  a=a.slice();
  const cmp={
    tn:(x,y)=>(y.time||0)-(x.time||0),to:(x,y)=>(x.time||0)-(y.time||0),ti:(x,y)=>x.title.localeCompare(y.title,'zh'),
    nm:(x,y)=>(y.n||0)-(x.n||0),ln:(x,y)=>(y.len||0)-(x.len||0)
  };
  a.sort(cmp[so]);
  $('#st').textContent=meta.length?`共 ${meta.length} 个对话`+((q||monthFilter)?` · 匹配 ${a.length} 个`:''):'尚未导入 · 点击右上角「导入」';

  const sh=a.slice(0,shown);
  const useGrp=(so==='tn'||so==='to');
  const now=new Date(),now0=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
  const yest0=now0-86400000,d7=now0-7*86400000,d30=now0-30*86400000;
  let lastG='',html='';
  for(const m of sh){
    if(useGrp){
      const g=timeGroupLabel(m.time,now0,yest0,d7,d30);
      if(g!==lastG){lastG=g;html+=`<div class="grp-h">${esc(g)}</div>`}
    }
    const h=qmode==='f'&&contentHits?contentHits.get(m.id):null;
    const tStr=dsOf(m);
    html+=`<div class="it${m.id===curId?' on':''}" data-id="${m.id}"><b>${hl(esc(m.title),q)}</b><small><span>${tStr} · ${m.n?m.n+' 条':'未展开'}</span>${h?`<span class="mtag" style="color:var(--acc)">命中 ${h.h}</span>`:''}</small>${h&&h.sn?`<small class="sn">${hl(esc(h.sn),q)}</small>`:''}</div>`;
  }
  if(a.length>shown)html+='<div class="it" id="more" style="text-align:center;color:var(--acc);font-weight:500">加载更多（剩余 '+(a.length-shown)+'）</div>';
  if(!html)html='<div class="empty" style="padding:32px 14px"><p>没有匹配的对话</p></div>';
  $('#list').innerHTML=html;
}


let codeRegistry=[];


function rebuildCodeRegistry(){
  codeRegistry=[];
  $$('#msgs .cbk').forEach((el,i)=>{
    el.dataset.cidx=String(i);
    const codeEl=el.querySelector('pre code');
    codeRegistry.push({lang:el.dataset.lang||'text',code:codeEl?codeEl.textContent:''});
  });
}

let _lazyObs=null;
function renderLazyBlocks(){

  const renderMath=n=>{
    if(!window.katex||n.dataset.done)return;
    try{n.innerHTML=katex.renderToString(n.dataset.t,{displayMode:n.classList.contains('kxb'),throwOnError:false,strict:false});n.dataset.done='1'}catch(_){}
  };
  const renderCode=n=>{
    if(!window.hljs||n.dataset.done)return;
    try{
      const lang=n.closest('.cbk').dataset.lang||'';
      const txt=n.textContent;
      n.innerHTML=lang&&hljs.getLanguage(lang)?hljs.highlight(txt,{language:lang}).value:(txt.length>10000?n.innerHTML:hljs.highlightAuto(txt).value);
      n.dataset.done='1';
    }catch(_){}
  };
  const renderOne=n=>{if(n.classList.contains('kx'))renderMath(n);else renderCode(n)};
  const inView=n=>{try{const r=n.getBoundingClientRect(),m=$('#msgs').getBoundingClientRect();return r.bottom>=m.top-400&&r.top<=m.bottom+400}catch(_){return true}};
  if(typeof IntersectionObserver==='undefined'){

    $$('#msgs .kx[data-t]:not([data-done])').forEach(renderMath);
    $$('#msgs .cbk:not(.mm) pre code:not([data-done])').forEach(renderCode);
    renderMm();return;
  }
  if(!_lazyObs)_lazyObs=new IntersectionObserver(es=>{for(const e of es){if(e.isIntersecting){_lazyObs.unobserve(e.target);renderOne(e.target);renderMm()}}},{root:$('#msgs'),rootMargin:'400px'});
  for(const n of $$('#msgs .kx[data-t]:not([data-done]), #msgs .cbk pre code:not([data-done])'))_lazyObs.observe(n);

  for(const n of $$('#msgs .kx[data-t]:not([data-done]), #msgs .cbk pre code:not([data-done])'))if(inView(n))renderOne(n);
  renderMm();
}

let _mmLoading=false;
function loadMermaid(){
  if(window.mermaid||_mmLoading)return;
  _mmLoading=true;
  try{
    const sc=document.createElement('script');sc.src='vendor/mermaid/mermaid.min.js';
    sc.onload=()=>renderMm();sc.onerror=()=>{_mmLoading=false};
    document.head.appendChild(sc);
  }catch(_){_mmLoading=false}
}

function renderMm(){
  const cards=$$('#msgs .cbk.mm');
  if(!cards.length)return;
  if(!window.mermaid){loadMermaid();return}
  try{
    mermaid.initialize({startOnLoad:false,theme:isDark()?'dark':'default',securityLevel:'strict'});
    const nodes=[];
    for(const cbk of cards){
      let pre=cbk.querySelector('pre.mermaid');
      if(pre&&(pre.hasAttribute('data-processed')||pre.dataset.done))continue;
      if(!pre){
        const src=cbk.querySelector('pre code');
        if(!src||!src.textContent.trim())continue;
        pre=document.createElement('pre');pre.className='mermaid';pre.textContent=src.textContent;
        const wrap=cbk.querySelector('.mm-wrap');
        wrap.textContent='';
        wrap.appendChild(pre);
      }
      pre.dataset.done='1';
      nodes.push(pre);
    }
    if(nodes.length)mermaid.run({nodes,suppressErrors:true});
  }catch(_){}
}


function renderFilesHtml(files){
  if(!files||!files.length)return'';
  const imgs=files.filter(f=>f.isImg),docs=files.filter(f=>!f.isImg);
  let h='';
  if(imgs.length){
    h+='<div class="att-imgs">'+imgs.map(f=>`<div class="fchip"${f.path?` data-fpath="${esc(f.path)}"`:''}><span class="fext">IMG</span><span class="fn">${esc(f.name)}</span></div>`).join('')+'</div>';
  }
  if(docs.length){
    h+='<div class="att-files">'+docs.map(f=>{
      const ext=(f.name.split('.').pop()||'FILE').slice(0,5);
      const sz=f.size!=null?(f.size>1048576?(f.size/1048576).toFixed(1)+' MB':(f.size/1024).toFixed(0)+' KB'):'';
      const aid=f.aid?` · attachmentId ${f.aid.slice(0,16)}…`:'';
      return `<div class="fchip" title="${esc(f.name)}${esc(aid)}"><span class="fext">${esc(ext)}</span><span class="fn">${esc(f.name)}</span>${sz?`<span class="fsz">${sz}</span>`:''}</div>`;
    }).join('')+'</div>';
  }
  return h;
}

const imgUrlCache=new Map();
async function resolveImages(){
  const chips=$$('#msgs [data-fpath]');
  if(!chips.length)return;
  const tx=db.transaction('files','readonly'),st=tx.objectStore('files');
  await Promise.all(chips.map(async chip=>{
    const p=chip.dataset.fpath;let u=imgUrlCache.get(p);
    if(!u){
      try{
        const rec=await R(st.get(p));
        if(!rec||!rec.blob)return;
        u=URL.createObjectURL(rec.blob);
        if(imgUrlCache.has(p)){URL.revokeObjectURL(u);u=imgUrlCache.get(p)}
        else imgUrlCache.set(p,u);
      }catch(_){return}
    }
    const img=document.createElement('img');
    img.className='att-img';img.src=u;img.loading='lazy';img.decoding='async';
    img.alt=(chip.querySelector('.fn')||{}).textContent||'图片';
    chip.replaceWith(img);
  }));
}


const IC={
  ds:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.8 11.4c-.6-.4-1.5-.3-2.2.2-.5.4-.9.9-1.2 1.4-.3-2.6-2-5-4.7-6.2-2.7-1.2-6-1-8.5.6-.7.4-1.3.9-1.8 1.5-.3-.5-.8-1-1.4-1.2-.5-.2-.9.1-.8.6.2.8.7 1.6 1.3 2.2-.4 1-.6 2.1-.4 3.2.4 2.8 2.6 5.2 5.7 6.1 2.9.8 6.4.4 8.7-1.4 1-.8 1.8-1.9 2.2-3.1.8-.4 1.6-1 2.3-1.8.4-.5.4-1.6-.2-2.1zm-11.2 3.1c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2z"/></svg>`,
  search:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  globe:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  atom:`<svg class="th-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(35 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-35 12 12)"/></svg>`,
  chev:`<svg class="chv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>`,
  cp:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>`,
  src:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  inf:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>`
};

function avatarFor(model){
  const s=String(model||'');
  if(!s||/deepseek/i.test(s))return{cls:'ds',html:IC.ds,name:'DeepSeek'};
  if(/claude/i.test(s))return{cls:'other-ai',html:'C',name:s};
  if(/gpt|o1|o3|o4|chatgpt/i.test(s))return{cls:'other-ai',html:'G',name:s};
  return{cls:'other-ai',html:'AI',name:s};
}

function renderStepsHtml(m,i){
  const steps=m.steps||[];
  if(!steps.length&&!(m.refs&&m.refs.length)&&!(m.stages&&m.stages.length>1))return'';
  const out=[];

  if(m.stages&&m.stages.length>1){
    const KN={think:'思考',search:'搜索',open:'抓取',find:'页内查找',image_search:'图搜',response:'回答',tip:'提示',template:'模板替换'};
    const strip=m.stages.map(g=>`步骤 ${g.n}：${g.kinds.map(k=>KN[k]||k).join(' · ')}`).join(' ｜ ');
    out.push(`<div class="stage-strip">步骤 ${m.stages.length} 个：${esc(strip)}</div>`);
  }
  const sb=st=>st.stage?`<span class="stage-badge">步骤 ${st.stage}</span>`:'';
  let hasSearchPill=false;
  for(const st of steps){
    if(st.type==='search'){
      hasSearchPill=true;
      const lbl=(st.deep?'已深度搜索':'已搜索')+(st.cnt?` ${st.cnt} 个网页`:'网页')+(st.st&&st.st!=='FINISHED'?`（${st.st}）`:'');
      const qhtml=st.qs&&st.qs.length?'<span class="qtags">'+st.qs.slice(0,3).map(q=>`<span class="qtag" title="${esc(q)}">${esc(q)}</span>`).join('')+'</span>':'';
      out.push(`<div class="step-pill open-src" data-mi="${i}">${IC.search}<span>${lbl}</span>${sb(st)}${qhtml}${m.refs&&m.refs.length?'<span class="go-src">来源 ›</span>':''}</div>`);
    }else if(st.type==='open'){
      if(st.placeholder){
        out.push(`<div class="link-row">${IC.globe}<span>步骤边界占位（TOOL_OPEN，url 为 null，不指向任何页面）</span>${sb(st)}</div>`);
      }
      for(const p of st.pages){
        const su=safeUrl(p.url);
        out.push(`<div class="link-row">${IC.globe}<span>已打开网页：</span>${su?`<a href="${esc(su)}" target="_blank" rel="noopener noreferrer">${esc(p.title||su)}</a>`:esc(p.title)}<span class="enc-note">（正文未包含在导出中）</span>${(st.enc||p.enc)?'<span class="enc-note">（正文已加密，无密钥无法解密）</span>':''}${sb(st)}</div>`);
      }
    }else if(st.type==='tool_call'){
      const argTxt=typeof st.args==='string'?st.args:JSON.stringify(st.args);
      out.push(`<div class="link-row">${IC.search}<span>工具调用：<code>${esc(st.name)}</code>${argTxt?` <code title="${esc(argTxt)}">${esc(argTxt.length>200?argTxt.slice(0,200)+'…':argTxt)}</code>`:''}</span>${sb(st)}</div>`);
    }else if(st.type==='image_search'){
      out.push(`<div class="link-row">${IC.search}<span>图片搜索${st.q?`：<code>${esc(st.q)}</code>`:''}（图片本体不在导出中，提取的信息在相邻的思考里）</span>${sb(st)}</div>`);
    }else if(st.type==='find'){
      out.push(`<div class="link-row">${IC.search}<span>页内查找：${st.empty?'导出中无内容':`<code>${esc(st.t)}</code>`}</span>${sb(st)}</div>`);
    }else if(st.type==='think'){
      const lbl=st.sec?`已深度思考（用时 ${st.sec} 秒）`:'深度思考过程';
      out.push(`<details class="ds-think"${expandAllThink?' open':''}><summary>${IC.atom}<span>${lbl}</span>${sb(st)}${IC.chev}</summary><div class="ds-think-body md-body">${fmtMd(st.t,m.refs||[],i)}</div></details>`);
    }else if(st.type==='tip'){
      const kind=st.kind==='CONTENT_RISK'?'内容风险提示：':st.kind==='PARTIAL_FILE_READ'?'部分读取文件：':'';
      out.push(`<div class="st-alert warn">${kind}${esc(st.t)}</div>`);
    }
  }
  if(!hasSearchPill&&m.refs&&m.refs.length){
    out.unshift(`<div class="step-pill open-src" data-mi="${i}">${IC.search}<span>参考了 ${m.refs.length} 个网络来源</span><span class="go-src">查看 ›</span></div>`);
  }
  return `<div class="ds-steps">${out.join('')}</div>`;
}


function renderTurnMeta(m){
  const parts=[];
  if(m.tok&&m.tok.total_tokens!=null)parts.push(`Token ${m.tok.total_tokens}`);
  else if(m.tok&&m.tok.output_tokens!=null)parts.push(`输出 ${m.tok.output_tokens}`);
  const sec=(m.steps||[]).filter(s=>s.type==='think'&&s.sec).reduce((a,x)=>a+x.sec,0);
  if(sec)parts.push(`思考 ${sec}s`);
  if(!parts.length)return'';
  return `<div class="turn-meta">${parts.join(' · ')}</div>`;
}

function renderNavRail(){
  const rail=$('#nav-rail');if(!rail)return;
  const rounds=[];
  curMsgs.forEach((m,i)=>{if(m.r==='user')rounds.push({i,t:(m.t||'').replace(/\s+/g,' ').slice(0,60)})});
  rail.style.display=rounds.length>=3?'':'none';
  rail.innerHTML=rounds.map((r,n)=>`<button class="nav-dot" data-i="${r.i}" title="第 ${n+1} 轮：${esc(r.t||'（附件消息）')}"></button>`).join('');
}

let scrollRaf=false;

let msgIdxFor=null,msgIdxByNid=null,progRoundOf=null,progTotal=0,progLastCur=-1;
function ensureMsgIndex(){
  if(msgIdxFor===curMsgs)return;
  msgIdxFor=curMsgs;msgIdxByNid=new Map();progRoundOf=new Array(curMsgs.length);
  let t=0;
  for(let i=0;i<curMsgs.length;i++){const m=curMsgs[i];if(m.nid!=null&&!msgIdxByNid.has(m.nid))msgIdxByNid.set(m.nid,m);if(m.r==='user')t++;progRoundOf[i]=t}
  progTotal=t;progLastCur=-1;
}
function updateReadProgress(){
  const msgs=$('#msgs');if(!msgs||!curMsgs.length)return;
  ensureMsgIndex();
  const rect=msgs.getBoundingClientRect();
  let cur=0;
  for(const t of $$('#msgs .turn')){const r=t.getBoundingClientRect();if(r.bottom>rect.top+1){cur=+t.dataset.i||0;break}}
  const el=$('#rd-prog');if(el)el.textContent=progTotal?`第 ${progRoundOf[cur]||1} / ${progTotal} 轮`:'';
  if(cur!==progLastCur){progLastCur=cur;$$('#nav-rail .nav-dot').forEach(d=>d.classList.toggle('on',+d.dataset.i===cur))}
}

let hist=[],hi=-1;
function pushHist(){
  const msgs=$('#msgs');if(!msgs)return;
  const st=msgs.scrollTop;
  if(hi>=0&&hist[hi]===st)return;
  hist=hist.slice(0,hi+1);hist.push(st);if(hist.length>50)hist.shift();hi=hist.length-1;
  updateHistBtns();
}
function updateHistBtns(){
  const b=$('#hist-back'),f=$('#hist-fwd');
  if(b)b.disabled=hi<=0;if(f)f.disabled=hi<0||hi>=hist.length-1;
}

async function openConv(id){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  curId=id;
  const m=meta.find(x=>x.id===id);
  let rec;
  if(m&&m.src==='opfs'){

    const idx=await opfsReadIndex();
    const ent=idx.find(x=>x.id===id);
    if(!ent){$('#st').textContent='未在索引里找到该对话，请重新导入';return}
    const d=await opfsDir();
    const dh=await d.getFileHandle('data.bin');
    const slice=(await dh.getFile()).slice(ent.off,ent.off+ent.len);
    const r0=procBatch([await slice.text()]);
    if(!r0.length||r0[0].k!=='c'){$('#st').textContent='该对话解析失败（可能是导入中途写入不完整），请重新导入';return}
    const c=r0[0].c;
    rec={id,msgs:c.tree?null:c.msgs,tree:c.tree||null};
    curSrc='opfs';curOff=ent.off;curLen=ent.len;
    const mdl=convStats(c).model;
    const nn=c.n||(c.msgs?c.msgs.length:0),nt=c.time||m.time;
    Object.assign(m,{n:nn,model:mdl,time:nt});prepMeta(m);

    if(ent.n!==nn||ent.time!==nt){Object.assign(ent,{n:nn,time:nt});opfsWriteIndex().catch(()=>{})}
  }else{
    rec=await R(db.transaction('convs').objectStore('convs').get(id));
    if(!rec){$('#st').textContent='未找到该对话记录';return}
    curSrc='';curOff=null;curLen=null;
  }
  curRec=rec;curSel={};
  curMsgs=rec.tree?pathMsgs(rec.tree,curSel):rec.msgs;

  if(curMsgs.length>300){viewOffset=curMsgs.length-300;pendingBottom=true}
  else{viewOffset=0;pendingAnchor={nid:'',i:'',off:0,top:0}}
  limit=300;
  $('#ct').textContent=m?m.title:'未命名对话';
  $('#ct').title=$('#ct').textContent;
  $('#c-mdl').textContent=(m&&m.model)?m.model:'';
  $('#app').classList.add('open');
  $('#flt-nav').hidden=false;
  closeDrawer();
  const sq=$('#q').value.trim();
  $('#cq').value=(sq&&qmode==='f'&&contentHits&&contentHits.has(id))?sq:'';
  drawChat(true);

  $$('#list .it.on').forEach(el=>el.classList.remove('on'));
  const _it=$('#list .it[data-id="'+id+'"]');
  if(_it)_it.classList.add('on');
  saveLast();
}


let pendingScrollNid=null,pendingAnchor=null,pendingJumpToHit=false,pendingBottom=false,pendingSwitchOff=null,pendingNoRealign=false;
function captureAnchor(){
  const msgs=$('#msgs');if(!msgs)return null;
  const rect=msgs.getBoundingClientRect();
  for(const t of $$('#msgs .turn')){
    const r=t.getBoundingClientRect();
    if(r.bottom>rect.top+1&&r.top<rect.bottom)return{nid:t.dataset.n||'',i:t.dataset.i||'',off:r.top-rect.top};
  }
  return{nid:'',i:'',off:0,top:msgs.scrollTop};
}
function setScrollInstant(msgs,top){
  const prev=msgs.style.scrollBehavior;msgs.style.scrollBehavior='auto';
  msgs.scrollTop=top;
  requestAnimationFrame(()=>{msgs.style.scrollBehavior=prev});
}
function restoreAnchor(anchor){
  const msgs=$('#msgs');if(!msgs||!anchor)return;
  let el=null;
  if(anchor.nid)el=$(`#msgs .turn[data-n="${CSS.escape(anchor.nid)}"]`);
  if(!el&&anchor.i)el=$(`#msgs .turn[data-i="${CSS.escape(anchor.i)}"]`);
  if(el){
    const off=el.getBoundingClientRect().top-msgs.getBoundingClientRect().top;
    setScrollInstant(msgs,msgs.scrollTop+off-anchor.off);
  }else if(anchor.top!=null){
    setScrollInstant(msgs,anchor.top);
  }
}


function scrollTurnTo(nid,off){
  const msgs=$('#msgs');if(!msgs)return;
  const el=$(`#msgs .turn[data-n="${CSS.escape(nid)}"]`);
  if(!el)return;
  const cur=el.getBoundingClientRect().top-msgs.getBoundingClientRect().top;
  setScrollInstant(msgs,msgs.scrollTop+cur-(off==null?0:off));
}

function captureSwitchOff(nid){
  const msgs=$('#msgs');if(!msgs||!curRec||!curRec.tree)return null;
  const node=curRec.tree.nodes[nid];if(!node)return null;
  const parent=node.p||'@@root',oldId=curSel[parent];
  if(!oldId)return null;
  const el=$(`#msgs .turn[data-n="${CSS.escape(oldId)}"]`);
  if(!el)return null;
  return el.getBoundingClientRect().top-msgs.getBoundingClientRect().top;
}
function drawChat(jumpToHit){
  codeRegistry=[];
  const lim=limit;
  const start=viewOffset,end=Math.min(curMsgs.length,start+lim);
  const o=[];let day='';

  const swHtml=bp=>bp?`<span class="sw" data-p="${esc(bp.p)}"><button class="sw-prev" data-d="-1"${bp.bi<=0?' disabled':''} aria-label="上一个">‹</button><button class="sw-lab">${bp.bi+1} / ${bp.bn}</button><button class="sw-next" data-d="1"${bp.bi>=bp.bn-1?' disabled':''} aria-label="下一个">›</button></span>`:'';
  if(viewOffset>0)o.push(`<div class="it" id="mm-earlier" style="text-align:center;color:var(--acc);font-weight:500">显示更早的消息（还有 ${viewOffset} 条，点击加载 +300）</div>`);
  for(let i=start;i<end;i++){
    const m=curMsgs[i];
    const bp=(curRec&&curRec.tree&&m.bn>1)?{p:m.pid,bi:m.bi,bn:m.bn}:null;
    if(m.ts){
      const d=dk(m.ts);
      if(d!==day){day=d;o.push(`<div class="dsep"><span>${d}</span></div>`)}
    }
    const dt=m.ts?new Date(m.ts).toLocaleString():'';
    if(m.r==='user'){
      o.push(`<div class="turn" data-i="${i}" data-n="${esc(m.nid||'')}">
        <div class="m user"><div class="bub" title="${esc(dt)}">${renderFilesHtml(m.files)}${esc(m.t)}</div></div>
        <div class="act user"><button class="ic cpb" data-c="${i}">${IC.cp}<span>复制</span></button>${swHtml(bp)}${dt?`<span class="act-ts">${esc(dt.split(' ')[1]||dt)}</span>`:''}</div>
      </div>`);
    }else if(m.r==='assistant'){
      const av=avatarFor(m.model);
      const bodyHtml=fmtMd(m.t,m.refs||[],i);
      const tmplHtml=m.tmpl?`<div class="st-alert ${m.isErr?'err':'warn'}">${fmtMd(m.tmpl,m.refs||[],i)}</div>`:'';
      const stHtml=m.st&&!m.tmpl?`<div class="st-alert warn">生成状态：${esc(m.st)}</div>`:'';
      const refsCnt=(m.refs||[]).length;
      const infHtml=renderTokenInfo(m);
      o.push(`<div class="turn" data-i="${i}" data-n="${esc(m.nid||'')}">
        <div class="m assistant">
          <div class="av ${av.cls}" title="${esc(av.name)}">${av.html}</div>
          <div class="a-wrap">
            <div class="a-head"><div class="av ${av.cls}" style="width:22px;height:22px;margin:0">${av.html}</div><span>${esc(av.name)}</span></div>
            ${renderFilesHtml(m.files)}
            ${renderStepsHtml(m,i)}
            <div class="md-body">${bodyHtml}${tmplHtml}${stHtml}</div>
            <div class="act">
              <button class="ic cpb" data-c="${i}">${IC.cp}<span>复制</span></button>
              ${swHtml(bp)}
              ${refsCnt?`<button class="ic open-src" data-mi="${i}">${IC.src}<span>来源 ${refsCnt}</span></button>`:''}
              ${infHtml?`<button class="ic inf">${IC.inf}</button>`:''}
            </div>
            ${infHtml}
            ${renderTurnMeta(m)}
          </div>
        </div>
      </div>`);
    }else{
      o.push(`<div class="turn" data-i="${i}" data-n="${esc(m.nid||'')}"><div class="m other"><div class="bub md-body">${fmtMd(m.t,m.refs||[],i)}</div></div>${bp?`<div class="act">${swHtml(bp)}</div>`:''}</div>`);
    }
  }
  if(end<curMsgs.length){
    o.push(`<div class="it" id="mm" style="text-align:center;color:var(--acc);font-weight:500">显示更多（还有 ${curMsgs.length-end} 条，点击加载 +300）</div>`);
  }
  $('#msgs').innerHTML=`<div class="chat-col">${o.join('')}</div><div style="height:66px;flex:none"></div>`;
  rebuildCodeRegistry();
  renderNavRail();
  renderMm();
  renderLazyBlocks();
  const anchor=pendingAnchor,target=pendingScrollNid,swOff=pendingSwitchOff,jump=pendingJumpToHit||jumpToHit,noRealign=pendingNoRealign;
  pendingAnchor=null;pendingScrollNid=null;pendingSwitchOff=null;pendingJumpToHit=false;pendingNoRealign=false;

  if(target)scrollTurnTo(target,swOff);
  else if(anchor)restoreAnchor(anchor);
  let p;try{p=resolveImages()}catch(_){p=Promise.resolve()}
  Promise.resolve(p).catch(()=>{}).then(()=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(target)scrollTurnTo(target,swOff);
      else if(anchor)restoreAnchor(anchor);

      const jumped=applyInChatHighlight(jump);
      if(pendingBottom){pendingBottom=false;if(!jumped)setScrollInstant($('#msgs'),$('#msgs').scrollHeight)}
      updateReadProgress();

      const msgs=$('#msgs');if(!msgs)return;
      const st=msgs.scrollTop;
      setTimeout(()=>{if(noRealign)return;if(msgs.scrollTop===st){if(target)scrollTurnTo(target,swOff);else if(anchor)restoreAnchor(anchor)}},800);
    }));
  });
}


function switchToNode(nid){
  if(!curRec||!curRec.tree||!curRec.tree.nodes[nid])return false;

  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  const tr=curRec.tree,sel={};let k=nid,g=0;
  pendingSwitchOff=captureSwitchOff(nid);
  if(pendingSwitchOff==null){pendingAnchor=captureAnchor();pendingScrollNid=null}
  else pendingScrollNid=nid;
  while(k&&tr.nodes[k]&&g++<1e5){
    const p=tr.nodes[k].p||'@@root';
    sel[p]=k;
    k=tr.nodes[k].p;
  }
  curSel=sel;curMsgs=pathMsgs(tr,curSel);
  ensureVisible(nid);
  drawChat(false);
  return true;
}

function unwrapMarks(root){
  for(const m of [...root.querySelectorAll('mark[data-hl]')]){
    const p=m.parentNode;
    p.replaceChild(document.createTextNode(m.textContent),m);
    p.normalize();
  }
}
function applyInChatHighlight(jump){
  const root=$('#msgs');
  unwrapMarks(root);
  const q=$('#cq').value.trim();

  if(!q){$('#cq-cnt').textContent='';return false}
  if(cqQ!==q||cqMsgs!==curMsgs)cqScan(q);
  const tks=q.split(/\s+/).filter(Boolean).map(reEsc);
  if(!tks.length){$('#cq-cnt').textContent='';return false}
  const re=new RegExp('('+tks.join('|')+')','gi');
  const targets=$$('#msgs .user .bub, #msgs .md-body, #msgs .cbk pre code, #msgs .m.other .bub');
  for(const el of targets){
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{
      acceptNode(nd){
        if(!nd.nodeValue||!nd.nodeValue.trim())return NodeFilter.FILTER_REJECT;
        if(nd.parentElement.closest('.katex, .mm-wrap, button.cite, script, style'))return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes=[];let n;while((n=w.nextNode()))nodes.push(n);
    for(const tn of nodes){
      const val=tn.nodeValue;
      re.lastIndex=0;
      if(!re.test(val))continue;
      re.lastIndex=0;
      const frag=document.createDocumentFragment();
      let last=0,m;
      while((m=re.exec(val))){
        if(m.index>last)frag.appendChild(document.createTextNode(val.slice(last,m.index)));
        const mk=document.createElement('mark');mk.dataset.hl='1';mk.textContent=m[0];
        frag.appendChild(mk);
        const det=tn.parentElement.closest('details.ds-think');
        if(det)det.open=true;
        last=m.index+m[0].length;
      }
      if(last<val.length)frag.appendChild(document.createTextNode(val.slice(last)));
      tn.parentNode.replaceChild(frag,tn);
    }
  }
  if(jump)return go(1);
  return false;
}

let cqHits=[],cqMi=-1,cqQ='',cqMsgs=null,cqTree=null;
function cqScan(q){
  const tks=q.trim().toLowerCase().split(/\s+/).filter(Boolean);

  if(curRec&&curRec.tree){
    const tr=curRec.tree;
    if(cqQ===q&&cqTree===tr)return;
    cqQ=q;cqTree=tr;cqMsgs=curMsgs;cqHits=[];cqMi=-1;
    if(!tks.length){$('#cq-cnt').textContent='';return}
    const stack=kids(tr,'@@root').slice().reverse();
    while(stack.length){
      const id=stack.pop(),node=tr.nodes[id];
      if(!node)continue;
      for(const m of node.m){
        const s=msgSearchText(m).toLowerCase();
        if(tks.every(t=>s.includes(t)))cqHits.push({m,nid:id});
      }
      const ch=kids(tr,id);
      for(let i=ch.length-1;i>=0;i--)stack.push(ch[i]);
    }
    $('#cq-cnt').textContent=cqHits.length?`共 ${cqHits.length} 条`:'0 条';
    return;
  }

  if(cqQ===q&&cqMsgs===curMsgs)return;
  cqQ=q;cqMsgs=curMsgs;cqTree=null;cqHits=[];cqMi=-1;
  if(!tks.length){$('#cq-cnt').textContent='';return}
  for(const m of curMsgs){
    const s=msgSearchText(m).toLowerCase();
    if(tks.every(t=>s.includes(t)))cqHits.push(m);
  }
  $('#cq-cnt').textContent=cqHits.length?`共 ${cqHits.length} 条`:'0 条';
}
function go(d){
  const q=$('#cq').value.trim();
  if(!q)return false;
  if(cqQ!==q||cqMsgs!==curMsgs)cqScan(q);
  if(!cqHits.length)return false;
  pushHist();
  cqMi=(cqMi+d+cqHits.length)%cqHits.length;
  const hit=cqHits[cqMi],hm=hit.m||hit;

  if(curRec&&curRec.tree&&curMsgs.indexOf(hm)<0&&curRec.tree.nodes[hit.nid]){
    pendingNoRealign=true;
    switchToNode(hit.nid);
  }
  const idx=curMsgs.indexOf(hm);
  if(idx<0)return false;
  if(idx<viewOffset||idx>=viewOffset+limit){viewOffset=Math.max(0,idx-5);limit=300;drawChat(false)}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const el=$(`#msgs .turn[data-i="${idx}"]`);
    if(el)el.scrollIntoView({block:'center',behavior:'smooth'});
    $$('#msgs mark[data-hl].cur').forEach(m=>m.classList.remove('cur'));
    const turn=$(`#msgs .turn[data-i="${idx}"]`);
    if(turn){const m0=turn.querySelector('mark[data-hl]');if(m0)m0.classList.add('cur')}
    $('#cq-cnt').textContent=`${cqMi+1}/${cqHits.length} 条`;
  }));

  setTimeout(()=>{
    const turn=$(`#msgs .turn[data-i="${idx}"]`);
    if(turn&&!turn.querySelector('mark[data-hl].cur')){const m0=turn.querySelector('mark[data-hl]');if(m0)m0.classList.add('cur')}
  },120);
  return true;
}


window.__onLib=()=>{
  if(curId==null||!curMsgs.length)return;
  renderLazyBlocks();renderMm();
};


function openSourcesDrawer(msgIdx,focusRefIdx=-1){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  $('#ctip').style.display='none';
  const m=curMsgs[msgIdx];if(!m)return;
  const refs=m.refs||[],qs=(m.steps||[]).flatMap(s=>s.qs||[]);
  $('#dr-tit').textContent=`参考来源 (${refs.length})`;
  let h='';
  if(qs.length){
    h+='<div class="src-q">'+qs.map(q=>`<span>🔍 ${esc(q)}</span>`).join('')+'</div>';
  }
  h+=refs.map((r,i)=>{
    const su=safeUrl(r.url),num=r.cite_index!=null?r.cite_index:(i+1);
    const domain=su?su.replace(/^https?:\/\/(www\.)?/,'').split('/')[0]:(r.site_name||'');
    const tag=su?'a':'div';
    const attrs=su?`href="${esc(su)}" target="_blank" rel="noopener noreferrer"`:'';
    return `<${tag} class="src-card" data-ri="${i}" ${attrs}>
      <div class="src-top">${r.site_icon?`<img class="src-ic" src="${esc(safeUrl(r.site_icon)||'')}" alt="" onerror="this.remove()">`:''}<span class="src-num">${num}</span><span>${esc(r.site_name||domain||'来源')}</span>${r.published_at?`<span>· ${esc(String(r.published_at).slice(0,10))}</span>`:''}</div>
      <div class="src-tit">${esc(r.title||su||'未知网页')}</div>
      ${(r.snippet||r.cited_text)?`<div class="src-sn">${esc(r.snippet||r.cited_text)}</div>`:''}
    </${tag}>`;
  }).join('')||'<div class="empty"><p>无详细来源条目</p></div>';
  $('#dr-body').innerHTML=h;
  $('#dr-search-wrap').hidden=false;
  resetWinSearch($('#dr-q'),$('#dr-body'),'.src-card');
  $('#drawer').classList.add('open');
  if(focusRefIdx>=0){
    const card=$(`#dr-body .src-card[data-ri="${focusRefIdx}"]`);
    if(card){
      card.scrollIntoView({block:'center',behavior:'smooth'});
      card.classList.add('flash');
      setTimeout(()=>card.classList.remove('flash'),1600);
    }
  }
}
function openPreviewDrawer(cidx){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  $('#ctip').style.display='none';
  const item=codeRegistry[cidx];if(!item)return;
  const low=item.lang.toLowerCase();
  $('#dr-tit').textContent=(low==='svg'||low==='xml')?'SVG 图形预览':'HTML 沙盒预览';
  $('#dr-search-wrap').hidden=true;
  const body=$('#dr-body');
  if(low==='svg'||(low==='xml'&&/<svg[\s>]/i.test(item.code))){
    body.innerHTML=`<img class="pv-svg" alt="SVG Preview" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.code)}">`;
  }else{
    body.innerHTML=`<iframe class="pv-frame" sandbox="allow-scripts" srcdoc="${esc(item.code).replace(/"/g,'&quot;')}"></iframe><p style="font-size:12px;color:var(--mut);margin-top:8px">已启用沙盒隔离渲染（仅运行前端演示脚本，无法访问本地数据）</p>`;
  }
  $('#drawer').classList.add('open');
}
function closeDrawer(){$('#drawer').classList.remove('open')}
$('#dr-x').onclick=closeDrawer;


const ctip=$('#ctip');
$('#msgs').addEventListener('mouseover',e=>{
  const b=e.target.closest('button.cite');
  if(!b){ctip.style.display='none';return}
  const m=curMsgs[+b.dataset.mi],r=m&&m.refs&&m.refs[+b.dataset.ri];
  if(!r)return;
  ctip.querySelector('b').textContent=r.title||r.url||'参考来源';
  ctip.querySelector('small').textContent=(r.site_name||r.url||'').slice(0,80);
  const rc=b.getBoundingClientRect();
  ctip.style.display='block';
  ctip.style.left=Math.min(window.innerWidth-316,Math.max(12,rc.left))+'px';
  ctip.style.top=(rc.top>90?rc.top-ctip.offsetHeight-8:rc.bottom+8)+'px';
});
$('#msgs').addEventListener('mouseout',e=>{
  if(e.target.closest('button.cite'))ctip.style.display='none';
});


const winIdx=new WeakMap();
function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}}
function filterWinList(listEl,itemSel,q){
  if(!listEl)return 0;
  const tks=String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const els=[...listEl.querySelectorAll(itemSel)];
  let idx=winIdx.get(listEl);

  if(!idx||idx.els.length!==els.length||els.some(e=>!idx.set.has(e))){
    idx={els,set:new Set(els),rows:els.map((el,i)=>{if(el.dataset.winIdx==null)el.dataset.winIdx=String(i);return{el,idx:+el.dataset.winIdx,text:el.textContent.toLowerCase()}})};
    winIdx.set(listEl,idx);
  }
  listEl.querySelectorAll('.win-nores').forEach(n=>n.remove());
  const rank=(text)=>{
    let sc=0;
    for(const t of tks){
      if(text===t)sc+=4;
      else if(text.startsWith(t))sc+=3;
      else if(new RegExp(`(^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\$&')}`,'u').test(text))sc+=2;
      else if(text.includes(t))sc+=1;
      else return -1;
    }
    return sc;
  };
  let shown=0;
  const visible=[],failing=[];
  for(const row of idx.rows){
    const r=!tks.length?0:rank(row.text);
    if(r<0){failing.push(row);continue}
    row.el.style.display='';shown++;visible.push({row,r});
  }
  for(const row of failing){row.el.style.display='none';row.el.removeAttribute('data-fz')}

  visible.sort((a,b)=>(b.r-a.r)||(a.row.idx-b.row.idx));
  for(const v of visible)listEl.appendChild(v.row.el);
  if(!shown&&els.length){
    const d=document.createElement('div');d.className='win-nores';d.textContent='本窗口内没有匹配的条目';
    listEl.appendChild(d);
  }
  return shown;
}
function resetWinSearch(inputEl,listEl,itemSel){if(inputEl)inputEl.value='';filterWinList(listEl,itemSel,'')}
$('#bm-q').addEventListener('input',debounce(e=>filterWinList($('#bl'),'.bi',e.target.value),60));
$('#om-q').addEventListener('input',debounce(e=>filterWinList($('#ol'),'.bi',e.target.value),60));
$('#dr-q').addEventListener('input',debounce(e=>filterWinList($('#dr-body'),'.src-card',e.target.value),60));


function attachFastScroll(box){
  if(!box||box._fs)return;box._fs=true;
  const wrap=box.parentElement;if(!wrap)return;
  if(getComputedStyle(wrap).position==='static')wrap.style.position='relative';
  const th=document.createElement('div');
  th.className='fs-thumb';th.setAttribute('aria-hidden','true');
  wrap.appendChild(th);
  let dragging=false,startY=0,startOff=0;
  function geom(){
    const r=box.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
    if(!r.height)return null;
    const st=box.scrollTop,sh=box.scrollHeight,ch=box.clientHeight;
    if(sh<=ch+1){th.style.display='none';return null}
    th.style.display='block';
    const trackTop=r.top-wr.top,trackH=r.height;
    const thumbH=Math.max(48,trackH*ch/sh),maxOff=trackH-thumbH;
    const off=maxOff*(st/(sh-ch));
    th.style.top=(trackTop+off)+'px';
    th.style.height=thumbH+'px';
    return{trackTop,trackH,thumbH,maxOff,sh,ch};
  }
  box.addEventListener('scroll',()=>{if(!dragging)geom()},{passive:true});
  new ResizeObserver(()=>geom()).observe(box);
  new MutationObserver(()=>requestAnimationFrame(geom)).observe(box,{childList:true});
  th.addEventListener('pointerdown',e=>{
    e.preventDefault();
    const g=geom();if(!g)return;
    dragging=true;startY=e.clientY;
    startOff=g.maxOff*(box.scrollTop/(g.sh-g.ch));
    try{th.setPointerCapture(e.pointerId)}catch(_){}
    th.classList.add('drag');
  });
  th.addEventListener('pointermove',e=>{
    if(!dragging)return;
    const g=geom();if(!g)return;
    let off=startOff+(e.clientY-startY);
    off=Math.max(0,Math.min(g.maxOff,off));
    box.scrollTop=off/g.maxOff*(g.sh-g.ch);
    geom();
  });
  const end=()=>{dragging=false;th.classList.remove('drag')};
  th.addEventListener('pointerup',end);
  th.addEventListener('pointercancel',end);
  box._fsGeom=geom;
  geom();
}

attachFastScroll($('#list'));
attachFastScroll($('#bl'));
attachFastScroll($('#tl'));
attachFastScroll($('#ol'));
attachFastScroll($('#mon-list'));
function ensureVisible(nid){
  const idx=curMsgs.findIndex(m=>m.nid===nid);
  if(idx<0)return;
  if(idx<viewOffset||idx>=viewOffset+limit)viewOffset=Math.max(0,idx-5);
}
function pickBranch(p,id){

  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();

  pendingSwitchOff=captureSwitchOff(id);

  if(pendingSwitchOff==null){pendingAnchor=captureAnchor();pendingScrollNid=null}
  else pendingScrollNid=id;
  curSel[p]=id;curMsgs=pathMsgs(curRec.tree,curSel);
  ensureVisible(id);
  drawChat(false);
  saveLast();
}

function swStep(p,d){
  if(!curRec||!curRec.tree)return false;
  const ch=kids(curRec.tree,p);
  if(!ch.length)return false;

  const bi0=ch.indexOf(curSel[p]);
  const bi=bi0<0?0:bi0;
  const ni=Math.max(0,Math.min(ch.length-1,bi+d));
  if(ni===bi)return false;
  pickBranch(p,ch[ni]);
  return true;
}
let swHoldT=null,swHoldI=null,swLong=false;
$('#msgs').addEventListener('pointerdown',e=>{
  const btn=e.target.closest('.sw-prev,.sw-next');
  if(!btn||btn.disabled||!curRec||!curRec.tree)return;

  const p=btn.closest('.sw').dataset.p,d=+btn.dataset.d;
  swLong=false;
  swHoldT=setTimeout(()=>{swLong=true;swStep(p,d);swHoldI=setInterval(()=>{if(!swStep(p,d)){clearInterval(swHoldI);swHoldI=null}},160)},450);
  const stop=tap=>{
    clearTimeout(swHoldT);clearInterval(swHoldI);swHoldT=swHoldI=null;
    document.removeEventListener('pointerup',up);
    document.removeEventListener('pointercancel',cancel);
    if(tap&&!swLong)swStep(p,d);
  };
  const up=()=>stop(true),cancel=()=>stop(false);
  document.addEventListener('pointerup',up);
  document.addEventListener('pointercancel',cancel);
});

function branchPathLen(tr,id){
  let len=0,cur=id,g=0;
  while(cur&&tr.nodes[cur]&&g++<1e5){
    len+=tr.nodes[cur].m.length;
    const ch=kids(tr,cur);
    cur=ch.length?ch[ch.length-1]:null;
  }
  return len;
}
function openBranchModal(p){

  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  const tr=curRec.tree,ch=kids(tr,p),cm=curMsgs.find(m=>m.pid===p);
  const sn=(a,r)=>{const x=a.find(y=>y.r===r);return x?x.t.replace(/\s+/g,' ').slice(0,60):''};
  $('#bl').innerHTML=ch.map((id,n)=>{
    const a=tr.nodes[id].m,t=a[0]&&a[0].ts;
    return `<div class="bi${cm&&cm.nid===id?' on':''}" data-id="${esc(id)}"><b>分支 ${n+1} · 共 ${branchPathLen(tr,id)} 条消息${t?' · '+new Date(t).toLocaleString():''}</b><small>用户：${esc(sn(a,'user')||'（继承上文）')}</small><small>回答：${esc(sn(a,'assistant'))}</small></div>`;
  }).join('');
  $('#bl').dataset.p=p;
  resetWinSearch($('#bm-q'),$('#bl'),'.bi');
  $('#bm').classList.add('open');
  requestAnimationFrame(()=>{const b=$('#bl');if(b&&b._fsGeom)b._fsGeom()});
}
$('#bm').onclick=e=>{
  if(e.target.id==='bm'||e.target.id==='bx'){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#bm').classList.remove('open');return}
  const b=e.target.closest('.bi');
  if(b){$('#bm').classList.remove('open');pickBranch($('#bl').dataset.p,b.dataset.id)}
};


let treeDiffOnly=false;
function treeLeaves(tr){
  const out=[];
  const visit=(nid)=>{const ch=kids(tr,nid);if(!ch.length){out.push(nid);return}for(const c of ch)visit(c)};
  for(const r of kids(tr,'@@root'))visit(r);
  return out;
}
function leafSel(tr,leaf){
  const sel={};let cur=leaf,g=0;
  while(cur&&tr.nodes[cur]&&g++<1e5){
    const node=tr.nodes[cur];
    sel[node.p||'@@root']=cur;
    cur=node.p==='@@root'?null:node.p;
  }
  return sel;
}
function pathDiff(curPath,leafPath){
  let common=0;
  while(common<curPath.length&&common<leafPath.length&&curPath[common].nid===leafPath[common].nid)common++;
  let forkRound=0;for(let i=0;i<common;i++)if(curPath[i].r==='user')forkRound++;
  return{common,forkRound,suffix:leafPath.slice(common)};
}
function renderTreeModal(reset){
  const tr=curRec&&curRec.tree;
  const tl=$('#tl');
  if(!tr){tl.innerHTML='<div class="empty"><p>本对话没有分支，只有一条主线。</p></div>';return}
  const curLeaf=curMsgs.length?curMsgs[curMsgs.length-1].nid:null;
  const leaves=treeLeaves(tr);
  tl.innerHTML=leaves.map((leaf,n)=>{
    const path=pathMsgs(tr,leafSel(tr,leaf));
    const rounds=path.filter(m=>m.r==='user').length;
    const firstU=path.find(m=>m.r==='user');
    const lastA=[...path].reverse().find(m=>m.r==='assistant');
    const tok=path.reduce((a,m)=>a+((m.tok&&m.tok.total_tokens)||0),0);
    const isCur=leaf===curLeaf;
    const sn=(t)=>t?t.replace(/\s+/g,' ').slice(0,60):'';
    let body='';
    if(treeDiffOnly){
      const d=pathDiff(curMsgs,path);

      const forkRound=d.forkRound+(d.suffix[0]&&d.suffix[0].r==='user'?1:0);
      const firstDiffU=d.suffix.find(m=>m.r==='user');
      body=d.suffix.length
        ?`<small>分叉于第 ${forkRound} 轮 · 与当前分支共用前 ${d.common} 条消息</small><small>分叉后首问：${esc(sn(firstDiffU&&firstDiffU.t)||'（继承上文）')}</small><small>分叉后共 ${d.suffix.length} 条消息</small>`
        :`<small>当前分支 · 与当前分支共用前 ${d.common} 条消息</small>`;
    }else{
      body=`<small>首问：${esc(sn(firstU&&firstU.t)||'（附件消息）')}</small><small>末答：${esc(sn(lastA&&lastA.t))}</small>`;
    }
    return `<div class="bi${isCur?' on':''}" data-leaf="${esc(leaf)}"><b>分支 ${n+1} · 共 ${path.length} 条消息 · ${rounds} 轮${tok?` · Token ${tok}`:''}${isCur?' · 当前':''}</b>${body}</div>`;
  }).join('')||'<div class="empty"><p>没有可显示的分支。</p></div>';
  if(reset)resetWinSearch($('#tm-q'),$('#tl'),'.bi');
  else filterWinList($('#tl'),'.bi',$('#tm-q').value);
}
$('#tree-btn').onclick=()=>{
  if(!curMsgs.length)return;

  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  renderTreeModal(true);
  $('#tm').classList.add('open');
  requestAnimationFrame(()=>{const b=$('#tl');if(b&&b._fsGeom)b._fsGeom()});
};
$('#tm').onclick=e=>{
  if(e.target.id==='tm'||e.target.id==='tx'){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#tm').classList.remove('open');return}
  const b=e.target.closest('.bi');
  if(b){$('#tm').classList.remove('open');switchToNode(b.dataset.leaf)}
};
$('#tm-diff').onclick=()=>{
  treeDiffOnly=!treeDiffOnly;
  $('#tm-diff').classList.toggle('on',treeDiffOnly);
  renderTreeModal(false);
};
$('#tm-q').addEventListener('input',debounce(e=>filterWinList($('#tl'),'.bi',e.target.value),60));

$('#out-btn').onclick=()=>{
  if(!curMsgs.length)return;
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();

  let qs;
  if(curRec&&curRec.tree){
    qs=[];const tr=curRec.tree,seen=new Set();
    const visit=(nid)=>{
      if(seen.has(nid)||!tr.nodes[nid])return;seen.add(nid);
      const node=tr.nodes[nid],p=node.p||'@@root',ch=kids(tr,p),bi=ch.indexOf(nid)+1;
      for(const m of node.m)if(m.r==='user')qs.push({m,nid,bi,bn:ch.length});
      for(const c of kids(tr,nid))visit(c);
    };
    for(const r of kids(tr,'@@root'))visit(r);
  }else{
    qs=curMsgs.map((m,i)=>({m,i})).filter(x=>x.m.r==='user');
  }
  $('#ol').innerHTML=qs.map((x,n)=>{
    const br=x.bn>1?` · 分支 ${x.bi}/${x.bn}`:'';
    const attr=x.nid?`data-nid="${esc(x.nid)}"`:`data-i="${x.i}"`;
    return `<div class="bi" ${attr}><b>#${n+1}${br} ${x.m.ts?new Date(x.m.ts).toLocaleString():''}</b><small>${esc(x.m.t.replace(/\s+/g,' ').slice(0,90)||'（附件消息）')}</small></div>`;
  }).join('')||'<div class="empty"><p>无用户提问节点</p></div>';
  resetWinSearch($('#om-q'),$('#ol'),'.bi');
  $('#om').classList.add('open');

  requestAnimationFrame(()=>{const ol=$('#ol');if(ol&&ol._fsGeom)ol._fsGeom()});
};
$('#om').onclick=e=>{
  if(e.target.id==='om'||e.target.id==='ox'){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#om').classList.remove('open');return}
  const b=e.target.closest('.bi');
  if(b){
    $('#om').classList.remove('open');
    if(b.dataset.nid){
      switchToNode(b.dataset.nid);
      return;
    }
    const idx=+b.dataset.i;
    if(idx>=limit){limit=idx+100;drawChat(false)}
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const el=$(`#msgs .turn[data-i="${idx}"]`);
      if(el)el.scrollIntoView({block:'start',behavior:'auto'});
    }));
  }
};


$('#exp-btn').onclick=()=>{if(!curMsgs.length)return;if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#em').classList.add('open')};
$('#ex').onclick=()=>{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#em').classList.remove('open')};
$('#exp-pr').onclick=()=>{$('#em').classList.remove('open');if(window.Android&&window.Android.printPage)window.Android.printPage();else window.print()};
$('#exp-md').onclick=()=>{
  if(!curMsgs.length)return;
  const incTh=$('#exp-th').checked,title=$('#ct').textContent||'对话记录';
  const lines=[`# ${title}\n`];
  for(const m of curMsgs){
    const who=m.r==='user'?'## 用户':m.r==='assistant'?`## ${m.model||'DeepSeek'}`:`## ${m.r}`;
    lines.push(who+(m.ts?` (${new Date(m.ts).toLocaleString()})`:'')+'\n');
    if(incTh&&m.steps){
      for(const st of m.steps){
        if(st.type==='think')lines.push(`> **深度思考${st.sec?' ('+st.sec+'s)':''}**\n>\n`+st.t.split('\n').map(l=>'> '+l).join('\n')+'\n');
        else if(st.type==='search'&&st.qs&&st.qs.length)lines.push(`*联网搜索：${st.qs.join(' / ')}*\n`);
      }
    }

    const body=incTh?m.t:(m.t||'').replace(/\[!?citation:\d+\]/gi,'').replace(/\[!?reference:\d+\]/gi,'');
    if(body)lines.push(body+'\n');
    if(m.tmpl)lines.push(m.tmpl+'\n');
    if(m.files&&m.files.length)lines.push('附件：'+m.files.map(f=>f.name).join('、')+'\n');
    if(incTh&&m.refs&&m.refs.length){
      lines.push('**参考来源：**\n'+m.refs.map((r,i)=>`- [${r.cite_index!=null?r.cite_index:i+1}] [${r.title}](${r.url})`).join('\n')+'\n');
    }
    lines.push('---\n');
  }
  const name=[...title.replace(/[\\/:*?"<>|]/g,'_')].slice(0,60).join('')+'.md',text=lines.join('\n');
  if(window.Android&&window.Android.saveMarkdown)window.Android.saveMarkdown(name,text);
  else{const b=new Blob([text],{type:'text/markdown;charset=utf-8'});const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
  $('#em').classList.remove('open');
};


const cpy=s=>(navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).catch(()=>{const a=document.createElement('textarea');a.value=s;a.readOnly=true;a.style.cssText='position:fixed;top:0;left:0;opacity:0;pointer-events:none';document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(_){}a.remove()});

function askConfirm(msg){
  return new Promise(res=>{
    $('#cfm-msg').textContent=msg;
    $('#cfm').classList.add('open');
    const done=v=>{$('#cfm').classList.remove('open');$('#cfm-ok').onclick=null;$('#cfm-no').onclick=null;$('#cfm').onclick=null;res(v)};
    $('#cfm-ok').onclick=()=>done(true);
    $('#cfm-no').onclick=()=>done(false);
    $('#cfm').onclick=e=>{if(e.target.id==='cfm')done(false)};
  });
}


$('#imp').onclick=()=>$('#file').click();
$('#file').onchange=e=>{const f=e.target.files;if(f&&f.length)handleImportFiles(f);e.target.value=''};
$('#clr').onclick=async()=>{if(importing){$('#st').textContent='正在导入，请稍候…';return}if(!meta.length||await askConfirm(`确定要清空本地保存的全部 ${meta.length} 个对话及附件吗？`))clearAll(false)};

$('#side-col-btn').onclick=()=>{$('#app').classList.add('col-side');$('#side-exp-btn').hidden=false};
$('#side-exp-btn').onclick=()=>{$('#app').classList.remove('col-side');$('#side-exp-btn').hidden=true};
$('#back').onclick=()=>{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#app').classList.remove('open');clearLast();if(!dbLoaded&&!importing)loadLibrary()};

$('#flt-btn').onclick=()=>{const p=$('#flt-panel');p.hidden=!p.hidden};
$('#qclr').onclick=()=>{composing=false;clearTimeout(compT);$('#q').value='';runQ()};
$('#tog-th').onclick=()=>{
  const anchor=captureAnchor();
  expandAllThink=!expandAllThink;
  $('#tog-th').classList.toggle('on',expandAllThink);
  $$('#msgs details.ds-think').forEach(d=>d.open=expandAllThink);
  requestAnimationFrame(()=>requestAnimationFrame(()=>restoreAnchor(anchor)));
};

$('#nav-rail').onclick=e=>{
  const d=e.target.closest('.nav-dot');if(!d)return;
  const idx=+d.dataset.i;
  pushHist();
  if(idx<viewOffset||idx>=viewOffset+limit){viewOffset=Math.max(0,idx-5);limit=300;drawChat(false)}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const el=$(`#msgs .turn[data-i="${idx}"]`);
    if(el)el.scrollIntoView({block:'start',behavior:'auto'});
  }));
};
$('#msgs').addEventListener('scroll',()=>{
  if(scrollRaf)return;scrollRaf=true;
  requestAnimationFrame(()=>{scrollRaf=false;updateReadProgress();saveLastSoon()});
},{passive:true});
$('#hist-back').onclick=()=>{if(hi>0){hi--;setScrollInstant($('#msgs'),hist[hi]);updateHistBtns()}};
$('#hist-fwd').onclick=()=>{if(hi>=0&&hi<hist.length-1){hi++;setScrollInstant($('#msgs'),hist[hi]);updateHistBtns()}};
$('#gtop').onclick=()=>{$('#msgs').scrollTop=0};
$('#gbot').onclick=()=>{

  if(curMsgs.length>limit||viewOffset){viewOffset=Math.max(0,curMsgs.length-300);limit=300;drawChat(false)}
  $('#msgs').scrollTop=$('#msgs').scrollHeight;
};

$('#list').onclick=e=>{
  if(e.target.id==='load-lib'){loadLibrary();return}
  if(e.target.id==='more'){shown+=100;render();return}
  const it=e.target.closest('.it[data-id]');
  if(it)openConv(+it.dataset.id);
};

$('#msgs').onclick=e=>{
  const t=e.target;
  if(t.id==='mm'){limit+=300;drawChat(false);return}
  if(t.id==='mm-earlier'){pendingAnchor=captureAnchor();viewOffset=Math.max(0,viewOffset-300);drawChat(false);return}
  const swl=t.closest('.sw-lab');
  if(swl){openBranchModal(swl.closest('.sw').dataset.p);return}
  const swb=t.closest('.sw-prev,.sw-next');
  if(swb){if(e.detail===0)swStep(swb.closest('.sw').dataset.p,+swb.dataset.d);return}
  const img=t.closest('img.att-img');
  if(img&&img.src){$('#lbox-img').src=img.src;$('#lbox').classList.add('open');return}
  const cite=t.closest('button.cite');
  if(cite){openSourcesDrawer(+cite.dataset.mi,+cite.dataset.ri);return}
  const os=t.closest('.open-src');
  if(os){openSourcesDrawer(+os.dataset.mi);return}
  const cpb=t.closest('.cpb');
  if(cpb){
    const m=curMsgs[+cpb.dataset.c];
    if(m){cpy(m.r==='assistant'?stripMd(m.t):m.t);cpb.classList.add('ok');const sp=cpb.querySelector('span');if(sp)sp.textContent='已复制';setTimeout(()=>{cpb.classList.remove('ok');if(sp)sp.textContent='复制'},1500)}
    return;
  }
  const inf=t.closest('.inf');
  if(inf){const x=inf.closest('.turn').querySelector('.info');if(x)x.hidden=!x.hidden;return}
  const cpc=t.closest('.cpc');
  if(cpc){
    const cbk=cpc.closest('.cbk'),item=codeRegistry[+cbk.dataset.cidx];
    if(item){cpy(item.code);cpc.textContent='已复制';setTimeout(()=>cpc.textContent='复制',1500)}
    return;
  }
  const cpv=t.closest('.cpv');
  if(cpv){openPreviewDrawer(+cpv.closest('.cbk').dataset.cidx);return}
  const mmt=t.closest('.mm-tog');
  if(mmt){
    const cbk=mmt.closest('.cbk'),isCode=mmt.dataset.m==='code';
    cbk.querySelectorAll('.mm-tog').forEach(b=>b.classList.toggle('on',b===mmt));
    cbk.querySelector('.mm-wrap').hidden=isCode;
    cbk.querySelector('pre:not(.mermaid)').hidden=!isCode;
  }
};


let qt,composing=false,compT=null;

function compWatchdog(){clearTimeout(compT);compT=setTimeout(()=>{if(composing){composing=false;runQ()}},3000)}
const runQ=()=>{
  if(composing){compWatchdog();return}
  if(!dbLoaded&&!importing){loadLibrary().then(()=>{if(dbLoaded)runQ()});return}
  shown=100;contentToken++;clearTimeout(qt);
  const q=$('#q').value.trim();
  if(qmode==='t'){contentHits=null;render();return}
  if(q){$('#st').textContent='全文搜索中…';qt=setTimeout(()=>contentSearch(q),400)}
  else{contentHits=null;render()}
};
$('#q').oninput=runQ;
$('#q').addEventListener('compositionstart',()=>{composing=true;compWatchdog()});
$('#q').addEventListener('compositionend',()=>{composing=false;clearTimeout(compT);runQ()});
$('#q').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){if(!dbLoaded&&!importing){loadLibrary().then(()=>{if(dbLoaded){clearTimeout(qt);const q=$('#q').value.trim();if(q&&qmode==='f')contentSearch(q)}});return}clearTimeout(qt);const q=$('#q').value.trim();if(q&&qmode==='f')contentSearch(q)}};
$('#sort').onchange=render;

$('#qmode').onclick=e=>{
  const b=e.target.closest('button[data-m]');if(!b)return;
  qmode=b.dataset.m;
  $$('#qmode button').forEach(x=>x.classList.toggle('on',x===b));
  runQ();
};

let ct;
let cqComposing=false,cqCompT=null;

function cqWatchdog(){clearTimeout(cqCompT);cqCompT=setTimeout(()=>{if(cqComposing){cqComposing=false;$('#cq').dispatchEvent(new Event('input'))}},3000)}
$('#cq').addEventListener('compositionstart',()=>{cqComposing=true;cqWatchdog()});
$('#cq').addEventListener('compositionend',()=>{cqComposing=false;clearTimeout(cqCompT);$('#cq').dispatchEvent(new Event('input'))});
$('#cq').oninput=()=>{
  if(cqComposing){cqWatchdog();return}
  clearTimeout(ct);
  ct=setTimeout(()=>{
    const q=$('#cq').value.trim();
    cqScan(q);
    applyInChatHighlight(false);
  },150);
};
$('#cq').onkeydown=e=>{if(e.key==='Enter')go(e.shiftKey?-1:1)};
$('#nx').onclick=()=>go(1);$('#pv').onclick=()=>go(-1);

function setCqVisible(v){
  $('.cq-box').classList.toggle('hide',!v);
  LS.set('ds_viewer_cq',v?'1':'0');
}
$('#cq-x').onclick=()=>{$('#cq').value='';applyInChatHighlight(false);setCqVisible(false)};
$('#cq-tog').onclick=()=>{const h=$('.cq-box').classList.contains('hide');setCqVisible(h);if(h)$('#cq').focus()};

const _cq=LS.get('ds_viewer_cq');if(_cq==='0'||(_cq===null&&window.innerWidth<600))$('.cq-box').classList.add('hide');


function openMonth(){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  if(!dbLoaded&&!importing){loadLibrary().then(()=>{if(dbLoaded)openMonth()});return}
  const c=new Map();
  meta.forEach(m=>{if(m.time){const k=mkey(m.time);c.set(k,(c.get(k)||0)+1)}});
  const ks=[...c.keys()].sort().reverse();
  $('#mon-list').innerHTML=`<button class="mon-it" data-k="">全部月份<small>${meta.length} 个</small></button>`+ks.map(k=>`<button class="mon-it" data-k="${k}">${mlab(k)}<small>${c.get(k)} 个</small></button>`).join('');
  $('#mon').classList.add('open');
  requestAnimationFrame(()=>{const b=$('#mon-list');if(b&&b._fsGeom)b._fsGeom()});
}
$('#mbtn').onclick=openMonth;
$('#mon').onclick=e=>{
  if(e.target.id==='mon'||e.target.id==='mx'){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();$('#mon').classList.remove('open');return}
  const b=e.target.closest('.mon-it');if(!b)return;
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  monthFilter=b.dataset.k;shown=100;$('#mon').classList.remove('open');render();
};
$('#mclr').onclick=()=>{monthFilter='';shown=100;render()};

document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();if(window.innerWidth<600&&$('#app').classList.contains('open')){$('#app').classList.remove('open');clearLast()}$('#q').focus()}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&$('#app').classList.contains('open')&&curMsgs.length){
    e.preventDefault();setCqVisible(true);$('#cq').focus();$('#cq').select();
  }
  if(e.key==='Escape'){
    $$('.modal.open').forEach(m=>m.classList.remove('open'));
    closeDrawer();
  }
});


window.__back=()=>{
  const lb=$('#lbox');
  if(lb&&lb.classList.contains('open')){lb.classList.remove('open');return true}
  const m=document.querySelector('.modal.open');
  if(m&&m.classList.contains('open')){m.classList.remove('open');return true}
  if($('#drawer')&&$('#drawer').classList.contains('open')){closeDrawer();return true}
  if($('#app').classList.contains('open')){$('#back').click();return true}
  return false;
};


let dragCnt=0;
window.addEventListener('dragenter',e=>{e.preventDefault();dragCnt++;$('#drop-ov').classList.add('on')});
window.addEventListener('dragleave',e=>{e.preventDefault();dragCnt=Math.max(0,dragCnt-1);if(!dragCnt)$('#drop-ov').classList.remove('on')});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
  e.preventDefault();dragCnt=0;$('#drop-ov').classList.remove('on');
  if(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files.length)handleImportFiles(e.dataTransfer.files);
});


