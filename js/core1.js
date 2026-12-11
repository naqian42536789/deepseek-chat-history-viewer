
const ESC={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>ESC[c]);
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const safeUrl=u=>{const s=String(u||'').trim();return /^https?:\/\//i.test(s)?s:''};


const isConvHead=h=>/"(?:messages|mapping|chat_messages)"\s*:/.test(h)||(/"title"\s*:/.test(h)&&/"id"\s*:/.test(h));


const WRAP_STRONG=new Set(['conversations','sessions','chats','chat_sessions','records']);
const WRAP_KEYS=new Set([...WRAP_STRONG,'items','data','history']);
function makeScanner(){
  let mode=null,itemDepth=0,depth=0;
  let inS=false,carryOdd=false;
  let sBuf=null,sA=0,part=null;
  let lastStr=null;
  let lastKey='',lastKeyDepth=0,oKeys=0;
  let col=false,segStart=-1,parts=[],plen=0;
  const done=[];
  const keyOf=()=>{
    if(!lastStr)return'';
    if(lastStr.txt!=null)return lastStr.txt;
    const{b,a,e}=lastStr;if(e-a>64)return'';
    let s='';for(let i=a;i<e;i++)s+=String.fromCharCode(b[i]);return s;
  };
  function push(chunk){
    const n=chunk.length;let i=0;
    if(col)segStart=0;
    while(i<n){
      if(inS){
        let from=i,q;
        for(;;){
          q=chunk.indexOf(34,from);
          if(q<0)break;
          let j=q-1,bs=0;while(j>=i&&chunk[j]===92){bs++;j--}
          if(j<i&&i===0&&carryOdd)bs++;
          if(bs%2===0)break;
          from=q+1;
        }
        if(q<0){
          let j=n-1,bs=0;while(j>=i&&chunk[j]===92){bs++;j--}
          if(j<i&&i===0&&carryOdd)bs++;
          carryOdd=bs%2===1;
          if(sBuf===chunk)part=Array.from(chunk.subarray(sA,Math.min(n,sA+65)));
          else if(part&&part.length<=64){for(let k=0;k<n&&part.length<=64;k++)part.push(chunk[k])}
          i=n;break;
        }
        if(sBuf===chunk)lastStr={b:chunk,a:sA,e:q};
        else if(part&&part.length<=64){
          let t='';for(const c of part)t+=String.fromCharCode(c);
          for(let k=0;k<q&&t.length<=64;k++)t+=String.fromCharCode(chunk[k]);
          lastStr={txt:t.length<=64?t:''};
        }else lastStr=null;
        inS=false;part=null;sBuf=null;i=q+1;continue;
      }
      const b=chunk[i];
      if(b===34){inS=true;sBuf=chunk;sA=i+1;part=null;carryOdd=false;i++;continue}
      if(b===58){
        lastKey=keyOf();lastKeyDepth=depth;lastStr=null;
        if(mode==='o'&&depth===1)oKeys++;
        i++;continue;
      }
      if(b===123||b===91){
        if(!mode){mode=b===91?'a':'o';itemDepth=b===91?2:1}
        depth++;
        if(b===91&&mode==='o'&&WRAP_KEYS.has(lastKey)&&depth===lastKeyDepth+1&&(oKeys<=1||WRAP_STRONG.has(lastKey))){
          itemDepth=depth+1;mode='w';col=false;parts=[];plen=0;segStart=-1;
        }
        if(b===123&&depth===itemDepth&&!col){col=true;segStart=i;parts=[];plen=0}
        i++;continue;
      }
      if(b===125||b===93){
        if(b===125&&col&&depth===itemDepth){
          const seg=chunk.subarray(segStart,i+1);parts.push(seg);plen+=seg.length;
          done.push({chunks:parts,len:plen});
          col=false;segStart=-1;parts=[];plen=0;
        }
        if(b===93&&mode==='w'&&depth===itemDepth-1)itemDepth=-1;
        depth--;if(depth<0)depth=0;
        if(depth===0&&!col){mode=null;itemDepth=0;lastKey='';lastStr=null;oKeys=0}
        i++;continue;
      }
      i++;
    }
    if(inS&&sBuf===chunk&&part===null)part=Array.from(chunk.subarray(sA,Math.min(n,sA+65)));
    if(col&&segStart>=0){const seg=chunk.subarray(segStart,n);parts.push(seg);plen+=seg.length;segStart=-1}
    return done.splice(0);
  }
  return{push,tail:()=>col?{chunks:parts,len:plen}:null};
}
function concatBytes(chunks,len){
  const out=new Uint8Array(len);let o=0;
  for(const c of chunks){out.set(c,o);o+=c.length}
  return out;
}
function headText(chunks,len,n){
  n=n||4096;
  const m=Math.min(n,len),out=new Uint8Array(m);let o=0;
  for(const c of chunks){
    if(o>=m)break;
    const take=Math.min(c.length,m-o);
    out.set(c.subarray(0,take),o);o+=take;
  }
  return new TextDecoder().decode(out);
}
