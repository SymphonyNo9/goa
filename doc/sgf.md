# SGF 解析与棋谱回放

## 目的

把 SGF FF[4] 棋谱文件解析成业务可用的对象（`ParsedSgfGame`），并提供"推到第 N 手"的回放函数（`replayToMove`），让 UI 不必关心 SGF 树结构、坐标转换、提子计算。

模块位置：[`packages/core/src/sgf/`](../packages/core/src/sgf/) + [`packages/core/src/board/`](../packages/core/src/board/)。

## 三套坐标体系

写棋谱代码绕不过的坑——**同一个点，三种写法**：

| 体系 | 例 | 原点 / 顺序 |
|---|---|---|
| **SGF** | `'aa'`、`'pq'`、`''`(pass) | (0,0) 左上；`a..z` = 0..25；19 路以上用 `A..Z` 续 |
| **XY** | `{x:15, y:3}` | 0-indexed，左上原点（与 SGF 一致） |
| **GTP** | `'Q16'`、`'A1'`、`'pass'` | 左下原点；列字母**跳过 I**（A-H, J-T） |

转换函数全在 [`vertex.ts`](../packages/core/src/sgf/vertex.ts)：

```ts
sgfVertexToXY('pd')        // → {x:15, y:3}
xyToSgfVertex({x:15,y:3})  // → 'pd'
sgfVertexToGtp('pd')       // → 'Q16'
gtpToXy('Q16')             // → {x:15, y:3}
```

边界：
- 19 路传统的 `'tt'` 也按 pass 处理
- 25 路以上 GTP 不支持（列字母不够），只能用 SGF/XY

## API

```ts
import { parseSgf, replayToMove, type ParsedSgfGame, type ReplayState } from '@goa/core'
```

### 解析

```ts
const games: ParsedSgfGame[] = parseSgf(sgfText)
```

`ParsedSgfGame` 包含：

```ts
{
  boardSize: { width, height },        // 默认 19×19
  gameInfo: {
    black, white, blackRank, whiteRank,
    event, date, result, rules,
    komi, handicap, gameName, rootComment,
  },
  setup: {
    black: XY[],   // AB 字段：起始放置黑子
    white: XY[],   // AW 字段
    empty: XY[],   // AE 字段：显式清空（教学题用）
  },
  mainLine: SgfMove[],   // 主线着手（root → children[0] → children[0] → ...）
  rootNode: SgfNode,     // 完整解析树（含变化），供将来支持变化导航
}
```

每个 `SgfMove` 自带四种表示：原始 SGF 串、XY 点、GTP 串、第几手序号、节点注释（`C[]`）。

### 回放

```ts
const state: ReplayState = replayToMove(game, moveIndex)
//   state.board:         SignMap (0=空 / 1=黑 / -1=白)，已应用 setup + 前 N 手 + 提子
//   state.moveIndex:     被夹紧到 [0, mainLine.length]
//   state.lastMove:      最后一手的 SgfMove；moveIndex=0 时为 null
//   state.lastCaptures:  这一手提的子（[x,y][]），UI 可标记
```

`replayToMove` 不缓存，每次从空棋盘 + setup 走到第 N 手。19×19 几百手对 JS 来说毫秒级，性能不是问题。

## 提子规则

[`packages/core/src/board/`](../packages/core/src/board/) 提供最小 Go 规则：

- `playMove(board, color, [x,y])` → `{ board, captures, suicide }`
- 算法：BFS 找连通块 + 数气；任何相邻敌方块气数为 0 则整团移除
- **不实现**：劫禁入（复盘按棋谱走，不会触发）、合法点判定、score / 数目

自杀检测：先放己方子，若没提对方且自己整团也无气 → `suicide: true`，但仍保留落子（让上层决定）。

## 第一期已知限制

- **设置点（AB/AW/AE）只读 root 节点**——大多数 SGF 编辑器都把 setup 放在 root；少数把多段 setup 散布在中间节点的（教学题、构造的局面）会丢失中间 setup
- **不支持变化图导航**——只走主线 `children[0]`；变化树仍保留在 `rootNode` 字段里供将来用
- **不解析 SGF markup**（CR/SQ/TR/MA/LB 等标记）——KGS 棋谱里讲解员的圈圈杠杠暂时丢弃
- **编码**：依赖 `@sabaki/sgf` 内部用 `iconv-lite + jschardet` 自动识别；GBK / Shift-JIS 棋谱通常没问题，但奇葩编码可能出乱码

## 在哪里调用

- **Main 进程**：解析在 main，因为 `@sabaki/sgf` 用 `iconv-lite` 等 Node 模块。IPC 把解析后的 `ParsedSgfGame` 发给 renderer。
- **Renderer**：`window.goa.sgf.openFile()`（弹文件对话框 → 读 → 解析 → 回） 和 `window.goa.sgf.parseText(text)`（粘贴用）。回放函数 `replayToMove` 是纯 TS，可以在 renderer 直接调。

```
渲染进程                   主进程                  磁盘
   │                         │                      │
   │── sgf.openFile() ──────▶│                      │
   │                         │── dialog.show ───────│
   │                         │◀───── path ──────────│
   │                         │── readFile ─────────▶│
   │                         │◀──── content ────────│
   │                         │── parseSgf(content)  │
   │◀── ParsedSgfGame[] ─────│                      │
   │                                                 │
   │ replayToMove(game, idx) → ReplayState（同进程）│
   │ render <Goban signMap=state.board />            │
```

## 验证

[`packages/core/src/sgf/__test__/parse.smoke.mts`](../packages/core/src/sgf/__test__/parse.smoke.mts) —— 26 个断言覆盖：

- 解析 game-info 各字段（黑/白/段位/komi/结果）
- 主线 moves 提取 + 顺序 + 颜色
- 三套坐标系互转（含 GTP 的 I 列跳过、SGF pass）
- `replayToMove` 推到任意手；越界夹紧
- **提子回放**：构造一个角部 setup，黑收最后一气，白被提，提子计数 == 2

跑法：

```powershell
pnpm -C packages/core exec tsx src/sgf/__test__/parse.smoke.mts
```

## UI 集成示例

复盘页（[`apps/desktop/src/renderer/src/pages/ReplayPage.tsx`](../apps/desktop/src/renderer/src/pages/ReplayPage.tsx)）：

```tsx
const [game, setGame] = useState<ParsedSgfGame | null>(null)
const [moveIndex, setMoveIndex] = useState(0)
const replay = useMemo(
  () => game === null ? null : replayToMove(game, moveIndex),
  [game, moveIndex],
)

// 导入：
const r = await window.goa.sgf.openFile()
if (r !== null) setGame(r.games[0]!)

// 渲染：
<Goban signMap={replay?.board} lastMove={replay?.lastMove?.point ?? null} />
<MoveControls
  current={moveIndex}
  total={game?.mainLine.length ?? 0}
  onChange={setMoveIndex}
/>
```
