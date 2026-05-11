// 陪练对弈页：人 vs KataGo（eigen 后端）。
//
// 状态机：
//   setup    用户设侧 / 棋力 / 贴目，点"开始"
//   playing  人点棋盘 → AI 自动回 → 人 → ...
//   finished 双 pass 或认输 / 棋盘填满
//
// 棋盘渲染走 @goa/core/board 的纯 TS playMove（含提子）。
// AI 走子通过 IPC katago:pickMove，棋力 4 档对应不同 visits + 采样宽度。

import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import {
  BLACK,
  WHITE,
  createBoard,
  gtpToXy,
  playMove,
  xyToGtp,
  type Color,
  type Move as KatagoMove,
  type SignMap,
  type Sign,
} from '@goa/core'
import { Goban } from '../components/Goban'

type Strength = 'beginner' | 'amateur' | 'club' | 'strong'
const STRENGTH_LABELS: Record<Strength, string> = {
  beginner: '入门 (1 vis)',
  amateur: '业余 (16 vis)',
  club: '俱乐部 (64 vis)',
  strong: '强 (500 vis)',
}

const BOARD_SIZE = 19

interface Settings {
  humanColor: Color
  strength: Strength
  komi: number
}

type Mode = 'setup' | 'playing' | 'finished'

interface PlayedMove {
  color: Color
  /** GTP 顶点，'pass' 表示停一手 */
  gtp: string
  /** XY 坐标，pass 时 null */
  point: { x: number; y: number } | null
}

interface PlayState {
  mode: Mode
  settings: Settings
  moves: PlayedMove[]
  board: SignMap
  /** AI 思考中的 token —— 防止用户在 AI 思考时点击 / 状态错位 */
  aiThinking: boolean
  /** 上次 AI 报告的 BLACK 胜率 */
  lastBlackWinrate: number | null
  /** 谁先停的一手；连续 2 个 pass = 终局 */
  lastWasPass: boolean
  /** 终局原因 */
  endReason: string | null
}

const DEFAULT_SETTINGS: Settings = {
  humanColor: 'B',
  strength: 'amateur',
  komi: 7.5,
}

function freshState(s: Settings): PlayState {
  return {
    mode: 'setup',
    settings: s,
    moves: [],
    board: createBoard(BOARD_SIZE),
    aiThinking: false,
    lastBlackWinrate: null,
    lastWasPass: false,
    endReason: null,
  }
}

// Module-level 缓存：切 tab 走再回来 / Preact HMR 时不丢已开始的对局。
// 整窗刷新（Ctrl+R / Electron restart）才会清。
let cachedState: PlayState | null = null

/** 给 App 用：判断本 tab 是否有进行中状态（之后可在 tab 标签上加点） */
export function hasActivePlay(): boolean {
  return cachedState !== null && cachedState.mode === 'playing'
}

export function PlayPage() {
  const [state, setStateRaw] = useState<PlayState>(
    () => cachedState ?? freshState(DEFAULT_SETTINGS),
  )
  // 用 ref 镜像 state.moves，避免 AI 异步回应里读到旧 closure
  const movesRef = useRef<PlayedMove[]>([])
  movesRef.current = state.moves

  // 任何 state 更新都同步进 module 缓存
  const setState = (
    updater: PlayState | ((prev: PlayState) => PlayState),
  ): void => {
    setStateRaw((prev) => {
      const next =
        typeof updater === 'function'
          ? (updater as (p: PlayState) => PlayState)(prev)
          : updater
      cachedState = next
      return next
    })
  }

  // 谁该走 = moves.length 偶数 → 黑；奇数 → 白
  const toPlay: Color = state.moves.length % 2 === 0 ? 'B' : 'W'
  const aiColor: Color = state.settings.humanColor === 'B' ? 'W' : 'B'
  const isAiTurn = state.mode === 'playing' && toPlay === aiColor

  // 进入 playing 模式后，如果 AI 该先手（人选白），自动让 AI 走第 1 手
  useEffect(() => {
    if (state.mode === 'playing' && isAiTurn && !state.aiThinking) {
      void requestAiMove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.mode, state.moves.length, state.aiThinking])

  const start = (settings: Settings): void => {
    setState({ ...freshState(settings), mode: 'playing' })
  }

  const reset = (): void => {
    setState(freshState(state.settings))
  }

  const requestAiMove = async (): Promise<void> => {
    setState((s) => ({ ...s, aiThinking: true }))
    try {
      const moves: KatagoMove[] = movesRef.current
        .map((m): KatagoMove => [m.color, m.gtp])
      const r = await window.goa.katago.pickMove({
        moves,
        rules: 'tromp-taylor',
        komi: state.settings.komi,
        boardXSize: BOARD_SIZE,
        boardYSize: BOARD_SIZE,
        strength: state.settings.strength,
      })
      applyMove(aiColor, r.move, r.blackWinrate)
    } catch (e) {
      console.error('[PlayPage] AI pickMove failed:', e)
      setState((s) => ({
        ...s,
        aiThinking: false,
        mode: 'finished',
        endReason: 'AI 出错：' + (e as Error).message,
      }))
    }
  }

  const applyMove = (
    color: Color,
    gtp: string,
    blackWinrate: number | null,
  ): void => {
    setState((s) => {
      const isPass = gtp.toLowerCase() === 'pass'
      const point = isPass ? null : safeGtpToXy(gtp, BOARD_SIZE)
      let nextBoard = s.board
      if (point !== null) {
        const sign: Sign = color === 'B' ? BLACK : WHITE
        const r = playMove(s.board, sign, [point.x, point.y])
        nextBoard = r.board
      }
      const moveEntry: PlayedMove = { color, gtp, point }
      const nextMoves = [...s.moves, moveEntry]

      // 双 pass = 终局
      const finished = isPass && s.lastWasPass
      return {
        ...s,
        moves: nextMoves,
        board: nextBoard,
        aiThinking: false,
        lastBlackWinrate: blackWinrate,
        lastWasPass: isPass,
        mode: finished ? 'finished' : s.mode,
        endReason: finished ? '双 pass，对局结束' : s.endReason,
      }
    })
  }

  const onBoardClick = ([x, y]: [number, number]): void => {
    if (state.mode !== 'playing' || isAiTurn || state.aiThinking) return
    if (state.board[y]?.[x] !== 0) return // 占用点
    const gtp = xyToGtp({ x, y }, BOARD_SIZE)
    applyMove(state.settings.humanColor, gtp, null)
  }

  const onHumanPass = (): void => {
    if (state.mode !== 'playing' || isAiTurn || state.aiThinking) return
    applyMove(state.settings.humanColor, 'pass', null)
  }

  const onResign = (): void => {
    if (state.mode !== 'playing') return
    setState((s) => ({
      ...s,
      mode: 'finished',
      endReason: `${s.settings.humanColor === 'B' ? '黑' : '白'} 认输`,
    }))
  }

  const onUndo = (): void => {
    if (state.mode !== 'playing' || state.moves.length === 0 || state.aiThinking)
      return
    // 一次悔两手：把 AI 上一手 + 人最后一手都撤掉
    const undoCount = isAiTurn || state.moves.length < 2 ? 1 : 2
    setState((s) => {
      // 重建棋盘到 moves[0..len-undoCount]
      const newMoves = s.moves.slice(0, s.moves.length - undoCount)
      let board = createBoard(BOARD_SIZE)
      for (const m of newMoves) {
        if (m.point !== null) {
          const sign: Sign = m.color === 'B' ? BLACK : WHITE
          board = playMove(board, sign, [m.point.x, m.point.y]).board
        }
      }
      return { ...s, moves: newMoves, board, lastWasPass: false }
    })
  }

  const exportSgf = (): void => {
    const sgf = movesToSgf(state.moves, state.settings.komi, state.settings.humanColor)
    void navigator.clipboard
      .writeText(sgf)
      .then(() => alert('SGF 已复制到剪贴板'))
      .catch(() => alert('复制失败：\n\n' + sgf))
  }

  const lastMove = useMemo(() => {
    for (let i = state.moves.length - 1; i >= 0; i--) {
      const m = state.moves[i]!
      if (m.point !== null) return m.point
    }
    return null
  }, [state.moves])

  return (
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_22rem] h-full min-h-0">
      <section class="flex flex-col min-h-0">
        <div class="border-b border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-2 shrink-0 flex items-center gap-3 flex-wrap">
          <span class="text-sm text-stone-700 dark:text-stone-200">
            {state.mode === 'setup' && '准备开始陪练'}
            {state.mode === 'playing' &&
              (isAiTurn
                ? state.aiThinking
                  ? `KataGo 思考中…`
                  : '等 AI 走子'
                : `轮到你（${state.settings.humanColor === 'B' ? '黑' : '白'}）`)}
            {state.mode === 'finished' && (state.endReason ?? '对局结束')}
          </span>
          {state.lastBlackWinrate !== null && (
            <span class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 tabular-nums">
              黑胜率 {(state.lastBlackWinrate * 100).toFixed(1)}%
            </span>
          )}
          <span class="text-xs text-stone-400 dark:text-stone-500">第 {state.moves.length} 手</span>
        </div>

        <div
          class="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden"
          style="container-type: size"
        >
          <div
            class="aspect-square"
            style="width: min(100cqw, 100cqh); max-width: 720px; max-height: 720px"
          >
            <Goban
              signMap={state.board}
              {...(lastMove !== null ? { lastMove } : {})}
              {...(state.mode === 'playing' && !isAiTurn && !state.aiThinking
                ? { onVertexClick: onBoardClick }
                : {})}
              busy={state.aiThinking}
            />
          </div>
        </div>
      </section>

      <aside class="border-l border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 text-sm overflow-auto min-h-0 space-y-4">
        {state.mode === 'setup' ? (
          <SetupForm initial={state.settings} onStart={start} />
        ) : (
          <PlayingPanel
            state={state}
            onPass={onHumanPass}
            onResign={onResign}
            onUndo={onUndo}
            onReset={reset}
            onExportSgf={exportSgf}
          />
        )}
      </aside>
    </div>
  )
}

function SetupForm(props: {
  initial: Settings
  onStart: (s: Settings) => void
}) {
  const [s, setS] = useState<Settings>(props.initial)
  return (
    <div class="space-y-3">
      <h2 class="font-medium text-stone-700 dark:text-stone-200">陪练设置</h2>
      <div>
        <label class="block text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">执子</label>
        <div class="flex gap-2">
          {(['B', 'W'] as const).map((c) => (
            <button
              class={`px-3 py-1.5 rounded text-sm border ${
                s.humanColor === c
                  ? 'bg-stone-800 text-white border-stone-800'
                  : 'border-stone-300 dark:border-stone-600 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`}
              onClick={() => setS({ ...s, humanColor: c })}
            >
              {c === 'B' ? '黑（先行）' : '白（后行）'}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label class="block text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">AI 棋力</label>
        <div class="flex flex-col gap-1">
          {(Object.keys(STRENGTH_LABELS) as Strength[]).map((k) => (
            <label class="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="strength"
                checked={s.strength === k}
                onChange={() => setS({ ...s, strength: k })}
              />
              {STRENGTH_LABELS[k]}
            </label>
          ))}
        </div>
        <p class="text-xs text-stone-400 dark:text-stone-500 mt-1">
          eigen 后端走 CPU；强档每手等 5~10 秒。
        </p>
      </div>
      <div>
        <label class="block text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">贴目</label>
        <input
          type="number"
          step="0.5"
          value={s.komi}
          class="w-24 px-2 py-1 border border-stone-300 rounded text-sm"
          onInput={(e) =>
            setS({
              ...s,
              komi: Number.parseFloat((e.target as HTMLInputElement).value) || 0,
            })
          }
        />
      </div>
      <button
        class="w-full px-3 py-2 rounded bg-emerald-700 text-white text-sm hover:bg-emerald-600"
        onClick={() => props.onStart(s)}
      >
        开始
      </button>
    </div>
  )
}

function PlayingPanel(props: {
  state: PlayState
  onPass: () => void
  onResign: () => void
  onUndo: () => void
  onReset: () => void
  onExportSgf: () => void
}) {
  const { state } = props
  const passive = state.mode !== 'playing'

  return (
    <div class="space-y-3">
      <h2 class="font-medium text-stone-700 dark:text-stone-200">对局</h2>
      <p class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500">
        {state.settings.humanColor === 'B' ? '你执黑' : '你执白'} ·{' '}
        {STRENGTH_LABELS[state.settings.strength]} · 贴目 {state.settings.komi}
      </p>
      <div class="grid grid-cols-2 gap-2">
        <button
          disabled={passive || state.aiThinking}
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-40"
          onClick={props.onPass}
        >
          停一手
        </button>
        <button
          disabled={passive}
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-40"
          onClick={props.onResign}
        >
          认输
        </button>
        <button
          disabled={passive || state.moves.length === 0 || state.aiThinking}
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-40"
          onClick={props.onUndo}
        >
          悔棋
        </button>
        <button
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700"
          onClick={props.onReset}
        >
          重新设置
        </button>
      </div>
      <button
        disabled={state.moves.length === 0}
        class="w-full px-3 py-2 rounded bg-stone-800 text-white text-sm hover:bg-stone-700 disabled:bg-stone-400"
        onClick={props.onExportSgf}
      >
        复制 SGF 到剪贴板
      </button>
      <MoveList moves={state.moves} />
    </div>
  )
}

function MoveList(props: { moves: PlayedMove[] }) {
  if (props.moves.length === 0) return null
  return (
    <div>
      <p class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-1">手数</p>
      <ol class="text-xs grid grid-cols-2 gap-x-2 gap-y-0.5 max-h-48 overflow-auto">
        {props.moves.map((m, i) => (
          <li class="tabular-nums">
            {i + 1}. {m.color === 'B' ? '●' : '○'} {m.gtp}
          </li>
        ))}
      </ol>
    </div>
  )
}

function safeGtpToXy(gtp: string, size: number): { x: number; y: number } | null {
  try {
    return gtpToXy(gtp, size)
  } catch {
    return null
  }
}

/** 极简 SGF 序列化（够用：导出后能在 sabaki / OGS 打开） */
function movesToSgf(
  moves: PlayedMove[],
  komi: number,
  humanColor: Color,
): string {
  const head = `(;FF[4]GM[1]SZ[19]KM[${komi}]PB[${humanColor === 'B' ? 'You' : 'KataGo (goa)'}]PW[${humanColor === 'W' ? 'You' : 'KataGo (goa)'}]AP[goa]`
  const body = moves
    .map((m) => {
      if (m.point === null) return `;${m.color}[]`
      const cx = SGF_CHARS[m.point.x]
      const cy = SGF_CHARS[m.point.y]
      return `;${m.color}[${cx}${cy}]`
    })
    .join('')
  return head + body + ')'
}

const SGF_CHARS = 'abcdefghijklmnopqrstuvwxyz'
