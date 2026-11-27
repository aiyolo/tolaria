# Tolaria MyGo 发布与回退手册

本手册适用于 MyGo 桌面壳的构建与发布。迁移背景与阶段见 [MyGo 重构方案](mygo-refactoring-plan.md)。基线提交 `f9ac435`。

## 1. 环境

- Go 1.27+（`src-mygo/go.mod` 锁定工具版本与依赖）。
- pnpm 10（与仓库现有 `pnpm-lock.yaml` 一致；本机 `pnpm@10.34.5`）。
- Windows x64 发布需要 Microsoft Edge WebView2 Runtime；NSIS 由 `go tool mygo build` 自动准备（`-skip-installer` 时跳过）。

## 2. 开发

```bash
# 前端 dev 服务器（Vite，端口 5202，与 mygo.json devUrl 一致）
pnpm dev

# 在 MyGo 壳里跑前端（go 侧自动拉起 devCommand，加载 devUrl）
pnpm dev:mygo

# 每次改动 Go 服务后重新生成 TypeScript 客户端
pnpm generate:mygo
```

在浏览器打开 `http://127.0.0.1:5202` 是 mock 预览；`pnpm dev:mygo` 打开的是真壳（同一份前端 + MyGo 窗口）。两者业务数据都来自 `src/mock-tauri`（迁移期，见方案 §4.1）。

## 3. 构建 Windows 安装包

```bash
pnpm install --frozen-lockfile
cd src-mygo
go tool mygo vet
CGO_ENABLED=0 go tool mygo build -platform windows/amd64 -o build
```

产物在 `src-mygo/build/windows-amd64/`：
- `Tolaria.exe`（内嵌前端 `dist/`、图标、DPI 清单、版本信息）
- `Tolaria-setup-<version>-amd64.exe`（NSIS 安装包）

本地快速验证（不产安装包）：

```bash
pnpm build:mygo   # go -C src-mygo tool mygo build -skip-installer
```

发布口径：安装包 + 前端 `dist/` 合计须 ≤ 50 MB（与 tcreader 一致）。

## 4. 打包前检查

```bash
pnpm lint
npx tsc --noEmit
pnpm test          # vitest
# Rust 侧在切换完成前仍需：
cargo test --manifest-path src-tauri/Cargo.toml
```

Go 侧：

```bash
cd src-mygo
gofmt -l .
go vet ./...
go tool mygo vet
CGO_ENABLED=0 go test ./...
```

## 5. 安装与升级

- 安装器 `installer.nsh` 的 `customInit` 在检测到旧 `%LOCALAPPDATA%\Tolaria\Tolaria.exe` 时把 `$INSTDIR` 指回旧目录，实现原地升级；`customInstall` 清理旧 Tauri 卸载注册表键，避免「应用和功能」出现双份。
- 数据目录固定 `%APPDATA%\club.refactoring.tolaria`，与 Tauri 版一致，升级后 `vaults.json`、设置、`window-state.json` 直接可读。

## 6. 回退

1. 关闭 MyGo 应用（确保无保存进行中）。
2. 用旧 Tauri 安装包重新安装/启动，读取同一 `%APPDATA%\club.refactoring.tolaria`。
3. 源 Markdown 与附件不受影响；若 SQLite 索引 schema 不兼容，用旧版重扫重建索引。
4. 备份当前 `vaults.json`、`window-state.json` 与索引目录后再切换，以便双向回退。

## 7. 已知限制（阶段 2）

- 业务命令走 mock 回落，非真实数据。
- 主窗口 frame 未持久化（阶段 2 补 `StateKey` 或 `window-state.json`）。
- 笔记窗 / AI 工作区窗 / 菜单 / 托盘 / 全局快捷键 / 深链 / 更新器未接（阶段 2、5）。
- Linux 不产 AppImage，需自建包装。
