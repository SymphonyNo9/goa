import type { SignMap } from './types.js'

/** 生成 width × height 的全空 signMap */
export function createBoard(width: number, height = width): SignMap {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 0 as const),
  )
}

export function cloneBoard(board: SignMap): SignMap {
  return board.map((row) => row.slice())
}

export function boardWidth(board: SignMap): number {
  return board[0]?.length ?? 0
}

export function boardHeight(board: SignMap): number {
  return board.length
}
