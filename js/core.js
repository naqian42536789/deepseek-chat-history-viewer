

const LS={
  get(k){try{return localStorage.getItem(k)}catch(_){return null}},
  set(k,v){try{localStorage.setItem(k,v)}catch(_){}},
  del(k){try{localStorage.removeItem(k)}catch(_){}}
};

const pad=n=>String(n).padStart(2,'0');
const dk=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const mkey=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)};

function prepMeta(m){m._low=(m.title||'').toLowerCase();m._mk=m.time?mkey(m.time):'';m._ds=undefined;return m}

function txt(c){
  if(c==null)return'';
  if(typeof c==='string')return c;
  if(Array.isArray(c))return c.map(txt).filter(Boolean).join('\n');
  if(typeof c==='object'){
    if(c.content_type==='image_asset_pointer')return'';
    if(c.content_type==='thoughts'&&Array.isArray(c.thoughts))return c.thoughts.map(x=>(x.summary?'**'+x.summary+'**\n':'')+(x.content||'')).filter(Boolean).join('\n\n');
    if(c.parts)return txt(c.parts);
    if(typeof c.text==='string')return c.text;
    if(typeof c.thinking==='string')return c.thinking;
    if(c.content!=null)return txt(c.content);
  }
  return'';
}
function role(m){
  let r=m.role||m.sender||(m.author&&m.author.role)||(typeof m.author==='string'&&m.author)||m.from||m.speaker||m.type||'';
  r=String(r).toLowerCase();
  if(/^(user|human|request)$|用户/.test(r))return'user';
  if(/^(assistant|model|bot|ai|gpt|chatgpt|claude|gemini|deepseek|response)/.test(r))return'assistant';
  return r||'other';
}
function ts(m){
  const v=m.create_time??m.created_at??m.inserted_at??m.timestamp??m.time??m.date??m.updated_at;
  if(v==null)return null;
  if(typeof v==='number')return v<1e12?v*1000:v;
  const d=Date.parse(v);return isNaN(d)?null:d;
}
function tokInfo(m){

  const pick=(o,...keys)=>{if(!o||typeof o!=='object')return null;for(const k of keys){const v=o[k];if(typeof v==='number'&&isFinite(v))return v}return null};
  const normUsage=u=>{
    if(!u||typeof u!=='object')return null;
    const inp=pick(u,'input_tokens','inputTokens');
    const cr=pick(u,'cache_read_input_tokens','cacheReadTokens','cache_read_tokens','cached_input_tokens');
    const cc=pick(u,'cache_creation_input_tokens','cacheWriteTokens','cache_creation_tokens','cache_write_input_tokens');
    const out=pick(u,'output_tokens','outputTokens');
    const det=u.output_tokens_details||u.outputTokensDetails||null;
    const th=pick(u,'reasoning_tokens','reasoningTokens','thinking_tokens')??pick(det,'thinking_tokens','reasoning_tokens');
    const tot=pick(u,'total_tokens','totalTokens');
    const o={};
    if(inp!=null)o.input_tokens=inp;
    if(cr!=null)o.cache_read_input_tokens=cr;
    if(cc!=null)o.cache_creation_input_tokens=cc;
    if(inp!=null||cr!=null||cc!=null)o.total_input_tokens=(inp||0)+(cr||0)+(cc||0);
    if(out!=null)o.output_tokens=out;
    if(th!=null)o.reasoning_tokens=th;
    if(tot!=null)o.total_tokens=tot;
    else if(o.total_input_tokens!=null&&out!=null)o.total_tokens=o.total_input_tokens+out;
    return Object.keys(o).length?o:null;
  };
  const cands=[];
  if(m) cands.push(m.usage,m.metadata&&m.metadata.usage,m.data&&m.data.usage,m.data&&m.data.message&&m.data.message.usage,m.message&&m.message.usage,m.usage_info);
  for(const u of cands){const n=normUsage(u);if(n)return n}

  const o={};
  const scan=(src)=>{
    if(!src||typeof src!=='object')return;
    for(const k of Object.keys(src)){
      const v=src[k];
      if(typeof v!=='number')continue;
      if(/^(prompt_tokens|input_tokens)$/.test(k)&&o.input_tokens==null)o.input_tokens=v;
      else if(/^(completion_tokens|output_tokens)$/.test(k)&&o.output_tokens==null)o.output_tokens=v;
      else if(/^(total_tokens)$/.test(k)&&o.total_tokens==null)o.total_tokens=v;
      else if(/cache.*(hit|read)/i.test(k)&&o.cache_read_input_tokens==null)o.cache_read_input_tokens=v;
    }
  };
  scan(m);if(m.metadata)scan(m.metadata);
  if(o.input_tokens!=null||o.cache_read_input_tokens!=null)o.total_input_tokens=(o.input_tokens||0)+(o.cache_read_input_tokens||0);
  return Object.keys(o).length?o:null;
}

function dshEventToMsg(o){
  if(!o||typeof o!=='object'||typeof o.type!=='string')return null;
  const d=o.data||{};
  if(o.type==='assistant/message'){
    const m=d.message||{};
    return{role:'assistant',content:typeof m==='string'?m:txt(m),usage:d.usage||null,model:d.model||'',create_time:o.time||o.timestamp||null};
  }
  if(o.type==='user/message'){
    const m=d.message||{};
    return{role:'user',content:typeof m==='string'?m:txt(m),create_time:o.time||o.timestamp||null};
  }
  return null;
}
function extractFiles(m){
  const out=[],seen=new Set();
  const add=f=>{
    if(!f||typeof f!=='object')return;
    const name=f.file_name||f.name||f.fileName||f.id||'文件';
    const path=f.export_path||f.exportPath||f.path||'';
    const key=path||name+':'+(f.file_size||f.size||0);
    if(seen.has(key))return;seen.add(key);
    const isImg=Boolean(f.is_image||/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(String(name||path))||/^image\//i.test(String(f.mime_type||f.type||'')));
    out.push({name:String(name),size:f.file_size??f.size??f.size_bytes??null,path:path?String(path):'',isImg,aid:String(f.attachment_id||f.attachmentId||f.attachment_id_hash||'')});
  };
  if(Array.isArray(m.files))m.files.forEach(add);
  if(Array.isArray(m.attachments))m.attachments.forEach(add);
  if(m.metadata&&Array.isArray(m.metadata.attachments))m.metadata.attachments.forEach(add);
  if(Array.isArray(m.fragments))for(const f of m.fragments)if(f&&String(f.type||'').toUpperCase()==='FILE'){if(f.file||f.attachment){if(f.file)add(f.file);if(f.attachment)add(f.attachment)}else if(f.file_name||f.name||f.fileName||f.id||f.path||f.export_path||f.exportPath)add(f)}
  if(m.content&&Array.isArray(m.content.parts))for(const p of m.content.parts)if(p&&p.content_type==='image_asset_pointer')add({name:'图片附件',size:p.size_bytes,is_image:true});
  return out;
}

function addRefs(refs,byUrl,list){
  const map=new Map();
  if(!Array.isArray(list))return map;
  list.forEach((r,i)=>{
    if(!r||typeof r!=='object')return;
    const u=String(r.url||'').trim();
    let g;
    if(u&&byUrl.has(u)){g=byUrl.get(u)}
    else{
      const item={url:u,title:String(r.title||r.site_name||u||'来源'),snippet:String(r.snippet||r.text||''),cited_text:String(r.cited_text||r.citedText||r.quote||''),site_name:String(r.site_name||''),site_icon:String(r.site_icon||r.siteIcon||''),published_at:r.published_at||r.publishedAt||null,cite_index:refs.length+1};
      if(!item.snippet&&item.cited_text)item.snippet=item.cited_text;
      refs.push(item);if(u)byUrl.set(u,refs.length);g=refs.length;
    }
    const ci=r.cite_index!=null?Number(r.cite_index):null;
    if(ci!=null&&!map.has(ci))map.set(ci,g);
    if(!map.has(i+1))map.set(i+1,g);
    if(!map.has(i))map.set(i,g);
  });
  return map;
}
function mergeRefs(lists){
  const out=[],byUrl=new Map();
  for(const list of lists){
    if(!Array.isArray(list))continue;
    for(const r of list){
      if(!r||typeof r!=='object')continue;
      const u=String(r.url||'').trim();
      const item={
        url:u,
        title:String(r.title||r.site_name||u||'来源'),
        snippet:String(r.snippet||r.text||''),
        cited_text:String(r.cited_text||r.citedText||r.quote||''),
        site_name:String(r.site_name||''),
        site_icon:String(r.site_icon||r.siteIcon||''),
        published_at:r.published_at||r.publishedAt||null,
        cite_index:r.cite_index!=null?Number(r.cite_index):null
      };
      if(!item.snippet&&item.cited_text)item.snippet=item.cited_text;
      if(u&&byUrl.has(u)){
        const prev=byUrl.get(u);
        if(prev.cite_index==null&&item.cite_index!=null)prev.cite_index=item.cite_index;
        if(!prev.snippet&&item.snippet)prev.snippet=item.snippet;
      }else{
        if(u)byUrl.set(u,item);
        out.push(item);
      }
    }
  }
  return out;
}

function extractToolCalls(text){
  const calls=[];let cleaned=String(text||'');
  if(!cleaned.includes('tool'))return{text:cleaned,calls};
  const re=/<[\uFF5C|]tool[\u2581 ]call[\u2581 ]begin[\uFF5C|]>([\s\S]*?)<[\uFF5C|]tool[\u2581 ]call[\u2581 ]end[\uFF5C|]>/g;
  cleaned=cleaned.replace(re,(_,inner)=>{
    const parts=inner.split(/<[\uFF5C|]tool[\u2581 ]sep[\uFF5C|]>/);
    const name=String(parts[0]||'').trim();
    const raw=String(parts.slice(1).join('')||'').trim();
    let args=raw;try{args=JSON.parse(raw)}catch(_){}
    if(name)calls.push({name,args});
    return '';
  });
  return{text:cleaned,calls};
}
function nodeMsgs(m){
  if(!m||typeof m!=='object')return[];
  const t=ts(m),files=extractFiles(m),mdl=m.model||(m.metadata&&m.metadata.model_slug)||'';


  if(Array.isArray(m.fragments)){
    const refs=[],refsByUrl=new Map();
    addRefs(refs,refsByUrl,m.search_results);addRefs(refs,refsByUrl,m.citations);
    const reqParts=[],steps=[],respParts=[],tmplParts=[];
    let isErr=false,st=m.status&&m.status!=='FINISHED'?String(m.status):'';

    const stageMap=new Map();let stageN=0,curStage=0;
    const stages=[];
    const stageOf=f=>{
      const sid=f.stage_id!=null?String(f.stage_id):null;
      if(sid!=null){if(!stageMap.has(sid))stageMap.set(sid,++stageN);curStage=stageMap.get(sid)}
      else if(!curStage){curStage=++stageN}
      return curStage;
    };
    const markStage=(n,kind)=>{
      if(!n)return;
      let g=stages.find(x=>x.n===n);
      if(!g){g={n,kinds:[]};stages.push(g)}
      if(!g.kinds.includes(kind))g.kinds.push(kind);
    };
    for(const f of m.fragments){
      if(!f||typeof f!=='object')continue;
      const ty=String(f.type||'').toUpperCase();
      const c=txt(f.content!=null?f.content:f.text);
      if(ty==='REQUEST'){if(c.trim())reqParts.push(c);continue}
      if(ty==='FILE')continue;
      if(ty==='THINK'){const sg=stageOf(f);markStage(sg,'think');if(c.trim())steps.push({type:'think',t:c,sec:f.elapsed_secs||m.thinking_elapsed_secs||null,stage:sg,grp:f.group_id||null});continue}
      if(ty==='SEARCH'||ty==='TOOL_SEARCH'){

        const stt=String(f.status||'FINISHED').toUpperCase();
        if(stt==='WIP')continue;
        const sg=stageOf(f);markStage(sg,'search');
        if(stt==='FAILED'){steps.push({type:'tip',t:'搜索失败',kind:'SEARCH_FAILED',stage:sg,grp:f.group_id||null});continue}
        const qs=[].concat(f.queries||f.query||[]).map(x=>typeof x==='string'?x:(x&&(x.query||x.text))||'').filter(Boolean);
        const rs=Array.isArray(f.results)?f.results:(Array.isArray(f.search_results)?f.search_results:[]);
        if(rs.length)addRefs(refs,refsByUrl,rs);
        steps.push({type:'search',qs,cnt:rs.length,deep:Boolean(f.is_deep_search||f.kind==='DEEP'),st:stt,stage:sg,grp:f.group_id||null});
        continue;
      }
      if(ty==='TOOL_OPEN'||ty==='OPEN_PAGE'||ty==='READ_LINK'){
        const pages=[];
        if(f.url)pages.push({url:f.url,title:f.title||f.url});
        const arr=f.results||f.links||f.urls;
        if(Array.isArray(arr))for(const p of arr)pages.push(typeof p==='string'?{url:p,title:p}:{url:p.url||'',title:p.title||p.url||'',enc:Boolean(p.signature)});
        const sg=stageOf(f);markStage(sg,'open');
        const enc=Boolean(f.signature||f.encrypted);
        if(pages.length){addRefs(refs,refsByUrl,pages);steps.push({type:'open',pages,enc,stage:sg,grp:f.group_id||null})}
        else steps.push({type:'open',pages:[],placeholder:true,stage:sg,grp:f.group_id||null});
        continue;
      }
      if(ty==='TOOL_IMAGE_SEARCH'||ty==='IMAGE_SEARCH'){
        const sg=stageOf(f);markStage(sg,'image_search');
        steps.push({type:'image_search',q:String(f.query||f.image_url||c||''),img:String(f.image_url||''),stage:sg,grp:f.group_id||null});
        continue;
      }
      if(ty==='TOOL_FIND'||ty==='FIND_IN_PAGE'){
        const pat=f.pattern||f.query||c;
        const sg=stageOf(f);markStage(sg,'find');
        steps.push({type:'find',t:String(pat||''),url:f.url||'',empty:!String(pat||'').trim(),stage:sg,grp:f.group_id||null});
        continue;
      }
      if(ty==='TEMPLATE_RESPONSE'){
        const sg=stageOf(f);markStage(sg,'template');
        if(c.trim())tmplParts.push(c);
        isErr=/CONTENT_FILTER|FAILED|TIMEOUT|EXCEEDED/i.test(String(f.status||m.status||''));
        continue;
      }
      if(ty==='TIP'||ty==='CONTENT_RISK'||ty==='PARTIAL_FILE_READ'){
        const sg=stageOf(f);markStage(sg,'tip');
        const fallback=ty==='PARTIAL_FILE_READ'?'部分读取文件（导出中无实质内容）':ty==='CONTENT_RISK'?'内容风险提示（固定免责声明，官方导入时忽略）':'';
        if(c.trim()||fallback)steps.push({type:'tip',t:c.trim()||fallback,kind:ty,stage:sg,grp:f.group_id||null});
        continue;
      }
      if(ty==='RESPONSE'){
        const sg=stageOf(f);markStage(sg,'response');
        const fragRefs=[].concat(Array.isArray(f.search_results)?f.search_results:[],Array.isArray(f.citations)?f.citations:[]);
        const fragMap=addRefs(refs,refsByUrl,fragRefs);
        let text=c;
        const tc=extractToolCalls(text);
        if(tc.calls.length){for(const call of tc.calls)steps.push({type:'tool_call',name:call.name,args:call.args,stage:sg,grp:f.group_id||null});text=tc.text}
        if(fragMap.size){
          text=text.replace(/[\[【]citation:(\d+)[\]】]/gi,(_,n)=>{const g=fragMap.get(+n);return g!=null?`[citation:${g}]`:_})
                   .replace(/\[!?reference:(\d+)\]/gi,(_,n)=>{const g=fragMap.get(+n);return g!=null?`[citation:${g}]`:_});
        }
        if(text.trim())respParts.push(text);
        continue;
      }
      if(c.trim())respParts.push(c);
    }
    const out=[];
    const rRole=role(m);
    if(reqParts.length||(rRole==='user'&&files.length)){
      out.push({r:'user',t:reqParts.join('\n\n'),ts:t,model:mdl,files});
    }
    let mainText=respParts.join('\n\n');
    const tmplText=tmplParts.join('\n\n');

    if(tmplText.trim()&&isErr)mainText='';
    if(steps.length||mainText.trim()||tmplText.trim()||(rRole==='assistant'&&files.length)){
      const tags=[m.thinking_enabled&&'深度思考',m.search_enabled&&'联网搜索'].filter(Boolean).join(' · ');
      out.push({r:'assistant',t:mainText,ts:t,model:mdl,steps,refs,st,tmpl:tmplText,isErr,files:rRole==='assistant'?files:[],tok:tokInfo(m),tags,stages:stages.length?stages:null});
    }
    return out;
  }


  const r=role(m),steps=[];
  let main='';
  if(m.content&&typeof m.content==='object'&&!Array.isArray(m.content)){
    const ct=m.content.content_type;
    if(ct==='user_editable_context')return[];
    if(ct==='thoughts'){
      const th=txt(m.content);
      if(th.trim())return[{r:'assistant',t:'',ts:t,model:mdl,steps:[{type:'think',t:th}],refs:[],tok:tokInfo(m)}];
      return[];
    }
    if(ct==='reasoning_recap')return[];
    if(ct==='code'){
      const lang=m.content.language||'python';
      main='```'+lang+'\n'+(m.content.text||'')+'\n```';
    }else if(ct==='execution_output'){
      main='```text\n'+(m.content.text||'')+'\n```';
    }else{
      main=txt(m.content);
    }
  }else if(Array.isArray(m.content)){
    const parts=[];
    for(const blk of m.content){
      if(!blk)continue;
      if(typeof blk==='string'){parts.push(blk);continue}
      if(blk.type==='thinking'&&blk.thinking){steps.push({type:'think',t:blk.thinking});continue}
      if(blk.type==='tool_use'){steps.push({type:'tip',t:'调用工具：'+(blk.name||'tool')});continue}
      if(blk.type==='tool_result')continue;
      const s=txt(blk);if(s.trim())parts.push(s);
    }
    main=parts.join('\n\n');
  }else{
    main=txt(m.content!=null?m.content:m.text!=null?m.text:m.message!=null?m.message:m.parts!=null?m.parts:m.value!=null?m.value:m.body);
  }
  const tc=extractToolCalls(main);
  if(tc.calls.length){for(const call of tc.calls)steps.push({type:'tool_call',name:call.name,args:call.args});main=tc.text}
  const refs=mergeRefs([m.search_results,m.metadata&&m.metadata.citations,m.metadata&&m.metadata.content_references]);
  if(!main.trim()&&!steps.length&&!files.length)return[];
  if(r==='system'&&!main.trim())return[];
  return[{r:r==='tool'?'other':r,t:main,ts:t,model:mdl,steps,refs,files,tok:tokInfo(m)}];
}

function isMsg(o){return o&&typeof o==='object'&&(o.role||o.sender||o.author||o.from||Array.isArray(o.fragments))&&(o.content!=null||o.text!=null||o.message!=null||o.parts!=null||Array.isArray(o.fragments))}
function mk(arr){
  const out=[];
  for(const m of arr){
    if(!m||typeof m!=='object')continue;
    const ms=nodeMsgs(m);
    if(ms.length)out.push(...ms);
  }
  return out;
}
function findArr(o,d){
  if(d>4||!o||typeof o!=='object')return null;
  if(Array.isArray(o)){
    if(o.length&&o.every(x=>x&&typeof x==='object'&&!Array.isArray(x))&&mk(o).length)return o;
    for(const v of o){const r=findArr(v,d+1);if(r)return r}
    return null;
  }
  for(const k of Object.keys(o)){const r=findArr(o[k],d+1);if(r)return r}
  return null;
}


function kids(t,p){
  const raw=!p||p==='@@root'?t.roots:t.nodes[p].c;
  if(raw.every(k=>/^-?\d+$/.test(String(k)))){
    return raw.map((k,i)=>[k,i]).sort((x,y)=>(+x[0]-+y[0])||(x[1]-y[1])).map(x=>x[0]);
  }
  return raw.slice();
}

function treeFallbackLeaf(t){
  const ids=Object.keys(t.nodes).filter(k=>/^-?\d+$/.test(k));
  if(!ids.length)return null;
  let k=ids.reduce((a,b)=>+b>+a?b:a);
  let g=0;
  while(t.nodes[k]&&t.nodes[k].c.length&&g++<1e5){
    const ch=t.nodes[k].c;
    const num=ch.filter(x=>/^-?\d+$/.test(x));
    k=num.length?num.reduce((a,b)=>+b>+a?b:a):ch[ch.length-1];
  }
  return k;
}

function treeIsValid(nodes){
  const ks=Object.keys(nodes);
  if(!ks.length)return false;
  for(const k of ks){const p=nodes[k].p;if(p!=null&&!nodes[p])return false}

  const state=new Map();
  for(const k of ks){
    if(state.get(k)===2)continue;
    let cur=k;
    const stack=[];
    while(cur!=null&&state.get(cur)!==2){
      if(state.get(cur)===1)return false;
      state.set(cur,1);stack.push(cur);
      cur=nodes[cur]?nodes[cur].p:null;
    }
    for(const x of stack)state.set(x,2);
  }
  return true;
}
function pathMsgs(t,sel){
  const out=[],def={};
  let k=(t.cur&&t.nodes[t.cur])?t.cur:treeFallbackLeaf(t),g=0;
  while(k&&t.nodes[k]&&g++<1e5){def[t.nodes[k].p||'@@root']=k;k=t.nodes[k].p}
  let pid=null,g2=0;
  for(;;){
    const key=pid||'@@root',ch=kids(t,key);
    if(!ch.length||g2++>1e5)break;
    const pick=(sel&&sel[key]&&ch.includes(sel[key])&&sel[key])||def[key]||ch[ch.length-1];
    const bi=ch.indexOf(pick),ms=t.nodes[pick].m;
    ms.forEach((m,i)=>{m.nid=pick;m.bi=bi;m.bn=ch.length;m.pid=key;m.lastOfNode=i===ms.length-1});
    out.push(...ms);pid=pick;
  }
  return out;
}

function buildTreeFromMessages(arr,curId){
  if(!Array.isArray(arr)||!arr.length)return{tree:null,msgs:[],invalid:true};
  const nodes={},roots=[],idSet=new Set(),seenIds=new Set();
  let dup=false;
  arr.forEach((m,i)=>{
    if(!m||typeof m!=='object')return;
    const k=String(m.id!=null?m.id:i);
    if(seenIds.has(k))dup=true;seenIds.add(k);idSet.add(k);
  });
  if(dup)return{tree:null,msgs:[],invalid:true};
  const hasLinks=arr.some(m=>m&&typeof m==='object'&&m.parent_id!=null);
  if(!hasLinks)return{tree:null,msgs:mk(arr)};

  if(arr.some(m=>m&&typeof m==='object'&&m.parent_id!=null&&!idSet.has(String(m.parent_id))))return{tree:null,msgs:[],invalid:true};
  arr.forEach((m,i)=>{
    if(!m||typeof m!=='object')return;
    const k=String(m.id!=null?m.id:i);
    const pp=m.parent_id!=null?String(m.parent_id):null;
    nodes[k]={p:pp,c:[],m:nodeMsgs(m)};
  });
  for(const k of Object.keys(nodes)){
    const p=nodes[k].p;
    if(p){if(!nodes[p].c.includes(k))nodes[p].c.push(k)}else roots.push(k);
  }
  if(!treeIsValid(nodes))return{tree:null,msgs:[],invalid:true};
  const tree={nodes,roots,cur:curId!=null&&nodes[String(curId)]?String(curId):null};
  return{tree,msgs:pathMsgs(tree,null)};
}

function normalize(it){
  if(!it||typeof it!=='object'||isMsg(it))return null;
  let msgs=[],tree=null;
  if(it.mapping&&typeof it.mapping==='object'){
    const mp=it.mapping;
    if(!Object.keys(mp).length)return null;

    for(const k of Object.keys(mp)){
      const n=mp[k]||{};
      if(n.parent!=null&&!mp[n.parent])return null;
      if(Array.isArray(n.children)&&n.children.some(x=>!mp[String(x)]))return null;
    }
    const nodes={},roots=[];
    for(const k of Object.keys(mp)){
      const n=mp[k]||{},pp=n.parent!=null?String(n.parent):null;
      nodes[k]={p:pp,c:(n.children||[]).map(String),m:n.message?nodeMsgs(n.message):[]};
    }
    for(const k in nodes){
      const p=nodes[k].p;
      if(p){if(!nodes[p].c.includes(k))nodes[p].c.push(k)}else roots.push(k);
    }
    if(!treeIsValid(nodes))return null;
    const cur=it.current_message_id!=null?String(it.current_message_id):(it.current_node!=null?String(it.current_node):null);
    tree={nodes,roots,cur};
    msgs=pathMsgs(tree,null);
  }else if(Array.isArray(it.messages)){
    if(!it.messages.length)return null;
    const r=buildTreeFromMessages(it.messages,it.current_message_id??it.current_node);
    if(r.invalid)return null;
    tree=r.tree;msgs=r.msgs;
  }else if(Array.isArray(it.chat_messages)){
    msgs=mk(it.chat_messages);
  }else{
    const pr=[['prompt','response'],['input','output'],['question','answer'],['query','reply'],['instruction','output'],['human','assistant']].find(p=>it[p[0]]!=null&&it[p[1]]!=null);
    if(pr)msgs=mk([{role:'user',content:it[pr[0]]},{role:'assistant',content:it[pr[1]]}]);
    else{const a=findArr(it,0);msgs=a?mk(a):[]}
    if(!msgs.length)msgs=[{r:'other',t:JSON.stringify(it,null,2).slice(0,30000),ts:null}];
  }
  if(!msgs.length)return null;
  const fu=msgs.find(m=>m.r==='user');
  const title=String(it.title||it.name||it.summary||(fu&&fu.t.replace(/\s+/g,' ').slice(0,48))||'未命名对话');
  const firstTs=msgs.find(m=>m.ts!=null);
  return{title,time:ts(it)||(firstTs&&firstTs.ts)||0,msgs,tree};
}

function msgCharLen(m){
  let n=(m.t||'').length+(m.tmpl||'').length;
  if(m.steps)for(const s of m.steps)if(s.t)n+=s.t.length;
  return n;
}
function convStats(c){
  const ms=c.tree?Object.values(c.tree.nodes).flatMap(n=>n.m):c.msgs;
  let len=0,mdl='';
  for(const m of ms){len+=msgCharLen(m);if(!mdl&&m.model&&m.r==='assistant')mdl=String(m.model)}
  if(!mdl)for(const m of ms)if(m.model){mdl=String(m.model);break}
  return{len,n:c.msgs.length,model:mdl};
}
function procBatch(a){

  const _tStart=performance.now();let _tp=0;
  const out=[];
  for(const s of a){
    let o;
    const _p0=performance.now();
    try{o=JSON.parse(s)}catch(e){_tp+=performance.now()-_p0;out.push({k:'b',d:s.slice(0,30000),e:e.message,h:s.slice(0,150),t:s.slice(-60)});continue}
    _tp+=performance.now()-_p0;

    if(o&&typeof o==='object'&&typeof o.type==='string'&&o.type.includes('/')){
      const em=dshEventToMsg(o);
      if(em){out.push({k:'f',o:em});continue}
      out.push({k:'x'});continue;
    }

    if(o&&typeof o==='object'&&!Array.isArray(o)&&!o.mapping&&!o.messages&&!o.chat_messages&&!isMsg(o)){
      let unpacked=false;
      for(const k of Object.keys(o)){
        if(Array.isArray(o[k])&&o[k].length&&typeof o[k][0]==='object'){
          const sub=o[k].map(x=>normalize(x)).filter(Boolean);
          if(sub.length){
            for(const c of sub){const st=convStats(c);Object.assign(c,st);out.push({k:'c',c})}
            unpacked=true;break;
          }
        }
      }
      if(unpacked)continue;
    }
    let c;
    try{c=normalize(o)}catch(e){out.push({k:'b',d:s.slice(0,30000),e:'归一化失败 '+e.message,h:s.slice(0,150),t:''});continue}
    if(c){const st=convStats(c);Object.assign(c,st);out.push({k:'c',c})}
    else if(o&&typeof o==='object'&&(Array.isArray(o.messages)||o.mapping||Array.isArray(o.chat_messages)))out.push({k:'s',s:'会话无效已跳过（空消息 / 重复 id / parent 缺失 / 有环）'});
    else if(isMsg(o))out.push({k:'f',o});
    else out.push({k:'u',s:JSON.stringify(o).slice(0,300),d:JSON.stringify(o,null,2).slice(0,30000)});
  }
  procBatch.t={p:Math.round(_tp),n:Math.round(Math.max(0,performance.now()-_tStart-_tp))};
  return out;
}

const WS=()=>[txt,role,ts,tokInfo,extractFiles,mergeRefs,addRefs,nodeMsgs,dshEventToMsg,extractToolCalls,isMsg,mk,findArr,kids,treeFallbackLeaf,treeIsValid,pathMsgs,buildTreeFromMessages,normalize,msgCharLen,convStats,procBatch].map(f=>f.name+'='+f.toString()).join('\n')+';onmessage=e=>{const r=procBatch(e.data.a);postMessage({r,t:procBatch.t})};';


function decodeZipName(bytes,utf8){
  try{
    if(utf8)return new TextDecoder('utf-8').decode(bytes);
    try{return new TextDecoder('gbk').decode(bytes)}catch(_){return new TextDecoder('utf-8').decode(bytes)}
  }catch(_){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return s}
}
async function readZipDirectory(file){
  const size=file.size;
  const tailSize=Math.min(size,65557);
  const tail=new Uint8Array(await file.slice(size-tailSize,size).arrayBuffer());
  let eocd=-1;
  for(let i=tail.length-22;i>=0;i--){
    if(tail[i]===0x50&&tail[i+1]===0x4b&&tail[i+2]===0x05&&tail[i+3]===0x06){eocd=i;break}
  }
  if(eocd<0)throw new Error('无效的 ZIP 文件（未找到目录尾）');
  const dvE=new DataView(tail.buffer,tail.byteOffset+eocd,tail.byteLength-eocd);
  let total=dvE.getUint16(10,true);
  let cdSize=dvE.getUint32(12,true);
  let cdOffset=dvE.getUint32(16,true);
  if((total===0xffff||cdOffset===0xffffffff||cdSize===0xffffffff)&&eocd>=20){
    const locOff=eocd-20;
    const dvL=new DataView(tail.buffer,tail.byteOffset+locOff,20);
    if(dvL.getUint32(0,true)===0x07064b50){
      const z64Off=Number(dvL.getBigUint64(8,true));
      const z64Buf=new DataView(await file.slice(z64Off,z64Off+56).arrayBuffer());
      if(z64Buf.getUint32(0,true)===0x06064b50){
        total=Number(z64Buf.getBigUint64(32,true));
        cdSize=Number(z64Buf.getBigUint64(40,true));
        cdOffset=Number(z64Buf.getBigUint64(48,true));
      }
    }
  }
  const cdBuf=new Uint8Array(await file.slice(cdOffset,cdOffset+cdSize).arrayBuffer());
  const dvC=new DataView(cdBuf.buffer,cdBuf.byteOffset,cdBuf.byteLength);
  const entries=[];
  let pos=0;
  for(let i=0;i<total&&pos+46<=cdBuf.length;i++){
    if(dvC.getUint32(pos,true)!==0x02014b50)break;
    const flags=dvC.getUint16(pos+8,true);
    const method=dvC.getUint16(pos+10,true);
    let compSize=dvC.getUint32(pos+20,true);
    let uncompSize=dvC.getUint32(pos+24,true);
    const fnLen=dvC.getUint16(pos+28,true);
    const exLen=dvC.getUint16(pos+30,true);
    const cmLen=dvC.getUint16(pos+32,true);
    let lhoff=dvC.getUint32(pos+42,true);
    const name=decodeZipName(cdBuf.subarray(pos+46,pos+46+fnLen),(flags&0x800)!==0);
    if((compSize===0xffffffff||uncompSize===0xffffffff||lhoff===0xffffffff)&&exLen>=4){
      let ep=pos+46+fnLen,eend=ep+exLen;
      while(ep+4<=eend){
        const eid=dvC.getUint16(ep,true),esz=dvC.getUint16(ep+2,true);
        if(eid===1){
          let p64=ep+4;
          if(uncompSize===0xffffffff&&p64+8<=ep+4+esz){uncompSize=Number(dvC.getBigUint64(p64,true));p64+=8}
          if(compSize===0xffffffff&&p64+8<=ep+4+esz){compSize=Number(dvC.getBigUint64(p64,true));p64+=8}
          if(lhoff===0xffffffff&&p64+8<=ep+4+esz){lhoff=Number(dvC.getBigUint64(p64,true))}
          break;
        }
        ep+=4+esz;
      }
    }
    if(!name.endsWith('/'))entries.push({name,method,compSize,uncompSize,lhoff});
    pos+=46+fnLen+exLen+cmLen;
  }
  return entries;
}
async function readZipEntryBytes(file,ent){
  const lfh=new DataView(await file.slice(ent.lhoff,ent.lhoff+30).arrayBuffer());
  const fnLen=lfh.getUint16(26,true),exLen=lfh.getUint16(28,true);
  const start=ent.lhoff+30+fnLen+exLen;
  if(ent.compSize===0)return new Uint8Array(0);
  if(ent.method===0)return new Uint8Array(await file.slice(start,start+ent.compSize).arrayBuffer());
  if(ent.method!==8)throw new Error('不支持的 ZIP 压缩方式: '+ent.method);
  const ff=globalThis.fflate;
  if(!ff||typeof ff.UnzipInflate!=='function')throw new Error('fflate 未加载，无法解压 ZIP 条目');
  const chunks=[];let err=null,done=false;
  const inf=new ff.UnzipInflate();
  inf.ondata=(e,dat,fin)=>{if(e){err=e;return}if(dat&&dat.length)chunks.push(dat);if(fin)done=true};
  const CH=65536;let off=0;
  while(off<ent.compSize){
    const end=Math.min(ent.compSize,off+CH);
    inf.push(new Uint8Array(await file.slice(start+off,start+end).arrayBuffer()),end===ent.compSize);
    if(err)throw err;
    off=end;
  }
  if(err)throw err;
  if(!done)throw new Error('ZIP 条目解压未完成（数据截断）');
  let len=0;for(const c of chunks)len+=c.length;
  const out=new Uint8Array(len);let o=0;
  for(const c of chunks){out.set(c,o);o+=c.length}
  return out;
}

function readZipEntryStream(file,ent){
  let start=null,off=0,inf=null,err=null,done=false;
  const q=[];
  const CH=1048576;
  return new ReadableStream({
    async pull(ctrl){
      try{
        if(start===null){
          const lfh=new DataView(await file.slice(ent.lhoff,ent.lhoff+30).arrayBuffer());
          start=ent.lhoff+30+lfh.getUint16(26,true)+lfh.getUint16(28,true);
          if(ent.method===8){
            const ff=globalThis.fflate;
            if(!ff||typeof ff.UnzipInflate!=='function')throw new Error('fflate 未加载，无法解压 ZIP 条目');
            inf=new ff.UnzipInflate();
            inf.ondata=(e,d,fin)=>{if(e){err=e;return}if(d&&d.length)q.push(d);if(fin)done=true};
          }else if(ent.method!==0)throw new Error('不支持的 ZIP 压缩方式: '+ent.method);
        }
        for(;;){
          if(q.length){ctrl.enqueue(q.shift());return}
          if(err)throw err;
          if(done||off>=ent.compSize){
            if(ent.method===8&&!done)throw new Error('ZIP 条目解压未完成（数据截断）');
            ctrl.close();return;
          }
          const end=Math.min(ent.compSize,off+CH);
          const buf=new Uint8Array(await file.slice(start+off,start+end).arrayBuffer());
          off=end;
          if(ent.method===0){ctrl.enqueue(buf);return}
          inf.push(buf,end>=ent.compSize);
        }
      }catch(e){ctrl.error(e)}
    }
  });
}

