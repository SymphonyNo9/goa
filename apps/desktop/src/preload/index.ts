import { contextBridge, ipcRenderer } from 'electron'
import type {
  AnalysisResponse,
  GameAnalysis,
  ParsedSgfGame,
} from '@goa/core'
import type { BoardSpec, PickMoveOptions, PickedMove } from '../main/index'

/**
 * 渲染进程通过 window.goa 访问的 API。
 * 所有跨进程调用都必须列在白名单里 —— 不要直接暴露 ipcRenderer。
 */
const api = {
  assets: {
    doctor: () =>
      ipcRenderer.invoke('assets:doctor') as Promise<{
        platform: unknown
        installedKatago: unknown
        installedNetworks: unknown
      }>,
  },
  sgf: {
    /** 弹文件选择器；用户取消返回 null，否则返回解析后的 game[] */
    openFile: () =>
      ipcRenderer.invoke('sgf:openFile') as Promise<
        { path: string; content: string; games: ParsedSgfGame[] } | null
      >,
    /** 把字符串解析为 game[]（粘贴场景） */
    parseText: (text: string) =>
      ipcRenderer.invoke('sgf:parseText', text) as Promise<ParsedSgfGame[]>,
  },
  katago: {
    /**
     * 后台跑一次整盘 KataGo 分析（eigen 后端，CPU）。
     * 200 手以下、maxVisits=10 时大约几十秒。返回逐回合摘要 + 失误榜。
     */
    analyzeGame: (game: ParsedSgfGame, opts?: { maxVisits?: number }) =>
      ipcRenderer.invoke('katago:analyzeGame', game, opts) as Promise<GameAnalysis>,

    /** 单局面查询：拿原始 moveInfos 等细粒度数据。出题校验用。 */
    queryPosition: (spec: BoardSpec, opts?: { maxVisits?: number }) =>
      ipcRenderer.invoke('katago:queryPosition', spec, opts) as Promise<AnalysisResponse>,

    /** 陪练对弈：根据棋力档让 KataGo 挑下一手。 */
    pickMove: (opts: PickMoveOptions) =>
      ipcRenderer.invoke('katago:pickMove', opts) as Promise<PickedMove>,
  },
} as const

export type GoaApi = typeof api

contextBridge.exposeInMainWorld('goa', api)
