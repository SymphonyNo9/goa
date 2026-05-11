// 把解析后的 SGF 主线"推到第 N 手"——给 UI 用：用户拖时间轴时调用。
//
// 这里不缓存，每次重新从空棋盘 + setup 走到第 N 手。N 通常 <= 几百，对 19×19 来说毫秒级。
// 如果将来出现性能问题，再加 memoization 或 incremental 应用。

import {
  BLACK,
  WHITE,
  cloneBoard,
  createBoard,
  playMove,
  type SignMap,
} from '../board/index.js'
import type { ParsedSgfGame, SgfMove } from './types.js'

export interface ReplayState {
  board: SignMap
  /** 第 N 手（0 = 起手前；len = 全谱终局） */
  moveIndex: number
  /** 上一手对应的 vertex（XY），用于 UI 高亮。pass 时 null。 */
  lastMove: SgfMove | null
  /** 上一手提的子，用于 UI 标注 */
  lastCaptures: ReadonlyArray<readonly [number, number]>
}

export function replayToMove(
  game: ParsedSgfGame,
  moveIndex: number,
): ReplayState {
  const clamped = Math.max(0, Math.min(moveIndex, game.mainLine.length))
  let board = applySetup(game)
  let lastMove: SgfMove | null = null
  let lastCaptures: ReadonlyArray<readonly [number, number]> = []

  for (let i = 0; i < clamped; i++) {
    const m = game.mainLine[i]!
    if (m.point === null) {
      // pass 不动棋盘
      lastMove = m
      lastCaptures = []
      continue
    }
    const sign = m.color === 'B' ? BLACK : WHITE
    const r = playMove(board, sign, [m.point.x, m.point.y])
    board = r.board
    lastMove = m
    lastCaptures = r.captures
  }

  return { board, moveIndex: clamped, lastMove, lastCaptures }
}

function applySetup(game: ParsedSgfGame): SignMap {
  const b = cloneBoard(
    createBoard(game.boardSize.width, game.boardSize.height),
  )
  for (const p of game.setup.black) b[p.y]![p.x] = BLACK
  for (const p of game.setup.white) b[p.y]![p.x] = WHITE
  for (const p of game.setup.empty) b[p.y]![p.x] = 0
  return b
}
