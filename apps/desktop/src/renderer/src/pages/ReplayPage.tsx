import { useEffect, useMemo, useState } from 'preact/hooks'
import { Goban } from '../components/Goban'
import { GameInfoPanel } from '../components/GameInfoPanel'
import { MoveControls } from '../components/MoveControls'
import { SgfImporter } from '../components/SgfImporter'
import type { ParsedSgfGame } from '@goa/core'
import { replayToMove } from '@goa/core'
import { SAMPLE_SGF, SAMPLE_SGF_LABEL } from '../data/sample-sgf'

// Module-level 状态缓存：tab 切走再切回 / preact HMR 时不丢已加载的棋谱。
// 整页刷新（DevTools Ctrl+R / Electron restart）时会清掉，那时由启动自动加载兜底。
const cache: {
  game: ParsedSgfGame | null
  moveIndex: number
  sourceLabel: string
  autoloadAttempted: boolean
} = {
  game: null,
  moveIndex: 0,
  sourceLabel: '（尚未导入棋谱）',
  autoloadAttempted: false,
}

export function ReplayPage() {
  const [game, setGameRaw] = useState<ParsedSgfGame | null>(cache.game)
  const [moveIndex, setMoveIndexRaw] = useState(cache.moveIndex)
  const [error, setError] = useState<string | null>(null)
  const [sourceLabel, setSourceLabelRaw] =
    useState<string>(cache.sourceLabel)

  const setGame = (g: ParsedSgfGame | null): void => {
    cache.game = g
    setGameRaw(g)
  }
  const setMoveIndex = (n: number): void => {
    cache.moveIndex = n
    setMoveIndexRaw(n)
  }
  const setSourceLabel = (s: string): void => {
    cache.sourceLabel = s
    setSourceLabelRaw(s)
  }

  // 首次进入页面且还没有任何棋谱时，自动加载内嵌示例。
  useEffect(() => {
    if (cache.game !== null || cache.autoloadAttempted) return
    cache.autoloadAttempted = true
    window.goa.sgf
      .parseText(SAMPLE_SGF)
      .then((games) => {
        if (games.length > 0) handleGames(games, SAMPLE_SGF_LABEL)
      })
      .catch((e: Error) => {
        console.warn('[ReplayPage] autoload sample failed:', e.message)
      })
  }, [])

  const replay = useMemo(() => {
    if (game === null) return null
    return replayToMove(game, moveIndex)
  }, [game, moveIndex])

  const handleGames = (
    games: ParsedSgfGame[],
    label: string,
  ): void => {
    if (games.length === 0) {
      setError('SGF 解析为 0 局棋谱')
      return
    }
    setError(null)
    const g = games[0]!
    setGame(g)
    // 导入后直接跳到全谱终局，用户立刻看到棋子；想步进回头拖 slider
    setMoveIndex(g.mainLine.length)
    setSourceLabel(
      games.length > 1
        ? `${label}（含 ${games.length} 局，已加载第 1）`
        : label,
    )
  }

  return (
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_22rem] h-full min-h-0">
      <section class="flex flex-col min-h-0">
        <div class="border-b border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-2 shrink-0">
          <SgfImporter onGames={handleGames} onError={setError} />
          <p class="text-xs text-stone-500 dark:text-stone-400 mt-1 truncate">{sourceLabel}</p>
          {error !== null && (
            <p class="text-xs text-red-600 mt-1">{error}</p>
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
              {...(replay !== null ? { signMap: replay.board } : {})}
              {...(replay?.lastMove?.point
                ? { lastMove: replay.lastMove.point }
                : {})}
            />
          </div>
        </div>

        <div class="border-t border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-3 shrink-0">
          <MoveControls
            current={moveIndex}
            total={game?.mainLine.length ?? 0}
            onChange={setMoveIndex}
            disabled={game === null}
          />
        </div>
      </section>

      <aside class="border-l border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 text-sm overflow-auto min-h-0">
        <GameInfoPanel
          game={game}
          replay={replay}
          currentMoveIndex={moveIndex}
          onJumpMove={setMoveIndex}
        />
      </aside>
    </div>
  )
}
