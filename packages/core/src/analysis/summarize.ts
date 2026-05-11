// 把 KataGo 多回合 analyzeAll 的原始响应精简成 GameAnalysis。
// 纯函数，可在 main / renderer / 测试 任意环境跑。

import type {
  AnalysisResponse,
  Color,
  MoveInfo,
} from '../katago/types.js'
import type { SgfMove } from '../sgf/types.js'
import type {
  GameAnalysis,
  Mistake,
  PerTurnAnalysis,
  TopMoveSummary,
} from './types.js'

export interface SummarizeOptions {
  /** 主线着手（按手序） */
  mainLine: readonly SgfMove[]
  /** KataGo 返回的逐回合响应；turnNumber 必须覆盖 0..mainLine.length */
  responses: readonly AnalysisResponse[]
  engineVersion: string
  maxVisits: number
  /** 失误手过滤阈值：胜率损失低于此值不计入 mistakes（默认 0.02 = 2%） */
  mistakeThreshold?: number
  /** 失误榜最多列多少条（默认 10） */
  topK?: number
}

export function summarizeAnalysis(opts: SummarizeOptions): GameAnalysis {
  const threshold = opts.mistakeThreshold ?? 0.02
  const topK = opts.topK ?? 10

  // 按 turnNumber 索引响应；同一 turnNumber 多条（流式中间报告）取最后一条
  const byTurnRaw = new Map<number, AnalysisResponse>()
  for (const r of opts.responses) {
    if (r.isDuringSearch) continue
    byTurnRaw.set(r.turnNumber, r)
  }

  const byTurn: PerTurnAnalysis[] = []
  for (let k = 0; k <= opts.mainLine.length; k++) {
    const r = byTurnRaw.get(k)
    byTurn.push(toPerTurn(k, opts.mainLine, r))
  }

  const mistakes: Mistake[] = []
  for (let k = 0; k < opts.mainLine.length; k++) {
    const before = byTurn[k]
    const after = byTurn[k + 1]
    const m = opts.mainLine[k]
    if (before === undefined || after === undefined || m === undefined) continue
    if (before.topMove === null) continue

    // 实际下出 vs 引擎最佳，按 mover 视角换算
    const moverWinrateBefore = m.color === 'B' ? before.blackWinrate : 1 - before.blackWinrate
    const moverWinrateAfter = m.color === 'B' ? after.blackWinrate : 1 - after.blackWinrate
    const winrateLoss = Math.max(0, moverWinrateBefore - moverWinrateAfter)

    const moverScoreBefore = m.color === 'B' ? before.blackScoreLead : -before.blackScoreLead
    const moverScoreAfter = m.color === 'B' ? after.blackScoreLead : -after.blackScoreLead
    const scoreLoss = Math.max(0, moverScoreBefore - moverScoreAfter)

    // 严格 > 0 才算失误（0 是中性着；负数被前面的 max 钳到 0）；
    // 然后再过 threshold 过滤
    if (winrateLoss <= 0 || winrateLoss < threshold) continue
    mistakes.push({
      moveIndex: k,
      color: m.color,
      played: m.gtp,
      best: before.topMove.gtp,
      winrateLoss,
      scoreLoss,
      blackWinrateBefore: before.blackWinrate,
      blackWinrateAfter: after.blackWinrate,
    })
  }

  mistakes.sort((a, b) => b.winrateLoss - a.winrateLoss)
  const trimmed = mistakes.slice(0, topK)

  return {
    byTurn,
    mistakes: trimmed,
    engineVersion: opts.engineVersion,
    maxVisits: opts.maxVisits,
  }
}

function toPerTurn(
  turnNumber: number,
  mainLine: readonly SgfMove[],
  r: AnalysisResponse | undefined,
): PerTurnAnalysis {
  // 谁轮到 = 第 turnNumber 手的 color；最后一手"已下完，没人轮到"，
  // 但仍然按"如果还有下一手谁轮到"算（与对手颜色相反）。
  const toPlay: Color = inferToPlay(turnNumber, mainLine)

  if (r === undefined) {
    return {
      turnNumber,
      toPlay,
      blackWinrate: 0,
      blackScoreLead: 0,
      topMove: null,
    }
  }

  const top = pickTop(r.moveInfos)
  return {
    turnNumber,
    toPlay,
    blackWinrate: r.rootInfo.winrate,
    blackScoreLead: r.rootInfo.scoreLead,
    topMove: top !== null ? toTopMove(top) : null,
  }
}

function inferToPlay(turnNumber: number, mainLine: readonly SgfMove[]): Color {
  // 优先看下一手实际是谁；没有就默认下一手由对手色（让子等情况下不准，先简化）
  const next = mainLine[turnNumber]
  if (next !== undefined) return next.color
  const prev = mainLine[turnNumber - 1]
  if (prev !== undefined) return prev.color === 'B' ? 'W' : 'B'
  return 'B'
}

function pickTop(moves: readonly MoveInfo[]): MoveInfo | null {
  if (moves.length === 0) return null
  // KataGo 已按 order 排序（order=0 是最佳）；稳妥起见再按 visits 降序选
  let best = moves[0]!
  for (const m of moves) {
    if (m.visits > best.visits) best = m
  }
  return best
}

function toTopMove(m: MoveInfo): TopMoveSummary {
  return {
    gtp: m.move,
    visits: m.visits,
    blackWinrate: m.winrate,
    blackScoreLead: m.scoreLead,
    pv: m.pv.slice(),
  }
}
