// 把 SGF 文本解析成 ParsedSgfGame[]。
//
// 内部委托给 @sabaki/sgf；我们在它之上提取 game-info、setup、主线 moves，
// 让上层（UI / KataGo 集成）可以直接用，不必关心 NodeObject 树。
//
// @sabaki/sgf 是 CJS；我们用 createRequire 加载，避免 ESM 命名导出陷阱。

import { createRequire } from 'node:module'
import {
  sgfVertexToXY,
  sgfVertexToGtp,
} from './vertex.js'
import type {
  GameInfo,
  ParsedSgfGame,
  SetupStones,
  SgfMove,
  SgfNode,
  XY,
} from './types.js'
import type { Color } from '../katago/types.js'

const require = createRequire(import.meta.url)
const sgfLib: {
  parse: (text: string) => SgfNode[]
} = require('@sabaki/sgf')

export function parseSgf(text: string): ParsedSgfGame[] {
  const roots = sgfLib.parse(text)
  return roots.map(buildGame)
}

function buildGame(rootNode: SgfNode): ParsedSgfGame {
  const boardSize = parseBoardSize(rootNode.data['SZ'])
  const gameInfo = extractGameInfo(rootNode)
  const setup = extractSetupStones(rootNode, boardSize.width)
  const mainLine = extractMainLine(rootNode, boardSize.width)
  return { boardSize, gameInfo, setup, mainLine, rootNode }
}

function parseBoardSize(sz: string[] | undefined): {
  width: number
  height: number
} {
  if (sz === undefined || sz.length === 0) return { width: 19, height: 19 }
  const v = sz[0]!
  // 'SZ[19]' 或 'SZ[19:13]'
  if (v.includes(':')) {
    const [w, h] = v.split(':')
    return { width: numOrThrow(w!, 'SZ width'), height: numOrThrow(h!, 'SZ height') }
  }
  const n = numOrThrow(v, 'SZ')
  return { width: n, height: n }
}

function numOrThrow(s: string, label: string): number {
  const n = Number.parseInt(s, 10)
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`SGF ${label} 非法：${JSON.stringify(s)}`)
  }
  return n
}

function extractGameInfo(root: SgfNode): GameInfo {
  const d = root.data
  return {
    black: first(d['PB']),
    white: first(d['PW']),
    blackRank: first(d['BR']),
    whiteRank: first(d['WR']),
    event: first(d['EV']),
    date: first(d['DT']),
    result: first(d['RE']),
    rules: first(d['RU']),
    komi: parseFloatOrNull(first(d['KM'])),
    handicap: parseIntOrNull(first(d['HA'])),
    gameName: first(d['GN']),
    rootComment: first(d['C']),
  }
}

function first(arr: string[] | undefined): string | null {
  return arr !== undefined && arr.length > 0 ? arr[0]! : null
}

function parseFloatOrNull(s: string | null): number | null {
  if (s === null) return null
  const n = Number.parseFloat(s)
  return Number.isFinite(n) ? n : null
}

function parseIntOrNull(s: string | null): number | null {
  if (s === null) return null
  const n = Number.parseInt(s, 10)
  return Number.isFinite(n) ? n : null
}

function extractSetupStones(root: SgfNode, boardWidth: number): SetupStones {
  const xys = (key: string): XY[] =>
    (root.data[key] ?? [])
      .map((v) => sgfVertexToXY(v, boardWidth))
      .filter((p): p is XY => p !== null)
  return {
    black: xys('AB'),
    white: xys('AW'),
    empty: xys('AE'),
  }
}

function extractMainLine(root: SgfNode, boardWidth: number): SgfMove[] {
  const moves: SgfMove[] = []
  let node: SgfNode | undefined = root
  let moveNumber = 0
  while (node !== undefined) {
    const move = nodeToMove(node, boardWidth, moveNumber)
    if (move !== null) {
      moves.push(move)
      moveNumber += 1
    }
    node = node.children[0] // 主线 = 第一变化
  }
  return moves
}

function nodeToMove(
  node: SgfNode,
  boardWidth: number,
  moveNumber: number,
): SgfMove | null {
  const b = node.data['B']
  const w = node.data['W']
  let color: Color
  let raw: string
  if (b !== undefined && b.length > 0) {
    color = 'B'
    raw = b[0]!
  } else if (w !== undefined && w.length > 0) {
    color = 'W'
    raw = w[0]!
  } else {
    return null
  }
  const point = sgfVertexToXY(raw, boardWidth)
  return {
    color,
    sgfVertex: raw,
    point,
    gtp: sgfVertexToGtp(raw, boardWidth),
    comment: first(node.data['C']),
    moveNumber,
  }
}
