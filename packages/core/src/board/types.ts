/** -1 = 白，0 = 空，1 = 黑 */
export type Sign = -1 | 0 | 1
export type SignMap = Sign[][]

/** XY 顶点（0-indexed，左上为原点） */
export type Vertex = readonly [number, number]

export const BLACK = 1 as const
export const WHITE = -1 as const
export const EMPTY = 0 as const

export interface BoardSize {
  width: number
  height: number
}
