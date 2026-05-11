# 脚手架与本地开发

## 目的

第一期的工程结构、构建管线、本地开发命令。

## 仓库结构

```
goa/
├─ apps/
│  └─ desktop/                # Electron 应用
│     ├─ src/main/            # main 进程（Node 环境）
│     ├─ src/preload/         # preload 桥（隔离环境）
│     ├─ src/renderer/        # 渲染进程（浏览器环境，Preact）
│     └─ electron.vite.config.ts
├─ packages/
│  ├─ core/                   # 共享 TS 库（SGF、棋盘规则、KataGo 客户端、LLM provider）
│  └─ assets/                 # KataGo 二进制 + 权重的下载与缓存
├─ doc/                       # 各模块实现文档（本目录）
├─ ARCHITECTURE.md            # 总体架构（先读这个）
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
└─ package.json
```

## 技术栈

| 层 | 选型 |
|---|---|
| 包管理 | pnpm 11+（workspace） |
| 语言 | TypeScript 5（严格模式） |
| Electron | 42.x |
| 构建 | electron-vite 5（Vite 7） |
| 渲染框架 | **Preact 10**（不是 React，详见下方"为何用 Preact"） |
| UI 样式 | Tailwind CSS 4（`@tailwindcss/vite` 插件） |
| 棋盘组件 | `@sabaki/shudan` |

### 为何用 Preact 而非 React

`@sabaki/shudan` 是 Preact 组件，原生兼容 Preact 8 / 10。Preact 10 与 React 18+ API 几乎一致（同样的 hooks、同样的 JSX），但运行时更小、性能更好。如果以后想用某个 React 库，可以通过 Vite 的 alias 让 `react` / `react-dom` 指向 `preact/compat`。

## 命令速查

第一次启动：

```powershell
pnpm install                     # 安装所有 workspace 依赖
pnpm -C apps/desktop dev         # 启动 Electron 开发模式（HMR）
```

构建：

```powershell
pnpm -C apps/desktop build       # 仅 TypeScript 编译产物，不打包安装文件
```

资产管理 CLI（开发期手动触发 KataGo 下载）：

```powershell
pnpm -C packages/assets cli:doctor    # 检测平台并打印推荐配置
pnpm -C packages/assets cli:install   # 触发 KataGo 二进制 + 默认权重下载
```

## 进程模型

```
┌────────────────────────────────┐
│  Renderer (Preact)             │
│   - 浏览器环境，无 Node API     │
└──────────┬─────────────────────┘
           │  contextBridge (preload)
┌──────────▼─────────────────────┐
│  Preload                       │
│   - 暴露白名单 IPC 通道          │
└──────────┬─────────────────────┘
           │  ipcMain / ipcRenderer
┌──────────▼─────────────────────┐
│  Main (Node)                   │
│   - 文件系统、子进程、HTTPS、SQLite│
│   - 调用 packages/assets, core  │
└────────────────────────────────┘
```

**安全约束**：渲染进程关闭 `nodeIntegration`，开启 `contextIsolation`，仅通过 preload 暴露的具名通道与 main 交互。

## 路径别名（workspace import）

通过 pnpm workspace 协议，apps/desktop 可以直接 `import` 内部包：

```ts
import { detectPlatform } from '@goa/assets'
import { /* … */ } from '@goa/core'
```

`@goa/*` 是内部命名空间，不会发布到 npm。

## @goa/core 的双入口

`@goa/core` 同时给 main 和 renderer 用，但 main 里跑的 KataGo 子进程客户端 + SGF 解析依赖 Node API（`child_process` / `createRequire`）。renderer 是浏览器目标，import 任何 Node-only 代码会被 Vite 报 "Module externalized for browser compatibility"。

解法：拆两个入口。

```json
// packages/core/package.json
"exports": {
  ".":      "./src/index.ts",   // 浏览器安全（types + 纯函数）
  "./node": "./src/node.ts"     // Node-only (AnalysisEngine, parseSgf)
}
```

- **renderer / 浏览器**：`import { replayToMove, type ParsedSgfGame } from '@goa/core'`
- **main / Node**：`import { AnalysisEngine, parseSgf } from '@goa/core/node'`

如果新增模块依赖 Node API，记得把运行时挂到 `src/node.ts` 而不是 `src/index.ts`，避免污染浏览器 bundle。

## main 进程的 KataGo 共享引擎

[apps/desktop/src/main/katago-pool.ts](../apps/desktop/src/main/katago-pool.ts) 维护一个 KataGo `AnalysisEngine` 单例：

- **懒启动**：第一次 IPC 触发（`katago:analyzeGame` / `:queryPosition` / `:pickMove`）时才 spawn
- **复用**：之后所有 KataGo IPC 共享同一进程，省去每次 1.5s 启动开销
- **崩溃恢复**：`onExit` 回调清掉 `current`，下次调用重新 spawn
- **退出清理**：`app.on('before-quit')` 调 `shutdownSharedEngine()`

固定走 eigen 后端（CPU），原因：
- 跨平台一致（OpenCL 在 Windows 第一次启动要 5~15 分钟 GPU 编译）
- 启动可预测（~1.5s）
- 第一期分析 + 出题用 `maxVisits=10..32`，CPU 够用
- 陪练用 1/16/64/500 visits，按棋力档不同

如果后续要支持 OpenCL/CUDA 加速分析，需要：
1. 用户在配置面板选 backend
2. 改 pool 用对应 cfg 启动
3. 第一次启动放 splash + 进度展示

详见 [doc/ipc.md](ipc.md) "katago:*" 一节。

## 几个踩坑笔记（写下来以免再踩）

### 1. workspace 内部包必须告诉 electron-vite 不要 externalize

`@goa/core` / `@goa/assets` 的 `package.json#main` 指向 `./src/index.ts`（开发期免编译）。如果 electron-vite 把它们当 node_modules 一样 externalize，main 进程运行时会做 `import '@goa/assets'` → Node 直接读 `.ts` 文件 → `ERR_MODULE_NOT_FOUND` (`platform.js`)。

**修复**：在 `electron.vite.config.ts` 里给 `externalizeDepsPlugin({ exclude: ['@goa/core', '@goa/assets'] })`，强制把它们打进 main/preload bundle。

### 2. main 进程用 ESM 输出，但 `electron` 必须走 createRequire

Electron 28+ 支持 ESM main，但 Vite 打包后，`import { app } from 'electron'` 与 `import electron from 'electron'` 都拿不到 API：

- 命名导入 → `cjs-module-lexer` 静态分析失败 → `does not provide an export named 'BrowserWindow'`
- 默认导入 → CJS interop 给 `default = undefined`

可靠模式（Electron 主进程的 `electron` 模块由运行时 hook 在 CJS `Module._load` 上）：

```ts
import { createRequire } from 'node:module'
import type ElectronType from 'electron'
const require = createRequire(import.meta.url)
const { app, BrowserWindow, ipcMain, shell } =
  require('electron') as typeof ElectronType
```

### 3. preload 保持 CJS

Preload 在 sandboxed 模式下要求 CJS。即使我们 `sandbox: false`，CJS 仍是最稳的选择。`electron.vite.config.ts` 给 preload 配 `output: { format: 'cjs', entryFileNames: '[name].cjs' }`，main 里加载 preload 的路径也要写 `.cjs`。

### 4. `ELECTRON_RUN_AS_NODE=1` 会让 electron.exe 退化为 Node

某些自动化/沙箱环境（包括 Claude Code agent 的 Bash）会预设这个环境变量。设置后，`electron.exe yourapp` 不会进入主进程，`require('electron')` 返回 electron 二进制路径字符串而非 API 对象，`process.type` 是 `undefined`。

**判断**：如果在终端里跑 `pnpm dev` 报 `Cannot read properties of undefined (reading 'whenReady')`，先 `echo $ELECTRON_RUN_AS_NODE`（PowerShell：`$env:ELECTRON_RUN_AS_NODE`），有值就 unset 再试。日常本地开发不会有这个问题。

### 5. pnpm 11 的 `allowBuilds` 语法

pnpm 11 把"允许哪些依赖跑 postinstall 脚本"挪到了 `pnpm-workspace.yaml#allowBuilds`：

```yaml
allowBuilds:
  esbuild: true
  electron: true
```

老的 `onlyBuiltDependencies` 数组写法不再生效。如果 esbuild/electron 没装好（如 `node_modules/electron/dist/` 不存在），手动跑 `pnpm -C apps/desktop rebuild electron` 或 `node node_modules/electron/install.js` 触发。

### 6. Electron 镜像下载

中国大陆下 GitHub 拉 Electron 二进制经常超时。`.npmrc` 里已经配了 `electron_mirror=https://npmmirror.com/mirrors/electron/`。如果 install.js 仍然走 GitHub，加环境变量再试：

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
node node_modules/electron/install.js
```

