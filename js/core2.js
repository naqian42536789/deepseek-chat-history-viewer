

function codeCard(lang,code){
  const l=(lang||'').toLowerCase();
  const head=(extra)=>`<div class="cbh"><span class="cblang">${esc(lang||'text')}</span><span class="cbacts">${extra}<button class="cpc">复制</button></span></div>`;
  if(l==='mermaid'){
    return `<div class="cbk mm" data-lang="mermaid"><div class="cbh"><span class="cblang">mermaid</span><span class="cbacts"><button class="mm-tog on" data-m="chart">图表</button><button class="mm-tog" data-m="code">源码</button><button class="cpc">复制</button></span></div><div class="mm-wrap">图表加载中…</div><pre hidden><code>${esc(code)}</code></pre></div>`;
  }
  const pv=l==='html'||l==='svg'||(l==='xml'&&/<svg[\s>]/i.test(code));
  return `<div class="cbk" data-lang="${esc(l)}">${head(pv?'<button class="cpv">预览</button>':'')}<pre><code>${esc(code)}</code></pre></div>`;
}
const mathSpan=(tex,disp)=>`<span class="kx${disp?' kxb':''}" data-t="${esc(tex)}">${esc(disp?'$$'+tex+'$$':'$'+tex+'$')}</span>`;

function citeBadge(numStr,zeroHint,env){
  const refs=env.refs,n=+numStr;
  let r=refs.findIndex(x=>x.cite_index===n);
  if(r<0)r=zeroHint?(refs[n]?n:(refs[n-1]?n-1:-1)):(refs[n-1]?n-1:(refs[n]?n:-1));
  if(r<0)return`<sup class="cite-x">[${esc(numStr)}]</sup>`;
  const x=refs[r];
  return`<button type="button" class="cite" data-mi="${env.mi}" data-ri="${r}">${x.cite_index!=null?x.cite_index:n}</button>`;
}

function inline(s,env){
  const lks=[];
  const hold=h=>{lks.push(h);return`\u0003L${lks.length-1}\u0003`};
  s=s.replace(/!\[([^\]\n]*)\]\((https?:[^)\s]+)\)/g,(_,alt,url)=>{
    const u=safeUrl(url);
    return hold(u?`<img class="md-img" src="${esc(u)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer">`:esc(alt));
  });
  s=s.replace(/\[([^\]\n]+)\]\((https?:(?:[^()\s]|\([^()\s]*\))+)\)/g,(_,label,url)=>{
    const u=safeUrl(url);
    return hold(u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:esc(label));
  });
  s=s.replace(/<(https?:\/\/[^\s<>]+)>/g,(_,url)=>hold(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>`));
  s=s.replace(/(^|[\s(（\u0003])(https?:\/\/[^\s<>"'）)\u0003\u0000]+[^\s<>"'）)\u0003\u0000.,;:!?，。；：！？、])/g,(_,pre,url)=>
    pre+hold(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>`));
  let e=cjkEmphasis(esc(s));
  e=e.replace(/~~([^~\n]+?)~~/g,'<s>$1</s>')
     .replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g,'$1')
     .replace(/[\[【]citation:(\d+)[\]】]/gi,(_,n)=>citeBadge(n,false,env))
     .replace(/\[!?reference:(\d+)\]/gi,(_,n)=>citeBadge(n,true,env))
     .replace(/\u0003L(\d+)\u0003/g,(_,i)=>lks[+i])
     .replace(/\u0000(IC|MB|MI)_(\d+)\u0000/g,(_,k,i)=>env.slots[k][+i]);
  return e;
}

const RE_LI=/^(\s*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const RE_HR=/^\s*([-*_])(?:\s*\1){2,}\s*$/;
const RE_H=/^\s{0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const RE_TD=/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const RE_CB=/^\s*\u0000CB_(\d+)\u0000\s*$/;
const indentOf=s=>s.replace(/\t/g,'    ').length;
const dedent=(l,k)=>{l=l.replace(/^\t+/,t=>'    '.repeat(t.length));let i=0;while(i<k&&l[i]===' ')i++;return l.slice(i)};
const splitRow=l=>l.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(x=>x.replace(/\\\|/g,'|').trim());
const isBlockStart=l=>RE_H.test(l)||RE_HR.test(l)||RE_CB.test(l)||/^\s*>/.test(l);

function table(lines,i,env){
  const hd=splitRow(lines[i]);
  const al=splitRow(lines[i+1]).map(c=>/^:-+:$/.test(c)?'center':/-+:$/.test(c)?'right':'');
  i+=2;
  const rows=[];
  while(i<lines.length&&lines[i].trim()&&lines[i].includes('|')&&!RE_CB.test(lines[i])){rows.push(splitRow(lines[i]));i++}
  const cell=(t,k,tag)=>`<${tag}${al[k]?` style="text-align:${al[k]}"`:''}>${inline(t||'',env)}</${tag}>`;
  return{html:`<div class="tw"><table><thead><tr>${hd.map((x,k)=>cell(x,k,'th')).join('')}</tr></thead><tbody>${
    rows.map(r=>`<tr>${hd.map((_,k)=>cell(r[k],k,'td')).join('')}</tr>`).join('')}</tbody></table></div>`,next:i};
}


function list(lines,i,env){
  const m0=RE_LI.exec(lines[i]);
  const base=indentOf(m0[1]),ordered=/^\d/.test(m0[2]);
  const start=ordered?parseInt(m0[2],10):1;
  const items=[];
  while(i<lines.length){
    const m=RE_LI.exec(lines[i]);
    if(!m||RE_HR.test(lines[i]))break;
    const ind=indentOf(m[1]);
    if(ind>=base+2||ind<base-1||/^\d/.test(m[2])!==ordered)break;
    const off=ind+m[2].length+1;
    const body=[m[3]];i++;
    while(i<lines.length){
      const l=lines[i];
      if(!l.trim()){
        let j=i+1;while(j<lines.length&&!lines[j].trim())j++;
        if(j>=lines.length)break;
        const ni=indentOf(/^\s*/.exec(lines[j])[0]);
        if(ni>=ind+2){for(let k=i;k<j;k++)body.push('');i=j;continue}
        const sib=RE_LI.exec(lines[j]);
        if(sib&&ni>=base-1&&ni<base+2&&/^\d/.test(sib[2])===ordered)i=j;
        break;
      }
      const ni=indentOf(/^\s*/.exec(l)[0]);
      if(ni>=ind+2){body.push(dedent(l,Math.min(ni,off)));i++;continue}
      if(RE_LI.test(l)||isBlockStart(l))break;
      if(body[body.length-1].trim()!==''){body.push(l.trim());i++;continue}
      break;
    }
    let first=body[0],task='';
    const tm=/^\[( |x|X)\][ \t]+(.*)$/.exec(first);
    if(tm){task=`<input type="checkbox" disabled${tm[1]===' '?'':' checked'}> `;body[0]=tm[2]}
    const h=blocks(body,env).replace(/^<p>([\s\S]*?)<\/p>/,'$1');
    items.push(`<li${task?' class="task"':''}>${task}${h}</li>`);
  }
  const tag=ordered?'ol':'ul';
  return{html:`<${tag}${ordered&&start!==1?` start="${start}"`:''}>${items.join('')}</${tag}>`,next:i};
}

function blocks(lines,env){
  const out=[];let para=[];
  const flush=()=>{
    if(para.length){out.push('<p>'+inline(para.join('\n'),env).replace(/\n/g,'<br>')+'</p>');para=[]}
  };
  let i=0;
  while(i<lines.length){
    const l=lines[i];
    if(!l.trim()){flush();i++;continue}
    let m;
    if((m=RE_CB.exec(l))){flush();out.push(env.slots.CB[+m[1]]);i++;continue}
    if((m=RE_H.exec(l))){flush();out.push(`<h${m[1].length}>${inline(m[2],env)}</h${m[1].length}>`);i++;continue}
    if(RE_HR.test(l)){flush();out.push('<hr>');i++;continue}
    if(l.includes('|')&&i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].includes('-')&&RE_TD.test(lines[i+1])){
      flush();const r=table(lines,i,env);out.push(r.html);i=r.next;continue;
    }
    if(/^\s*>/.test(l)){
      flush();const q=[];
      while(i<lines.length&&/^\s*>/.test(lines[i])){q.push(lines[i].replace(/^\s*> ?/,''));i++}
      out.push('<blockquote>'+blocks(q,env)+'</blockquote>');continue;
    }
    if(RE_LI.test(l)){flush();const r=list(lines,i,env);out.push(r.html);i=r.next;continue}
    para.push(l.replace(/^\s+/,''));i++;
  }
  flush();
  return out.join('');
}


const FENCE=/(^|\n)([ \t]*)(`{3,}|~{3,})([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\3[ \t]*(?=\n|$)|$)/g;
function fmtMd(raw,refs,mi){
  if(!raw)return'';
  const slots={CB:[],IC:[],MB:[],MI:[]};
  let s=String(raw).replace(/\r\n?/g,'\n');
  s=s.replace(FENCE,(all,lead,ind,fence,info,code)=>{
    const k=ind.replace(/\t/g,'    ').length;
    if(k)code=code.split('\n').map(l=>dedent(l,k)).join('\n');
    const i=slots.CB.push(codeCard(info.trim().split(/\s+/)[0]||'',code.replace(/\n$/,'')))-1;
    return`${lead}${ind}\u0000CB_${i}\u0000\n`;
  });
  s=s.replace(/(`+)([^`\n]+?)\1/g,(_,__,code)=>`\u0000IC_${slots.IC.push(`<code>${esc(code)}</code>`)-1}\u0000`);
  const blk=(_,tex)=>`\u0000MB_${slots.MB.push(mathSpan(tex.trim(),true))-1}\u0000`;
  s=s.replace(/\\\[([\s\S]+?)\\\]/g,blk).replace(/\$\$([\s\S]+?)\$\$/g,blk);
  s=s.replace(/\\\((.+?)\\\)/g,(_,tex)=>`\u0000MI_${slots.MI.push(mathSpan(tex.trim(),false))-1}\u0000`);
  s=s.replace(/(^|[^\\$])\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g,(_,pre,tex)=>`${pre}\u0000MI_${slots.MI.push(mathSpan(tex.trim(),false))-1}\u0000`);
  const html=blocks(s.split('\n'),{slots,refs:refs||[],mi:mi==null?-1:mi});
  return html.replace(/\u0000CB_(\d+)\u0000/g,(_,k)=>slots.CB[+k]);
}


function stripMd(s){
  if(!s)return'';
  return s
    .replace(/```[a-zA-Z0-9_-]*\n?/g,'').replace(/`([^`]*)`/g,'$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/\[!?citation:\d+\]/gi,'').replace(/\[!?reference:\d+\]/gi,'')
    .replace(/\*\*([^*]*)\*\*/g,'$1').replace(/__([^_]*)__/g,'$1').replace(/~~([^~]*)~~/g,'$1')
    .replace(/\*(?=\S)([^*\n]+?)(?<=\S)\*/g,'$1')
    .replace(/^(\s*)[*+]\s+/gm,'$1- ')
    .replace(/^#{1,6}\s+/gm,'').replace(/^>\s?/gm,'').replace(/^---+\s*$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
}


const _cjkRe=/[\u2E80-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/;
const _cjkPunctRe=/[\u2013-\u2014\u2018-\u201F\u2026\u3001-\u303F\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]/;
function _cls(ch){
  if(ch==null||ch==='')return'ws';
  if(/\s/.test(ch))return'ws';
  if(_cjkPunctRe.test(ch))return'cjkPunct';
  if(_cjkRe.test(ch))return'cjk';
  if(/\p{P}/u.test(ch))return'punct';
  return'other';
}

function _flank(prev,next,cjkFriendly){
  const pc=_cls(prev),nc=_cls(next);
  if(!cjkFriendly){
    const pp=pc==='punct'||pc==='cjkPunct',np=nc==='punct'||nc==='cjkPunct';
    const LF=nc!=='ws'&&!(np&&(pc!=='ws'&&!pp));
    const RF=pc!=='ws'&&!(pp&&(nc!=='ws'&&!np));
    return{LF,RF};
  }
  const LF=nc!=='ws'&&!(nc==='punct'&&(pc!=='ws'&&pc!=='punct'&&pc!=='cjk'));
  const RF=pc!=='ws'&&!(pc==='punct'&&(nc!=='ws'&&nc!=='punct'&&nc!=='cjk'));
  return{LF,RF};
}
function _asteriskMd(s,runLen){

  let out='',i=0;
  while(i<s.length){
    if(s[i]!=='*'){out+=s[i++];continue}

    if(i>0&&s[i-1]==='\\'&&out.endsWith('\\')){out=out.slice(0,-1)+'*';i++;continue}
    let j=i;while(j<s.length&&s[j]==='*')j++;
    const run=j-i;
    if(runLen===2&&run!==2&&run!==3){out+=s.slice(i,j);i=j;continue}
    if(runLen===1&&run!==1){out+=s.slice(i,j);i=j;continue}
    const mark=runLen===2?(run===3?'***':'**'):'*';
    const prev=i>0?s[i-1]:null,next=j<s.length?s[j]:null;
    const {LF}=_flank(prev,next,runLen===2);
    if(!LF){out+=mark;i+=run;continue}
    let k=j,close=-1;
    while(k<s.length){
      if(s[k]==='*'){
        let e=k;while(e<s.length&&s[e]==='*')e++;
        const crun=e-k;
        const okRun=runLen===2?(crun===2||crun===3):crun===1;
        if(okRun){
          const cprev=k>0?s[k-1]:null,cnext=e<s.length?s[e]:null;
          const {RF}=_flank(cprev,cnext,runLen===2);

          if(RF&&((runLen===2&&crun===run)||runLen===1)){close=k;break}
        }
        k=e;
      }else k++;
    }
    if(close<0){out+=mark;i+=run;continue}
    const inner=s.slice(j,close);
    if(!inner||/^\s/.test(inner)||/\s$/.test(inner)||inner.includes('\n\n')){
      out+=mark;i+=run;continue;
    }
    out+=runLen===2?(run===3?`<b><i>${inner}</i></b>`:`<b>${inner}</b>`):`<i>${inner}</i>`;
    i=close+run;
  }
  return out;
}
function cjkEmphasis(s){
  return _asteriskMd(_asteriskMd(s,2),1);
}


const TN={input_tokens:'输入 Token（未命中缓存）',cache_read_input_tokens:'输入 Token（缓存命中）',cache_creation_input_tokens:'输入 Token（缓存创建）',total_input_tokens:'总输入 Token',output_tokens:'输出 Token（含思考）',reasoning_tokens:'思考 Token（已含在输出中）',total_tokens:'总计 Token',prompt_tokens:'输入 Token',completion_tokens:'输出 Token',accumulated_token_usage:'累计 Token 用量',prompt_cache_hit_tokens:'缓存命中（输入）',prompt_cache_miss_tokens:'缓存未命中（输入）'};
function renderTokenInfo(m){
  const items=[];
  if(m.ts)items.push(`<div>时间：${new Date(m.ts).toLocaleString()}</div>`);
  if(m.model)items.push(`<div>模型：${esc(m.model)}</div>`);
  if(m.tags)items.push(`<div>模式：${esc(m.tags)}</div>`);
  if(m.tok){
    for(const k of Object.keys(m.tok)){
      items.push(`<div>${esc(TN[k]||k)}：${esc(String(m.tok[k]))}</div>`);
    }
  }
  return items.length?`<div class="info" hidden>${items.join('')}</div>`:'';
}
