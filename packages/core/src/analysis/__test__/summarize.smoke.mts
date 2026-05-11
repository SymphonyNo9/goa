// summarizeAnalysis 的纯函数自检——不需要真实 KataGo。
//   pnpm -C packages/core exec tsx src/analysis/__test__/summarize.smoke.mts

import { summarizeAnalysis } from '../summarize.js'
import type { AnalysisResponse, MoveInfo, RootInfo } from '../../katago/types.js'
import type { SgfMove } from '../../sgf/types.js'

let exitCode = 0
const expect = (label: string, cond: boolean, detail = ''): void => {
  if (cond) console.log(`✓ ${label}`)
  else {
    console.error(`✗ ${label}${detail ? ` — ${detail}` : ''}`)
    exitCode = 1
  }
}

const mkMove = (
  color: 'B' | 'W',
  gtp: string,
  moveNumber: number,
): SgfMove => ({
  color,
  sgfVertex: 'aa',
  point: { x: 0, y: 0 },
  gtp,
  comment: null,
  moveNumber,
})

const mkMoveInfo = (
  move: string,
  visits: number,
  winrate: number,
  scoreLead: number,
): MoveInfo => ({
  move,
  visits,
  winrate,
  scoreLead,
  scoreMean: scoreLead,
  scoreStdev: 10,
  prior: 0.1,
  lcb: winrate - 0.05,
  utility: 0,
  utilityLcb: 0,
  order: 0,
  pv: [move],
})

const mkResp = (
  turnNumber: number,
  rootWinrate: number,
  rootScoreLead: number,
  topMove: { gtp: string; winrate: number; scoreLead: number },
): AnalysisResponse => ({
  id: 'q',
  isDuringSearch: false,
  turnNumber,
  rootInfo: {
    visits: 100,
    winrate: rootWinrate,
    scoreLead: rootScoreLead,
    scoreMean: rootScoreLead,
    scoreStdev: 10,
    utility: 0,
  },
  moveInfos: [
    mkMoveInfo(topMove.gtp, 100, topMove.winrate, topMove.scoreLead),
  ],
})

// 场景：3 手棋
//   起手前 BLACK 胜率 50%
//   B 下完后 BLACK 0.3（黑亏 20%）        ← 大失误
//   W 下完后 BLACK 0.305（白方让 BLACK 涨 0.5% = white-perspective 亏 0.5% < 阈值 2%）
//   B 下完后 BLACK 0.45（黑视角 0.305→0.45 = 赚 14.5%，无失误）
const mainLine: SgfMove[] = [
  mkMove('B', 'D4', 0),
  mkMove('W', 'Q16', 1),
  mkMove('B', 'D16', 2),
]

const responses: AnalysisResponse[] = [
  mkResp(0, 0.5, 0.5, { gtp: 'Q4', winrate: 0.55, scoreLead: 1 }),
  mkResp(1, 0.3, -3, { gtp: 'Q4', winrate: 0.3, scoreLead: -3 }),
  mkResp(2, 0.305, -2.9, { gtp: 'D17', winrate: 0.305, scoreLead: -2.9 }),
  mkResp(3, 0.45, 0, { gtp: 'C5', winrate: 0.45, scoreLead: 0 }),
]

const out = summarizeAnalysis({
  mainLine,
  responses,
  engineVersion: 'mock-1.0',
  maxVisits: 100,
})

expect('1. byTurn 长度 = mainLine.length + 1', out.byTurn.length === 4)
expect('2. byTurn[0].toPlay = B', out.byTurn[0]?.toPlay === 'B')
expect('3. byTurn[1].toPlay = W', out.byTurn[1]?.toPlay === 'W')
expect(
  '4. byTurn[3].toPlay = W (推断下一手对手色)',
  out.byTurn[3]?.toPlay === 'W',
)
expect(
  '5. byTurn[0].blackWinrate = 0.5',
  out.byTurn[0]?.blackWinrate === 0.5,
)
expect(
  '6. topMove 正确解析',
  out.byTurn[0]?.topMove?.gtp === 'Q4' &&
    out.byTurn[0]?.topMove?.visits === 100,
)

// 失误榜：只有黑第 0 手亏 20% 应该入榜
expect('7. mistakes 长度 = 1', out.mistakes.length === 1)
const m = out.mistakes[0]!
expect('8. 失误手 moveIndex = 0', m.moveIndex === 0)
expect('9. 失误手颜色 = B', m.color === 'B')
expect('10. 实下 = D4', m.played === 'D4')
expect('11. 推荐 = Q4', m.best === 'Q4')
expect(
  '12. 胜率损失 ≈ 0.2（黑视角 0.5→0.3）',
  Math.abs(m.winrateLoss - 0.2) < 1e-6,
  `actual=${m.winrateLoss}`,
)
expect(
  '13. 目数损失 ≈ 3.5（黑视角 0.5→-3）',
  Math.abs(m.scoreLoss - 3.5) < 1e-6,
  `actual=${m.scoreLoss}`,
)

// 阈值校准：把阈值降到 0 后，白方那点点小亏也入榜
const out2 = summarizeAnalysis({
  mainLine,
  responses,
  engineVersion: 'mock-1.0',
  maxVisits: 100,
  mistakeThreshold: 0,
})
expect('14. threshold=0 时 mistakes 长度 = 2', out2.mistakes.length === 2)
const w = out2.mistakes.find((x) => x.color === 'W')
expect('15. 白方小亏被识别', w !== undefined)
expect(
  '16. 白方失误胜率损失 ≈ 0.005',
  w !== undefined && Math.abs(w.winrateLoss - 0.005) < 1e-6,
  `actual=${w?.winrateLoss}`,
)

// topK 限制
const out3 = summarizeAnalysis({
  mainLine,
  responses,
  engineVersion: 'mock-1.0',
  maxVisits: 100,
  mistakeThreshold: 0,
  topK: 1,
})
expect('17. topK=1 仅留 1 条', out3.mistakes.length === 1)

process.exit(exitCode)
