// @goa/core/sgf — SGF FF[4] 解析与回放
//
// 详见 doc/sgf.md
//
// 实现策略：
//   - 解析委托 @sabaki/sgf（CJS，用 createRequire）
//   - 在它返回的 NodeObject 树上提炼 game-info / setup / 主线 moves
//   - 提供 replayToMove() 给 UI：把主线推到第 N 手
//
// 提示：parseSgf 用了 @sabaki/sgf（带 iconv-lite/jschardet 等 Node 依赖），
//   只在 Electron main 进程调用。渲染层 import type 即可（被 TS 擦除）。

export type {
  SgfNode,
  SgfVertex,
  SgfMove,
  SetupStones,
  GameInfo,
  ParsedSgfGame,
  XY,
} from './types.js'

export {
  sgfVertexToXY,
  xyToSgfVertex,
  xyToGtp,
  gtpToXy,
  sgfVertexToGtp,
} from './vertex.js'

export { parseSgf } from './parse.js'
export { replayToMove, type ReplayState } from './replay.js'
