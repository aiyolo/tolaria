# Tolaria MyGo 重构方案

制定日期 2026-11-28。迁移基线为 `main` 的 `f9ac435`，以当前前端代码、Tauri 命令面和现有测试为准。方案结构参照 [tcreader MyGo 重构方案](../../../../tcreader/docs/dev/mygo-refactoring-plan.md)（同一作者已完成一次 Tauri→MyGo 迁移）。

本文是**方案 + 现状盘点 + 已落地骨架**三合一。第 10 节列出本次在 `mygo-refactor` 分支上已经跑通的部分。

## 0. 当前状态

| 阶段 | 当前状态 |
| --- | --- |
| 0 基线 | 分支 `mygo-refactor` 自 `f9ac435` 创建。旧实现（Tauri + Rust，`src-tauri/src` 190 文件 / 52,743 行）保留作为对照，暂不删除。 |
| 1 工具链 | 决策沿用既有 pnpm（`pnpm@10.34.5`）与 Go 1.27，不强行切 Bun（与 tcreader 不同：tolaria 的 web/mobile/server 三个 app 重度依赖 pnpm workspace，Bun 迁移是独立议题，不在本方案首轮范围）。 |
| 2 MyGo 壳与适配层 | **已落地骨架**：`src-mygo/`（main.go / desktop.go / userdata.go / mygo.json / go.mod / installer.nsh / resources/icon.png / internal/applog）、`mygo generate` 生成 `src/lib/mygo/bindings.ts`、前端 `src/lib/mygo/{runtime,tauri-compat}.ts` 与 `main.tsx` 接入、`index.css` 拖动兼容、`package.json` 脚本。`go build`、`go tool mygo vet`、`go tool mygo generate` 全部通过。 |
| 3 Go 只读业务 | 未开始。见 §5、§6。 |
| 4 Go 写入与恢复 | 未开始。 |
| 5 同步、Git、AI、MCP | 未开始。 |
| 6 发布与切换 | 未开始。 |

## 1. 目标与范围

把桌面壳从 **Tauri（Rust）** 迁到 **MyGo（Go + 系统 WebView）**，后端从 Rust 移植到 Go。前端继续使用 React 19、TypeScript、Vite、`@ui-sdk/react`、BlockNote/Tiptap、Zustand、CodeMirror，UI 布局与视觉语言保持 tolaria 现有设计（不重做设计，只换壳）。

交付以**行为等价**为目标：工作区扫描、笔记读写、frontmatter、搜索、文件历史、Git 同步、AI Agent 流式、MCP、更新器、多窗口（笔记窗 / AI 工作区窗 / 独立 vault 子进程）继续由现有的功能需求与测试定义。首个正式交付目标是 Windows x64 安装包（与 tcreader 一致），macOS 与 Linux 随后。

与 tcreader 的关键差异（决定方案不能照抄）：

1. **没有集中 IPC 入口**：tcreader 只有 `src/lib/ipc.ts` 一个分发点（60 命令）；tolaria 是 ~117 个命令散落在 ~66 个文件，且每个文件自带 `isTauri() ? invoke : mockInvoke` 分支。
2. **业务更重**：`vault/`（14k 行）+ `git/`（8k 行）是真正要移植的逻辑；命令层只有 ~6.7k 行。
3. **流式 AI**：`stream_ai_agent/model/claude_chat` + `abort_*` 依赖事件流，Go 侧要用 `mygo.Channel` 或事件等价实现。
4. **多进程 vault**：独立 vault 窗口是拉起新进程（`--tolaria-vault-instance`），不是同进程多窗口。

## 2. 目标架构

```mermaid
flowchart LR
    UI["React 19 / UI SDK / BlockNote / CodeMirror / Zustand"]
    Compat["Tauri 兼容层<br/>window.__TAURI_INTERNALS__ (过渡)"]
    Desktop["桌面适配层<br/>src/lib/desktop"]
    Business["业务适配层<br/>src/lib/business (复用 vaultBackend)"]
    Bindings["MyGo 类型绑定<br/>src/lib/mygo/bindings.ts"]
    Services["Go 应用服务<br/>Desktop / Vaults / Notes / Search / Git / AiAgents / Mcp"]
    Domain["工作簿/笔记/索引/保存/Git"]
    Data["Markdown / SQLite / 文件历史 / Go-git"]
    UI --> Desktop
    UI -. 未迁移期 .-> Compat
    Compat --> Bindings
    Desktop --> Bindings
    Business --> Bindings
    Bindings --> Services
    Services --> Domain --> Data
```

| 边界 | 设计 |
| --- | --- |
| React 与桌面 API | 新增 `src/lib/desktop/`（窗口、对话框、文件管理器、剪贴板、版本、关闭/退出握手）与 `src/lib/business/`（vault/笔记/git/ai/mcp 命令）。逐文件把 `isTauri() ? invoke : mockInvoke` 收敛到这两层。 |
| 过渡：Tauri 兼容层 | 见 §4.1。首轮不改 95 个业务文件，用一个 `__TAURI_INTERNALS__` 垫片让现有前端在 MyGo 窗口里原样运行；随后按命令批次替换。 |
| MyGo 与 Go | 绑定层只暴露允许前端调用的业务方法与桌面动作；`mygo generate` 生成 TS 客户端；适配层负责 DTO/错误码/取消/事件归一化。 |
| Go 与业务数据 | vault、笔记、搜索、写回、Git 历史、监听可独立测试；数据库与文件写入由服务统一协调；解析/扫描/索引在后台执行。 |
| 构建与启动 | 固定 Go 1.27、pnpm 锁文件、`src-mygo/go.sum`。`go tool mygo build` 产出带图标的可执行文件与 NSIS 安装包。 |

## 3. 现状盘点（决定工作量）

### 3.1 前端耦合面

| 指标 | 数量 |
| --- | --- |
| `invoke(...)` 调用点 | 103（src 非测试 102） |
| `mockInvoke(...)` 调用点 | 49 |
| 含调用的文件 | 71（非测试 66） |
| `import ... from '@tauri-apps/…'` 文件 | 70（`api/core` 59、`api/event` 10、`api/window|webview|dpi` 14、插件 6） |
| `isTauri()` 引用 | 182 文件 / 529 次（非测试 84 文件 / 125 调用点） |
| 前端不同命令名 | ≈117 |

`isTauri()` 的 182 个文件**不是 182 条 IPC 通道**，而是「每处原生能力都散着环境分叉」的体征——这正是要收敛的部分。

### 3.2 命令按业务域（≈117）

- **Vault CRUD / 扫描 / 视图（≈26）**：`list_vault, read_vault_snapshot, list_vault_folders, list_views, save_view_cmd, load_vault_list, save_vault_list, reload_vault(_entry), create_empty_vault, create_getting_started_vault, clone_git_repo, get_default_vault_path, save_collection_layout_cmd, create/rename/delete_vault_folder, repair_vault, start/stop_vault_watcher, search_vault …`
- **笔记读写 / 重命名 / 附件（≈31）**：`get_note_content, save_note_content(_bytes), create_note_content, validate_note_content, rename_note(_filename), delete_note, batch_delete_notes(_async), batch_archive_notes, move_note_to_folder/workspace, sync_note_title, detect_renames, update_wikilinks_for_renames, migrate_is_a_to_type, update_frontmatter, delete_frontmatter_property, save_image, copy_image_to_vault, get_file_history/diff…`
- **Git（18）**：`git_commit/push/pull, git_remote_status, git_workspace_info, git_file_url, git_provider_status, test_git_provider, git_add_remote, git_discard_file, git_resolve_conflict, git_author_identity, is_git_repo, init_git_repo, get_conflict_files, get_vault_pulse …`
- **AI / agent（15）**：`stream_ai_agent/model/claude_chat, abort_ai_agent_stream, check_claude_cli, get_ai_agents_status, get_ai_agent_model_catalog, save/delete_ai_model_provider_api_key, test_ai_model_provider, get/save_ai_workspace_sessions …`
- **窗口 / 系统 / 剪贴板（14）**：`copy_text_to_clipboard, read_text_from_clipboard, open_vault_in_new_window, update_current_window_min_size, print_current_webview, export_current_webview_pdf, update_app_icon, update_menu_state, trigger_menu_command …`
- **设置 / 遥测 / 更新器 / MCP（13）**：`get/save_settings, reinit_telemetry, record_startup_milestone, check_for_app_update, download_and_install_app_update, register_mcp_tools, check_mcp_status …`

### 3.3 事件与流

| 事件 | 前端监听 | Rust 发射源 |
| --- | --- | --- |
| `vault-changed` | `useVaultWatcher.ts` | `vault_watcher.rs` |
| `menu-event` | `useMenuEvents.ts` | `menu.rs` |
| `claude-stream` / `ai-agent-stream-<id>` / `ai-model-stream-<id>` | `ai-chat.ts` / `streamAi*.ts` | `commands/ai.rs` |
| `tauri://created` / `tauri://error` | `openAiWorkspaceWindow.ts` | Tauri 内建 |
| drag-drop（window/webview） | `useTauriDragDropEvent.ts` / `useImageDrop.ts` | Tauri 内建 |

跨窗口：`emitTo('main'|'ai-workspace', …)`（AI 工作区 ↔ 主窗口）、`BroadcastChannel('tolaria-deep-link-routing')`、`localStorage` 窗口键。

### 3.4 Rust 侧

| 指标 | 数量 |
| --- | --- |
| `#[tauri::command]` 定义 | 169（23 文件，去重后 ≈118–123，大量 `cfg` 双份） |
| `generate_handler!` 实际注册 | **99** |
| 定义但未注册（前端仍调用） | **21**（AI 13 + MCP 5 + 更新器 2 + workspace sessions 1） |

> ⚠️ 本 worktree 的 `lib.rs` 在 `2d45d31 feat: migrate application UI to ui-sdk` 中把 AI/MCP/updater 命令从 handler 摘除了，但前端仍在调用——这些是「前端有调用、Rust 无应答」的悬挂点，Go 迁移正好接管。迁移前需确认这 21 个能力在新壳中的归属。

最大业务域：`vault/` 14,063 行（55 文件）、`git/` 8,169 行（25 文件）、`commands/` 6,710 行（31 文件）、`frontmatter/` 1,383、`mcp/` 1,309、`cli_agent_runtime/` 960。单文件最大：`claude_cli.rs` 1,766、`vault/rename.rs` 1,542、`mcp.rs` 1,174。

### 3.5 窗口体系

| 窗口 | 创建方式 | 关键点 |
| --- | --- | --- |
| main | `tauri.conf.json` 声明 | 1400×900，min 480×400，`titleBarStyle:Overlay`，`hiddenTitle:true`，`bg #F7F6F3` |
| note-* | `new WebviewWindow('note-<ts>', …)` | overlay 标题栏，800×700 |
| ai-workspace | `new WebviewWindow('ai-workspace', …)` | 透明、无边框、无阴影 |
| vault（子进程） | `open_vault_in_new_window` → 新进程 `--tolaria-vault-instance` | **独立进程**，非子窗口 |

`window_state.rs`（587 行）只持久化主窗口 frame 到 `window-state.json`，含多显示器裁剪与最小尺寸。

### 3.6 前端构建

`vite.config.ts`：单入口 `index.html`，dev 端口 **5202**（strictPort），`base` 默认 `/`，alias `@ → ./src`，`envPrefix [VITE_, TAURI_]`，target windows→chrome105 / 其它 safari13。`apps/web` 直接 `mergeConfig` 复用根配置与整个 `src/`（950 非测试文件 / 159,490 行），只多 349 行协作页。

## 4. 关键设计决策

### 4.1 过渡策略：Tauri-IPC 兼容垫片（而不是先改 95 个文件）

tcreader 能一次改完是因为它只有 `src/lib/ipc.ts` 一个入口。tolaria 没有入口，硬改 95 文件 / 145 调用点风险高、周期长。因此 Phase 2 采用**垫片**：

- 在 MyGo 窗口里（`window.mygo` 存在时）安装 `window.__TAURI_INTERNALS__`（按 `@tauri-apps/api` 真实契约：`invoke` / `transformCallback` / `unregisterCallback` / `convertFileSrc` / `metadata` / `callbacks`，外加 `__TAURI_EVENT_PLUGIN_INTERNALS__`）。
- 垫片把**窗口 / webview / 事件 / 对话框 / opener / process / 剪贴板**命令映射到生成的 `Desktop` 服务与本地事件总线；两条关闭/退出握手事件自动批准（tolaria 自动保存，真正守卫在笔记迁移后接入）。
- **其余业务命令**回落到既有浏览器 mock（`src/mock-tauri`），于是 MyGo 壳里能**原样渲染 demo 数据**，等价于 `pnpm dev` 的预览。

好处：95 个业务文件一行不改就能在真壳里跑起来，快速验证窗口/布局/构建/打包全链路；之后按 §5 阶段把 mock 回落逐命令替换为真实 `Vaults`/`Notes`/`Search`/`Git`/`AiAgents`/`Mcp` 绑定，最终删除垫片与 mock 回落。

代价：垫片是对 Tauri IPC 契约的再实现，随 `@tauri-apps/api` 升级可能漂移；因此只在迁移期存在，且集中在 `src/lib/mygo/tauri-compat.ts` 一个文件。

### 4.2 UI 布局：对齐 tcreader 的「自绘标题栏 + CSS 拖动」

tcreader 用 `TitleBarStyle: hidden + HideWindowButtons + --app-region: drag`。tolaria 本来就在 Windows/Linux 自绘标题栏（`LinuxTitlebar.tsx`），macOS 用 Overlay + 原生红绿灯。因此：

- 窗口选项：`TitleBarStyle: TitleBarHidden`、`HideWindowButtons: true`、`TitleBarHeight: 36`、`BackgroundColor: "#f7f6f3"`；macOS 加 `TrafficLightPosition{18,24}`。
- 拖动：垫片让 `isTauri()` 为真，`shouldUseCustomWindowChrome()` 自动为真，前端继续走自绘 chrome；`index.css` 增加 `[data-tauri-drag-region]{--app-region:drag}` 把 Tauri 属性桥接到 MyGo 的 CSS 拖动；`plugin:window|start_dragging` 垫片化为 no-op。
- 布局本身（侧栏、标签、编辑器、属性面板）完全复用现有组件与设计令牌，不改视觉。

### 4.3 数据目录与升级兼容

- 数据目录固定为 `%APPDATA%\club.refactoring.tolaria`（与 Tauri 的 bundle identifier 同目录），通过 `mygo.App.SetPath(PathUserData/PathCache/PathLogs)` 指向它，原地升级即可读到旧 `vaults.json`、设置、`window-state.json`。
- 安装器沿用旧 NSIS 安装位置 `%LOCALAPPDATA%\Tolaria`（`installer.nsh` 的 `customInit`），并清理旧 Tauri 卸载注册表键，避免双份安装。
- 更新器：MyGo 的 `mygo.Updater` 是自有格式（ed25519 + `latest.json` 变体），**不能直接吃 Tauri 的 `latest.json`/`.sig`**。若需保持兼容，后续用一个 `UpdateSource` 读旧 feed 或继续自建 HTTP 检查；见 §9 风险。
- Linux：MyGo 不产 AppImage（`linux_appimage.rs` 无对应），需保留自建 AppImage 包装或转 install.sh 体系。

## 5. 实施阶段

| 阶段 | 内容 | 完成条件 |
| --- | --- | --- |
| 0 基线与对照 | 固定 `f9ac435`；盘点命令/事件/插件/窗口（已产出 §3）；固化 demo-vault-v2 夹具与现有测试入口。 | 每条关键流程有可复现输入与测试入口。 |
| 1 工具链 | 保留 pnpm（不动 Bun）；`src-mygo` 用 `go tool mygo`；补 `dev:mygo` / `build:mygo` / `generate:mygo`；CI 增加 Go 构建任务。 | Windows 上 `pnpm install` + `go tool mygo build -skip-installer` 可重复。 |
| 2 壳与适配层 | 本方案已落地骨架（§10）。补：主窗口状态记忆（`StateKey` 或自管 `window-state.json`）、笔记窗/AI 窗 `NewWindow`、菜单（`mygo.NewMenu`，迁 `menu.rs` 669 行）、托盘、全局快捷键、深链（`urlSchemes`）。 | 真壳里主窗口可操作；新窗口可创建；关闭/退出握手生效；CSP/导航白名单（`OnWillNavigate`+`SetPermissionHandler`）生效。 |
| 3 Go 只读业务 | 移植 vault 扫描、路径、Markdown frontmatter 解析、SQLite 索引、笔记列表/内容/搜索、文件历史读取、dashboard/pulse。复用现有 SQL 与 DTO。 | 同一 demo-vault 的 Rust/Go 输出对齐；导入/打开/搜索不改源文件。 |
| 4 Go 写入与恢复 | 笔记保存（含 bytes/图片）、重命名（含 wikilink 改写）、移动、删除（回收站）、frontmatter 增删改、附件、快照与恢复、原子写与 pending 恢复。 | 写入失败矩阵与多次恢复通过；真实 vault 打开→编辑→保存→重启→搜索→历史恢复。 |
| 5 同步、Git、AI、MCP | 目录监听（`fsnotify`）+ `vault-changed` 事件、`go-git` 拉取/推送/冲突、AI Agent 流式（`mygo.Channel` 或事件）+ abort、Claude/Codex CLI 探测、MCP 工具注册。 | 监听自动刷新、Git 冲突处理、AI 流式输出与中断、MCP 状态在真壳验证。 |
| 6 发布与切换 | NSIS 打包、50MB 口径、升级/回退演练、删除 `src-tauri`、移除垫片与 mock 回落、更新文档与需求。 | 安装/升级/回退通过；新版本行为等价；Rust 壳删除后前端与 Go 构建均不依赖它。 |

## 6. Go 后端要点

- **vault 扫描与索引**：`vault/` 的逻辑大多不依赖 `tauri::`（`docs/web/s1-tauri-inventory.md` 已指出可抽独立 crate），Go 侧可平移到 `internal/vault`；SQLite 用 `modernc.org/sqlite`（纯 Go，`CGO_ENABLED=0`，tcreader 已验证 FTS5）。
- **笔记读写与原子保存**：`fsutil`（同目录唯一临时文件 + fsync + 原子 rename）、pending 恢复、内容寻址快照（参考 tcreader `internal/pending`、`internal/fsutil`）。
- **Git**：`go-git` 纯 Go 实现 status/pull/push/commit/conflict/history（tcreader 已验证 `vault-history.git` 嵌入式 Git）。
- **AI 流式**：MyGo `Bind` 方法可带 `*mygo.Channel[T]` 做流；或 `mygo.NewEvent` 按 `ai-agent-stream-<id>` 命名发事件。`abort_*` 用 `context.CancelFunc` 登记表。
- **CLI agent 探测**：`claude_cli.rs` 等由 Go 调子进程（`exec.Command`）实现，mygo 不限制。
- **frontmatter**：YAML frontmatter 解析/写回，保持 key 顺序与格式（迁移需 golden 夹具）。

## 7. 前端改造要点（Phase 2 之后）

1. **建 `src/lib/desktop` 薄封装**：`invoke(command,args)`（内部 `isMyGo()? mygoBridge : isTauri()? tauriInvoke : mockInvoke`）、`listen/emitTo`、`window` 封装。先把 70 个 `@tauri-apps` import 文件、~145 调用点机械收口，命令名不动。
2. **把 `src/lib/vaultBackend` 扩成 `src/lib/business`**：加 `GoVaultBackend` dialect，vault/笔记/git 业务复用现有 `commandVaultBackend.ts`（已用 `CommandDialect` 处理 `camelCase`/`snake_case` 双方言），覆盖 ~60 命令。
3. **事件桥**：`vault-changed` / `menu-event` / AI 流 / 窗口生命周期在 Go 侧用同名事件发；前端 `listen` 走 desktop 层。
4. **流式**：`stream_*_<id>` 用 Go `Channel` 或事件；`abort_*` 用 cancel。
5. **多窗口**：笔记窗/AI 窗用 `NewWindow`；vault 独立进程保留（`exec` 自身带 `--tolaria-vault-instance`）。
6. **删除垫片**：所有命令迁完后删 `tauri-compat.ts` 与 mock 回落，`isTauri()` 全部替换为 desktop 层判别。

## 8. 兼容与回退

| 现有数据 | 策略 |
| --- | --- |
| `%APPDATA%\club.refactoring.tolaria\{config.json,vaults.json,window-state.json}` | 同目录沿用，Go 直接读；`SetPath` 指向同路径。 |
| Vault 内的 Markdown、附件、`.tolaria` 索引/缓存 | 源文件位置不变；SQLite 索引可用现有 schema 或明确重建提示。 |
| 旧 Tauri 安装 `%LOCALAPPDATA%\Tolaria` | 安装器原地升级，清理旧卸载键。 |
| 更新器 feed | MyGo 自有格式；需评估与旧 feed 兼容（§9）。 |

回退：关闭 MyGo，用旧 Tauri 安装包启动，读同一数据目录；源 Markdown 不受影响；如索引不兼容则重建。

## 9. 风险与未决

1. **21 个悬挂命令**（AI/MCP/updater 未注册）——迁移前确认归属，否则前端静默失败。
2. **流式 AI 的 transport**：MyGo 自定义 scheme 在 WebView2 上不支持 SSE/长轮询，必须用 `Channel`/事件，不能照搬 HTTP 流。
3. **更新器格式**：MyGo 不吃 Tauri `latest.json`/`.sig`，需重做发布链或自建 source。
4. **Linux AppImage**：MyGo 不产 AppImage，需保留自建打包。
5. **垫片漂移**：`@tauri-apps/api` 升级可能改变 IPC 契约，垫片需随之更新；迁移期锁定该依赖版本。
6. **vault 多进程模型**：Go 侧要保留「一 vault 一进程」，不要误做成同进程多窗口。
7. **pnpm vs Bun**：本方案不切 Bun（与 tcreader 的差异），若后续要统一切 Bun 需单独评估 web/mobile/server 三端。

## 10. 本次已落地（`mygo-refactor` 分支）

新增：

- `src-mygo/go.mod`、`go.sum`：`module tolaria/mygo`，`tool github.com/egoist/mygo/cmd/mygo`，`require mygo v0.10.0`。
- `src-mygo/mygo.json`：name `Tolaria`、identifier `club.refactoring.tolaria`、devUrl `http://127.0.0.1:5202`、bindings `../src/lib/mygo/bindings.ts`、`installer.nsh`。
- `src-mygo/main.go`：`Bind(Desktop{})`；`MYGO_GENERATE` 分流；数据目录/日志；`WebViewAvailable` 守卫；单实例锁；`OnBeforeQuit` 退出握手；`WhenReady` 建主窗口。
- `src-mygo/desktop.go`：`Desktop` 服务（AppVersion/AppName/Platform、PickFiles/PickFolder/SaveFile、RevealInFolder/OpenPath/OpenUrl、剪贴板、窗口控制、ApproveClose/RequestExit/RelaunchApp），关闭闸门 `gateSet`、`protectWindow`（权限拒绝、窗口打开拒绝、导航白名单）、`appWindowOptions`（隐藏标题栏 + 背景色 + macOS 红绿灯）。
- `src-mygo/userdata.go`：数据目录指向 `%APPDATA%\club.refactoring.tolaria` 并 `SetPath`。
- `src-mygo/installer.nsh`：沿用旧安装位置、清理旧卸载键。
- `src-mygo/resources/icon.png`：来自 `src-tauri/icons/512x512.png`。
- `src-mygo/internal/applog/`：按天日志（14 天保留）。
- `src/lib/mygo/bindings.ts`：`mygo generate` 生成（import 由 `scripts/patch-mygo-bindings.mjs` 改为本地 `./runtime`）。
- `src/lib/mygo/runtime.ts`：`mygo-runtime` 的最小本地实现（`bind`/`event`/`call`/`on`）。
- `src/lib/mygo/tauri-compat.ts`：Tauri IPC 兼容垫片（§4.1）。
- `src/main.tsx`：首行接入垫片；`src/index.css`：`[data-tauri-drag-region]{--app-region:drag}`。
- `package.json`：`dev:mygo` / `build:mygo` / `generate:mygo` 脚本。

验证命令（本机 Go 1.27.4 windows/arm64）：

```bash
cd src-mygo && go build ./... && go tool mygo vet && go tool mygo generate
cd .. && node scripts/patch-mygo-bindings.mjs
```

已知限制（本次未做）：业务命令仍走 mock 回落（demo 数据）；主窗口 frame 未持久化；笔记窗/AI 窗/菜单/托盘/快捷键/深链/更新器未接；垫片未覆盖窗口 resize/focus 事件（部分布局依赖，预览可接受）。这些在 §5 阶段 2–6 补齐。
