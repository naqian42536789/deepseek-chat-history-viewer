# viewer — DeepSeek 聊天记录查看器

离线查看 DeepSeek 导出的全部聊天记录。纯前端网页 + Android 应用，数据只留在本地，不联网、不上传。

## 能做什么

- **导入 DeepSeek 官方导出**：`deepseek_data-*.zip`（`manifest.json` + `chat_sessions/*.json`）、`conversations.json`、单个 `chat_sessions/*.json`，也兼容 ChatGPT / Claude / JSONL。超大文件（实测 4,622 条、约 850 MB）用流式扫描导入，不用一次读进内存。
- **分支完整还原**：按 `messages` 的 `id` / `parent_id` / `current_message_id` 建树，默认路径跟官方一致。每条消息下面有自己的 `‹ n/m ›` 切换器：点左/右直接切换，长按快进，点中间数字打开分支列表。用户消息和模型消息各切各的分支，互不干扰。分支总览里可以按路径对比差异。
- **搜索**：侧边栏按标题或全文精确搜索；对话内搜索会扫整棵树，命中在别的分支上时直接跳过去并切到那条分支，不会卡在默认分支底下。全文搜索支持 OPFS 里原始 JSON 的 `\uXXXX` 转义中文。
- **阅读**：代码高亮、KaTeX 公式、Mermaid 图表（用到时才加载）、引用角标、思考过程折叠、附件图片灯箱、月份筛选、对话大纲、整条消息缩放（20%–120%）、捏合缩放（手势中只做视觉变换，松手才提交布局）。
- **回到上次**：退出后再打开，直接回到上次看的对话和位置，不用重新导入。
- **导出**：导出 Markdown、打印（Android 上走系统保存/打印）。
- **按需加载**：启动不自动读库，点“加载本地对话”才读一次；导入前只数条数，不全量读库。

## 隐私

没有服务器，没有统计，没有任何网络请求。导入的数据存在本机浏览器的 IndexedDB（`chatviewer`）或 OPFS（`chatviewer/data.bin` + `index.json`）里，删应用/清数据即删。

## 使用

### 直接用网页

用现代浏览器打开 `index.html`，点“导入”，选择 DeepSeek 导出的 ZIP 或 JSON。也可以把整个文件夹放到任意静态服务器上。

### Android 应用

仓库 Releases 里有现成的 APK（`app-debug.apk`），安装前先卸载旧版。应用内打开即 `index.html`，导入用系统文件选择器。

## 从源码构建 APK

```sh
# 同步网页资源到 Android 工程（不含 node_modules、src、tests）
rsync -a --delete \
  --exclude node_modules --exclude src --exclude tests \
  --exclude REBUILD_LOG.md --exclude vendor/fflate-test.js \
  --exclude package.json --exclude package-lock.json --exclude MODULES.md \
  index.html css js vendor \
  apk/deepseek-viewer-app/app/src/main/assets/

bash apk/rebuild_apk.sh
```

产物在 `apk/deepseek-viewer-app/app/build/outputs/apk/debug/app-debug.apk`。需要 JDK 17 与 Android SDK（`ANDROID_HOME` / `ANDROID_SDK_ROOT`）。

## 目录结构

```text
index.html          入口
css/app.css         全部样式
js/
  core.js           归一化、分支树、token 统计、ZIP 目录读取
  core1.js          字节流 JSON 扫描器（大文件流式切分）
  core2.js          Markdown 渲染（CJK 粗体、代码、公式、表格）
  storage.js        IndexedDB / OPFS 存储、按需加载、回到上次
  import.js         导入编排（流式 / Worker / ZIP）
  ui.js             界面：列表、搜索、聊天渲染、分支、导出
  app.js            启动、主题、缩放
vendor/             fflate、highlight.js、KaTeX、Mermaid（本地离线）
tests/              Node 测试（test_core.js / test_shell.js）
apk/                Android WebView 壳（MainActivity + 构建脚本）
```

## 测试

```sh
node tests/test_core.js    # 99/99
node tests/test_shell.js   # 51/51
```

## 已知限制

- 用户消息里的图片只在导出包里含原图文件时才能显示原图；单文件 `conversations.json` 导出不含图片，只能显示为附件标记。
- OPFS 不可用或不可写时自动回退到 IndexedDB。
- 极长的单条 `chat_sessions` 会话在 OPFS 路径下仍会整条读入内存再追加。
- 仓库源码里不含 KaTeX 的字体文件（`vendor/katex/fonts/*.woff2`，二进制文件无法随源码快照上传）：直接用仓库源码打开时，公式用系统字体回退显示；完整离线包（含字体）见 Releases 里的源码 ZIP，APK 不受影响。
