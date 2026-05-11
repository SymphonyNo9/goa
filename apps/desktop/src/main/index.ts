// Electron 主进程的 `electron` 模块由 Electron 运行时 hook 在 CJS require 上：
// 用 createRequire 比 ESM `import 'electron'` 更可靠（后者在 Vite bundle 后 default
// 是 undefined，命名导入又被 cjs-module-lexer 拒绝）。
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import type ElectronType from 'electron'
import {
  detectPlatform,
  setCacheRoot,
  listInstalledKatago,
  listInstalledNetworks,
} from '@goa/assets'
import { parseSgf } from '@goa/core/node'
import {
  summarizeAnalysis,
  type AnalysisQuery,
  type AnalysisResponse,
  type Color,
  type GameAnalysis,
  type GtpVertex,
  type Move as KatagoMove,
  type ParsedSgfGame,
  type Rules,
} from '@goa/core'
import { getSharedEngine, shutdownSharedEngine } from './katago-pool'

const require = createRequire(import.meta.url)
const { app, BrowserWindow, ipcMain, shell, dialog } =
  require('electron') as typeof ElectronType
const __dirname = dirname(fileURLToPath(import.meta.url))

function createMainWindow(): InstanceType<typeof BrowserWindow> {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'goa',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.on('ready-to-show', () => {
    win.show()
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url).catch(() => undefined)
    return { action: 'deny' }
  })

  // electron-vite 会注入此环境变量；dev 模式连开发服务器，prod 加载本地 HTML
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl !== undefined) {
    console.log('[main] loadURL:', devUrl)
    void win.loadURL(devUrl)
    win.webContents.openDevTools({ mode: 'right' })
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[main] did-fail-load:', code, desc, url)
  })

  return win
}

// 业务方传给 katago:* 的查询参数
export interface BoardSpec {
  moves: KatagoMove[]
  rules: Rules
  komi: number
  boardXSize: number
  boardYSize: number
}

export interface PickMoveOptions extends BoardSpec {
  /** 棋力档位：决定 visits 数和是否在 top-K 间采样 */
  strength: 'beginner' | 'amateur' | 'club' | 'strong'
}

export interface PickedMove {
  /** GTP 着手；'pass' 表示 pass */
  move: GtpVertex
  /** 该手胜率（BLACK 视角，0..1） */
  blackWinrate: number
  /** 黑领先目数 */
  blackScoreLead: number
  visits: number
  /** mover 视角下，"该手相对 top-1" 的胜率差（>0 = 比最佳手亏） */
  pickedVsTopWinrateDelta: number
}

function strengthToConfig(
  s: PickMoveOptions['strength'],
): { maxVisits: number; sampleAmongTop: number } {
  switch (s) {
    case 'beginner':
      // 1 visit = 纯 policy net 直觉，无 MCTS；外加 top-3 采样制造昏招
      return { maxVisits: 1, sampleAmongTop: 3 }
    case 'amateur':
      return { maxVisits: 16, sampleAmongTop: 2 }
    case 'club':
      return { maxVisits: 64, sampleAmongTop: 1 }
    case 'strong':
      return { maxVisits: 500, sampleAmongTop: 1 }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('assets:doctor', async () => {
    return {
      platform: detectPlatform(),
      installedKatago: await listInstalledKatago(),
      installedNetworks: await listInstalledNetworks(),
    }
  })

  ipcMain.handle('sgf:openFile', async () => {
    const r = await dialog.showOpenDialog({
      title: '导入 SGF 棋谱',
      properties: ['openFile'],
      filters: [
        { name: 'SGF 棋谱', extensions: ['sgf'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    })
    if (r.canceled || r.filePaths.length === 0) return null
    const path = r.filePaths[0]!
    const content = await readFile(path, 'utf-8')
    try {
      const games = parseSgf(content)
      console.log(
        `[ipc sgf:openFile] ok ${path} → ${games.length} game(s), main-line ${games[0]?.mainLine.length ?? 0} moves`,
      )
      return { path, content, games }
    } catch (e) {
      console.error('[ipc sgf:openFile] parse failed:', (e as Error).message)
      throw e
    }
  })

  ipcMain.handle('sgf:parseText', (_event, text: string) => {
    try {
      const games = parseSgf(text)
      console.log(
        `[ipc sgf:parseText] ok ${text.length} chars → ${games.length} game(s), main-line ${games[0]?.mainLine.length ?? 0} moves`,
      )
      return games
    } catch (e) {
      console.error('[ipc sgf:parseText] parse failed:', (e as Error).message)
      throw e
    }
  })

  ipcMain.handle(
    'katago:analyzeGame',
    async (
      _event,
      game: ParsedSgfGame,
      opts?: { maxVisits?: number },
    ): Promise<GameAnalysis> => {
      const maxVisits = opts?.maxVisits ?? 10
      console.log(
        `[ipc katago:analyzeGame] start: ${game.mainLine.length} moves, maxVisits=${maxVisits}`,
      )
      const t0 = Date.now()

      const { engine, version: engineVersion } = await getSharedEngine()

      const moves: KatagoMove[] = game.mainLine.map(
        (m): KatagoMove => [m.color, m.gtp],
      )
      const analyzeTurns = Array.from(
        { length: game.mainLine.length + 1 },
        (_, i) => i,
      )
      const query: AnalysisQuery = {
        id: `goa-analyze-${Date.now()}`,
        moves,
        rules: 'tromp-taylor',
        komi: game.gameInfo.komi ?? 7.5,
        boardXSize: game.boardSize.width,
        boardYSize: game.boardSize.height,
        analyzeTurns,
        maxVisits,
      }
      const responses: AnalysisResponse[] = await engine.analyzeAll(query)

      const summary = summarizeAnalysis({
        mainLine: game.mainLine,
        responses,
        engineVersion,
        maxVisits,
      })
      console.log(
        `[ipc katago:analyzeGame] done in ${((Date.now() - t0) / 1000).toFixed(1)}s; ${summary.mistakes.length} mistakes`,
      )
      return summary
    },
  )

  // 单个位置的查询：给出当前 moveInfos 之类的细粒度数据。出题校验用。
  ipcMain.handle(
    'katago:queryPosition',
    async (
      _event,
      spec: BoardSpec,
      opts?: { maxVisits?: number },
    ): Promise<AnalysisResponse> => {
      const { engine } = await getSharedEngine()
      const maxVisits = opts?.maxVisits ?? 100
      const query: AnalysisQuery = {
        id: `goa-q-${Date.now()}`,
        moves: spec.moves,
        rules: spec.rules,
        komi: spec.komi,
        boardXSize: spec.boardXSize,
        boardYSize: spec.boardYSize,
        maxVisits,
      }
      return engine.analyze(query)
    },
  )

  // 陪练对弈：根据棋力档挑选下一手
  ipcMain.handle(
    'katago:pickMove',
    async (_event, opts: PickMoveOptions): Promise<PickedMove> => {
      const { engine } = await getSharedEngine()
      const cfg = strengthToConfig(opts.strength)

      const query: AnalysisQuery = {
        id: `goa-play-${Date.now()}`,
        moves: opts.moves,
        rules: opts.rules,
        komi: opts.komi,
        boardXSize: opts.boardXSize,
        boardYSize: opts.boardYSize,
        maxVisits: cfg.maxVisits,
      }
      const r = await engine.analyze(query)

      if (r.moveInfos.length === 0) {
        return {
          move: 'pass',
          blackWinrate: r.rootInfo.winrate,
          blackScoreLead: r.rootInfo.scoreLead,
          visits: 0,
          pickedVsTopWinrateDelta: 0,
        }
      }

      // 按 visits 降序排（KataGo 按 order 排，order=0 是最佳；稳妥起见再排一次）
      const sorted = [...r.moveInfos].sort((a, b) => b.visits - a.visits)
      const top = sorted[0]!
      const pool = sorted.slice(0, Math.min(cfg.sampleAmongTop, sorted.length))

      // 在 pool 里按 visits 加权采样（弱棋力时偶尔下次手 / 三选）
      const weights = pool.map((m) => m.visits + 1)
      const totalW = weights.reduce((a, b) => a + b, 0)
      let pick = totalW * Math.random()
      let chosen = pool[0]!
      for (let i = 0; i < pool.length; i++) {
        pick -= weights[i]!
        if (pick <= 0) {
          chosen = pool[i]!
          break
        }
      }

      // 计算"实下 vs 最佳"在 mover 视角下的胜率差
      // KataGo moveInfo.winrate 是 BLACK 视角；要换成 mover 视角再比
      const mover: Color =
        opts.moves.length === 0
          ? 'B'
          : opts.moves[opts.moves.length - 1]![0] === 'B'
            ? 'W'
            : 'B'
      const moverWr = (blackWr: number): number =>
        mover === 'B' ? blackWr : 1 - blackWr
      const delta = Math.max(0, moverWr(top.winrate) - moverWr(chosen.winrate))

      return {
        move: chosen.move,
        blackWinrate: chosen.winrate,
        blackScoreLead: chosen.scoreLead,
        visits: chosen.visits,
        pickedVsTopWinrateDelta: delta,
      }
    },
  )
}

app.whenReady().then(() => {
  // 资产缓存根（KataGo 二进制 + 网络权重）
  // 优先级：GOA_ASSETS_CACHE 环境变量 > dev 模式默认 tmpdir/goa-assets（与 CLI 一致）
  //         > 打包后默认 userData/assets
  const explicit = process.env['GOA_ASSETS_CACHE']
  const cacheRoot =
    explicit !== undefined && explicit.length > 0
      ? explicit
      : !app.isPackaged
        ? join(tmpdir(), 'goa-assets')
        : join(app.getPath('userData'), 'assets')
  console.log('[main] assets cache root:', cacheRoot)
  setCacheRoot(cacheRoot)

  registerIpcHandlers()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  void shutdownSharedEngine()
})
