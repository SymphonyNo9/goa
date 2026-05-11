import type { ParsedSgfGame } from '@goa/core'
import type { ReplayState } from '@goa/core'
import { AnalysisPanel } from './AnalysisPanel'

interface Props {
  game: ParsedSgfGame | null
  replay: ReplayState | null
  currentMoveIndex: number
  onJumpMove: (moveIndex: number) => void
}

export function GameInfoPanel(props: Props) {
  if (props.game === null) {
    return (
      <div>
        <h2 class="font-medium text-stone-700 dark:text-stone-200 mb-2">棋谱信息</h2>
        <p class="text-stone-400 dark:text-stone-500 text-xs">导入 SGF 后这里显示对局信息和注释。</p>
      </div>
    )
  }
  const { gameInfo: i } = props.game
  const lastMove = props.replay?.lastMove ?? null
  const captures = props.replay?.lastCaptures.length ?? 0

  return (
    <div class="space-y-4">
      <AnalysisPanel
        game={props.game}
        currentMoveIndex={props.currentMoveIndex}
        onJump={props.onJumpMove}
      />
      <section>
        <h2 class="font-medium text-stone-700 dark:text-stone-200 mb-2">棋谱信息</h2>
        <dl class="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-1 text-xs text-stone-700 dark:text-stone-200">
          <Row k="黑方" v={i.black} extra={i.blackRank} />
          <Row k="白方" v={i.white} extra={i.whiteRank} />
          <Row k="贴目" v={i.komi !== null ? String(i.komi) : null} />
          <Row k="让子" v={i.handicap !== null && i.handicap > 0 ? `${i.handicap} 子` : null} />
          <Row k="规则" v={i.rules} />
          <Row k="结果" v={i.result} />
          <Row k="日期" v={i.date} />
          <Row k="赛事" v={i.event} />
          <Row k="标题" v={i.gameName} />
        </dl>
      </section>

      {lastMove !== null && (
        <section>
          <h2 class="font-medium text-stone-700 dark:text-stone-200 mb-2">当前手</h2>
          <dl class="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-1 text-xs text-stone-700 dark:text-stone-200">
            <Row
              k="第几手"
              v={`${lastMove.moveNumber + 1}`}
            />
            <Row
              k="谁下"
              v={lastMove.color === 'B' ? '黑' : '白'}
            />
            <Row k="坐标 (GTP)" v={lastMove.gtp} />
            {captures > 0 && <Row k="提子" v={`${captures} 子`} />}
          </dl>
          {lastMove.comment !== null && (
            <div class="mt-2 p-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded text-xs text-stone-700 dark:text-stone-200 whitespace-pre-wrap">
              {lastMove.comment}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function Row(p: { k: string; v: string | null; extra?: string | null }) {
  if (p.v === null || p.v === '') return null
  return (
    <>
      <dt class="text-stone-500 dark:text-stone-400 dark:text-stone-500">{p.k}</dt>
      <dd>
        {p.v}
        {p.extra !== null && p.extra !== undefined && p.extra !== '' && (
          <span class="text-stone-400 dark:text-stone-500 ml-1">({p.extra})</span>
        )}
      </dd>
    </>
  )
}
