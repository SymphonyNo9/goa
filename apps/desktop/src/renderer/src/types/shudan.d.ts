// @sabaki/shudan 暂未提供官方 TS 类型，这里给一个最小化声明。
// 后续把它独立出去，并随用到的 props 扩充。
declare module '@sabaki/shudan' {
  import type { ComponentType } from 'preact'

  export interface GobanProps {
    /** 二维棋盘：0 空 / 1 黑 / -1 白 */
    signMap: number[][]
    /** 每格像素，默认 24 */
    vertexSize?: number
    /** 显示坐标（A-T / 1-19） */
    showCoordinates?: boolean
    /** 标记层：每格放一个 marker 对象，type 可为 'circle'/'square'/'triangle'/'cross'/'point'/'label' */
    markerMap?: Array<Array<{ type: string; label?: string } | null>>
    /** 半透明虚影层（hover 预览/AI 推荐用），同样 -1/0/1 */
    ghostStoneMap?: Array<Array<{ sign: number; type?: string; faint?: boolean } | null>>
    /** 鼠标悬停事件，[x,y] = 棋盘坐标 */
    onVertexMouseMove?: (evt: unknown, vertex: [number, number]) => void
    /** 鼠标点击事件，[x,y] = 棋盘坐标 */
    onVertexClick?: (evt: unknown, vertex: [number, number]) => void
    busy?: boolean
  }

  export const Goban: ComponentType<GobanProps>
}

declare module '@sabaki/shudan/css/goban.css'
