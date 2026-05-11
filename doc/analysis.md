# 整盘分析（复盘的 AI 部分）

KataGo 整盘 analyze → summarize 成 UI 可渲染结构（胜率曲线 + 失误榜）。

涉及代码：
- 引擎调度：[main/index.ts](../apps/desktop/src/main/index.ts) `katago:analyzeGame` handler
- 共享引擎单例：[main/katago-pool.ts](../apps/desktop/src/main/katago-pool.ts)
- 汇总算法：[packages/core/src/analysis/](../packages/core/src/analysis/)
- 渲染：[components/AnalysisPanel.tsx](../apps/desktop/src/renderer/src/components/AnalysisPanel.tsx)

## 数据流

```
[ReplayPage] 用户点"用 KataGo 分析此盘"
   │
   ▼ window.goa.katago.analyzeGame(game, { maxVisits })
[main IPC katago:analyzeGame]
   │
   ├─ getSharedEngine() (懒启动 / 复用)
   │
   ├─ 构造 AnalysisQuery
   │    moves: game.mainLine.map(m => [m.color, m.gtp])
   │    analyzeTurns: [0, 1, ..., N]   (含起手前 + 终局)
   │    rules: 'tromp-taylor', komi: game.gameInfo.komi ?? 7.5
   │
   ├─ engine.analyzeAll(query) → AnalysisResponse[]
   │    长度 = analyzeTurns.length（每回合一条 final）
   │
   ├─ summarizeAnalysis({ mainLine, responses, engineVersion, maxVisits })
   │    见下"汇总算法"
   │
   └─ return GameAnalysis
[renderer AnalysisPanel]
   │
   ├─ 胜率 SVG sparkline：byTurn[].blackWinrate
   │
   └─ 失误榜：mistakes（按 winrateLoss 降序，topK=10）
        点击 → onJumpMove(moveIndex) → ReplayPage setMoveIndex
```

## 汇总算法

[packages/core/src/analysis/summarize.ts](../packages/core/src/analysis/summarize.ts) 是纯函数，可在 main / renderer / 测试任意环境跑。

**输入**：mainLine（每手 color+gtp）+ responses（每回合 rootInfo + moveInfos）。

**输出**：

```ts
interface GameAnalysis {
  byTurn: PerTurnAnalysis[]    // 长度 = mainLine.length + 1
  mistakes: Mistake[]           // 按 winrateLoss 降序，max topK
  engineVersion: string
  maxVisits: number
}
```

### 失误识别

对每一手 `k` (0-indexed)：

```
before = byTurn[k]       (该手之前的局面评估，BLACK 视角)
after  = byTurn[k+1]     (该手之后的局面评估)
mover  = mainLine[k].color

moverWinrateBefore = mover==='B' ? before.blackWinrate : 1 - before.blackWinrate
moverWinrateAfter  = mover==='B' ? after.blackWinrate  : 1 - after.blackWinrate

winrateLoss = max(0, moverWinrateBefore - moverWinrateAfter)
scoreLoss   = max(0, moverScoreBefore - moverScoreAfter)

if winrateLoss < threshold (默认 0.02) → 不计入 mistakes
```

### 关键假设

- `reportAnalysisWinratesAs=BLACK` 让 KataGo rootInfo 的 `winrate` 和 `scoreLead` 都从黑视角报（见 [katago/config.ts](../packages/core/src/katago/config.ts)）
- KataGo `moveInfo[0]` 不一定是最佳（虽然 KataGo 一般按 order 排好序），稳妥起见 `pickTop()` 按 visits 再扫一遍
- `analyzeTurns: [0..N]` 必须严格覆盖；缺失的 turn 在 `byTurn` 里留个空架（topMove:null）

## 配置与性能

`katago:analyzeGame` 默认 `maxVisits=10`：

| maxVisits | 12 手示例耗时（eigen） | 准确度 | 
|---|---|---|
| 5 | ~5s | 只能粗判，moveInfos[0] 经常不稳 |
| **10** | **~10s** | **够用，失误榜大致正确** |
| 50 | ~40s | 失误榜很稳 |
| 500 | ~5~10 分钟 | 接近顶尖水平判断 |

shared engine 配的是 numAnalysisThreads=2 + numSearchThreadsPerAnalysisThread=4，所以 KataGo 在 analyzeAll 内会**并行多 turn**。

200 手的真实棋谱在 eigen 10 vis 下大概 60~90s，可以接受但**没有进度条**（待办）。

## UI：胜率 sparkline

不引入 chart 库——手画 SVG `<polyline>`，点 = (x: i/N * w, y: (1-winrate) * h)。坐标系：高=胜率高，低=低。BLACK 视角，所以黑下得好曲线往上抬，白下得好曲线往下压。

水平虚线在 y=0.5（双方均势）。

失误榜每条点击 → 调 prop `onJumpMove(moveIndex)` → ReplayPage 把 `moveIndex` 跳到那一手。棋盘自动渲染到对应回合，最大化"看 + 学"效率。

## 已知限制 / 待办

- 失误的"严重度"用 winrate loss 排，但**特殊点上 winrate 已经 0/1 时再 loss 也算不出**（接近 resign 的局面 winrate 饱和）。可以同时看 scoreLoss 弥补。
- 没有"按颜色筛选失误"（黑的最大失误 / 白的最大失误分开）
- 没有把 KataGo 推荐的 PV 在棋盘上显示出来（Goban 已支持 ghosts 入参，但 ReplayPage 没接）—— 列在 TODO
- 没缓存：用户跑两次 analyzeGame 就跑两次 KataGo；分析结果不进 module cache，因为 game 对象变更后旧分析无效
- 出错没有友好提示；引擎挂会直接抛错给 renderer

## 验证

- 6 个 unit 测试覆盖 summarizeAnalysis 的失误识别 + 阈值 + topK：[analysis/__test__/summarize.smoke.mts](../packages/core/src/analysis/__test__/summarize.smoke.mts)
- 真实 eigen 端到端：跑 12 手示例棋谱整盘分析，目视确认胜率曲线 + 失误榜出现
