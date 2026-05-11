# 出题与练习（ProblemsPage）

死活 / 提子 / 定式题；用户点棋盘尝试，KataGo 给出引擎建议。

代码：
- [apps/desktop/src/renderer/src/pages/ProblemsPage.tsx](../apps/desktop/src/renderer/src/pages/ProblemsPage.tsx)
- [apps/desktop/src/renderer/src/data/problems.ts](../apps/desktop/src/renderer/src/data/problems.ts)

## 题库格式

```ts
interface Problem {
  id: string
  title: string
  difficulty: '入门' | '初级' | '中级'
  /** 完整 SGF；含 SZ + AB[]/AW[] 设置点 + PL[B/W] 标谁先走 */
  setupSgf: string
  toPlay: 'B' | 'W'
  /** 正确的第一手；多解（任一即对） */
  correctMoves: XY[]
  hint: string
  solution: string
}
```

为什么用 SGF 字面量而不是纯 XY 数组：
- 直接复用 `parseSgf` 拿初始棋盘 + setup 点；不重复造解析逻辑
- 以后想加现成 SGF 题集（如 BetaGo / SmartGo problem packs）零迁移成本

## 第一期内嵌的 6 道

| ID | 标题 | 难度 | 类型 |
|---|---|---|---|
| `cap-1` | 提子入门：紧最后一气 | 入门 | 直接提 |
| `cap-2` | 征子（梯子） | 入门 | 征 |
| `net-1` | 枷（geta） | 初级 | 网杀 |
| `snap-1` | 倒扑（snapback） | 初级 | 倒扑 |
| `live-1` | 做眼活棋 | 中级 | 死活 |
| `kill-1` | 点杀 | 中级 | 死活 |

数据写在 [data/problems.ts](../apps/desktop/src/renderer/src/data/problems.ts)。

## 校验逻辑

```
用户点 (x, y)
  ↓
该点为空？──否──→ 忽略
  ↓ 是
matchedCorrect = correctMoves.some(m => m.x===x && m.y===y)
  ↓
matchedCorrect ?
  ├─ 是 → feedback: 'correct' + 棋盘落子（visual confirm）
  └─ 否 → 1) 立即把"错的尝试"落到棋盘（让用户看见）
          2) 后台调 IPC katago:queryPosition (maxVisits=32)
          3) 拿 moveInfos[0].move 显示"引擎更喜欢: X"
          4) feedback: 'wrong'
```

## 为什么硬编码 correctMoves 而非完全靠 KataGo

- 硬编码 = 即时反馈、无网络/无引擎也能玩
- 一道题"标准答案"有时不是 KataGo 第一推荐（题目设计可能强调某种技巧）
- KataGo 仅作"建议参考"，不夺权

## 设置点放在 root 节点（v0.1 约束）

题目 SGF 都把 `AB[][][]AW[][]` 写在 root；这是为了配合 `parseSgf` 的"setup 只读 root"约束（见 [doc/sgf.md](sgf.md) "已知限制"）。

写新题目模板：

```
(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[xx][yy][zz]AW[aa][bb]PL[B])
```

不要把 setup 分散到多个节点，否则解析丢失。

## 状态持久化

切 tab 不丢正在做的题（含已点的子 + 反馈）。详见 [doc/ui-state.md](ui-state.md)。

特殊处理：`useEffect(load SGF on problem.id change)` 必须在顶部加守卫，否则切 tab 回来会把 cache 里的尝试覆盖成 fresh-load。

## UI 三栏布局

```
┌────────────┬─────────────────────┬──────────────┐
│ 题目列表    │ 棋盘 + 状态条       │ 提示 / 反馈   │
│ (14rem)    │ (flex-1)            │ (22rem)      │
└────────────┴─────────────────────┴──────────────┘
```

窄屏（<lg）退化成单列，所有都堆叠。

## 已知限制 / 待办

- 6 道题不够，需要扩库；可考虑导入开源题集 SGF
- 没有"做对自动进入下一题"
- 没有进度跟踪（哪些题做过 / 做对 / 卡住）—— 写到 localStorage 或 userData
- 答错只能看到一个"引擎建议"，没有变化图展示（"如果你这么下，KataGo 会这样应"）
- 没有"看完整 PV"按钮（show solution 只是文字描述，没有把 correctMoves 自动在棋盘上演一遍）
- 校验只看第一手；多步联动的死活题（要算到 5~10 手）需要扩展 schema 支持"正确变化树"

## 验证

`live-1` 和 `kill-1` 这两道在 19×19 上构造时 vertex 我现写现填的，**没在真实棋盘上跑过验证**（题目"setup 是合法局面 + correctMoves 真是正解"未严格 QA）。下次 vibe coding 改进题库时先把这两道用 KataGo 走一遍，确认输赢符合标题。
