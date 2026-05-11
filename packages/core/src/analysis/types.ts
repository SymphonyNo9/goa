// 高层分析结果类型——把 KataGo 原始 AnalysisResponse[] 精简成
// UI 直接能渲染的形态。所有字段都从 BLACK 视角读，与 makeAnalysisConfig
// 默认设的 reportAnalysisWinratesAs=BLACK 对齐。

import type { Color, GtpVertex } from '../katago/types.js'

/** 单个回合（"position before move K"）的分析摘要 */
export interface PerTurnAnalysis {
  /** 0..mainLine.length；turn N = N 颗子已下，准备下第 N+1 手 */
  turnNumber: number
  /** 当前轮到谁（BLACK 或 WHITE） */
  toPlay: Color
  /** 局面胜率（BLACK 视角，0..1） */
  blackWinrate: number
  /** 黑领先目数（BLACK 视角；负数 = 黑落后） */
  blackScoreLead: number
  /** 引擎在该局面下访问数最多的候选着手 */
  topMove: TopMoveSummary | null
}

export interface TopMoveSummary {
  gtp: GtpVertex
  visits: number
  /** 该手胜率（BLACK 视角） */
  blackWinrate: number
  blackScoreLead: number
  /** Principal Variation：从该手开始的若干手主变化 */
  pv: GtpVertex[]
}

export interface Mistake {
  /** 0-indexed，对应 mainLine[moveIndex] */
  moveIndex: number
  /** 该手是黑还是白下的 */
  color: Color
  /** 实际下出（GTP，'pass' 表示停一手） */
  played: GtpVertex
  /** 引擎推荐 */
  best: GtpVertex
  /** 该手造成的胜率损失（mover 视角，0..1，>0 表示亏） */
  winrateLoss: number
  /** 该手造成的目数损失（mover 视角，>0 表示亏） */
  scoreLoss: number
  /** 实际下手前的 BLACK 胜率（用于 sparkline 上下文） */
  blackWinrateBefore: number
  /** 实际下手后的 BLACK 胜率 */
  blackWinrateAfter: number
}

export interface GameAnalysis {
  /** 长度 = mainLine.length + 1：byTurn[0] = 起手前；byTurn[N] = 全谱终局 */
  byTurn: PerTurnAnalysis[]
  /** 按 winrateLoss 降序排列的失误手 */
  mistakes: Mistake[]
  /** 引擎自报的版本，便于结果可追溯 */
  engineVersion: string
  /** 本次分析用了多少 visits（per move） */
  maxVisits: number
}
