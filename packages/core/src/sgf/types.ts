// SGF FF[4] 部分类型 + goa 内部使用的派生结构。
//
// 完整 SGF spec 的 properties 数量很多，这里只把要用的列名建模；
// 其余都通过 SgfNode.data 的 string[] 直接访问。

import type { Color, GtpVertex } from '../katago/types.js'

/** @sabaki/sgf 返回的节点对象（结构精简版） */
export interface SgfNode {
  id: unknown
  data: Record<string, string[]>
  parentId: unknown | null
  children: SgfNode[]
}

/** SGF 顶点。'aa' 是左上 (0,0)，'' 表示 pass。19 路以上用 a-z + A-Z 编码 */
export type SgfVertex = string

/** XY 坐标，0-indexed，左上原点 */
export interface XY {
  x: number
  y: number
}

export interface SgfMove {
  color: Color
  /** 原始 SGF 顶点串，'' 表示 pass */
  sgfVertex: SgfVertex
  /** XY 坐标；pass 时为 null */
  point: XY | null
  /** GTP 风格顶点，'pass' 表示 pass */
  gtp: GtpVertex
  /** 节点上的 C[] 注释 */
  comment: string | null
  /** 在主线上的 0-indexed 序号（第几手） */
  moveNumber: number
}

export interface SetupStones {
  black: XY[]
  white: XY[]
  /** 部分 SGF 用 AE 把某些点显式清空（比如教学题） */
  empty: XY[]
}

export interface GameInfo {
  black: string | null
  white: string | null
  blackRank: string | null
  whiteRank: string | null
  /** 比赛 / 来源（EV 属性） */
  event: string | null
  date: string | null
  /** 结果，原文，例 'B+R' / 'W+5.5' / 'Void' */
  result: string | null
  /** SGF RU 字段，原文（'Chinese' / 'Japanese' / ...） */
  rules: string | null
  komi: number | null
  /** 让子（HA），通常 0 / 2..9 */
  handicap: number | null
  /** GN 字段：棋谱标题 */
  gameName: string | null
  /** 整盘的 root 注释 */
  rootComment: string | null
}

export interface ParsedSgfGame {
  /** 棋盘尺寸（SGF SZ 字段；非方形时分别给）。默认 19。 */
  boardSize: { width: number; height: number }
  gameInfo: GameInfo
  setup: SetupStones
  /** 主线着手（root → children[0] → children[0] → ...，跳过纯 setup 节点） */
  mainLine: SgfMove[]
  /** 完整解析树（含变化），保留以备将来支持变化图导航 */
  rootNode: SgfNode
}
