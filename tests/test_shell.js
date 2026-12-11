'use strict';

const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');

let pass = 0, fail = 0; const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; failures.push(name); console.log('FAIL ' + name + (extra != null ? ' — ' + extra : '')); }
}
function eq(name, a, b) { ok(name, a === b, 'got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }
const sleep = ms => new Promise(r => setTimeout(r, ms));


function makeClassList() {
  const s = new Set();
  return {
    add(c) { s.add(c); }, remove(c) { s.delete(c); },
    toggle(c, f) { if (f === undefined) { s.has(c) ? s.delete(c) : s.add(c); } else if (f) s.add(c); else s.delete(c); },
    contains(c) { return s.has(c); },
  };
}
function makeEl(id) {
  const el = {
    id: id || '', _clicked: false,
    classList: makeClassList(),
    style: { setProperty() {}, getPropertyValue() { return ''; } },
    dataset: {}, children: [], _innerHTML: '',
    textContent: '', value: '', hidden: false, disabled: false,
    scrollTop: 0, scrollHeight: 0, clientHeight: 600, offsetHeight: 0,
    parentElement: { style: {}, appendChild() {}, getBoundingClientRect() { return { top: 0, left: 0, bottom: 600, right: 800, height: 600, width: 800 }; } },
    firstChild: { style: {} },
    addEventListener() {}, removeEventListener() {},
    appendChild() {}, setAttribute() {}, getAttribute() { return null; },
    removeAttribute() {}, focus() {}, blur() {}, select() {}, scrollIntoView() {},
    click() { this._clicked = true; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { top: 0, left: 0, bottom: 600, right: 800, height: 600, width: 800 }; },
    closest() { return null; },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._innerHTML; },
    set(v) { el._innerHTML = String(v); },
  });
  return el;
}
const els = {};
const documentStub = {
  _els: els,
  querySelector(sel) { if (!els[sel]) els[sel] = makeEl(sel); return els[sel]; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTreeWalker() { return { nextNode() { return null; } }; },
  addEventListener() {}, removeEventListener() {},
  activeElement: null, hidden: false,
  body: makeEl('body'),
  documentElement: {
    getAttribute() { return null; }, setAttribute() {}, removeAttribute() {},
    style: { setProperty() {}, getPropertyValue() { return ''; } },
  },
};
documentStub.body.appendChild = () => {};


const __test = { metaCount: 0, metaAll: [], convById: {}, opfsIndexHang: false, opfsIndex: [], opfsDataText: '' };
function fakeReq(result) {
  const req = { result, onsuccess: null, onerror: null };
  setTimeout(() => { if (req.onsuccess) req.onsuccess(); }, 0);
  return req;
}
function fakeStore() {
  return {
    count: () => fakeReq(__test.metaCount),
    getAll: () => fakeReq(__test.metaAll.slice()),
    get: id => fakeReq(__test.convById[id]),
    put: () => fakeReq(undefined),
    clear: () => fakeReq(undefined),
    openCursor: () => fakeReq(null),
  };
}
function fakeTx() {
  const tx = { objectStore: () => fakeStore(), oncomplete: null, onerror: null, onabort: null };
  setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 0);
  return tx;
}
const fakeDb = {
  transaction: () => fakeTx(),
  objectStoreNames: { contains: () => true },
  close() {},
};
function fakeWritable() { return { write: async () => {}, close: async () => {}, seek: async () => {} }; }
const opfsDirStub = {
  getDirectoryHandle: async () => opfsDirStub,
  getFileHandle: async (name) => {
    if (name === 'index.json') {
      if (__test.opfsIndexHang) return new Promise(() => {});
      return {
        getFile: async () => ({ text: async () => JSON.stringify(__test.opfsIndex), size: 10 }),
        createWritable: async () => fakeWritable(),
      };
    }
    if (name === 'data.bin') {
      return {
        getFile: async () => ({
          size: __test.opfsDataText.length,
          slice: (a, b) => ({
            text: async () => __test.opfsDataText.slice(a, b),
            arrayBuffer: async () => new TextEncoder().encode(__test.opfsDataText.slice(a, b)).buffer,
          }),
        }),
        createWritable: async () => fakeWritable(),
      };
    }
    throw new Error('no such file ' + name);
  },
  removeEntry: async () => {},
};
const opfsStorageStub = { getDirectory: async () => opfsDirStub };

const sb = {
  console, performance, TextDecoder, TextEncoder, Blob, URL,
  setTimeout, clearTimeout, setInterval, clearInterval,
  document: documentStub,
  navigator: { hardwareConcurrency: 4, clipboard: { writeText: async () => {} } },
  localStorage: {
    _m: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._m, k) ? this._m[k] : null; },
    setItem(k, v) { this._m[k] = String(v); },
    removeItem(k) { delete this._m[k]; },
  },
  indexedDB: { open: () => fakeReq(fakeDb) },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  getComputedStyle: () => ({ getPropertyValue: () => '', position: 'static' }),
  requestAnimationFrame: cb => setTimeout(cb, 0),
  cancelAnimationFrame: id => clearTimeout(id),
  addEventListener() {}, removeEventListener() {},
  innerWidth: 1024, innerHeight: 800,
  NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
  CSS: { escape: s => String(s) },
  ResizeObserver: class { observe() {} disconnect() {} },
  MutationObserver: class { observe() {} disconnect() {} },
  Worker: class { constructor() { this.q = 0; this.jobs = []; } postMessage() {} terminate() {} },
  FileSystemFileHandle: { prototype: { createWritable() {} } },
  __test,
};
sb.window = sb;
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};
const ctx = vm.createContext(sb);
function load(rel) { vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel }); }
const get = n => vm.runInContext(n, ctx);
const $el = sel => documentStub.querySelector(sel);


let loadErr = null;
try {
  load('vendor/fflate/fflate.umd.js');
  load('js/core.js'); load('js/core1.js'); load('js/core2.js');
  load('js/storage.js'); load('js/import.js'); load('js/ui.js'); load('js/app.js');
} catch (e) { loadErr = e; }
ok('(a) 8 个脚本按序加载到底，无顶层抛出（防 TDZ）', loadErr === null, loadErr && (loadErr.stack || loadErr.message));
ok('(a) 核心函数已定义：normalize/makeScanner/fmtMd', typeof get('normalize') === 'function' && typeof get('makeScanner') === 'function' && typeof get('fmtMd') === 'function');


ok('(f) 无顶层重复声明（能一起加载即证明）', loadErr === null);
for (const n of ['openDB', 'opfsDir', 'opfsReadIndex', 'opfsWriteIndex', 'opfsOK', 'loadLibrary', 'saveLast', 'restoreLast', 'clearLast']) ok('(f) storage.js 有 ' + n, typeof get(n) === 'function');
for (const n of ['handleImportFiles', 'runImport', 'runImportInner', 'localDataCount', 'clearAll', 'importJsonBlob', 'importJsonBlobStream', 'importJsonBlobLegacy']) ok('(f) import.js 有 ' + n, typeof get(n) === 'function');
for (const n of ['render', 'contentSearch', 'openConv', 'drawChat', 'openMonth', 'runQ', 'closeDrawer', 'renderMm', 'rebuildCodeRegistry', 'renderLazyBlocks']) ok('(f) ui.js 有 ' + n, typeof get(n) === 'function');
ok('(f) 已删函数不在全局：scanRoman/hasRomanText/readZipEntries/readZipEntryBlob/makeByteScanner', get("typeof scanRoman") === 'undefined' && get("typeof hasRomanText") === 'undefined' && typeof sb.readZipEntries === 'undefined' && typeof sb.readZipEntryBlob === 'undefined' && typeof sb.makeByteScanner === 'undefined');


ok('(b) #imp 的 onclick 已挂上', typeof $el('#imp').onclick === 'function');
ok('(b) #file 的 onchange 已挂上', typeof $el('#file').onchange === 'function');
$el('#file')._clicked = false;
$el('#imp').onclick();
ok('(b) 点 #imp 会调 #file.click()', $el('#file')._clicked === true);
try { $el('#file').onchange({ target: $el('#file') }); $el('#file').files = []; ok('(b) #file onchange 空文件不抛错', true); }
catch (e) { ok('(b) #file onchange 空文件不抛错', false, e.message); }


ok('(c) 启动后 render() 显示“加载本地对话”按钮', $el('#list').innerHTML.includes('加载本地对话'), JSON.stringify($el('#list').innerHTML).slice(0, 120));
ok('(c) 启动未自动读库（dbLoaded=false，状态栏“本地对话尚未加载”）', get('dbLoaded') === false && $el('#st').textContent === '本地对话尚未加载', 'dbLoaded=' + get('dbLoaded') + ' st=' + JSON.stringify($el('#st').textContent));

(async () => {

  const fakeFile = new Blob(['{"title":"x","messages":[]}'], { type: 'application/json' });
  fakeFile.name = 'a.json';
  const origRunImport = get('runImport');
  sb.__origRunImport = origRunImport;
  sb.__spyRI = null;
  vm.runInContext('runImport = function(f, a){ globalThis.__spyRI = { n: f.length, append: a }; }', ctx);


  sb.navigator.storage = undefined;
  __test.metaCount = 0;
  $el('#impm').classList.remove('open');
  await get('handleImportFiles')([fakeFile]);
  ok('(d) 空库时直接走 runImport（不弹确认框）', sb.__spyRI && sb.__spyRI.n === 1 && sb.__spyRI.append === false && !$el('#impm').classList.contains('open'), JSON.stringify(sb.__spyRI));


  sb.__spyRI = null;
  __test.metaCount = 3;
  $el('#impm').classList.remove('open');
  await get('handleImportFiles')([fakeFile]);
  ok('(d) 有数据时弹确认框（不直接导入）', sb.__spyRI === null && $el('#impm').classList.contains('open'), 'spy=' + JSON.stringify(sb.__spyRI));
  ok('(d) 确认框文案含已有条数', $el('#imp-msg').textContent.includes('3'), JSON.stringify($el('#imp-msg').textContent));


  sb.__spyRI = null;
  __test.metaCount = 0;
  __test.opfsIndexHang = true;
  sb.navigator.storage = opfsStorageStub;
  $el('#impm').classList.remove('open');
  const t0 = Date.now();
  await get('handleImportFiles')([fakeFile]);
  const tookMs = Date.now() - t0;
  ok('(d) OPFS 超时按有数据算（弹确认框，不直接导入）', sb.__spyRI === null && $el('#impm').classList.contains('open'), 'spy=' + JSON.stringify(sb.__spyRI));
  ok('(d) OPFS 超时约 3 秒才判定（实测 ' + tookMs + 'ms）', tookMs >= 2900 && tookMs < 8000, tookMs + 'ms');
  __test.opfsIndexHang = false;
  vm.runInContext('runImport = globalThis.__origRunImport', ctx);
  ok('(d) runImport 已恢复原函数', get('runImport') === origRunImport);


  sb.navigator.storage = undefined;
  sb.localStorage.removeItem('ds_viewer_last');
  const r1 = await get('restoreLast')();
  eq('(e) restoreLast 无记录时返回 false', r1, false);
  ok('(e) 无记录时 curId 仍为 null，不动界面', get('curId') === null);


  const convJson = JSON.stringify({
    id: 'c7', title: 'OPFS 恢复', messages: [
      { id: 1, parent_id: null, role: 'user', content: 'hi', create_time: 1700000000000 },
      { id: 2, parent_id: 1, role: 'assistant', content: 'hello' },
    ], current_message_id: 2,
  });
  __test.opfsDataText = convJson;
  sb.navigator.storage = opfsStorageStub;
  sb.localStorage.setItem('ds_viewer_last', JSON.stringify({
    id: 7, title: 'OPFS 恢复', model: '', src: 'opfs', off: 0, len: convJson.length,
    viewOffset: 0, scrollTop: 123, curSel: {},
  }));
  const r2 = await get('restoreLast')();
  eq('(e) restoreLast 有 OPFS 记录时返回 true', r2, true);
  eq('(e) 恢复后 curId=7', get('curId'), 7);
  eq('(e) 恢复后 curSrc=opfs', get('curSrc'), 'opfs');
  eq('(e) 恢复后标题写回 #ct', $el('#ct').textContent, 'OPFS 恢复');
  ok('(e) 恢复后 curMsgs 为解析出的 2 条消息', Array.isArray(get('curMsgs')) && get('curMsgs').length === 2, 'len=' + (get('curMsgs') || []).length);
  await sleep(80);
  eq('(e) 恢复后滚动位置回到 123', $el('#msgs').scrollTop, 123);

  console.log('\n共 ' + pass + ' 通过，' + fail + ' 失败');
  if (fail) { console.log('失败项：' + failures.join(' | ')); process.exit(1); }
  console.log('ALL SHELL TESTS PASSED');
})().catch(e => { console.error('测试异常：', e); process.exit(1); });
