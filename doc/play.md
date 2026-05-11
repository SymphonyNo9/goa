# 陪练对弈（PlayPage）

人 vs KataGo 实时对弈。第一期 P0 场景之一。

代码：[apps/desktop/src/renderer/src/pages/PlayPage.tsx](../apps/desktop/src/renderer/src/pages/PlayPage.tsx)

## 状态机

```
       ┌──────────┐  开始     ┌────────────┐  双 pass / 认输 / 错  ┌──────────┐
 setup │ Settings │ ────────→ │  playing   │ ───────────────────→ │ finished │
       └──────────┘           └────────────┘                       └──────────┘
                                   ↑↓
                            人点棋盘 → applyMove(human)
                            AI 该走 → katago:pickMove → applyMove(ai)
```

| 状态 | 用户能做 |
|---|---|
| `setup` | 调执子 / 棋力 / 贴目 → 点开始 |
| `playing` | 点棋盘空点（轮到自己） / pass / 认输 / 悔棋 / 复制 SGF |
| `finished` | 复制 SGF / 重新设置 → 回 setup |

## 棋力档与 maxVisits 映射

定义在 [main/index.ts](../apps/desktop/src/main/index.ts) `strengthToConfig()`：

| 档位 | maxVisits | 采样宽度 | 体感 | CPU 单步耗时（eigen） |
|---|---|---|---|---|
| 入门 | 1 | top-3 加权采样 | 像直觉对手，会有明显昏招 | ~50ms |
| 业余 | 16 | top-2 采样 | 标准业余水平 | ~0.5s |
| 俱乐部 | 64 | top-1 | 比较稳健 | ~1.5s |
| 强 | 500 | top-1 | 强豆 | ~5~10s |

"采样宽度"= 在前 N 个候选里按 visits 加权随机选。N=1 时确定取最佳；N>1 时弱化引擎，制造可击败感。

## 落子流程

1. **人**：点棋盘空点（onClick）→ `applyMove(humanColor, gtp)` → 调 `playMove()` 算提子 → `board` 更新 → `moves` 追加
2. **AI**：`useEffect` 检测 `isAiTurn && !aiThinking` 触发 → `requestAiMove()`
   - 调 `window.goa.katago.pickMove({ moves, rules, komi, boardXSize, boardYSize, strength })`
   - 主侧用 shared engine analyze → 按 strength 采样 → 返回 `PickedMove`
   - `applyMove(aiColor, r.move, r.blackWinrate)`

闭包问题：`requestAiMove` 是异步，它读 `state.moves` 会拿到旧 closure。解法是用 `movesRef` 做镜像（每次 state 变化同步给 ref），异步里读 ref。

## 终局

- 连续 2 个 pass = `mode: 'finished'`，`endReason: '双 pass，对局结束'`
- 用户点认输 = `mode: 'finished'`，`endReason: '黑/白 认输'`
- AI 调用失败 = 同样进 finished，endReason 带错误信息

**没做的事**：
- 没自动数子 / 算胜负目数（KataGo 终局打分需要额外配置）
- 没自动检测"棋盘填满"
- 没"申请数子"协商

## 悔棋

`onUndo` 一次撤回 1~2 手：
- 如果当前轮到 AI（人刚下，AI 还没走）：撤 1 手（人自己那一手）
- 否则：撤 2 手（人 + AI 一对）

撤之后从空棋盘 + 截短的 `moves` 重新逐手 `playMove` 重建棋盘——纯函数代价低，19×19 几百手仍是毫秒级。

## SGF 导出

`movesToSgf()` 极简实现（[PlayPage.tsx](../apps/desktop/src/renderer/src/pages/PlayPage.tsx) 末尾），手写 FF[4]，输出到剪贴板。Sabaki / OGS 能读。

**没用 @sabaki/sgf 的 stringify**：因为我们只构造主线，没有变化树 / markup；手写更小。

## 状态持久化

PlayPage 用 module-level cache（见 [doc/ui-state.md](ui-state.md)）。切 tab 不丢局。`hasActivePlay()` 导出给将来 tab 圆点指示用。

## 已知限制

- AI 思考中无法取消（除非杀进程）；UI 用 `aiThinking` flag 锁住交互
- 没有用户输赢提示 UI（只有 endReason 字符串显示在状态栏）
- 入门档采样 top-3 时**没有 root noise**，弱化效果有限；进阶可以加 `wideRootNoise`
- 悔棋后没有"重做"
- 棋盘点击命中点是否合法只检查"该点为空"，没检查劫禁入 / 自杀（自杀会被 playMove 标 `suicide:true` 但 UI 没处理）

## 验证

没单测；功能由用户手动跑过：
- 入门档黑：下了 3 手，AI 响应 <1s ✓
- 业余档白：下了几手，AI 响应 1~2s ✓
- 双 pass 触发终局 ✓
- 悔棋撤回正确 ✓
- 切 tab 走再回，棋盘 + moves 还在 ✓

未来想加可以写 mock：用一个固定 returning move 的 fake katago:pickMove，模拟点击 → 验证 board 状态机。
