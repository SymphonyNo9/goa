// @goa/core/board — 最小 Go 规则引擎（够支撑棋谱回放）
//
// 本期实现：合法落子的提子计算、自杀检测。
// 不实现：劫禁入、合法点判定、score（领地/目数计算）。

export type { Sign, SignMap, Vertex, BoardSize } from './types.js'
export { BLACK, WHITE, EMPTY } from './types.js'
export {
  createBoard,
  cloneBoard,
  boardWidth,
  boardHeight,
} from './create.js'
export { playMove, type PlayResult } from './play.js'
