# DeepSeek Viewer 重建日志（第 1–7 步）

执行日期：2026-12-11；工作目录：`~/workspace/viewer-rebuild/`；现有 viewer（`~/workspace/your_files/deepseek-viewer/deepseek-viewer.html`，216,016 字节）与现有 APK 均未改动。

| 步骤 | 标题 | 结果 | 关键证据 |
|---|---|---|---|
| 1 | 检查 Node/npm 与网络 | 通过 | node v24.22.1、npm 10.9.4；`curl -I` jsdelivr（katex.min.js）与 unpkg（fflate UMD）均返回 HTTP 200 |
| 2 | 安装依赖与测试浏览器 | 通过 | `package.json` 仅含运行时依赖 fflate@0.8.2；`npm install` 新增 1 个包；`node_modules/fflate/package.json` version 为 0.8.2，`umd/index.js` 存在 |
| 3 | 验证无头 Chromium 可用 | 通过（经平台沙箱启动器） | 直接跑 `/opt/meta-chromium/chrome --headless=new --dump-dom` 失败，退出码 13，报错 `Hatch WebGL domain policy is required for browser startup`；改用平台审计运行时（Playwright + `/opt/hatch/bin/hatch-chromium-sandbox`，附 `--hatch-webgl-allowed-domains-file` 及 sha256 参数）后成功：浏览器版本 158.0.8127.123，本地空白页 `file:///tmp/rebuild-step3/blank.html` 输出 DOM 含 `hello-rebuild`（DOM 长 102 字节），进程正常退出 |
| 4 | 查看浏览器错误详情 | 通过（无致命 JS 错误；仅 4 条 CDN 加载失败） | 同上 Playwright 启动 viewer（`file://` 路径），等待 6 秒：`pageerror` 为空（bbCur TDZ 启动崩溃已修复得到确认），页面标题为“DeepSeek 聊天记录查看器”，DOM 长 193,588 字节，UI 正常渲染（“导入聊天记录开始阅读”等文案可见）；`console` 仅 4 条 error，均为 `Failed to load resource: net::ERR_INTERNET_DISCONNECTED`，对应 4 个 CDN 请求失败：katex.min.js、katex.min.css、highlight.min.js、mermaid.min.js（沙箱内无外网，正是第 5 步离线化要解决的问题） |
| 5 | 准备离线化依赖 | 通过 | 自 jsdelivr 下载至 `vendor/`：katex.min.js（275,414 字节）、katex.min.css（23,335 字节）、KaTeX 字体 woff2 共 20 个（css 中引用的全部字体，无遗漏，magic 均为 `wOF2`）、highlight.min.js（124,980 字节）、mermaid.min.js（3,335,717 字节）；全部文件非空（0 字节文件数为 0），3 个 JS 文件均通过 `node --check`，无需换 UMD 构建 |
| 6 | 查看离线库体积 | 通过 | 见下方体积表；`vendor/` 合计 4,055,316 字节（约 3.87 MiB），其中浏览器端离线资源（不含测试脚本）为 4,051,903 字节；APK 内嵌后约增加 4,051,903 字节（未计 APK 压缩，实际增量可能因压缩而更小） |
| 7 | 构建 fflate 流式解压库并验证 | 通过 | `vendor/fflate-test.js`（Node 脚本）运行通过：(a) `zipSync` 生成 23,368 字节 ZIP，含 3 条目：hello.txt（1,140 字节）、中文/你好.txt（3,400 字节）、big-1mb.txt（1,048,576 字节确定性伪随机文本）；(b) `Unzip` + `UnzipInflate` 以 64KB 分块流式喂入，3 条目全部逐字节一致；(c) `unzipSync` 同一 ZIP 也逐字节一致；输出 `ALL FFLATE TESTS PASSED`；`node_modules/fflate/umd/index.js` 已拷至 `vendor/fflate/fflate.umd.js`（32,665 字节，`node --check` 通过）。注：首次运行失败系测试脚本误写 `uz.register()`（无参），fflate 要求 `register(UnzipInflate)`，修正后通过 |

## 第 6 步：vendor/ 体积明细

| 文件 | 字节数 |
|---|---|
| vendor/mermaid/mermaid.min.js | 3,335,717 |
| vendor/katex/katex.min.js | 275,414 |
| vendor/katex/fonts/（20 个 woff2，合计） | 259,792 |
| vendor/hljs/highlight.min.js | 124,980 |
| vendor/fflate/fflate.umd.js | 32,665 |
| vendor/katex/katex.min.css | 23,335 |
| vendor/fflate-test.js（测试脚本，不进 APK） | 3,413 |
| **合计** | **4,055,316** |
| **计入 APK 的离线资源合计（不含测试脚本）** | **4,051,903** |

分目录小计：katex/ 558,541 字节；hljs/ 124,980 字节；mermaid/ 3,335,717 字节；fflate/ 32,665 字节。mermaid 占总量的约 82%，是体积大头。

## 备注

- 第 3/4 步的 Chromium 必须经 `/opt/hatch/bin/hatch-chromium-sandbox` 启动并附 WebGL 域策略文件参数（`/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt` 及其 sha256），直接执行 `/opt/meta-chromium/chrome` 会被策略拦截；本次使用平台审计运行时（`/opt/muse/assets/spaces/ts-runtime/dist/playwright-audit.js` 的 `buildLaunchOptions` + 其内置 Playwright）完成，未安装 playwright/puppeteer。
- 第 4 步沙箱内 Chromium 无外网（`ERR_INTERNET_DISCONNECTED`），属环境限制，不影响结论：viewer 本身无 JS 致命错误，失败的只是 4 个 CDN 资源。

| 8 | 起草应用模板与 vendor 占位 | 通过 | `index.html`（11,912 字节）：head 与 body 标记原样保留，KaTeX CSS 与三 CDN 脚本换成本地 vendor（defer + 保留 `onload="window.__onLib&&__onLib()"`），新增 `vendor/fflate/fflate.umd.js`（defer）；`grep cdn.jsdelivr\|unpkg` 为 0；主 inline script 替换为按序经典脚本（非 ES module，因 APK 内 `file://` 加载 module 会被 CORS 拦） |
| 9 | 把应用拆成多个源文件 | 通过 | CSS 抽到 `css/app.css`（30,504 字节，原样）；`js/` 下 7 个文件已建占位头（core.js、core1.js、core2.js、storage.js、import.js、ui.js、app.js）；拆分清单见 `MODULES.md`（含原 viewer 行号对照与硬约束） |

---

# 解析器内核阶段（第 10–14、33–37、38–70 步）

执行日期：2026-12-11；现有 viewer 与 APK 未改动。做法变更（用户指令）：core1.js / core2.js **不再从旧 viewer 抽取，改用用户提供的定稿**（`src/core1.js` 7,182 字节 / `src/core2.js` 9,438 字节），原样拷入 `js/` 后校验 + 补缺；core.js 仍按原计划从旧 viewer 抽取，另加 ZIP 目录读取补丁。只写了 `js/core.js`、`js/core1.js`、`js/core2.js`、`tests/test_core.js`，其余文件未碰。

| 步骤 | 标题 | 结果 | 关键证据 |
|---|---|---|---|
| 38 | 定位要抽取的函数行号 | 通过 | core.js 抽取源：归一化区旧 viewer 1088–1658 行（txt 1089、role 1103、ts 1110、tokInfo 1116、dshEventToMsg 1169、extractFiles 1182、addRefs 1204、mergeRefs 1224、extractToolCalls 1258、nodeMsgs 1272、isMsg 1429、mk 1430、findArr 1439、kids 1462、treeFallbackLeaf 1474、treeIsValid 1488、pathMsgs 1508、buildTreeFromMessages 1524、normalize 1553、msgCharLen 1598、convStats 1603、procBatch 1610、WS 1651）、prepMeta 2456（依赖 pad/dk/mkey 2450–2452）、罗马数字 v4 区 3981–4079（ROMAN_RE 3997、ROMAN_LOOSE 3998、ROMAN_VER 4000、hasRomanText 4001、scanRoman 4002、persistRomanFlags 4061）；core1.js / core2.js 改为采用用户提供版，函数清单见新文件内（core1.js：esc 4、headInfo 9、parseConv 28、classifyItem 37、makeScanner 61、concatBytes 140、headText 145；core2.js：codeCard 7、mathSpan 16、citeBadge 18、inline 27、table 61、list 74、blocks 113、fmtMd 143、stripMd 163，补缺 _cjkRe 197、_flank 211、_asteriskMd 223、cjkEmphasis 263、TN 269、renderTokenInfo 270） |
| 39 | 抽取原有解析内核 | 通过（core.js 抽取；core1/core2 采用用户提供版） | core.js 41,287 字节：上述函数原样抽入，保留原注释；core1.js 与 `src/core1.js` 逐字节相同（`cmp` 通过，7,182 字节），core2.js = 提供版 + 两处补缺（见 63 步与下文），15,530 字节；三文件拼在一起无顶层重复声明（73 个顶层名，逐一核对无重复） |
| 40 | 校验抽取片段语法 | 通过 | `node --check js/core.js js/core1.js js/core2.js tests/test_core.js` 全部通过 |
| 41 | 跳过 ChatGPT 隐藏消息 | 跳过 | DeepSeek 导出没有 ChatGPT 隐藏消息这一概念；normalize 本就跳过无效会话（空消息、重复 ID、缺 parent、环）与空消息，未引入任何 ChatGPT 专属概念 |
| 42 | 拼出 core.js 的源模块 | 通过 | 对照第 38 步清单逐项勾选：txt、role、ts、tokInfo、extractFiles、mergeRefs、addRefs、nodeMsgs、dshEventToMsg、extractToolCalls、isMsg、mk、findArr、kids、treeFallbackLeaf、treeIsValid、pathMsgs、buildTreeFromMessages、normalize、msgCharLen、convStats、procBatch、WS、ROMAN_RE、ROMAN_VER、hasRomanText、scanRoman、persistRomanFlags、prepMeta 全在，无遗漏；另加 ZIP 读取三函数（见 67/70 步） |
| 43 | 拼出 core.js 的辅助函数 | 通过 | pad/dk/mkey（prepMeta 依赖）齐全；esc、reEsc、safeUrl 不在 core.js——用户提供的 core1.js 已定义（且 esc 多转义引号，防属性注入），core.js 若再定义会在经典脚本里重复声明报 SyntaxError，故只由 core1.js 定义一次，供 core.js/core2.js 在调用时使用 |
| 44 | 转义与 URL 辅助 | 通过 | esc（`& < > " '` 全转义，见 core1.js 第 2–4 行）、reEsc、safeUrl（仅 `https?://` 放行）均在 core1.js；测试覆盖属性注入场景（文件名/链接带引号） |
| 45 | 会话时间戳辅助 ts | 通过 | ts 覆盖秒/毫秒数字时间戳与 ISO 字符串；缺失/非法返回 null（测试：`ts({})`、`ts({create_time:'not-a-date'})` 均为 null） |
| 46 | 扫描器辅助齐全 | 通过（采用用户提供版） | core1.js 含 headInfo（只读前 4KB 取标题/时间/id）、isConvHead、isConvShape、parseConv、classifyItem、concatBytes、headText，测试全部覆盖 |
| 47 | 扫描器字符串转义处理 | 通过（采用用户提供版） | makeScanner 用 `indexOf(0x22)` 找引号 + 数前面反斜杠奇偶，正确处理 `\" \\ \/ \b \f \n \r \t \uXXXX`；测试以 1/2/3/5/7/13 字节分块喂入含转义引号、反斜杠、中文、Emoji 的 JSON 流，3 条不丢不重 |
| 48 | 跨块转义引号 | 通过（采用用户提供版） | 块内 `\"`（前面反斜杠奇数个）不被误判为字符串结束；1 字节分块测试（每个 `\"` 都被切开）通过 |
| 49 | 跨块字符串状态 | 通过（采用用户提供版） | inS / carryOdd（上一块末尾连续反斜杠奇偶）/ sBuf+part（跨块键名前 64 字节）在块间保持；1 字节分块测试通过 |
| 50 | wrapper 数组检测 | 通过（采用用户提供版） | 顶层 `{"conversations":[...]}` 包装键检测正确（WRAP_STRONG/WRAP_KEYS），测试：包装对象 3 条不丢不重；JSONL 与顶层单个对象也通过 |
| 51 | 块尾与 wrapper 闭合 | 通过（采用用户提供版） | 末尾 `]` 闭合与不完整尾块处理正确：`[]` 得 0 条，完整流结束后 `tail()` 为 null，不丢最后一条、不死循环 |
| 52 | Markdown 代码块与数学 | 通过（采用用户提供版） | fmtMd 围栏代码块（3+ 反斜杠/波浪线、可缩进、未闭合吞到结尾）与行内/块级数学正确，代码块不被 Markdown 解析；数学为懒渲染占位（`data-t`，不同步调 KaTeX），测试通过 |
| 53 | Markdown 块解析与表格检测 | 通过（采用用户提供版） | 块解析（标题/分隔线/表格/引用/列表/段落）与表格检测（表头行 + 分隔行）正确，测试通过 |
| 54 | 表格与列表块解析 | 通过（采用用户提供版） | 表格（对齐 `:-:`/`-:`）与列表块解析正确，测试通过 |
| 55 | 表格单元格与引用块渲染 | 通过（采用用户提供版） | 单元格行内渲染、行数不足补空、`> ` 引用块（递归 blocks）正确，测试通过 |
| 56 | 列表续行与兄弟逻辑 | 通过（采用用户提供版） | 列表项续行（缩进内行归当前项、懒续行）与兄弟项关系正确，测试通过 |
| 57 | 列表项 HTML 与复选框 | 通过（采用用户提供版） | `<li class="task">` + disabled checkbox（含 checked）、`<ol start>` 保留原编号，测试通过 |
| 58 | 流式扫描器与 Markdown 联调 | 通过 | `tests/test_core.js` 跑通：扫描出的条目经 parseConv 归一化、再经 fmtMd 渲染，121 个断言全部通过 |
| 59 | 已创建 core1.js | 通过（采用用户提供版） | 文件存在（7,182 字节，与 `src/core1.js` 逐字节相同），`node --check` 通过 |
| 60 | 扫描器转义处理复核 | 通过（采用用户提供版） | 同 47 步，含转义样本跑通 |
| 61 | 扫描器尾随反斜杠计数 | 通过（采用用户提供版） | 块尾连续反斜杠奇偶判断（`carryOdd`）正确；1 字节分块测试覆盖块尾恰为反斜杠的情况 |
| 62 | 块边界键名收集 | 通过（采用用户提供版） | 已在提供版中：第 93 行与第 134 行（字符串恰好在块末尾才开始时先存 65 字节，`subarray(sA,Math.min(n,sA+65))`），校验确认，不丢不重 |
| 63 | CJK 强调 Markdown 模块 | 通过（补缺完成） | 提供版 core2.js 的 `inline()` 调用了 `cjkEmphasis` 但文件里没有定义——已从旧 viewer 2562–2647 行原样抽取 `_cjkRe`、`_cjkPunctRe`、`_cls`、`_flank`（第 2593 行）、`_asteriskMd`（第 2605 行，双星/三星先行、单星后行）、`cjkEmphasis`（第 2645 行）补进 core2.js；另补 `renderTokenInfo` + `TN`（旧 viewer 2974–2985、2861 行，提供版也缺了它）；补完 `node --check` 通过；样本验证：`这是**注意：**这里` → `<b>注意：</b>这里`，`针对**“重连速度”**问题` → `<b>“重连速度”</b>`，`a **b!**c d`（非 CJK 标点后闭合且后跟非 CJK）保持原样不加粗 |
| 64 | 已创建 core2.js | 通过（采用用户提供版 + 补缺） | 文件存在（15,530 字节 = 提供版 9,438 字节 + CJK 依赖链与 renderTokenInfo 补缺），`node --check` 通过 |
| 65 | 复制纯文本去掉列表标记的函数 | 通过 | 回顾旧 viewer `stripMd`（3818–3841 行）：去围栏/行内代码/链接/引用/粗斜体/标题/引用标记/列表标记；提供版 core2.js 的 stripMd 行为见 66 步 |
| 66 | 复制文本是否保留列表标记 | 通过（保持提供版做法） | 提供版 stripMd **保留**列表标记，并把 `[*+]` 归一为 `- `（第 171 行 `.replace(/^(\s*)[*+]\s+/gm,'$1- ')`），不改；与旧 viewer 的区别：提供版不去掉有序列表标记（`1. x` 原样保留），属提供版定稿行为，已保留并写入测试 |
| 67 | 复制纯文本列表处理；ZIP 目录解析查看 | 通过 | stripMd 列表处理已在提供版（见 66 步）；ZIP 目录解析结论：**不在 import.js，改由 core.js 实现**（见 70 步）：旧 viewer 2002–2078 行的 Pure-JS ZIP 目录解析 + DecompressionStream 做法已废弃，不抽取 |
| 68 | 回顾代码中可能的问题 | 通过（发现 6 项，见下方“第 68 步问题清单”） | 通读三文件后列出 6 项：1 项抽取时引入的注释 bug 已修，1 项重复声明风险已排除，其余 4 项为记录在案的行为/依赖说明，无需改代码 |
| 69 | 记录尾搜索与条目循环 | 通过（采用用户提供版） | 扫描器找记录尾（`}` 在 itemDepth 闭合即出一条）与条目循环逻辑正确，1–13 字节分块测试均不丢不重 |
| 70 | 补丁 ZIP 读取并拼出 core.js | 通过（做法调整） | core.js 已完整拼出（含 WS 序列化，独立上下文执行验证通过）；ZIP 目录解析在 core.js 内新写 `decodeZipName` / `readZipDirectory` / `readZipEntryBytes`（core.js 第 695–787 行）：EOCD 倒扫定位、ZIP64 定位器 + 记录、文件名无 UTF-8 标志时 `TextDecoder('gbk')` 回退、method 8 用 fflate `UnzipInflate` 按 64KB 分块流式解压（第 7 步已验证 fflate 流式解压；`UnzipInflate` 分块 push 的 API 本次又用 Node 实测确认）；不用旧 viewer 的 DecompressionStream。测试：fflate 生成的 ZIP（UTF-8 中文名 + 200KB deflate 条目）往返一致、手工 stored ZIP 的 GBK 文件名解为 `你好.txt`、手工 ZIP64（EOCD 全 0xffff/0xffffffff）读出条目、无效 ZIP 抛错 |
| 10 | 核心解析器归一化与边界 | 通过 | 样本覆盖：分支回溯（current_message_id=6/5）、无效 current_message_id 回退最大 id、null 回退、非数字 ID 保序（默认取最后一个孩子）、空消息/重复 ID/缺 parent/环/全空内容/legacy mapping，全部按 DeepSeek 规则处理，测试通过 |
| 11 | 消息归一化修复与 Markdown 渲染联调 | 通过 | normalize 输出的文本经 fmtMd 渲染正确（测试：归一化 B 分支文本 `B 的回答` 可渲染）；归一化修复点（分支不按 inserted_at 排序、无效会话跳过）均在测试中覆盖 |
| 12 | 重做列表解析器与 Markdown 块处理 | 通过（已符合） | 提供版 core2.js 的 `list()` 已是按缩进递归嵌套的实现（34–37 步规则），测试证据：嵌套列表 `<li>a<ul>`、复选框、`<ol start>` 均通过 |
| 13 | 重做行内数学、代码块与自动链接 | 通过（已符合） | 行内数学 `$...$` / `\(...\)`、块级 `$$...$$` / `\[...\]`（懒渲染占位）、围栏代码块、自动链接（裸 URL、`<url>`、Markdown 链接）均正确，测试通过 |
| 14 | 重做懒渲染与搜索高亮 | 通过（分工明确） | Markdown 侧懒渲染钩子正确：数学只输出 `data-t` 占位、mermaid 只输出 `图表加载中…` 占位 + 隐藏源码，不同步调 KaTeX/hljs/mermaid；DOM 侧对话内搜索高亮属于 ui.js，不在本阶段做 |
| 33 | 流式 JSON 扫描器字符串处理 | 通过（见 47–49） | 与 47–49 步一致，1 字节分块测试通过 |
| 34 | 列表项缩进与续行规则 | 通过（已符合） | 提供版 `list()`：缩进以空格数计（Tab 按 4 空格），内容缩进 = 标记缩进 + 标记长 + 空格；续行（缩进内行、懒续行、空行后同级项继续）均实现并测试通过 |
| 35 | 列表项跨行嵌套与续行 | 通过（已符合） | 嵌套（缩进 ≥ 父项内容缩进即为子列表，递归 `list()`）与续行正确，测试：`- a` 下 `  - b`/`  - c` 生成嵌套 `<ul>` |
| 36 | （截图重复，与 35 同） | 跳过（与 35 重复） | 与 35 步同一内容，不重复做 |
| 37 | 修复列表项缩进规则 | 通过（已符合） | 提供版 `list()` 的缩进规则（`indentOf`/`dedent`、嵌套阈值 `base+2`、兄弟判定）已实现并测试通过 |

## 第 68 步：通读三文件发现的问题清单

1. **已修**：core.js 抽取时写的头注释含 `opfs*/`，提前闭合了块注释，`node --check` 报错；已改为 `opfs 相关函数`，复查通过。
2. **已排除（未引入）**：若按原计划把 esc/reEsc/safeUrl 与 WRAP_KEYS 也抽进 core.js，会与用户提供的 core1.js 重复声明，经典脚本加载即报 SyntaxError；core.js 已不定义这四项（依赖加载顺序 core.js → core1.js，调用时求值）。
3. **记录**：提供版 stripMd 不去掉有序列表标记（`1. x` 原样保留），与旧 viewer 不同；属提供版定稿行为，保留未改，测试已锁定该行为。
4. **记录**：旧 viewer 注释称 `**注意：**` 在句尾不该开闭，但 `_flank` 的实现对 CJK 标点后的闭合不限制后跟字符，实测句尾也加粗；CJK 依赖链为原样抽取，未改实现，测试断言按实测行为写。
5. **记录**：core.js 的 `scanRoman` / `persistRomanFlags` 在运行时依赖 storage.js / ui.js / app.js 的全局量（db、meta、allm、msgSearchText、opfs 相关函数、render、T、localStorage），仅在调用时求值，加载期安全；保持经典脚本加载顺序即可。
6. **记录**：提供版 `makeScanner` 在包装数组结束时把 `itemDepth` 置 -1（旧版无此处理），防止包装数组后的同级数组被误当会话；包装键/JSONL/顶层对象测试均通过。

## 测试结果

`tests/test_core.js`（21,614 字节）：vm 沙箱按顺序加载 `vendor/fflate/fflate.umd.js` → `js/core.js` → `js/core1.js` → `js/core2.js`，跑断言。**共 121 通过，0 失败，输出 `ALL CORE TESTS PASSED`**。覆盖：normalize 分支/边界、treeIsValid 3000 节点链（实测 5ms）、pathMsgs 分支选择、procBatch/parseConv/classifyItem/headInfo、makeScanner 1–13 字节分块（含转义引号/中文/Emoji，顶层数组/JSONL/包装键/单个对象/空数组）、fmtMd（CJK 粗体、嵌套列表、复选框、表格、代码块、行内/块级数学占位、三种自动链接）、罗马数字 v4（7 命中 / 10 不命中，含已知残留误报 `C. 张三来信`）、stripMd 保留列表标记、WS 独立上下文执行回传、ZIP（fflate ZIP 往返、GBK 文件名、ZIP64、无效文件抛错）。

## 文件体积

| 文件 | 字节数 | 说明 |
|---|---|---|
| js/core.js | 41,287 | 旧 viewer 抽取（归一化/树/分支/token/罗马 v4/prepMeta/WS）+ ZIP 读取补丁（decodeZipName/readZipDirectory/readZipEntryBytes） |
| js/core1.js | 7,182 | 用户提供版原样采用，与 `src/core1.js` 逐字节相同 |
| js/core2.js | 15,530 | 用户提供版 9,438 字节 + CJK 依赖链（_cjkRe/_cjkPunctRe/_cls/_flank/_asteriskMd/cjkEmphasis）+ renderTokenInfo/TN 补缺 |
| tests/test_core.js | 21,614 | 新写，121 个断言全部通过 |

## 待 parent / 后续阶段处理（本阶段未做）

- `MODULES.md` 的文件归属表仍写 ZIP 目录解析在 import.js（2002–2078 行），与本次实际做法（ZIP 目录解析在 core.js，import.js 之后调用 `readZipDirectory` / `readZipEntryBytes`）不一致，需改一行；按任务“只写五类文件”的约束，本阶段未改 `MODULES.md`，请 parent 确认后更新。
- `storage.js` / `ui.js` / `app.js` 抽取时注意不要重复声明本阶段已有的顶层名：esc、reEsc、safeUrl、WRAP_KEYS、stripMd、TN、renderTokenInfo、pad/dk/mkey、prepMeta、codeCard、mathSpan、fmtMd、makeScanner、parseConv、classifyItem、headInfo、concatBytes、headText，以及 core.js 的全部函数（共 73 个顶层名，三文件内无重复）。

---

# 外壳 / 存储 / 导入 / UI 阶段（第 15–32 步）

执行日期：2026-12-11；现有 viewer 与 APK 未改动；index.html、js/core.js、js/core1.js、js/core2.js、tests/test_core.js、vendor/、src/ 未碰（时间戳与字节数均与解析器阶段一致）。只写了 js/storage.js、js/import.js、js/ui.js、js/app.js、tests/test_shell.js，css/app.css 未改（30,504 字节，grep 无 CDN/外链残留）。

做法：按 MODULES.md 行号对照从旧 viewer 原样抽取，保留原注释与行为；解析器阶段已有的顶层名一律不重复声明（七文件 199 个顶层名逐一核对，无重复；`async function` 也计入）。

| 步骤 | 标题 | 结果 | 关键证据 |
|---|---|---|---|
| 15 | 规划 OPFS 与 IndexedDB 的会话存储 | 通过 | storage.js：openDB（库 chatviewer v2，stores convs/meta/files，onblocked 直接拒绝防启动黑屏）+ OPFS（目录 chatviewer，data.bin + index.json，opfsDir/opfsReadIndex/opfsWriteIndex/opfsDataSize/opfsClear/opfsTitleTime）+ saveLast/saveLastSoon/clearLast/restoreLast + loadLibrary；结构写进文件头注释 |
| 16 | 设计 ZIP 与 JSON 文件的导入流水线 | 通过 | import.js 头注释写清两条管线：ZIP（core.js readZipDirectory/readZipEntryBytes + fflate 流式 Inflate）与 JSON（blob.stream() + core1.js makeScanner 字节扫描），OPFS 追加 + IDB 回退，覆盖/追加选择 |
| 17 | 把流式 ZIP 与 JSON 条目接入导入器 | 通过 | import.js：importJsonBlobStream/importJsonBlob/importJsonBlobLegacy（1739-2000 行）+ handleImportFiles/runImport/runImportInner/localDataCount/clearAll（2079-2398 行）；ZIP 条目走 readZipDirectory，JSON 条目走 makeScanner；导入锁（导入期间禁用 #imp/#clr）与进度文案保留 |
| 18 | 加唤醒锁与 UI 功能清单 | 通过 | 唤醒锁：runImport 内 navigator.wakeLock.request('screen')，导入结束释放，无则跳过；UI 功能清单写进 ui.js 头注释。注意：旧 viewer 全文 grep 无 wakeLock 调用，锁是按本步骤要求新加的，旧文件里实际没有 |
| 19 | 规划布局与主题处理 | 通过 | 布局与主题照搬旧 viewer；css/app.css 已是原样抽出，本阶段零改动；默认浅色（旧 auto 默认迁 light 的逻辑保留，之前已存的 auto 也迁 light），品牌 viewer |
| 20 | 接入侧边栏列表与全文搜索 | 通过 | ui.js：render/runQ/contentSearch/prepMeta 调用；搜索保持精确匹配（标题/全文，AND 分词）；全文用 IDB 游标 + OPFS 标题回退（OPFS 全文流式搜索是二期，不做） |
| 21 | 用更简单的捏合逻辑替换缩放处理 | 通过 | 照搬旧做法：捏合过程中只做视觉 transform（scale + transform-origin 跟手），不改布局、不动滚动，松手才提交布局缩放与滚动；未另发明（在 app.js，旧 889-1023 行） |
| 22 | 重做捏合缩放手势处理 | 通过 | app.js：消息区（#msgs）20%-120% 与大纲区（#ol）50%-150% 两处捏合，持久化键 ds_viewer_zoom / ds_viewer_olzoom 不变 |
| 23 | 为滚动容器选择 touch-action | 通过 | 照搬 css/app.css 已有规则，无改动：.cbk pre/.md-body .tw/.katex-display/.mm-wrap 为 pan-x，.fs-thumb 为 none |
| 24 | 重做代码块的 touch-action 规则 | 通过 | 同上：代码块 touch-action 照搬旧规则（.cbk pre: pan-x），css 未改 |
| 25 | 把返回键处理接入覆盖层栈 | 通过 | 覆盖层栈 = .modal.open（bm/tm/om/em/mon/impm）+ #drawer.open；Escape 关全部 modal + 抽屉；#back 回列表并 clearLast；各弹窗/抽屉的关闭接线均已抽进 ui.js |
| 26 | 确定返回键关闭覆盖层而不碰历史记录 | 通过 | 全段 grep 无 history.pushState/replaceState；返回键只关覆盖层/回列表，不动浏览器历史（已定方案） |
| 27 | 权衡打开时 push 与 sentinel 条目两种返回方案 | 通过（结论：不采用） | 打开对话/覆盖层不 push 历史、不设 sentinel，用内部覆盖层栈处理；理由：file:// 下历史行为不可靠，且会干扰 Android 返回键退出应用 |
| 28 | 规划聊天视图的渲染与分页 | 通过 | ui.js：openConv/drawChat/300 条窗口分页（limit=300，viewOffset，pendingBottom/pendingAnchor）；首屏从最新消息开始、超长会话先渲染最后 300 条 |
| 29 | 检查 OPFS 搜索的行首数字 | 通过（只检查与记录） | contentSearch 的 OPFS 回退只做标题匹配（`tk.every(t=>tl.includes(t))`，摘要固定“标题匹配（全文搜索第二步支持）”），无行首数字特殊处理，与旧 viewer 原样抽取的代码一致；未做 OPFS 全文流式搜索 |
| 30 | 权衡罗马数字标题的更快搜索 | 通过（结论：保持现状） | 罗马数字扫描仍在首次打开过滤器时做（render() 里 romanOn && !romanIds 时调 core.js scanRoman，两段预过滤 + romanToken 可取消，结果 persistRomanFlags 落盘），不移到导入时做（那只是建议，未定） |
| 31 | 接入粘贴文件加载器与 viewer 退出 | 通过 | 退出：visibilitychange/pagehide 时 saveLast（旧 4169-4170 行原样，app.js boot）；粘贴：旧 viewer 全文 grep 无 paste 处理、只有拖放，按本步骤要求在 app.js 新加 document paste 接文件（有文件即 handleImportFiles，行为与拖放一致） |
| 32 | 确定导入如何安全替换旧数据 | 通过 | 保留旧做法：导入前只数条数（localDataCount，不全量读库），有数据弹覆盖/追加确认框，覆盖先 clearAll 再导入，追加先 loadLibrary 再导入；数不出来（库打不开/OPFS 超时）时按“有数据”算，宁可多问一句 |

## 测试结果

- `node --check js/storage.js js/import.js js/ui.js js/app.js tests/test_shell.js` 全部通过。
- `tests/test_shell.js`（13,862 字节）：vm 沙箱 + DOM/IDB/OPFS 桩，按顺序加载全部 8 个脚本，**共 51 通过，0 失败，输出 `ALL SHELL TESTS PASSED`**。覆盖：(a) 整段加载到底无顶层抛出（防 TDZ）；(b) #imp onclick/#file onchange 已挂上，点 #imp 调 #file.click()；(c) 启动后 render() 显示“加载本地对话”按钮（dbLoaded=false，未自动读库）；(d) handleImportFiles 空库直接 runImport、有数据（IDB 3 条）弹确认框、OPFS 索引超时（实测 3005ms）按有数据算；(e) restoreLast 无记录返回 false、有 OPFS 记录恢复对话（curId=7、curSrc=opfs、2 条消息）与滚动位置（123）；(f) 各模块关键函数齐全、无顶层重复声明。
- `tests/test_core.js` 回归：**121 通过，0 失败**（解析器文件未动）。

## 文件体积

| 文件 | 字节数 | 说明 |
|---|---|---|
| js/storage.js | 10,119 | IDB/OPFS + saveLast/restoreLast + loadLibrary + $/$$/R/T（见下） |
| js/import.js | 34,470 | JSON 两条管线 + ZIP/导入编排 + Worker 池 + 覆盖/追加 + 唤醒锁 |
| js/ui.js | 76,051 | 搜索/侧边栏、聊天渲染、分支/大纲/导出、月份、事件与快捷键、罗马开关 |
| js/app.js | 11,886 | 顶层状态声明 + 主题/缩放/捏合 + 粘贴 + boot（render + restoreLast） |
| css/app.css | 30,504 | 未改 |
| tests/test_shell.js | 13,862 | 新写，51 个断言全部通过 |

## 本阶段发现并修复的问题清单

1. **TDZ：`$`/`$$`/`R`/`T` 必须先于 app.js 定义**。原计划把它们放在 app.js 顶层状态区（旧 828/834-835 行），但 import.js/ui.js 的顶层接线（`$('#imx').onclick` 等）在 app.js 加载前就执行，会撞上 `const` 的 TDZ 导致整段脚本启动崩溃。修复：这四个辅助定义移到 storage.js（最先加载的文件）最前面，全段只定义一次；app.js 不再重复声明。状态量（db/meta/curId/bbCur 等）仍在 app.js 最前面，函数体只在调用时求值，不受影响。
2. **行号重叠：saveLast 块同时落在 storage.js（2990-3035）与 ui.js（2850-3088）的归属区间**。以 storage.js 为准，从 ui.js 的 2850-3088 段里删掉了 2987-3035 行（saveLast/saveLastSoon/clearLast/restoreLast 注释与实现），否则顶层重复声明报 SyntaxError。
3. **旧 Markdown 渲染整段已删，需两处桥接才能接 core2.js 的懒渲染占位**：(a) `rebuildCodeRegistry()`——core2 的 codeCard 不登记代码，drawChat 渲染后从 DOM（.cbk 的 `<pre><code>` 文本 + data-lang）重建登记表并补 data-cidx，复制/预览按钮不用改；(b) `renderLazyBlocks()` + 改写的 `renderMm()`——界面层在节点接近视口时渲染占位（KaTeX/hljs/mermaid），无 IntersectionObserver 时立即渲染；mermaid 卡片先由隐藏源码建出 `<pre class="mermaid">` 再调 mermaid.run；mm-tog 兼容 core2 的 data-m 与旧 data-mode。
4. **复制用的 stripMd 改调 core2.js 提供版**（旧 3818 行版已删）：保留列表标记、`[*+]` 归一为 `- `、有序列表标记原样保留，与旧版“去掉列表标记”不同，属提供版定稿行为（见第 66 步），测试已锁定。
5. **旧 ZIP/JSON 读取函数已废弃，改调解析器函数**：旧 readZipEntries/readZipEntryBlob（DecompressionStream 做法，2002-2078 行）删，改调 core.js 的 readZipDirectory/readZipEntryBytes，zb() 把字节包回 Blob 供下游 .size/.text() 用；旧 makeByteScanner/concatBytes/headText 删，改调 core1.js 的 makeScanner/concatBytes/headText；两处函数内私有的 isConvHead 改调 core1.js 全局版（同一正则）。
6. **restoreLast 滚动位置竞态（旧 viewer 的真 bug，已修）**：短会话的 pendingAnchor（空锚点 top=0）与长会话的 pendingBottom 会在 drawChat 的双 rAF 锚点恢复里，把 restoreLast 双 rAF 设好的 scrollTop 再盖掉（短会话盖回顶、长会话盖到底），测试复现为 scrollTop=0。修复：restoreLast 改三重 rAF 再设滚动位置（多等一帧，drawChat 的恢复已跑完；800ms 补齐只在位置没变时才补，不会再动它），其余行为不变。
7. **旧 viewer 里实际没有唤醒锁与粘贴处理**（全文 grep：wakeLock、paste、pushState 均为 0 命中，只有拖放）：唤醒锁按第 18 步要求新加在 runImport 里；粘贴按第 31 步要求新加在 app.js（document paste 接文件）。退出（visibilitychange/pagehide 存档）是旧代码原样抽取。
8. **抽取脚本自身的注释 bug（已修）**：罗马数字段插入的说明文字里多写了一个 `*/`，提前闭合了原注释块，导致 ui.js 报 SyntaxError；已去掉多余闭合符，复查通过。

## 待 parent / 后续阶段处理（本阶段未做）

- `MODULES.md` 的文件归属表仍写 ZIP 目录解析在 import.js（2002–2078 行），与实际做法（ZIP 目录解析在 core.js，import.js 调用 readZipDirectory/readZipEntryBytes）不一致；另 storage.js 与 ui.js 的归属行号在 2990-3035 处重叠（以 storage.js 为准）。按任务“只写五类文件”的约束，本阶段未改 `MODULES.md`，请 parent 确认后更新。
- 未做真机/真浏览器验证：本阶段验证为 `node --check` + vm 沙箱测试（test_shell.js 51 断言、test_core.js 121 断言回归）；index.html 整页在 Chromium/file:// 下的加载情况建议后续阶段用审计浏览器跑一遍。

## 联调与 APK（协调员，2026-12-11）

- 全量复核：7 个 JS 文件 node --check 全过；tests/test_core.js 121/121、tests/test_shell.js 51/51；199 个顶层名无重复；新版 0 个 CDN 引用。
- 无头 Chromium 整页验证（审计运行时 Playwright + hatch-chromium-sandbox，版本 158.0.8127.123，file:// 加载 index.html）：console 空、pageerror 空、failedRequests 空；标题正确；启动显示"加载本地对话"按钮、状态"本地对话尚未加载"；点加载后空库状态"尚未导入 · 点击右上角「导入」"；点"导入"打开文件选择器。脚本 /tmp/rebuild-integ/audit-new.mjs，结果 /tmp/rebuild-integ/result.json。
- MODULES.md 已修正两处：ZIP 目录解析在 core.js（import.js 调用 readZipDirectory/readZipEntryBytes）；saveLast 块归属 storage.js（ui.js 不重复）。
- APK：MainActivity loadUrl 改为 file:///android_asset/index.html；assets 内为新版 34 个文件（旧 deepseek-viewer.html 已移除），共 4,290,844 字节；旧 APK 已备份至 /tmp/app-debug-old-20261211.apk（95,783 字节）。构建：bash ~/workspace/apk/rebuild_apk.sh。APK 1,503,567 字节；apksigner v2/v3 true（v1 false，与旧版相同，对 Android 11/minSdk 24 无害）；包名 app.deepseek.viewer，versionCode 1，versionName 1.0，sdkVersion 24，targetSdkVersion 34，label viewer；APK 内 34 个资源逐字节与源一致（cmp 全过）。
- 未做真机验证：建议用户在真机上确认导入、打开长对话、搜索、罗马数字、回到上次对话。

## 步骤执行顺序说明

计划按编号执行，但解析器内核（10-14、33-37、38-70）在外壳（15-32）之前做，因为外壳的 storage/import/ui/app 要调用解析器函数（normalize、makeScanner、fmtMd、readZipDirectory 等），须先有接口与实现。第 8-9 步骨架先行。全部 70 步均已执行并记录，无遗漏；跳过或改做法的步骤：41（跳过，无 ChatGPT 隐藏消息概念）、36（跳过，与 35 重复）、70（做法调整：ZIP 目录解析在 core.js 而不用旧 DecompressionStream）、27（不采用 push/sentinel）、30（保持现状，不移罗马扫描到导入时）、29（只检查，未做 OPFS 全文流式搜索）。

## 修复轮（2026-12-11，另一 AI 排查 + 本地按其过程复现）

另一 AI 对交付的 viewer-rebuild.zip 做端到端排查，找出 7 类问题；它额度用完未交付改好的文件，本轮按其排查过程与补丁思路在本地逐一复现并验证。

修的问题：
1. **ZIP 里 conversations.json 只导入 1 个对话**：小 ZIP 路直接把整个数组文本丢给 procBatch，整个数组被当成一个会话。改按条目类型分流：chat_sessions/*.json 一个文件一个会话，小的攒批 procBatch；conversations.json / 其他 JSON 必须走 JSON 扫描管线（importJsonBlob）；大条目（>4MB）用新增的 core.js `readZipEntryStream` 流式解压 + 扫描，不再整条读进内存；无扩展名的 ZIP 按文件头 PK\x03\x04 识别；流式 ZIP 条目只有 stream 没有 slice，importJsonBlob 不再回退字符串路。
2. **对话时间全显示“无时间”**：DeepSeek 时间是 ISO 字符串，`opfsTitleTime` 只认数字时间戳，排序和月份筛选跟着失效。补 ISO 字符串分支（与 core1.js headInfo 一致的正则 + Date.parse）。
3. **OPFS 全文搜索只匹配标题**：写了真正的流式全文搜索，逐条读 data.bin 原始 JSON 解码后精确匹配；中文 `\uXXXX` 转义每个词再拼一份转义形式一起找；标题全命中时跳过正文扫描。
4. **confirm() 在 WebView 里不可靠**：清空确认换成应用内弹窗 `#cfm` + `askConfirm()`（点背景也可取消）。
5. **Mermaid**：源码/图表切换读错属性（`dataset.mode` 应为 `dataset.m`，点“源码”没反应）；“图表加载中…”占位不消失（建 pre 前清掉 `.mm-wrap` 文本）；图表重复渲染（旧代码每回调 `renderMm` 都去掉 `data-processed` 强制重跑，改为已渲染过的跳过）；3.3MB mermaid.min.js 改成对话里出现图表时 `loadMermaid()` 按需加载，启动不再加载。
6. **KaTeX/hljs 晚加载整页重绘、滚动跳回顶部**：`__onLib` 不再调 drawChat 全量重画，只补渲染占位；`renderLazyBlocks` 只渲染视口附近（±400px）的公式/代码，observer 回调也只渲染命中的那一个，不再一次全量。
7. **缺少 Android 返回键处理**：新增 `window.__back()`，依次关大图、弹窗、抽屉，再从对话回列表；没得关返回 false。MainActivity 的 onBackPressed 改调 `evaluateJavascript("window.__back?__back():false")`，结果不是 true 才退出（旧 webView.goBack() 已删）。Manifest 加 `android:windowSoftInputMode="adjustResize"`。
8. 其他小修：localStorage 全改安全包装 `LS`（抛错不再让启动崩溃）；OPFS 可用性判断加 `opfsProbe()`（导入前探一次，能写才算可用，不行置 opfsBad 回退 IndexedDB），`opfsOK()` 要求 FileSystemFileHandle 有 createWritable，`opfsEnable` 失败置 opfsBad，`clearAll` 加 db guard；清空/覆盖导入时一起清 `ds_viewer_last`（id 从 1 重编，旧位置会指错对话）；罗马扫描读原始 JSON 文本先把 `\n`/`\r`/`\t` 转义换成空格（否则 `III.` 前多一个字母 n 而漏判），扫描体加 try/finally 防 romanScanning 卡死；文件选择器去掉 accept（安卓会灰掉 .jsonl）；`#back` 返回列表时自动读库；搜索/罗马开关在库未读时先读库、读完再跑；复制降级 textarea 只读 + 固定定位不弹键盘；删 `claude:search` meta；文案“拖拽/松开鼠标”改为移动端中性说法；CSS `inset` 展开写旧 WebView 兜底，加 `-webkit-text-size-adjust`/`touch-action:manipulation` 等适配（`.app` 的 `height:100%;height:100dvh` 本来已有正确兜底，不再另加）。

验证（2026-12-11）：
- `node --check` 7 个 JS 文件全过；tests/test_core.js **125/125**（新增 readZipEntryStream 流式一致/分多块/小条目 + hasRomanText 转义用例），tests/test_shell.js **51/51**（FileSystemFileHandle 桩已补，OPFS 超时 3 秒判定仍过）。
- 无头 Chromium（158.0.8127.123，CDP pipe 直驱）端到端 9/9 通过：单文件导入 12 条且时间显示“11/15 06:13”；ZIP conversations.json 12 条；ZIP chat_sessions 12 条且时间正确；打开对话渲染（turns 2、代码 1、公式已渲染、__back 存在）；OPFS 全文搜索命中 1 条；清空弹自定义确认框且清空生效；3000 条大 ZIP 与大 JSON 导入完成；返回键在对话内 true、回列表后 false。
- 未做真机 Android 11 测试：捏合缩放、分支条、抽屉等触摸交互未测；800MB 级数据下全文搜索速度未测。

## 搜索跳转与分支打架（2026-12-11，用户报“搜索固定了，只有手动切分支才变”）

用户原话：第一次搜完第二次没反应、画面固定在第一次的内容；“不管咋搜索，都是固定的，除非靠分支手动切换”；“搜索要跳的底部，但分支切换触发就是只要界面在当前，两个功能互相打架”；“分支切换有个固定、默认状态，只有搜索一跳转，它直接成固定、默认了”。

根因（浏览器复现确认）：侧边栏全文搜索按整条会话原始 JSON 匹配，命中可能在别的分支上；但打开对话永远是默认分支（`openConv` 里 `curSel={}` → `pathMsgs` 走默认路径），而对话内搜索 `cqScan` 只扫当前分支 `curMsgs`。命中在别的分支时 `cqHits` 为空，`go()` 静默返回；长对话 `openConv` 还先置 `pendingBottom` 把画面送到底部。结果：搜索“跳转”到默认分支底部、停在那儿不动，只有手动切分支能看到命中。输入法 composition 卡住是另一回事（上轮已加 3 秒看门狗），不是这次的根因。

改动（只改 `js/ui.js`）：
1. `cqScan` 有树时整棵树扫：DFS（显式栈，长链不递归）按 `kids()` 顺序扫全部节点，命中存 `{m, nid}`；缓存键改成（词，树），同一对话同一词不重扫，切分支不重置 `cqMi`。无树仍扫 `curMsgs`，命中改存消息对象（`go` 里 `indexOf` 定位，与树路统一）。
2. `go()` 命中不在当前分支时，先 `switchToNode(hit.nid)` 切到命中所在分支，再滚到命中跟前；返回 true/false 表示是否安排了跳转。
3. `drawChat` 双 rAF 里先跑 `applyInChatHighlight(jump)`，有跳转（返回 true）时跳过 `pendingBottom` 的到底滚动，不再“先闪到底部再滚回命中”；没命中照旧到底部。
4. 搜索驱动的切分支置 `pendingNoRealign`，`drawChat` 捕获后 800ms 补对齐跳过这一次：补对齐会把刚跳到的命中拉回切前锚点。手动切分支不受影响。
5. `applyInChatHighlight` 计数只在无词时清空、重扫时 `cqScan` 写“共 N 条”；缓存命中不动计数，`drawChat` 后的二次高亮不再把 `go()` 刚写的“第 N/M 条”清掉。

验证（2026-12-11，无头 Chromium CDP pipe，350 条主分支 + beta 只在另一分支）：
- 改前复现：对话内搜 beta `cqHits=0`，`go(1)` 原地不动（scrollTop 26551/26942 底部）；侧边栏全文能找到该对话，但点开后 `#cq` 已填 beta、`cqCnt="0 条"`，仍停在默认分支底部；手动 `pickBranch('2','1000')` 后 `cqHits=2`，`go(1)` 正常。
- 改后：对话内搜 beta `cqHits=2`（“共 2 条”），`go(1)` 切到 beta 分支、`cqMi=0`、“1/2 条”、scrollTop 39；侧边栏全文搜 beta 再打开，直接落在 beta 分支命中处，不再到底部；再按 `go(1)` 得 `cqMi=1`、“2/2 条”，序号跨分支不重置。
- `node --check` 全过；tests/test_core.js 125/125，tests/test_shell.js 51/51。
- APK 重建 2026-12-11 12:22，1,511,826 字节，9 个资源与源码字节一致，v2/v3 签名通过。真机确认仍待用户验证。

## 每条消息恢复分支切换（2026-12-11，用户选“换成以前的”）

底部条统一切屏幕中间的分支点，滚一下就换目标、晃眼、分支多难找。改回旧版：每条消息操作行里加“分支 n/m”（自己的节点有兄弟就切它，没有就切上面最近的有兄弟的祖先节点；用户、模型各切各的），点开是该分支点的全部支线（带预览、搜索），底部条保留；底部条滚动时不再每帧跟，只在停下 300ms 后跟到中间。浏览器验证：用户分支（3/5）与模型分支（8/9）各就各位，点切都生效；滚动中条不动，停下后跟到分支点 100。core 125/125，shell 51/51。APK 12:41，1,511,826 字节，ui.js 与源码一致。

## 罗马数字删除 + 恢复每条消息 ‹ n/m › 切换器（2026-12-11，用户要求）

用户原话：罗马数字功能删了；以前不叫“分支”，就是截图里每条消息下的 `‹ 2/2 ›`，点左/右直接切换，还可以长按；底部那个切换器也删了；这些以前代码里有，直接找。

改动：
- 罗马数字全删：`index.html` 的 `#roman-tog` 按钮、`core.js` 的 ROMAN_RE/ROMAN_LOOSE/ROMAN_VER/hasRomanText/scanRoman/persistRomanFlags（4214 字符）、`ui.js` 的开关接线与列表过滤、`app.js` 的 romanOn/romanIds/romanScanning/romanToken 状态、`storage.js` 的 OPFS roman 字段回填、`import.js` 的 romanIds/romanOn 复位。旧库里已存的 roman 标记不再读写，直接忽略。
- 底部切换器全删：`index.html` 的 `#bb`、`css/app.css` 的 `#bb` 样式、`ui.js` 的 centerBranch/updateBranchBar/updateBranchBarSoon/bbStep/bbHold 长按、`app.js` 的 bbCur 与两处 updateBranchBar 调用、滚动处理里的 updateBranchBarSoon。
- 每条消息下恢复旧式切换器（旧 viewer 注释证实它以前就嵌在每条消息里，后来才被挪到底部条）：`‹ n/m ›`，不带“分支”二字；用户、模型消息各切各的分支点。点 `‹`/`›` 直接 `pickBranch` 切该分支点；长按 0.45 秒后每 0.16 秒切一个，松手即停（事件委托在 `#msgs` 上，重绘换掉按钮也不丢；松手监听挂 document；轻点在 pointerup 里切一次，click 里 detail 非 0 的忽略防重复切，键盘点按 detail 为 0 才切）。点中间数字开原有分支列表弹窗（`openBranchModal`）。
- 测试随之更新：core 里罗马 v4 用例删除（106/106），shell 里 scanRoman/hasRomanText 改断言为“已删函数不在全局”（51/51）。

验证（2026-12-11，无头 Chromium CDP pipe，3 分支 fixture：继续 A/B/C）：
- `#roman-tog`、`#bb` 不存在；`scanRoman`/`hasRomanText`/`updateBranchBar` 均为 undefined。
- 打开对话后每条相关消息下显示 `‹1 / 3›`；点 `›` 一次变 `‹2 / 3›`，内容切到“继续 B”；再长按 `›` 约 850ms，快进到 `‹3 / 3›`，内容是“继续 C”；点中间数字打开分支列表，3 项。
- `node --check` 全过；tests/test_core.js 106/106，tests/test_shell.js 51/51。
- APK 重建 2026-12-11 12:51，1,503,567 字节，index.html/css/app.css/js/ui.js/js/core.js/js/app.js/js/storage.js/js/import.js 与源码字节一致，v2/v3 签名通过。真机确认仍待用户验证（新切换器手感、长按快进）。

**更正（同日稍后，用户指出用户/模型分支混在一起了）：**上面那版用的还是“自己没兄弟就往上找祖先分支点”的逻辑，结果模型回复下面也挂着用户提问的切换器、后面的消息全跟着同一个分支点走。已改成只看消息自己所在的节点：有兄弟（bn>1）才显示、切自己的分支点，没有就不显示、不继承。见下一节。

## 用户/模型分支分离（2026-12-11，用户指出混在一起了）

根因：上一节那版 `drawChat` 里分支点是累计的——消息自己没兄弟就往上找祖先分支点，窗口外的上文也先扫一遍记下来。结果模型回复下面挂着用户提问的切换器，后面的消息全跟着同一个分支点走，用户、模型混成一个。

改动（只改 `js/ui.js` 的 `drawChat`）：每条消息只看自己所在的节点，有兄弟（`m.bn>1`）才显示切换器、切自己的分支点（`{p:m.pid, bi:m.bi, bn:m.bn}`）；没有就不显示，不继承祖先；窗口外上文的预扫删掉。`swStep`/长按/点中间数字开列表不动。

验证（2026-12-11，无头 Chromium CDP pipe，模型分支 回答1/回答2 + 用户分支 追问1/追问2，默认路径 问题→回答1→追问1→答追问1）：
- 初始：只有“回答1”和“追问1”下面有 `‹1 / 2›`，共 2 个；“问题”和“答追问1”下面没有。
- 点模型的 `›`：只换成“回答2”（`‹2 / 2›`），追问整段消失；点 `‹` 回来还是“追问1”。
- 点用户的 `›`：换成“追问2”（`‹2 / 2›`）+“答追问2”，“答追问2”下面没有切换器。
- `node --check` 全过；tests/test_core.js 106/106，tests/test_shell.js 51/51。
- APK 重建 2026-12-11 12:58，1,503,567 字节，index.html/css/app.css/js/ui.js/js/core.js/js/app.js 与源码字节一致，v2/v3 签名通过。真机确认仍待用户验证。

## 全面清理多余内容（2026-12-11，用户要求：功能不变，只清多余）

- 中文说明注释全清：js/*.js、tests/*.js、css/app.css、index.html 里的 `/* */` 与 `//` 注释全部去掉（分词器按字符串/模板/正则状态剥离，剥离前后字符串与正则字面量集合逐个比对无变化，二次剥离结果一致）。界面文案、测试名里的中文不动。源码从约 237KB 减到约 182KB。
- 死代码：`core1.js` 的 headInfo、parseConv、classifyItem、isConvShape（生产代码从不调用，只剩测试在用，测试里对应 7 个断言一并删掉，makeScanner 联调用 normalize 改写）；`ui.js` 的 scrollToTurnNid（无人调用的包装函数）；CSS 里 `.seg-btn`、`.seg-btn.on`（罗马按钮删后失效）、`.btn.soft`、`.math-fb`、`.math-fb.blk`（无任何地方用）；`vendor/fflate-test.js` 移入回收站（只被旧日志引用，不进 APK）。
- 没动的：`src/`（用户提供的 core1/core2 原件，留作参照）、`node_modules`（测试要用的 fflate）、hljs 的运行时类名（高亮库生成，不是死样式）、REBUILD_LOG.md（历史记录）。
- MODULES.md 里 core.js/core1.js 两行与罗马数字一句同步改掉，其余历史行号未动。

验证（2026-12-11）：`node --check` 全过；tests/test_core.js 99/99，tests/test_shell.js 51/51；无头 Chromium CDP pipe 冒烟：启动正常、导入 1 条、切换器 2 个（‹1/2›、‹1/2›）、对话内搜“追问2”命中 2 条并跳过去（1/2 条）、侧边栏标题搜到 1 条、`__back` 存在、页面异常 0。
- APK 重建 2026-12-11 13:08，1,470,799 字节，9 个资源与源码字节一致，vendor/fflate-test.js 不在包内，v2/v3 签名通过。真机确认仍待用户验证（功能与上一版一致）。
