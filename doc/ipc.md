# IPC 契约

主进程 ↔ 渲染进程的所有通信入口都在这里。所有 channel **必须**走 preload 白名单暴露，不直接给 renderer 用 `ipcRenderer`。

## 暴露给 renderer 的 API：`window.goa`

定义在 [apps/desktop/src/preload/index.ts](../apps/desktop/src/preload/index.ts)。

```ts
window.goa = {
  assets: {
    doctor(): Promise<{ platform, installedKatago, installedNetworks }>
  },
  sgf: {
    openFile(): Promise<{ path, content, games } | null>
    parseText(text: string): Promise<ParsedSgfGame[]>
  },
  katago: {
    analyzeGame(game: ParsedSgfGame, opts?: { maxVisits?: number })
      : Promise<GameAnalysis>
    queryPosition(spec: BoardSpec, opts?: { maxVisits?: number })
      : Promise<AnalysisResponse>
    pickMove(opts: PickMoveOptions): Promise<PickedMove>
  },
}
```

`GoaApi` 类型 `export` 出来，renderer 通过 `import type { GoaApi } from '../../preload/index'` 拿到。

## Channel 详表

| Channel | 主侧 handler | 用途 | 一次调用耗时（粗估） |
|---|---|---|---|
| `assets:doctor` | listInstalledKatago + listInstalledNetworks + detectPlatform | 诊断页用 | <50ms |
| `sgf:openFile` | dialog.showOpenDialog + readFile + parseSgf | 复盘导入 | 阻塞用户选择 + ~10ms parse |
| `sgf:parseText` | parseSgf | 粘贴 / 加载示例 / 出题 setup 解析 | ~5ms |
| `katago:analyzeGame` | shared engine analyzeAll over `analyzeTurns:[0..N]` + summarizeAnalysis | 复盘整盘分析 | maxVisits=10 时 ~30~90s（12~200 手 eigen） |
| `katago:queryPosition` | shared engine analyze（单点） | 出题校验 / 知识问答的局面验证 | maxVisits=32~100 时 ~1~3s |
| `katago:pickMove` | shared engine analyze + 按 strength 采样 | 陪练 AI 走子 | 入门 1 vis ~50ms / 业余 16 vis ~0.5s / 强 500 vis ~5~10s |

> Shared engine 第一次调用有 ~1.5s 启动 + 首次模型加载开销；之后所有 channel 复用同一个 KataGo 进程。

## 主侧实现位置

- [apps/desktop/src/main/index.ts](../apps/desktop/src/main/index.ts) — `registerIpcHandlers()` 注册所有 channel
- [apps/desktop/src/main/katago-pool.ts](../apps/desktop/src/main/katago-pool.ts) — `getSharedEngine()` 单例

## 类型契约

**SGF 类型**走 `@goa/core` 浏览器安全入口：

```ts
import type { ParsedSgfGame, GameAnalysis, AnalysisResponse, KatagoBackend } from '@goa/core'
```

**Main 私有类型**（IPC 输入参数）通过相对路径从 preload 进 renderer：

```ts
import type { BoardSpec, PickMoveOptions, PickedMove } from '../main/index'
```

这是个**有意的耦合**：preload 与 main 同包，类型贴近实现。

## 设计约定

- 所有 IPC 都用 `ipcMain.handle` + `ipcRenderer.invoke`（Promise 模式），不用 `on/send` 的事件模式（除非将来要做进度推送）
- 错误透传：handler 内部抛错 → invoke 在 renderer 端 reject；renderer 必须 try/catch
- 主侧每个 handler 入口处都打 `console.log('[ipc <channel>] ...')` 一行；失败 console.error，方便排错
- 不在 IPC payload 里塞 Function / Date / Map（结构化克隆走不通）；所有都是 JSON-friendly

## 错误处理示例

```ts
// renderer
try {
  const r = await window.goa.katago.analyzeGame(game)
  // ...
} catch (e) {
  setError((e as Error).message)
}
```

```ts
// main
ipcMain.handle('katago:analyzeGame', async (_event, game, opts) => {
  try {
    return await doWork(game, opts)
  } catch (e) {
    console.error('[ipc katago:analyzeGame] failed:', (e as Error).message)
    throw e   // 让 renderer 自己 catch
  }
})
```

## 已知限制 / 待办

- 没有取消机制：陪练里点开始后没法在 AI 思考中途取消（除非杀进程）。`AbortSignal` 透传是 TODO。
- 没有进度事件：长查询（整盘分析）只能等返回，UI 拿不到中间进度。未来用 `webContents.send` 加 `katago:analyzeProgress`。
- 没有并发限制：理论上 renderer 可以同时发多个 `pickMove`，主侧不会拒绝。实际 UI 用 `aiThinking` 锁住，但不是硬保证。
