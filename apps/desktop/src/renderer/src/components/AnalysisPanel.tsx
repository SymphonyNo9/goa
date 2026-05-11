import { useEffect, useRef, useState } from 'preact/hooks'
import type { GameAnalysis, Mistake, ParsedSgfGame } from '@goa/core'

interface Props {
  game: ParsedSgfGame
  /** 点击失误手时跳转到该手 */
  onJump: (moveIndex: number) => void
  /** 当前 moveIndex，用于在 sparkline 上标当前位置 */
  currentMoveIndex: number
}

type AnalyzeState =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number; elapsedMs: number }
  | { kind: 'done'; result: GameAnalysis; tookMs: number }
  | { kind: 'error'; message: string }

export function AnalysisPanel(props: Props) {
  const [state, setState] = useState<AnalyzeState>({ kind: 'idle' })
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // running 状态下每 100ms 刷新 elapsedMs
  useEffect(() => {
    if (state.kind === 'running') {
      tickRef.current = setInterval(() => {
        setState((s) =>
          s.kind === 'running' ? { ...s, elapsedMs: Date.now() - s.startedAt } : s,
        )
      }, 100)
      return () => {
        if (tickRef.current !== null) clearInterval(tickRef.current)
      }
    }
    return undefined
  }, [state.kind])

  // 切换棋谱时重置
  useEffect(() => {
    setState({ kind: 'idle' })
  }, [props.game])

  const start = async (): Promise<void> => {
    const t0 = Date.now()
    setState({ kind: 'running', startedAt: t0, elapsedMs: 0 })
    try {
      const result = await window.goa.katago.analyzeGame(props.game, {
        maxVisits: 10,
      })
      setState({ kind: 'done', result, tookMs: Date.now() - t0 })
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message })
    }
  }

  return (
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="font-medium text-stone-700 dark:text-stone-200">KataGo 分析</h2>
        {state.kind === 'done' && (
          <span class="text-xs text-stone-400 dark:text-stone-500">
            {(state.tookMs / 1000).toFixed(1)}s · v{state.result.engineVersion} · {state.result.maxVisits}vis
          </span>
        )}
      </div>

      {state.kind === 'idle' && (
        <button
          class="w-full px-3 py-2 rounded bg-emerald-700 text-white text-sm hover:bg-emerald-600"
          onClick={start}
        >
          用 KataGo 分析此盘 ({props.game.mainLine.length} 手)
        </button>
      )}

      {state.kind === 'running' && (
        <div class="flex items-center gap-2 text-sm text-stone-600">
          <Spinner />
          <span>
            分析中… {(state.elapsedMs / 1000).toFixed(1)}s
          </span>
        </div>
      )}

      {state.kind === 'error' && (
        <div class="space-y-2">
          <p class="text-xs text-red-600 whitespace-pre-wrap">{state.message}</p>
          <button
            class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 underline"
            onClick={() => setState({ kind: 'idle' })}
          >
            重试
          </button>
        </div>
      )}

      {state.kind === 'done' && (
        <AnalysisResultView
          result={state.result}
          currentMoveIndex={props.currentMoveIndex}
          onJump={props.onJump}
        />
      )}
    </section>
  )
}

function Spinner() {
  return (
    <span
      class="inline-block w-3 h-3 rounded-full border-2 border-stone-300 border-t-stone-700 animate-spin"
      aria-hidden="true"
    />
  )
}

function AnalysisResultView(props: {
  result: GameAnalysis
  currentMoveIndex: number
  onJump: (moveIndex: number) => void
}) {
  return (
    <div class="space-y-3">
      <WinRateChart
        byTurn={props.result.byTurn}
        currentMoveIndex={props.currentMoveIndex}
        onJump={props.onJump}
      />
      <MistakesList
        mistakes={props.result.mistakes}
        onJump={props.onJump}
        currentMoveIndex={props.currentMoveIndex}
      />
    </div>
  )
}

function WinRateChart(props: {
  byTurn: GameAnalysis['byTurn']
  currentMoveIndex: number
  onJump: (n: number) => void
}) {
  const W = 280
  const H = 80
  const PAD = 4
  const n = props.byTurn.length
  if (n < 2) return <p class="text-xs text-stone-400 dark:text-stone-500">数据不足</p>
  const x = (i: number) => PAD + (i / (n - 1)) * (W - PAD * 2)
  const y = (wr: number) => H - PAD - wr * (H - PAD * 2)

  const path = props.byTurn
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.blackWinrate).toFixed(1)}`)
    .join(' ')
  const cx = x(props.currentMoveIndex)

  return (
    <div>
      <p class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">胜率曲线（黑视角）</p>
      <svg
        width={W}
        height={H}
        class="block w-full bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded cursor-crosshair"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        onClick={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
          const px = (e.clientX - rect.left) * (W / rect.width)
          const i = Math.round(((px - PAD) / (W - PAD * 2)) * (n - 1))
          props.onJump(Math.max(0, Math.min(n - 1, i)))
        }}
      >
        {/* 50% 基线 */}
        <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="#d6d3d1" stroke-dasharray="2 2" />
        {/* 曲线 */}
        <path d={path} fill="none" stroke="#0f766e" stroke-width="1.5" />
        {/* 当前位置游标 */}
        <line x1={cx} y1={PAD} x2={cx} y2={H - PAD} stroke="#dc2626" stroke-width="1" />
      </svg>
    </div>
  )
}

function MistakesList(props: {
  mistakes: Mistake[]
  currentMoveIndex: number
  onJump: (n: number) => void
}) {
  if (props.mistakes.length === 0) {
    return <p class="text-xs text-stone-400 dark:text-stone-500">没有显著失误（胜率波动 &lt; 2%）</p>
  }
  return (
    <div>
      <p class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">主要失误（按胜率损失排）</p>
      <ul class="space-y-1">
        {props.mistakes.map((m) => {
          const isCurrent = props.currentMoveIndex === m.moveIndex + 1
          return (
            <li>
              <button
                class={`w-full text-left px-2 py-1.5 rounded text-xs border ${
                  isCurrent
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-700'
                }`}
                onClick={() => props.onJump(m.moveIndex + 1)}
              >
                <div class="flex items-center justify-between">
                  <span>
                    第 {m.moveIndex + 1} 手{' '}
                    <span class={m.color === 'B' ? 'text-stone-800' : 'text-stone-500 dark:text-stone-400 dark:text-stone-500'}>
                      {m.color === 'B' ? '●' : '○'}
                    </span>{' '}
                    {m.played}
                  </span>
                  <span class="text-rose-600 tabular-nums">
                    -{(m.winrateLoss * 100).toFixed(1)}%
                  </span>
                </div>
                <div class="text-stone-500 dark:text-stone-400 dark:text-stone-500 mt-0.5">
                  推荐：{m.best} · 目数 {m.scoreLoss > 0 ? `-${m.scoreLoss.toFixed(1)}` : '—'}
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
