

let db,meta=[],contentHits=null,shown=100,curId=null,curRec=null,curSel={},curMsgs=[],limit=300,viewOffset=0,contentToken=0,curSrc='',curOff=null,curLen=null;
let expandAllThink=false,monthFilter='';
let qmode='t';
let dbLoaded=false,dbLoading=false;


function applyTheme(t){
  let v=t||LS.get('ds_viewer_theme')||'light';

  if(!t&&v==='auto')v='light';
  LS.set('ds_viewer_theme',v);
  if(v==='auto')document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme',v);
  $$('#thm button').forEach(b=>b.classList.toggle('on',b.dataset.t===v));
  renderMm();
}
const isDark=()=>document.documentElement.getAttribute('data-theme')==='dark'||(document.documentElement.getAttribute('data-theme')!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches);
$('#thm').onclick=e=>{const b=e.target.closest('button[data-t]');if(b)applyTheme(b.dataset.t)};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>renderMm());
applyTheme();


let chatZoom=+(LS.get('ds_viewer_zoom')||1);
if(!(chatZoom>=0.2&&chatZoom<=1.2))chatZoom=1;
function applyChatZoom(){

  const msgs=$('#msgs');
  const oldZoom=+(getComputedStyle(document.documentElement).getPropertyValue('--chat-zoom'))||chatZoom;
  let u0=null,off=0;
  if(msgs){const r=msgs.getBoundingClientRect();off=r.height/2;u0=(msgs.scrollTop+off)/oldZoom}
  document.documentElement.style.setProperty('--chat-zoom',chatZoom);
  LS.set('ds_viewer_zoom',chatZoom);
  const l=$('#zm-lab');if(l)l.textContent=Math.round(chatZoom*100)+'%';
  if(msgs&&u0!=null)setScrollInstant(msgs,Math.max(0,Math.min(msgs.scrollHeight-msgs.clientHeight,u0*chatZoom-off)));
  updateReadProgress();
}
$('#zm-dec').onclick=()=>{chatZoom=Math.max(0.2,+(chatZoom-0.1).toFixed(2));applyChatZoom()};
$('#zm-inc').onclick=()=>{chatZoom=Math.min(1.2,+(chatZoom+0.1).toFixed(2));applyChatZoom()};
applyChatZoom();


let pinch=null,pinchRaf=0;
const msgsEl=$('#msgs');
const chatColEl=()=>$('#msgs .chat-col');
msgsEl.addEventListener('touchstart',e=>{
  if(e.touches.length===2){
    const t0=e.touches[0],t1=e.touches[1];
    const col=chatColEl();if(!col)return;
    const rect=msgsEl.getBoundingClientRect();
    const off=(t0.clientY+t1.clientY)/2-rect.top;
    const cr=col.getBoundingClientRect();
    pinch={
      d0:Math.hypot(t1.clientX-t0.clientX,t1.clientY-t0.clientY),
      z0:chatZoom,
      u0:(msgsEl.scrollTop+off)/chatZoom,
      ox:(t0.clientX+t1.clientX)/2-cr.left,
      oy:(t0.clientY+t1.clientY)/2-cr.top,
      d:0,x:(t0.clientX+t1.clientX)/2,y:(t0.clientY+t1.clientY)/2
    };
  }
},{passive:true});
msgsEl.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  e.preventDefault();
  const t0=e.touches[0],t1=e.touches[1];
  pinch.d=Math.hypot(t1.clientX-t0.clientX,t1.clientY-t0.clientY);
  pinch.x=(t0.clientX+t1.clientX)/2;
  pinch.y=(t0.clientY+t1.clientY)/2;
  if(pinchRaf)return;
  pinchRaf=requestAnimationFrame(()=>{
    pinchRaf=0;
    if(!pinch||!pinch.d||!pinch.d0)return;
    const nz=Math.max(0.2,Math.min(1.2,+(pinch.z0*(pinch.d/pinch.d0)).toFixed(3)));
    const s=nz/pinch.z0;
    const col=chatColEl();if(!col)return;

    const cr2=col.getBoundingClientRect(),ps=pinch.s||1;
    pinch.ox=(pinch.x-cr2.left)/ps;pinch.oy=(pinch.y-cr2.top)/ps;
    pinch.s=s;
    col.style.transformOrigin=`${pinch.ox}px ${pinch.oy}px`;
    col.style.transform=`scale(${s})`;
    const l=$('#zm-lab');if(l)l.textContent=Math.round(nz*100)+'%';
    pinch.nz=nz;
  });
},{passive:false});
const pinchEnd=e=>{
  if(!pinch)return;
  if(e.touches.length<2){
    if(pinchRaf){cancelAnimationFrame(pinchRaf);pinchRaf=0}
    let nz=pinch.nz!=null?pinch.nz:chatZoom;

    if(pinch.nz!=null&&chatZoom!==pinch.z0)nz=Math.max(0.2,Math.min(1.2,chatZoom*(pinch.nz/pinch.z0)));
    const col=chatColEl();
    if(col){col.style.transform='';col.style.transformOrigin=''}

    chatZoom=Math.max(0.2,Math.min(1.2,+nz.toFixed(3)));
    document.documentElement.style.setProperty('--chat-zoom',chatZoom);
    const l=$('#zm-lab');if(l)l.textContent=Math.round(chatZoom*100)+'%';
    const rect=msgsEl.getBoundingClientRect();
    const off=pinch.y-rect.top;

    setScrollInstant(msgsEl,Math.max(0,Math.min(msgsEl.scrollHeight-msgsEl.clientHeight,pinch.u0*chatZoom-off)));
    LS.set('ds_viewer_zoom',chatZoom);
    updateReadProgress();
    pinch=null;
  }
};
msgsEl.addEventListener('touchend',pinchEnd,{passive:true});
msgsEl.addEventListener('touchcancel',pinchEnd,{passive:true});


let olZoom=+(LS.get('ds_viewer_olzoom')||1);
if(!(olZoom>=0.5&&olZoom<=1.5))olZoom=1;
document.documentElement.style.setProperty('--ol-zoom',olZoom);
let olPinch=null,olPinchRaf=0;
const olEl=$('#ol');
olEl.addEventListener('touchstart',e=>{
  if(e.touches.length===2){
    const t0=e.touches[0],t1=e.touches[1];
    const rect=olEl.getBoundingClientRect();
    const off=(t0.clientY+t1.clientY)/2-rect.top;
    olPinch={
      d0:Math.hypot(t1.clientX-t0.clientX,t1.clientY-t0.clientY),
      z0:olZoom,
      u0:(olEl.scrollTop+off)/olZoom,
      ox:(t0.clientX+t1.clientX)/2-rect.left,
      oy:(t0.clientY+t1.clientY)/2-rect.top,
      d:0,x:(t0.clientX+t1.clientX)/2,y:(t0.clientY+t1.clientY)/2
    };
  }
},{passive:true});
olEl.addEventListener('touchmove',e=>{
  if(!olPinch||e.touches.length!==2)return;
  e.preventDefault();
  const t0=e.touches[0],t1=e.touches[1];
  olPinch.d=Math.hypot(t1.clientX-t0.clientX,t1.clientY-t0.clientY);
  olPinch.x=(t0.clientX+t1.clientX)/2;
  olPinch.y=(t0.clientY+t1.clientY)/2;
  if(olPinchRaf)return;
  olPinchRaf=requestAnimationFrame(()=>{
    olPinchRaf=0;
    if(!olPinch||!olPinch.d||!olPinch.d0)return;
    const nz=Math.max(0.5,Math.min(1.5,+(olPinch.z0*(olPinch.d/olPinch.d0)).toFixed(3)));
    const s=nz/olPinch.z0;
    const cr2=olEl.getBoundingClientRect(),ps=olPinch.s||1;
    olPinch.ox=(olPinch.x-cr2.left)/ps;olPinch.oy=(olPinch.y-cr2.top)/ps;
    olPinch.s=s;
    olEl.style.transformOrigin=`${olPinch.ox}px ${olPinch.oy}px`;
    olEl.style.transform=`scale(${s})`;
    olPinch.nz=nz;
  });
},{passive:false});
const olPinchEnd=e=>{
  if(!olPinch)return;
  if(e.touches.length<2){
    if(olPinchRaf){cancelAnimationFrame(olPinchRaf);olPinchRaf=0}
    let nz=olPinch.nz!=null?olPinch.nz:olZoom;
    if(olPinch.nz!=null&&olZoom!==olPinch.z0)nz=Math.max(0.5,Math.min(1.5,olZoom*(olPinch.nz/olPinch.z0)));
    olEl.style.transform='';olEl.style.transformOrigin='';
    olZoom=Math.max(0.5,Math.min(1.5,+nz.toFixed(3)));
    document.documentElement.style.setProperty('--ol-zoom',olZoom);
    const rect=olEl.getBoundingClientRect();
    const off=olPinch.y-rect.top;
    olEl.scrollTop=Math.max(0,Math.min(olEl.scrollHeight-olEl.clientHeight,olPinch.u0*olZoom-off));
    LS.set('ds_viewer_olzoom',olZoom);
    if(olEl._fsGeom)olEl._fsGeom();
    olPinch=null;
  }
};
olEl.addEventListener('touchend',olPinchEnd,{passive:true});
olEl.addEventListener('touchcancel',olPinchEnd,{passive:true});


document.addEventListener('paste',e=>{
  const f=e.clipboardData&&e.clipboardData.files;
  if(f&&f.length){e.preventDefault();handleImportFiles(f)}
});

document.addEventListener('visibilitychange',()=>{if(document.hidden)saveLast()});
window.addEventListener('pagehide',saveLast);

render();
restoreLast();
