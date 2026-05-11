// SGF / GTP / XY 三种坐标体系的相互转换。
//
// SGF 顶点：'aa' 是左上 (0,0)，'a-z' 表示 0-25。19 路以上 SGF 用 'A-Z' 表示 26-51。
//   pass = '' （19×19 的传统 'tt' 也按 pass 处理）
// XY 顶点：(x, y)，0-indexed，左上原点（与 SGF 一致）
// GTP 顶点：'A1' 是左下，列字母跳过 I（A,B,...,H,J,K,...,T,U,V,...）
//
// 我们与 KataGo 协议对接用 GTP；UI 与 SGF 解析用 XY；SGF 文件本身用 SGF。

import type { SgfVertex, XY } from './types.js'

const SGF_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function sgfVertexToXY(v: SgfVertex, boardWidth = 19): XY | null {
  if (v.length === 0) return null
  // 19 路传统：'tt' 也是 pass
  if (boardWidth <= 19 && v === 'tt') return null
  if (v.length !== 2) {
    throw new Error(`非法 SGF 顶点：${JSON.stringify(v)}`)
  }
  const x = SGF_CHARS.indexOf(v[0]!)
  const y = SGF_CHARS.indexOf(v[1]!)
  if (x < 0 || y < 0) {
    throw new Error(`SGF 顶点字符越界：${JSON.stringify(v)}`)
  }
  return { x, y }
}

export function xyToSgfVertex(p: XY | null): SgfVertex {
  if (p === null) return ''
  const cx = SGF_CHARS[p.x]
  const cy = SGF_CHARS[p.y]
  if (cx === undefined || cy === undefined) {
    throw new Error(`XY 坐标越界 (${p.x},${p.y})；SGF 最多 52 路`)
  }
  return cx + cy
}

const GTP_LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ'

export function xyToGtp(p: XY | null, boardHeight = 19): string {
  if (p === null) return 'pass'
  const letter = GTP_LETTERS[p.x]
  if (letter === undefined) {
    throw new Error(`XY 坐标越界 x=${p.x}（GTP 最多 25 路）`)
  }
  return `${letter}${boardHeight - p.y}`
}

export function gtpToXy(g: string, boardHeight = 19): XY | null {
  const lower = g.toLowerCase()
  if (lower === 'pass' || lower === 'resign') return null
  const letter = g[0]?.toUpperCase()
  if (letter === undefined) throw new Error(`非法 GTP 顶点：${g}`)
  const x = GTP_LETTERS.indexOf(letter)
  if (x < 0) throw new Error(`GTP 列字符不在 A..Z\\I 内：${g}`)
  const row = Number.parseInt(g.slice(1), 10)
  if (!Number.isFinite(row) || row < 1) {
    throw new Error(`GTP 行号非法：${g}`)
  }
  return { x, y: boardHeight - row }
}

export function sgfVertexToGtp(
  v: SgfVertex,
  boardWidth = 19,
  boardHeight = boardWidth,
): string {
  return xyToGtp(sgfVertexToXY(v, boardWidth), boardHeight)
}
