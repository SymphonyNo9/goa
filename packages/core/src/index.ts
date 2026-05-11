// @goa/core — 浏览器安全的公开 API
//
// 这里只暴露**纯 TS 函数 + 类型**，不引入任何 Node 内置模块（child_process / fs 等）。
// 渲染层（Electron renderer）安全地从这里 import。
//
// Node-only 的运行时（KataGo 子进程、SGF 解析）走 `@goa/core/node`。
//
// 后续模块路线图：
//   - sgf/        SGF 解析 + 回放        ← 浏览器安全部分在这里；parseSgf 在 /node
//   - board/      合法着、提子            ← 完全浏览器安全
//   - katago/     Analysis Engine 客户端   ← 类型 + makeAnalysisConfig 在这里；类在 /node
//   - llm/        LLM provider 抽象        ← 后续

export const CORE_VERSION = '0.1.0' as const

// ── 浏览器安全的 namespace 导出 ──
export * as board from './board/index.js'

// ── SGF：types + 坐标工具 + 回放（不含 parseSgf） ──
export type {
  SgfNode,
  SgfVertex,
  SgfMove,
  SetupStones,
  GameInfo,
  ParsedSgfGame,
  XY,
} from './sgf/types.js'
export {
  sgfVertexToXY,
  xyToSgfVertex,
  xyToGtp,
  gtpToXy,
  sgfVertexToGtp,
} from './sgf/vertex.js'
export { replayToMove, type ReplayState } from './sgf/replay.js'

// ── 棋盘运行时（纯 TS） ──
export type { Sign, SignMap, Vertex, BoardSize, PlayResult } from './board/index.js'
export { BLACK, WHITE, EMPTY, createBoard, cloneBoard, playMove } from './board/index.js'

// ── KataGo：类型 + 配置生成（运行时类去 @goa/core/node） ──
export type { KatagoBackend } from './katago/backend.js'
export type {
  AnalysisQuery,
  AnalysisResponse,
  MoveInfo,
  RootInfo,
  Move,
  Color,
  GtpVertex,
  Rules,
  RulesSpec,
  ActionQuery,
  VersionResponse,
} from './katago/types.js'
export {
  makeAnalysisConfig,
  type MakeConfigOptions,
} from './katago/config.js'

// ── 分析摘要：纯函数 + 类型 ──
export type {
  PerTurnAnalysis,
  TopMoveSummary,
  Mistake,
  GameAnalysis,
} from './analysis/types.js'
export {
  summarizeAnalysis,
  type SummarizeOptions,
} from './analysis/summarize.js'
