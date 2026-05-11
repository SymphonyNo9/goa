import { useMemo } from 'preact/hooks'
import { Goban as ShudanGoban } from '@sabaki/shudan'
import '@sabaki/shudan/css/goban.css'
import type { Sign, SignMap } from '@goa/core'

const DEFAULT_SIZE = 19

export interface GhostStone {
  x: number
  y: number
  /** -1 = 白 / 1 = 黑 */
  sign: Sign
  /** shudan 接受 'good'/'interesting'/'doubtful'/'bad' 等；默认 'point' */
  type?: 'good' | 'interesting' | 'doubtful' | 'bad' | 'point'
  faint?: boolean
}

interface Props {
  signMap?: SignMap
  vertexSize?: number
  showCoordinates?: boolean
  /** 上一手坐标，渲染圆点高亮（XY 0-indexed） */
  lastMove?: { x: number; y: number } | null
  /** 半透明虚影：AI 推荐 / hover 预览 */
  ghosts?: GhostStone[]
  /** 落子点击 */
  onVertexClick?: (vertex: [number, number]) => void
  busy?: boolean
}

function emptyBoard(size: number): SignMap {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0 as const),
  )
}

export function Goban(props: Props) {
  const fallback = useMemo(() => emptyBoard(DEFAULT_SIZE), [])
  const sign = props.signMap ?? fallback
  const h = sign.length
  const w = sign[0]?.length ?? 0

  const markerMap = useMemo(() => {
    if (!props.lastMove) return undefined
    const m: Array<Array<{ type: string } | null>> = Array.from(
      { length: h },
      () => Array.from({ length: w }, () => null),
    )
    const { x, y } = props.lastMove
    if (y >= 0 && y < h && x >= 0 && x < w) {
      m[y]![x] = { type: 'point' }
    }
    return m
  }, [props.lastMove, h, w])

  const ghostStoneMap = useMemo(() => {
    if (!props.ghosts || props.ghosts.length === 0) return undefined
    const g: Array<Array<{ sign: number; type?: string; faint?: boolean } | null>> =
      Array.from({ length: h }, () =>
        Array.from({ length: w }, () => null),
      )
    for (const gs of props.ghosts) {
      if (gs.x >= 0 && gs.x < w && gs.y >= 0 && gs.y < h) {
        g[gs.y]![gs.x] = {
          sign: gs.sign,
          type: gs.type ?? 'point',
          faint: gs.faint ?? true,
        }
      }
    }
    return g
  }, [props.ghosts, h, w])

  return (
    <div class="w-full h-full">
      <ShudanGoban
        signMap={sign}
        vertexSize={props.vertexSize ?? 26}
        showCoordinates={props.showCoordinates ?? true}
        {...(markerMap !== undefined ? { markerMap } : {})}
        {...(ghostStoneMap !== undefined ? { ghostStoneMap } : {})}
        {...(props.onVertexClick !== undefined
          ? {
              onVertexClick: (_evt: unknown, [x, y]: [number, number]) => {
                props.onVertexClick?.([x, y])
              },
            }
          : {})}
        {...(props.busy === true ? { busy: true } : {})}
      />
    </div>
  )
}
