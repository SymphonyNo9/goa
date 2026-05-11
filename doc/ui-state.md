# UI 状态结构与持久化

四个 page 怎么管自己的状态、怎么跨 tab 切换不丢东西。

## 总体策略

- **App 层只管 tab 切换 + 主题**（[App.tsx](../apps/desktop/src/renderer/src/App.tsx)），不持有任何业务状态
- **页面状态住在 page 组件**：用 `useState`
- **跨 tab 持久化** = 每个 page 用 **module-level 缓存**：组件 mount 时从模块顶部变量恢复，每次 setState 同步写回

约定模式（PlayPage 为例）：

```ts
// 模块顶部
let cachedState: PlayState | null = null

export function PlayPage() {
  const [state, setStateRaw] = useState<PlayState>(
    () => cachedState ?? freshState(DEFAULT_SETTINGS),
  )
  const setState = (updater: PlayState | ((p: PlayState) => PlayState)): void => {
    setStateRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      cachedState = next   // ← 关键：同步进缓存
      return next
    })
  }
  // ...组件后面所有 setState 都走包装过的版本
}
```

ReplayPage / ProblemsPage 一样的模式，只是 cache 的字段名不同。

## 各 page 状态结构

### ReplayPage —— [pages/ReplayPage.tsx](../apps/desktop/src/renderer/src/pages/ReplayPage.tsx)

```ts
const cache: {
  game: ParsedSgfGame | null     // 当前棋谱
  moveIndex: number               // 0..mainLine.length
  sourceLabel: string             // "示例:..." / "(粘贴)" / 文件路径
  autoloadAttempted: boolean      // 防止重复自动加载示例
}
```

特殊点：**首次进入页面自动加载内嵌示例 SGF**（[data/sample-sgf.ts](../apps/desktop/src/renderer/src/data/sample-sgf.ts)），用 `autoloadAttempted` flag 保证一次会话只跑一次。

### PlayPage —— [pages/PlayPage.tsx](../apps/desktop/src/renderer/src/pages/PlayPage.tsx)

```ts
interface PlayState {
  mode: 'setup' | 'playing' | 'finished'
  settings: { humanColor, strength, komi }
  moves: PlayedMove[]              // 全部历史手
  board: SignMap                   // 应用 moves 之后的棋盘（含提子）
  aiThinking: boolean
  lastBlackWinrate: number | null
  lastWasPass: boolean             // 双 pass 判终局
  endReason: string | null
}
let cachedState: PlayState | null = null

export function hasActivePlay(): boolean {
  return cachedState !== null && cachedState.mode === 'playing'
}
```

`hasActivePlay()` 导出来给将来 App 在 tab 上加 "● 对局中" 指示用（[TODO.md](TODO.md)）。

### ProblemsPage —— [pages/ProblemsPage.tsx](../apps/desktop/src/renderer/src/pages/ProblemsPage.tsx)

```ts
const cache: {
  selectedId: string               // 当前题
  attempt: AttemptState | null     // 含 board + lastTry + feedback
  showSolution: boolean
}

export function hasActiveProblem(): boolean {
  return cache.attempt !== null && cache.attempt.lastTry !== null
}
```

**额外坑**：`useEffect(() => { ...load SGF... }, [problem.id])` 在每次组件 mount 时都会重新跑，会覆盖刚从 cache 恢复的 `attempt`。修复：在 effect 顶部加守卫 `if (attempt.selectedId === problem.id && attempt.game !== null) return`。

### DiagnosticPage —— [pages/DiagnosticPage.tsx](../apps/desktop/src/renderer/src/pages/DiagnosticPage.tsx)

无业务状态，每次 mount 都重新发 `assets:doctor` IPC。不需要缓存。

## 状态生命周期

| 触发 | 行为 |
|---|---|
| 用户切 tab | 组件 unmount → cache 保留 → 切回 mount 时从 cache 恢复 |
| 用户点页面内"重置"按钮 | 显式清掉 cache 字段，进入初始态 |
| Electron 关闭窗口 / 整窗刷新（Ctrl+R） | cache 全清；ReplayPage 会重新自动加载示例 |
| Preact HMR（dev 改源码） | 模块重载 → cache 通常保留（取决于 HMR boundary） |
| KataGo shared engine 崩溃 | 主侧重置；不影响 renderer 缓存 |

## 主题（暗色模式）的状态

主题不走 module-level cache —— 它在 `localStorage` 里：

- key: `goa-theme`
- value: `'light' | 'dark' | 'auto'`
- 启动时 `App.tsx` 的 `useEffect` 调 `applyTheme(getStoredMode())` 一次性应用

详见 [doc/theme.md](theme.md)。

## 为什么不用 Zustand / Context / Redux

第一期范围内：
- 各 page 状态彼此独立，不需要跨 page 共享（除了 KataGo 是主侧 singleton）
- module-level let 缓存比 store 库简单两个量级，类型也清楚
- 想避免 dev 期改源码触发整库重载

如果将来需要跨 page 共享（比如"陪练终局自动送复盘页"），再引入 store。

## 已知不足 / 待办

- `hasActivePlay()` / `hasActiveProblem()` 还没接到 tab 标签上（圆点指示）
- module-level cache 不会跨 Electron 进程持久化；用户关窗后所有"进行中"都丢
  - 解决路径：把关键状态写到 `userData/state.json`，启动时读
  - 因为依赖磁盘 IO，先放后期做
- ReplayPage 的"自动加载示例"逻辑有点 hacky；切到第二期可以改成"上次的棋谱在 userData 里持久化"
