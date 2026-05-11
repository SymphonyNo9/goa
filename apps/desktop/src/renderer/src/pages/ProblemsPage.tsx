// 出题与练习页：
//   左侧题目列表 / 右上设置区 / 棋盘正中
//
// 校验：
//   1. 解析 setupSgf 拿初始 board + setup
//   2. 用户点棋盘 → 若命中 problem.correctMoves 任一 → 正确
//   3. 否则调 KataGo queryPosition 拿候选 → 提示"您下 X，引擎更喜欢 Y"

import { useEffect, useMemo, useState } from 'preact/hooks'
import {
  BLACK,
  WHITE,
  createBoard,
  playMove,
  xyToGtp,
  type Color,
  type Move as KatagoMove,
  type ParsedSgfGame,
  type Sign,
  type SignMap,
} from '@goa/core'
import { Goban } from '../components/Goban'
import { PROBLEMS, type Problem } from '../data/problems'

interface AttemptState {
  selectedId: string
  game: ParsedSgfGame | null
  /** 棋盘当前状态（含初始 setup + 用户尝试） */
  board: SignMap
  /** 用户尝试落子的 XY（最近一次） */
  lastTry: { x: number; y: number } | null
  /** 校验结果 */
  feedback: Feedback | null
  verifying: boolean
}

type Feedback =
  | { kind: 'correct'; message: string }
  | { kind: 'wrong'; message: string; engineSuggestion: string | null }
  | { kind: 'engine-error'; message: string }

// Module-level 缓存：切 tab 不丢正在做的题（包括所选题、棋盘上已尝试的子、最近反馈）
const cache: {
  selectedId: string
  attempt: AttemptState | null
  showSolution: boolean
} = {
  selectedId: PROBLEMS[0]!.id,
  attempt: null,
  showSolution: false,
}

/** 给 App 用：判断本 tab 是否有进行中（已点过棋盘、有反馈） */
export function hasActiveProblem(): boolean {
  return cache.attempt !== null && cache.attempt.lastTry !== null
}

export function ProblemsPage() {
  const [selectedId, setSelectedIdRaw] = useState<string>(cache.selectedId)
  const problem = useMemo(
    () => PROBLEMS.find((p) => p.id === selectedId) ?? PROBLEMS[0]!,
    [selectedId],
  )

  const setSelectedId = (id: string): void => {
    cache.selectedId = id
    setSelectedIdRaw(id)
  }

  const [attempt, setAttemptRaw] = useState<AttemptState>(
    () =>
      cache.attempt ?? {
        selectedId,
        game: null,
        board: createBoard(19),
        lastTry: null,
        feedback: null,
        verifying: false,
      },
  )
  const setAttempt = (
    updater: AttemptState | ((prev: AttemptState) => AttemptState),
  ): void => {
    setAttemptRaw((prev) => {
      const next =
        typeof updater === 'function'
          ? (updater as (p: AttemptState) => AttemptState)(prev)
          : updater
      cache.attempt = next
      return next
    })
  }

  const [showSolution, setShowSolutionRaw] = useState(cache.showSolution)
  const setShowSolution = (
    updater: boolean | ((prev: boolean) => boolean),
  ): void => {
    setShowSolutionRaw((prev) => {
      const next =
        typeof updater === 'function'
          ? (updater as (p: boolean) => boolean)(prev)
          : updater
      cache.showSolution = next
      return next
    })
  }

  // 切题：解析 SGF → 设置 board。但若 cache 里已经有这道题的进行中状态
  // （selectedId 一致且 game 已加载），直接复用，避免覆盖用户已点过的子。
  useEffect(() => {
    if (attempt.selectedId === problem.id && attempt.game !== null) return
    void (async () => {
      const games = await window.goa.sgf.parseText(problem.setupSgf)
      const g = games[0] ?? null
      const board = applyInitialSetup(g)
      setAttempt({
        selectedId: problem.id,
        game: g,
        board,
        lastTry: null,
        feedback: null,
        verifying: false,
      })
      setShowSolution(false)
    })()
    // 故意只依赖 problem.id；attempt 自管，不要让它的变化重新触发加载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem.id])

  const onClick = async ([x, y]: [number, number]): Promise<void> => {
    if (attempt.verifying || attempt.board[y]?.[x] !== 0) return
    const sign: Sign = problem.toPlay === 'B' ? BLACK : WHITE
    const r = playMove(attempt.board, sign, [x, y])

    // 先做"是否命中正解"的硬校验
    const matched = problem.correctMoves.some((m) => m.x === x && m.y === y)
    if (matched) {
      setAttempt((s) => ({
        ...s,
        board: r.board,
        lastTry: { x, y },
        feedback: {
          kind: 'correct',
          message: '✓ 正确！' + (problem.solution ? ' ' + problem.solution : ''),
        },
        verifying: false,
      }))
      return
    }

    // 没命中：先把用户的尝试上盘，标 wrong；同时发 KataGo 查询拿建议
    setAttempt((s) => ({
      ...s,
      board: r.board,
      lastTry: { x, y },
      verifying: true,
      feedback: { kind: 'wrong', message: '✗ 再试试', engineSuggestion: null },
    }))

    try {
      // 重建 moves 列表给 KataGo（setup → 用户这一手之前的状态 + 用户这一手）
      const setupMoves = setupAsMoves(attempt.game)
      const moves: KatagoMove[] = [...setupMoves]
      const tried = window.goa.katago.queryPosition(
        {
          moves,
          rules: 'tromp-taylor',
          komi: 7.5,
          boardXSize: attempt.game?.boardSize.width ?? 19,
          boardYSize: attempt.game?.boardSize.height ?? 19,
        },
        { maxVisits: 32 },
      )
      const resp = await tried
      const top = resp.moveInfos[0]
      const suggestion = top !== undefined ? top.move : null
      setAttempt((s) => ({
        ...s,
        verifying: false,
        feedback: {
          kind: 'wrong',
          message: '✗ 再试试',
          engineSuggestion: suggestion,
        },
      }))
    } catch (e) {
      setAttempt((s) => ({
        ...s,
        verifying: false,
        feedback: {
          kind: 'engine-error',
          message: 'KataGo 校验失败：' + (e as Error).message,
        },
      }))
    }
  }

  const reset = (): void => {
    const board = applyInitialSetup(attempt.game)
    setAttempt((s) => ({
      ...s,
      board,
      lastTry: null,
      feedback: null,
    }))
  }

  return (
    <div class="grid grid-cols-1 lg:grid-cols-[14rem_1fr_22rem] h-full min-h-0">
      {/* 左：题目列表 */}
      <aside class="border-r border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-3 overflow-auto min-h-0">
        <h2 class="text-xs font-medium text-stone-500 dark:text-stone-400 dark:text-stone-500 mb-2 uppercase">题目</h2>
        <ul class="space-y-1">
          {PROBLEMS.map((p) => (
            <li>
              <button
                class={`w-full text-left px-2 py-1.5 rounded text-sm border ${
                  p.id === problem.id
                    ? 'bg-stone-800 text-white border-stone-800'
                    : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`}
                onClick={() => setSelectedId(p.id)}
              >
                <div class="font-medium">{p.title}</div>
                <div
                  class={`text-xs ${
                    p.id === problem.id ? 'text-stone-300' : 'text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {p.difficulty}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* 中：棋盘 */}
      <section class="flex flex-col min-h-0">
        <div class="border-b border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-2 shrink-0 flex items-center justify-between">
          <span class="text-sm text-stone-700 dark:text-stone-200">
            {problem.title} · 轮 {problem.toPlay === 'B' ? '黑' : '白'} 走
          </span>
          {attempt.verifying && (
            <span class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500">校验中…</span>
          )}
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
              signMap={attempt.board}
              {...(attempt.lastTry !== null ? { lastMove: attempt.lastTry } : {})}
              onVertexClick={onClick}
              busy={attempt.verifying}
            />
          </div>
        </div>
      </section>

      {/* 右：提示与反馈 */}
      <aside class="border-l border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 text-sm overflow-auto min-h-0 space-y-3">
        <h2 class="font-medium text-stone-700 dark:text-stone-200">{problem.title}</h2>
        <div class="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500">{problem.difficulty}</div>
        <p class="text-xs text-stone-700 dark:text-stone-200">{problem.hint}</p>

        {attempt.feedback !== null && (
          <Feedback feedback={attempt.feedback} />
        )}

        <div class="grid grid-cols-2 gap-2">
          <button
            class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700"
            onClick={reset}
          >
            重置题目
          </button>
          <button
            class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700"
            onClick={() => setShowSolution((s) => !s)}
          >
            {showSolution ? '收起答案' : '看答案'}
          </button>
        </div>
        {showSolution && (
          <div class="text-xs text-stone-700 dark:text-stone-200 bg-amber-50 border border-amber-200 rounded p-2 whitespace-pre-wrap">
            <div class="font-medium mb-1">参考答案</div>
            <div>正确点位：{problem.correctMoves.map(xy => xyToGtp(xy, 19)).join(' / ')}</div>
            <div class="mt-1">{problem.solution}</div>
          </div>
        )}
      </aside>
    </div>
  )
}

function Feedback(props: { feedback: Feedback }) {
  const f = props.feedback
  if (f.kind === 'correct') {
    return (
      <div class="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded p-2">
        {f.message}
      </div>
    )
  }
  if (f.kind === 'wrong') {
    return (
      <div class="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded p-2">
        {f.message}
        {f.engineSuggestion !== null && (
          <span class="block text-stone-600 mt-1">
            引擎更喜欢：{f.engineSuggestion}
          </span>
        )}
      </div>
    )
  }
  return (
    <div class="text-xs text-stone-700 dark:text-stone-200 bg-stone-100 border border-stone-200 rounded p-2">
      {f.message}
    </div>
  )
}

function applyInitialSetup(game: ParsedSgfGame | null): SignMap {
  const w = game?.boardSize.width ?? 19
  const h = game?.boardSize.height ?? w
  const board = createBoard(w, h)
  if (game === null) return board
  for (const p of game.setup.black) board[p.y]![p.x] = BLACK
  for (const p of game.setup.white) board[p.y]![p.x] = WHITE
  for (const p of game.setup.empty) board[p.y]![p.x] = 0
  return board
}

/** 把 setup 转成"假装是已下手"的 KataGoMove[]，给 queryPosition 用 */
function setupAsMoves(game: ParsedSgfGame | null): KatagoMove[] {
  if (game === null) return []
  const w = game.boardSize.width
  const moves: KatagoMove[] = []
  for (const p of game.setup.black) {
    moves.push(['B' as Color, xyToGtp(p, w)])
  }
  for (const p of game.setup.white) {
    moves.push(['W' as Color, xyToGtp(p, w)])
  }
  return moves
}
