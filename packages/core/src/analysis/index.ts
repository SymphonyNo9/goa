// @goa/core/analysis — KataGo 原始响应 → UI 可渲染的高层结构。
// 详见 doc/analysis.md（待补）。

export type {
  PerTurnAnalysis,
  TopMoveSummary,
  Mistake,
  GameAnalysis,
} from './types.js'

export { summarizeAnalysis, type SummarizeOptions } from './summarize.js'
