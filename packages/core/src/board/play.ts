import {
  cloneBoard,
  boardHeight,
  boardWidth,
} from './create.js'
import type { Sign, SignMap, Vertex } from './types.js'

export interface PlayResult {
  board: SignMap
  /** 被提的对方棋子坐标 */
  captures: Vertex[]
  /** 落子是否被判为自杀（按 Tromp-Taylor 不允许；这里返回但不阻拦） */
  suicide: boolean
}

/**
 * 在 board 上下一手 color 的棋子到 vertex。
 * 返回新的 board（原 board 不变）+ 提子列表 + 自杀标记。
 *
 * 不做合法性校验（劫、禁入点）—— 复盘是按棋谱重放，认为每手都是合法着。
 * 自杀：先把己方子放上去；如果对手没被提且己方一团也无气，标记 suicide=true，
 * 但仍然保留落子（让上层决定如何处理；某些规则允许自杀）。
 */
export function playMove(
  board: SignMap,
  color: Sign,
  vertex: Vertex,
): PlayResult {
  const w = boardWidth(board)
  const h = boardHeight(board)
  const [x, y] = vertex
  if (x < 0 || x >= w || y < 0 || y >= h) {
    throw new Error(`vertex out of board: (${x},${y}) on ${w}×${h}`)
  }

  const next = cloneBoard(board)
  next[y]![x] = color

  const enemy = (-color) as Sign
  const captures: Vertex[] = []
  for (const adj of neighbors(x, y, w, h)) {
    if (next[adj[1]]![adj[0]] !== enemy) continue
    const group = findGroup(next, adj)
    if (countLiberties(next, group) === 0) {
      for (const v of group) {
        next[v[1]]![v[0]] = 0
        captures.push(v)
      }
    }
  }

  let suicide = false
  if (captures.length === 0) {
    const ownGroup = findGroup(next, vertex)
    if (countLiberties(next, ownGroup) === 0) {
      suicide = true
    }
  }

  return { board: next, captures, suicide }
}

function neighbors(
  x: number,
  y: number,
  w: number,
  h: number,
): Vertex[] {
  const out: Vertex[] = []
  if (x > 0) out.push([x - 1, y])
  if (x + 1 < w) out.push([x + 1, y])
  if (y > 0) out.push([x, y - 1])
  if (y + 1 < h) out.push([x, y + 1])
  return out
}

/** BFS 找出包含 start 的同色连通块 */
function findGroup(board: SignMap, start: Vertex): Vertex[] {
  const w = boardWidth(board)
  const h = boardHeight(board)
  const color = board[start[1]]![start[0]]
  const visited = new Set<number>()
  const group: Vertex[] = []
  const stack: Vertex[] = [start]
  while (stack.length > 0) {
    const v = stack.pop()!
    const key = v[1] * w + v[0]
    if (visited.has(key)) continue
    visited.add(key)
    if (board[v[1]]![v[0]] !== color) continue
    group.push(v)
    for (const n of neighbors(v[0], v[1], w, h)) {
      stack.push(n)
    }
  }
  return group
}

function countLiberties(board: SignMap, group: Vertex[]): number {
  const w = boardWidth(board)
  const h = boardHeight(board)
  const seen = new Set<number>()
  let count = 0
  for (const v of group) {
    for (const n of neighbors(v[0], v[1], w, h)) {
      const key = n[1] * w + n[0]
      if (seen.has(key)) continue
      seen.add(key)
      if (board[n[1]]![n[0]] === 0) count += 1
    }
  }
  return count
}
