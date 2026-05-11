// KataGo Analysis Engine 的请求 / 响应类型。
//
// 协议文档：
//   https://github.com/lightvector/KataGo/blob/master/docs/Analysis_Engine.md
//
// 命名遵循 KataGo 原文（preserve camelCase wire format），不做 snake_case 转换。

export type Color = 'B' | 'W'

/** GTP 顶点。坐标如 'Q16'、'A1'，pass 是字面量 'pass' */
export type GtpVertex = string

export type Move = readonly [Color, GtpVertex]

export type Rules =
  | 'tromp-taylor'
  | 'chinese'
  | 'chinese-ogs'
  | 'chinese-kgs'
  | 'japanese'
  | 'korean'
  | 'aga'
  | 'bga'
  | 'new-zealand'
  | 'stone-scoring'

/** 详细规则（Analysis Engine 也支持把规则拆成各 sub-flag，本期不暴露） */
export type RulesSpec = Rules

export interface AnalysisQuery {
  /** 请求标识。用于把响应路由回发起方。建议 UUID。 */
  id: string

  /** 棋谱主线着手 */
  moves: readonly Move[]

  /** 起始放置（让子 / 实验性局面），按颜色分别落子 */
  initialStones?: readonly Move[]

  /** 第 0 手轮到谁。不指定则按规则推断。 */
  initialPlayer?: Color

  rules: RulesSpec
  komi: number
  boardXSize: number
  boardYSize: number

  /**
   * 要分析的回合编号（0..moves.length）。每个回合会单独返回一条响应。
   * 不指定时默认只分析最后一手。
   */
  analyzeTurns?: readonly number[]

  /** MCTS 根节点访问数上限 */
  maxVisits?: number

  /** 把根节点搜索时间限制为 N 秒 */
  maxTime?: number

  /**
   * 在搜索过程中，每隔多少秒发一次 isDuringSearch=true 的中间结果。
   * 0/不设 表示不发中间结果。
   */
  reportDuringSearchEvery?: number

  /** 让响应附带 ownership map（每点的归属概率） */
  includeOwnership?: boolean

  /** 让每个 moveInfo 附带 PV 沿线各点 visits */
  includePVVisits?: boolean

  /** 让每个 moveInfo 附带其搜索后子树的 ownership */
  includeMovesOwnership?: boolean

  /** 让响应附带 policy（神经网络原始策略概率） */
  includePolicy?: boolean

  /** 是否禁止 KataGo 主动 pass（学习场景常用） */
  avoidPass?: boolean

  /** 是否给根节点宽搜噪声（探索更多候选） */
  rootPolicyTemperature?: number

  /** 任意 white/black 让分调整等高级字段，用 unknown 兜底 */
  [key: string]: unknown
}

/** 候选着手的分析结果 */
export interface MoveInfo {
  move: GtpVertex
  visits: number
  /** 该手胜率（按 reportAnalysisWinratesAs 决定从谁角度，默认 BLACK） */
  winrate: number
  /** 该手目数领先（同上视角） */
  scoreLead: number
  scoreMean: number
  scoreStdev: number
  prior: number
  /** 胜率 lower confidence bound */
  lcb: number
  utility: number
  utilityLcb: number
  /** 在所有候选中的排名（0=最佳） */
  order: number
  /** 该手主变化（principal variation），从该手起 */
  pv: GtpVertex[]
  pvVisits?: number[]
  edgeVisits?: number
  weight?: number
  /** 包含 includeMovesOwnership 时存在；长度 = boardXSize × boardYSize */
  ownership?: number[]
}

export interface RootInfo {
  visits: number
  winrate: number
  scoreLead: number
  scoreMean: number
  scoreStdev: number
  utility: number
  /** 当前轮到 'B' 还是 'W' */
  currentPlayer?: Color
  /** 谁刚下了上一手 */
  previousPlayer?: Color
  rawStWrError?: number
  rawStScoreError?: number
}

export interface AnalysisResponse {
  id: string
  /** 中间报告 vs 最终结果 */
  isDuringSearch: boolean
  /** 对应 analyzeTurns 中的某一项 */
  turnNumber: number
  moveInfos: MoveInfo[]
  rootInfo: RootInfo
  ownership?: number[]
  policy?: number[]
  /** KataGo 在解析失败时通过 error 字段汇报 */
  error?: string
  /** 非致命警告 */
  warning?: string
}

// 特殊动作查询（非分析）

export interface VersionQuery {
  id: string
  action: 'query_version'
}

export interface ClearCacheQuery {
  id: string
  action: 'clear_cache'
}

export interface TerminateQuery {
  id: string
  action: 'terminate'
  /** 要中止的查询 id */
  terminateId: string
}

export type ActionQuery = VersionQuery | ClearCacheQuery | TerminateQuery

export interface VersionResponse {
  id: string
  version: string
  /** KataGo 内部 git revision */
  git_hash?: string
}
