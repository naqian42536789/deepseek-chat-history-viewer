'use strict';

const fs=require('fs'), path=require('path'), vm=require('vm');
const root=path.join(__dirname,'..');
const fflate=require('fflate');

let pass=0, fail=0; const failures=[];
function ok(name, cond, extra){
  if(cond){pass++; console.log('PASS '+name)}
  else{fail++; failures.push(name); console.log('FAIL '+name+(extra!=null?' — '+extra:''))}
}
function eq(name, a, b){
  ok(name, a===b, 'got '+JSON.stringify(a)+' want '+JSON.stringify(b));
}
function has(name, s, sub){ ok(name, typeof s==='string'&&s.includes(sub), 'missing '+JSON.stringify(sub)+' in '+JSON.stringify(s)); }
function lacks(name, s, sub){ ok(name, typeof s==='string'&&!s.includes(sub), 'unexpected '+JSON.stringify(sub)+' in '+JSON.stringify(s)); }


const sb={console, performance, TextDecoder, TextEncoder, Blob, ReadableStream};
sb.window=sb;
sb.localStorage={_m:{}, getItem(k){return Object.prototype.hasOwnProperty.call(this._m,k)?this._m[k]:null},
  setItem(k,v){this._m[k]=String(v)}, removeItem(k){delete this._m[k]}};
const ctx=vm.createContext(sb);
function load(rel){ vm.runInContext(fs.readFileSync(path.join(root,rel),'utf8'), ctx, {filename: rel}); }
load('vendor/fflate/fflate.umd.js');
ok('fflate 全局已加载（UnzipInflate 可用）', typeof sb.fflate==='object'&&typeof sb.fflate.UnzipInflate==='function');
load('js/core.js'); load('js/core1.js'); load('js/core2.js');
const get=n=>vm.runInContext(n, ctx);
const normalize=get('normalize'), treeIsValid=get('treeIsValid'), pathMsgs=get('pathMsgs'),
  buildTreeFromMessages=get('buildTreeFromMessages'), kids=get('kids'), ts=get('ts'), tokInfo=get('tokInfo'),
  procBatch=get('procBatch'), WS=get('WS'),
  makeScanner=get('makeScanner'), concatBytes=get('concatBytes'), isConvHead=get('isConvHead'),
  fmtMd=get('fmtMd'), stripMd=get('stripMd'), readZipDirectory=get('readZipDirectory'),
  readZipEntryBytes=get('readZipEntryBytes');
ok('三个文件无顶层重复声明（能一起加载即证明）', true);


const BRANCH={id:'c1', title:'分支测试', messages:[
  {id:1, parent_id:null, role:'user', content:'你好', create_time:1700000000000},
  {id:2, parent_id:1, role:'assistant', content:'你好呀'},
  {id:3, parent_id:2, role:'user', content:'继续 A'},
  {id:4, parent_id:2, role:'user', content:'继续 B'},
  {id:5, parent_id:3, role:'assistant', content:'A 的回答'},
  {id:6, parent_id:4, role:'assistant', content:'B 的回答'},
], current_message_id:6};
const nb=normalize(BRANCH);
ok('normalize 分支：current_message_id=6 走 B 分支',
  nb&&nb.msgs.map(m=>m.t).join('|')==='你好|你好呀|继续 B|B 的回答', nb&&nb.msgs.map(m=>m.t).join('|'));
const nbA=normalize(Object.assign({}, BRANCH, {current_message_id:5}));
ok('normalize 分支：current_message_id=5 走 A 分支',
  nbA&&nbA.msgs.map(m=>m.t).join('|')==='你好|你好呀|继续 A|A 的回答');
const nbBad=normalize(Object.assign({}, BRANCH, {current_message_id:999}));
ok('normalize 分支：无效 current_message_id 回退到最大 id（6 → B 分支）',
  nbBad&&nbBad.msgs.map(m=>m.t).join('|')==='你好|你好呀|继续 B|B 的回答');
const nbNull=normalize(Object.assign({}, BRANCH, {current_message_id:null}));
ok('normalize 分支：current_message_id=null 也回退到最大 id',
  nbNull&&nbNull.msgs.map(m=>m.t).join('|')==='你好|你好呀|继续 B|B 的回答');

const uuidConv={id:'u1', title:'uuid', messages:[
  {id:'a1', parent_id:null, role:'user', content:'问'},
  {id:'b2', parent_id:'a1', role:'assistant', content:'答一'},
  {id:'c3', parent_id:'a1', role:'assistant', content:'答二'},
]};
const nu=normalize(uuidConv);
ok('normalize 非数字 ID：默认取最后一个孩子（答二）',
  nu&&nu.msgs.map(m=>m.t).join('|')==='问|答二', nu&&nu.msgs.map(m=>m.t).join('|'));

ok('normalize 边界：空 messages → null', normalize({title:'x', messages:[]})===null);
ok('normalize 边界：重复 id → null', normalize({messages:[
  {id:1, parent_id:null, role:'user', content:'a'}, {id:1, parent_id:null, role:'user', content:'b'}]})===null);
ok('normalize 边界：parent 缺失 → null', normalize({messages:[
  {id:1, parent_id:null, role:'user', content:'a'}, {id:2, parent_id:99, role:'assistant', content:'b'}]})===null);
ok('normalize 边界：环 → null', normalize({messages:[
  {id:1, parent_id:2, role:'user', content:'a'}, {id:2, parent_id:1, role:'assistant', content:'b'}]})===null);
ok('normalize 边界：全空内容 → null', normalize({messages:[{id:1, parent_id:null, role:'user', content:'  '} ]})===null);
ok('normalize 边界：legacy mapping 正常', (()=>{const c=normalize({title:'legacy', mapping:{
  a:{parent:null, children:['b'], message:{role:'user', content:'hi', id:'a'}},
  b:{parent:'a', children:[], message:{role:'assistant', content:'hello', id:'b'}}}, current_message_id:'b'});
  return c&&c.msgs.length===2&&c.msgs[0].r==='user'&&c.msgs[1].r==='assistant'})());

eq('ts：秒级时间戳转毫秒', ts({create_time:1700000000}), 1700000000000);
eq('ts：毫秒时间戳不变', ts({create_time:1700000000000}), 1700000000000);
ok('ts：非法/缺失返回 null', ts({})===null&&ts({create_time:'not-a-date'})===null);
ok('ts：ISO 字符串可解析', typeof ts({created_at:'2024-01-01T00:00:00Z'})==='number');
eq('tokInfo：输入=未命中+缓存命中+缓存创建，思考是输出子集',
  JSON.stringify(tokInfo({usage:{input_tokens:100, cache_read_input_tokens:50, cache_creation_input_tokens:0,
    output_tokens:200, output_tokens_details:{thinking_tokens:80}}})),
  JSON.stringify({input_tokens:100, cache_read_input_tokens:50, cache_creation_input_tokens:0,
    total_input_tokens:150, output_tokens:200, reasoning_tokens:80, total_tokens:350}));


const chainNodes={};
for(let i=0;i<3000;i++)chainNodes['n'+i]={p:i?('n'+(i-1)):null, c:i<2999?['n'+(i+1)]:[]};
const t0=Date.now();
ok('treeIsValid：3000 节点链有效', treeIsValid(chainNodes)===true);
const chainMs=Date.now()-t0;
ok('treeIsValid：3000 节点链快速返回（<500ms，实测 '+chainMs+'ms）', chainMs<500);
ok('treeIsValid：环无效', treeIsValid({a:{p:'b', c:[]}, b:{p:'a', c:[]}})==false);
ok('treeIsValid：parent 缺失无效', treeIsValid({a:{p:'zz', c:[]}})==false);
eq('kids：数字 id 按数值升序', JSON.stringify(kids({roots:['10','2','1'], nodes:{}}, '@@root')), JSON.stringify(['1','2','10']));


const bt=buildTreeFromMessages(BRANCH.messages, 6);
ok('buildTreeFromMessages：建树成功', bt.tree!==null&&bt.msgs.length===4);
ok('pathMsgs：默认走 B 分支', pathMsgs(bt.tree, null).map(m=>m.t).join('|')==='你好|你好呀|继续 B|B 的回答');
ok('pathMsgs：curSel 选 3 走 A 分支',
  pathMsgs(bt.tree, {'2':'3'}).map(m=>m.t).join('|')==='你好|你好呀|继续 A|A 的回答');
ok('pathMsgs：curSel 含不存在的选项时回退默认',
  pathMsgs(bt.tree, {'2':'999'}).map(m=>m.t).join('|')==='你好|你好呀|继续 B|B 的回答');


const convA={id:'d1', title:'会话甲', messages:[
  {id:1, parent_id:null, role:'user', content:'甲问', create_time:1700000000000},
  {id:2, parent_id:1, role:'assistant', content:'甲答', usage:{input_tokens:10, output_tokens:20}}]};
const pb=procBatch([JSON.stringify(convA), '{bad json']);
ok('procBatch：正常会话 k=c 且标题正确', pb[0].k==='c'&&pb[0].c.title==='会话甲', JSON.stringify(pb[0]).slice(0,200));
ok('procBatch：坏 JSON 记为 k=b', pb[1].k==='b');
ok('procBatch：会话统计 n/len 已算', pb[0].c.n===2&&typeof pb[0].c.len==='number');
ok('isConvHead：messages/mapping 判定', isConvHead('{"messages":[]}')===true&&isConvHead('{"foo":1}')===false);


const SCAN_CONVS=[
  {id:'s1', title:'引号 "测试"', messages:[{id:1, parent_id:null, role:'user', content:'他说："你好"，路径 C:\\temp\\file.txt\n换行', create_time:1700000000000},{id:2, parent_id:1, role:'assistant', content:'收到'}], current_message_id:2},
  {id:'s2', title:'反斜杠 \\ 尾巴', messages:[{id:1, parent_id:null, role:'user', content:'尾部反斜杠\\', create_time:1700000001000},{id:2, parent_id:1, role:'assistant', content:'a\\b\\"c\\"'}], current_message_id:2},
  {id:'s3', title:'中文 Emoji 😀', messages:[{id:1, parent_id:null, role:'user', content:'中文测试😀混合 \\u4e2d\\u6587', create_time:1700000002000},{id:2, parent_id:1, role:'assistant', content:'ok'}], current_message_id:2},
];
const enc=new TextEncoder(), dec=new TextDecoder();
function scanAll(bytes, chunkSize){
  const sc=makeScanner(), out=[];
  for(let i=0;i<bytes.length;i+=chunkSize){
    for(const it of sc.push(bytes.subarray(i, Math.min(bytes.length, i+chunkSize))))
      out.push(JSON.parse(dec.decode(concatBytes(it.chunks, it.len))));
  }
  ok('扫描器 tail 为空（无残留未闭合条目）', sc.tail()===null);
  return out;
}
for(const cs of [1,2,3,5,7,13]){
  const got=scanAll(enc.encode(JSON.stringify(SCAN_CONVS)), cs);
  ok('makeScanner：顶层数组以 '+cs+' 字节分块，3 条不丢不重且保序',
    got.length===3&&got.map(c=>c.id).join(',')==='s1,s2,s3', 'got '+got.map(c=>c&&c.id).join(','));
}
const gotJsonl=scanAll(enc.encode(SCAN_CONVS.map(c=>JSON.stringify(c)).join('\n')), 7);
ok('makeScanner：JSONL 逐行 3 条不丢不重', gotJsonl.length===3&&gotJsonl[2].id==='s3');
const gotWrap=scanAll(enc.encode(JSON.stringify({conversations:SCAN_CONVS, total:3})), 7);
ok('makeScanner：包装键 conversations 3 条不丢不重', gotWrap.length===3&&gotWrap[0].id==='s1');
const gotSingle=scanAll(enc.encode(JSON.stringify(SCAN_CONVS[0])), 7);
ok('makeScanner：顶层单个对象 1 条', gotSingle.length===1&&gotSingle[0].id==='s1');
ok('makeScanner：空数组 0 条', scanAll(enc.encode('[]'), 3).length===0);
ok('makeScanner+normalize 联调：扫描出的条目能归一化',
  scanAll(enc.encode(JSON.stringify(SCAN_CONVS)), 7).every(t=>{let c=null;try{c=normalize(t)}catch(e){}return !!c&&c.title!=null}));


has('fmtMd CJK 粗体：**注意：**这里', fmtMd('这是**注意：**这里'), '<b>注意：</b>这里');
has('fmtMd CJK 粗体：**“重连速度”**', fmtMd('针对**“重连速度”**问题'), '<b>“重连速度”</b>');
lacks('fmtMd CJK：非 CJK 标点后闭合 + 后跟非 CJK 不闭合（**b!**c 保持原样）', fmtMd('a **b!**c d'), '<b>');
has('fmtMd 普通粗体', fmtMd('Hello **world**!'), '<b>world</b>');
has('fmtMd 单星斜体', fmtMd('*hello* world'), '<i>hello</i>');
const mdCode=fmtMd('`a*b` 与 $x*y$ 数学');
has('fmtMd 代码内星号不动', mdCode, '<code>a*b</code>');
has('fmtMd 数学内星号不动（懒渲染占位 data-t）', mdCode, 'data-t="x*y"');
lacks('fmtMd 数学是占位而非同步 KaTeX', mdCode, 'katex');
const mdList=fmtMd('- a\n  - b\n  - c\n- d');
has('fmtMd 嵌套列表：子列表嵌在父项内', mdList, '<li>a<ul>');
ok('fmtMd 嵌套列表：共 2 个 <ul>', (mdList.match(/<ul>/g)||[]).length===2);
const mdTask=fmtMd('- [x] 完成\n- [ ] 待办');
has('fmtMd 复选框：已勾选', mdTask, 'checked');
has('fmtMd 复选框：未勾选也有 checkbox', mdTask, 'type="checkbox"');
const mdTable=fmtMd('| A | B |\n|---|---|\n| 1 | 2 |');
has('fmtMd 表格：table 结构', mdTable, '<table>');
has('fmtMd 表格：表头', mdTable, '<th>A</th>');
has('fmtMd 表格：单元格', mdTable, '<td>2</td>');
const mdFence=fmtMd('```js\nconst x=1;\n```');
has('fmtMd 代码块：围栏成卡片', mdFence, 'cbk');
has('fmtMd 代码块：代码内容保留', mdFence, 'const x=1;');
lacks('fmtMd 代码块：围栏内不被解析为段落', mdFence, '<p>const');
has('fmtMd 行内数学占位', fmtMd('公式 $x^2$'), 'data-t="x^2"');
has('fmtMd 块级数学占位', fmtMd('$$E=mc^2$$'), 'kxb');
has('fmtMd 自动链接：裸 URL', fmtMd('访问 https://example.com/path 了解'), '<a href="https://example.com/path"');
has('fmtMd 自动链接：<url>', fmtMd('见 <https://example.com>'), '<a href="https://example.com"');
has('fmtMd Markdown 链接', fmtMd('[标签](https://example.com)'), '<a href="https://example.com"');
has('fmtMd 标题', fmtMd('# 标题'), '<h1>标题</h1>');
has('fmtMd 引用块', fmtMd('> 引用内容'), '<blockquote>');
ok('fmtMd 与 normalize 联调：归一化文本可渲染',
  fmtMd(normalize(BRANCH).msgs[3].t).includes('B 的回答'));


const stripped=stripMd('- a\n* b\n+ c\n  - d\n1. x\n**粗**体');
has('stripMd：- 保留', stripped, '- a');
has('stripMd：* 归一为 -', stripped, '- b');
has('stripMd：+ 归一为 -', stripped, '- c');
has('stripMd：嵌套列表标记保留', stripped, '  - d');
has('stripMd：粗体去标记留文本', stripped, '粗体');
lacks('stripMd：无残留星号标记', stripped, '* b');


const wsCode=WS();
ok('WS：含绑定名（normalize=/isMsg=/procBatch=）',
  wsCode.includes('normalize=')&&wsCode.includes('isMsg=')&&wsCode.includes('procBatch=')&&wsCode.includes('onmessage='));
const gotW={};
const wctx2=vm.createContext({performance, console, postMessage:m=>{gotW.m=m}});
vm.runInContext(wsCode, wctx2);
vm.runInContext('onmessage({data:{a:[ '+JSON.stringify(JSON.stringify(convA))+' ]}})', wctx2);
ok('WS：在独立上下文执行并回传归一化结果',
  gotW.m&&gotW.m.r&&gotW.m.r[0]&&gotW.m.r[0].k==='c'&&gotW.m.r[0].c.title==='会话甲',
  JSON.stringify(gotW.m&&gotW.m.r&&gotW.m.r[0]).slice(0,160));


function buildStoredZip(entries, opts){
  opts=opts||{};
  const parts=[]; let off=0; const central=[];
  for(const e of entries){
    const name=e.name, data=e.data;
    const lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0); lh.writeUInt16LE(20,4); lh.writeUInt16LE(e.flag||0,6);
    lh.writeUInt16LE(e.method,8); lh.writeUInt16LE(0,10); lh.writeUInt16LE(0,12);
    lh.writeUInt32LE(0,14); lh.writeUInt32LE(data.length,18); lh.writeUInt32LE(data.length,22);
    lh.writeUInt16LE(name.length,26); lh.writeUInt16LE(0,28);
    parts.push(lh, name, data);
    central.push({name, flag:e.flag||0, method:e.method, comp:data.length, uncomp:data.length, lhoff:off});
    off+=30+name.length+data.length;
  }
  const cdOff=off, cdParts=[];
  for(const c of central){
    const ch=Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50,0); ch.writeUInt16LE(20,4); ch.writeUInt16LE(20,6);
    ch.writeUInt16LE(c.flag,8); ch.writeUInt16LE(c.method,10); ch.writeUInt16LE(0,12); ch.writeUInt16LE(0,14);
    ch.writeUInt32LE(0,16); ch.writeUInt32LE(c.comp,20); ch.writeUInt32LE(c.uncomp,24);
    ch.writeUInt16LE(c.name.length,28); ch.writeUInt16LE(0,30); ch.writeUInt16LE(0,32);
    ch.writeUInt16LE(0,34); ch.writeUInt16LE(0,36); ch.writeUInt32LE(0,38); ch.writeUInt32LE(c.lhoff,42);
    cdParts.push(ch, c.name);
  }
  const cd=Buffer.concat(cdParts), cdSize=cd.length;
  parts.push(cd);
  if(opts.zip64){
    const z64off=cdOff+cdSize;
    const rec=Buffer.alloc(56);
    rec.writeUInt32LE(0x06064b50,0); rec.writeBigUInt64LE(44n,4);
    rec.writeUInt16LE(45,12); rec.writeUInt16LE(45,14);
    rec.writeUInt32LE(0,16); rec.writeUInt32LE(0,20);
    rec.writeBigUInt64LE(BigInt(central.length),24); rec.writeBigUInt64LE(BigInt(central.length),32);
    rec.writeBigUInt64LE(BigInt(cdSize),40); rec.writeBigUInt64LE(BigInt(cdOff),48);
    const loc=Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50,0); loc.writeUInt32LE(0,4); loc.writeBigUInt64LE(BigInt(z64off),8); loc.writeUInt32LE(1,16);
    const eocd=Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(0,4); eocd.writeUInt16LE(0,6);
    eocd.writeUInt16LE(0xffff,8); eocd.writeUInt16LE(0xffff,10);
    eocd.writeUInt32LE(0xffffffff,12); eocd.writeUInt32LE(0xffffffff,16); eocd.writeUInt16LE(0,20);
    parts.push(rec, loc, eocd);
  }else{
    const eocd=Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(0,4); eocd.writeUInt16LE(0,6);
    eocd.writeUInt16LE(central.length,8); eocd.writeUInt16LE(central.length,10);
    eocd.writeUInt32LE(cdSize,12); eocd.writeUInt32LE(cdOff,16); eocd.writeUInt16LE(0,20);
    parts.push(eocd);
  }
  return Buffer.concat(parts);
}

(async()=>{

  const bigText='中文内容 abcd 1234 😀\n'.repeat(8000);
  const zipBytes=fflate.zipSync({
    'hello.txt': fflate.strToU8('hello zip'),
    '中文/你好.txt': fflate.strToU8(bigText),
    'big.txt': fflate.strToU8(bigText),
  }, {level:6});
  const zf=new Blob([zipBytes]);
  const ents=await readZipDirectory(zf);
  ok('ZIP：fflate ZIP 读出 3 个条目', ents.length===3, 'got '+ents.length);
  ok('ZIP：UTF-8 中文名正确', ents.some(e=>e.name==='中文/你好.txt'), JSON.stringify(ents.map(e=>e.name)));
  const hello=await readZipEntryBytes(zf, ents.find(e=>e.name==='hello.txt'));
  eq('ZIP：stored/deflate 条目内容一致（hello）', dec.decode(hello), 'hello zip');
  const big=await readZipEntryBytes(zf, ents.find(e=>e.name==='big.txt'));
  eq('ZIP：200KB deflate 条目经 UnzipInflate 流式解压一致', dec.decode(big), bigText);


  const gbkName=Buffer.from([0xC4,0xE3,0xBA,0xC3,0x2E,0x74,0x78,0x74]);
  const gbkZip=buildStoredZip([{name:gbkName, flag:0, method:0, data:Buffer.from('GBK名字内容','utf8')}]);
  const gf=new Blob([gbkZip]);
  const gents=await readZipDirectory(gf);
  eq('ZIP：GBK 文件名回退解码为 你好.txt', gents.length===1?gents[0].name:'', '你好.txt');
  eq('ZIP：GBK 条目 stored 内容一致', dec.decode(await readZipEntryBytes(gf, gents[0])), 'GBK名字内容');


  const z64=buildStoredZip([{name:Buffer.from('a.txt'), flag:0, method:0, data:Buffer.from('zip64')} ], {zip64:true});
  const z64f=new Blob([z64]);
  const e64=await readZipDirectory(z64f);
  ok('ZIP64：定位器 + ZIP64 记录读出 1 个条目', e64.length===1&&e64[0].name==='a.txt', JSON.stringify(e64));
  eq('ZIP64：条目内容一致', dec.decode(await readZipEntryBytes(z64f, e64[0])), 'zip64');


  let threw=false;
  try{ await readZipDirectory(new Blob([Buffer.from('not a zip')])); }catch(e){ threw=true; }
  ok('ZIP：无效文件抛错', threw);


  {
    const big='{"a":"'+require('crypto').randomBytes(2.5e6).toString('base64')+'中文"}';
    const zdata=fflate.zipSync({'conversations.json':fflate.strToU8(big),'s.txt':fflate.strToU8('stored')},{level:1});
    const f=new Blob([zdata]);
    const ents=await readZipDirectory(f);
    const e=ents.find(x=>x.name==='conversations.json');
    const rd=get('readZipEntryStream')(f,e).getReader();let n=0,parts=[],chunks=0;
    for(;;){const {value,done}=await rd.read();if(done)break;parts.push(value);n+=value.length;chunks++}
    const out=Buffer.concat(parts.map(p=>Buffer.from(p))).toString('utf8');
    ok('readZipEntryStream：流式读出与原文一致',out===big,'len '+n);
    ok('readZipEntryStream：分多块输出（不是一次性整条）',chunks>1,'chunks '+chunks);
    const e2=ents.find(x=>x.name==='s.txt');
    const rd2=get('readZipEntryStream')(f,e2).getReader();const r2=await rd2.read();
    ok('readZipEntryStream：小条目也正确',Buffer.from(r2.value).toString()==='stored');
  }

  console.log('\n共 '+pass+' 通过，'+fail+' 失败');
  if(fail){ console.log('失败项：'+failures.join(' | ')); process.exit(1); }
  console.log('ALL CORE TESTS PASSED');
})().catch(e=>{ console.error('测试异常：', e); process.exit(1); });
