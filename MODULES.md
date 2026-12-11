# Viewer 重建：模块拆分清单（步骤 8-9）

现有 viewer：`~/workspace/your_files/deepseek-viewer/deepseek-viewer.html`（216,016 字节）。
主脚本在 HTML 第 827–4175 行（173,667 字节），CSS 在第 9–654 行（30,504 字节）。
新版：`~/workspace/viewer-rebuild/`，经典脚本（非 ES module——APK 内 `file://` 加载 module 会被 CORS 拦，
经典脚本无此问题），按以下顺序加载：vendor（defer）→ js/core.js → js/core1.js → js/core2.js →
js/storage.js → js/import.js → js/ui.js → js/app.js。

## 文件与归属（行号指原 viewer HTML 行）

| 文件 | 内容 | 原行号 |
|---|---|---|
| `index.html` | 骨架：head（本地 vendor CSS）+ body 标记原样 + 脚本区 | 1–826（除 style） |
| `css/app.css` | 全部样式，原样抽出 | 9–654 |
| `js/core.js` | 解析内核：归一化/树/分支/token + WS 序列化 + ZIP 读取（EOCD 定位、ZIP64、文件名 GBK 回退、fflate 流式 Inflate） | 1088–1661（归一化），prepMeta（2456）；ZIP 读取按截图"补丁 ZIP 读取并拼出 core.js"用 fflate 重写（原 2002–2078 的 DecompressionStream 做法不再用） |
| `js/core1.js` | 流式扫描器：字节扫描、字符串转义、跨块状态、wrapper 数组、JSON/JSONL 流 | **直接采用用户提供的 `src/core1.js`（7,182 字节，154 行）**：esc/reEsc/safeUrl、makeScanner、concatBytes、headText；65 字节块边界补丁已在（第 93/134 行）。2026-12-11 清理：headInfo、parseConv、classifyItem、isConvShape 已删（生产代码不调用，只剩测试在用）。 |
| `js/core2.js` | Markdown 渲染：块/列表/表格/数学/代码块/自动链接/CJK 强调/复制纯文本 | **直接采用用户提供的 `src/core2.js`（9,438 字节，173 行）**：codeCard、mathSpan、citeBadge、inline、table、list、blocks、fmtMd、stripMd；stripMd 保留列表标记并把 `[*+]` 归一为 `- `（第 171 行）；缺口：cjkEmphasis 未定义，需从旧 viewer 补（cjkEmphasis 第 2645 行 → _asteriskMd 第 2605 行 → _flank）；KaTeX/highlight 只输出 data 占位节点，由界面层接近视口时渲染 |
| `js/storage.js` | IndexedDB `chatviewer`（convs/meta/files）+ OPFS `chatviewer`（data.bin/index.json）+ 按需加载 loadLibrary + 回到上次对话 saveLast/restoreLast/clearLast | 1024–1087，2990–3035（saveLast 块归属 storage.js，ui.js 不重复），4133–4175 |
| `js/import.js` | 导入编排：handleImportFiles/runImport/runImportInner、localDataCount、ZIP/JSON 导入流水线、worker 池、覆盖/追加；ZIP 目录读取调 core.js 的 `readZipDirectory` / `readZipEntryBytes` | 2079–2398 |
| `js/ui.js` | 界面：搜索与侧边栏渲染、附件、聊天渲染、分支条、分支滚动防跳、对话内搜索、抽屉、引用、窗口内搜索、分支总览/大纲/导出、月份筛选、事件与快捷键 | 2399–2526，2805–3980 |
| `js/app.js` | 启动：顶层状态声明、主题、boot（render + restoreLast）、`__onLib` | 827–839，840–1023，4133–4175（boot 部分） |

## 硬约束（所有阶段共用）

- 不改存储键名/格式：IDB 库 `chatviewer`，stores convs/meta/files；OPFS 目录 `chatviewer`，`data.bin` + `index.json`。
- 启动不自动读库（按需加载）；搜索只要精确匹配；不加回已删功能（日历、字号、选中浮条、模糊/拼音、消息内分支切换器、其他分支搜索横幅、R1/V3 标签过滤）；无提示文案；效率优先；默认浅色；品牌 viewer。
- DeepSeek 规则：分支默认路径跟 `current_message_id` 回溯 `parent_id`，无效时用最大 id 消息作终点，不按 `inserted_at` 排序兄弟；CJK 粗体规则；token 用量（输入 = input_tokens + cache_read + cache_creation，思考 token 是输出子集）；单文件导入用 `blob.stream()` + 字节扫描追加 OPFS `data.bin`，OPFS 不可用回退 IDB；导出用 Android JS bridge，普通浏览器保持 blob 下载 / `window.print()`。
- 任何 `let` 被首个使用点之前必须已声明（教训：bbCur TDZ 曾让整段脚本启动崩溃）。解析器三文件只放函数/常量声明，不放顶层执行逻辑。
- 第 41 步“跳过 ChatGPT 隐藏消息”：DeepSeek 导出没有这一概念，跳过（normalize 本就跳过无效会话/空消息），不要照搬 ChatGPT 概念。
- 不要同时改同一份文件；不要改现有 viewer 与 APK。
