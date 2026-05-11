// 内嵌题库（第一期）。
//
// 题目用 SGF 字面量描述局面（AB/AW 设置点），correctMoves 列表给"对的第一手"。
// 校验逻辑（ProblemsPage）：
//   1. 用户点棋盘 → 若坐标命中 correctMoves 任一项 → 正确
//   2. 否则可选地走 KataGo queryPosition 拿候选 → 给"您下了 X，引擎更喜欢 Y"
//
// 坐标用 XY（0-indexed，左上原点；即 SGF 的 'aa' = (0,0)）。

import type { XY } from '@goa/core'

export interface Problem {
  id: string
  title: string
  difficulty: '入门' | '初级' | '中级'
  /** 完整 SGF（含 SZ/AB/AW；'PL' 字段标谁先走，部分 SGF reader 会用） */
  setupSgf: string
  /** 谁先走 */
  toPlay: 'B' | 'W'
  /** 正确的第一手；可以多解（任一即对） */
  correctMoves: XY[]
  hint: string
  solution: string
}

// 简化坐标记法：'D17' 这种 GTP 形式不直观，下面直接用 (x, y) 0-indexed
const xy = (x: number, y: number): XY => ({ x, y })

export const PROBLEMS: Problem[] = [
  {
    id: 'cap-1',
    title: '提子入门：紧最后一气',
    difficulty: '入门',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[ab][cb][bc]AW[bb]PL[B])',
    toPlay: 'B',
    correctMoves: [xy(1, 0)], // ba
    hint: '白子 B19 只有一气。',
    solution: '黑下 B19（紧白最后一气）即提白。',
  },
  {
    id: 'cap-2',
    title: '征子（梯子）',
    difficulty: '入门',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[dc][cd]AW[dd]PL[B])',
    toPlay: 'B',
    // 征子起手：黑在 D5 / E4 都是常见方向；这里只接受其中一个标准起手
    correctMoves: [xy(4, 3)], // ed
    hint: '想象白往边线跑，每一步只剩一气。',
    solution: '黑 E16 起征，白若逃则一路被压到边线提掉。',
  },
  {
    id: 'net-1',
    title: '枷（geta）',
    difficulty: '初级',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[cf][df][ef]AW[ee]PL[B])',
    toPlay: 'B',
    correctMoves: [xy(5, 3)], // fd
    hint: '不要直接打吃，会被白逃出。',
    solution: '黑 F16（罩住一格）—— 白无论怎么跑都跑不掉。',
  },
  {
    id: 'snap-1',
    title: '倒扑（snapback）',
    difficulty: '初级',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[bb][cb][db][dc][cd]AW[bc][cc])',
    toPlay: 'B',
    correctMoves: [xy(1, 3)], // bd
    hint: '送一颗，白提了反而被全数提回去。',
    solution: '黑 B16 送子；白提一子后形成自身仅剩一气，黑反提一团。',
  },
  {
    id: 'live-1',
    title: '做眼活棋',
    difficulty: '中级',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[ab][bb][cb][db][eb][fb][gb][ga][ac][bc][gc][gd][ge]AW[]PL[B])',
    toPlay: 'B',
    correctMoves: [xy(2, 1), xy(4, 1)], // 中央做点：cb 已被设置，下方真眼点
    hint: '内部至少要凑出两个真眼。',
    solution: '黑做出两眼（多解：内部任意一个让出真眼空间的关键点）。',
  },
  {
    id: 'kill-1',
    title: '点杀',
    difficulty: '中级',
    setupSgf:
      '(;FF[4]GM[1]SZ[19]AP[goa-problem]AB[bb][cb][db][eb][fb][gb][ga][ac][gc][gd][ge]AW[bc][cc][dc][ec][fc])',
    toPlay: 'B',
    correctMoves: [xy(3, 1)], // db
    hint: '在白的"中心"点一手，让它做不出两个真眼。',
    solution: '黑下 D18（中心点），破除白活棋空间。',
  },
]
