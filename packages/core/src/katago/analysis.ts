// KataGo Analysis Engine 客户端。
//
// 与子进程通信：
//   - 一行 JSON 进 stdin = 一个 query
//   - 一行 JSON 出 stdout = 一个 response
//   - 同 id 的 query 可能产生多个 response（每个 analyzeTurn 各一条；
//     设了 reportDuringSearchEvery 还会有 isDuringSearch=true 的中间报告）
//
// 设计目标：
//   - 不依赖 EventEmitter（Node 类型在 ESM 下用起来麻烦）
//   - 通过 onStderrLine / onExit 回调暴露子进程事件
//   - analyze() 等方法返回 Promise，按 query id 路由
//   - 进程异常退出 → 所有 in-flight Promise reject

import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import type {
  AnalysisQuery,
  AnalysisResponse,
  ActionQuery,
  VersionResponse,
} from './types.js'

export interface AnalysisEngineOptions {
  /** 可执行文件路径（KataGo 二进制 / 测试中可指 'node'） */
  binaryPath: string
  /** 启动参数。默认走 KataGo 的 `analysis -config X -model Y` 模式 */
  args: string[]
  /** stderr 行（一行一条）— KataGo 启动信息 / 警告都在这里 */
  onStderrLine?: (line: string) => void
  /** 子进程意外退出 */
  onExit?: (code: number | null, signal: NodeJS.Signals | null) => void
}

/** 给 KataGo 用的便利构造器 */
export interface KatagoAnalysisOptions {
  binaryPath: string
  modelPath: string
  configPath: string
  extraArgs?: string[]
  onStderrLine?: (line: string) => void
  onExit?: (code: number | null, signal: NodeJS.Signals | null) => void
}

interface PendingQuery {
  /** 还没收到的 final 响应数（按 analyzeTurns.length） */
  remainingTurns: number
  /** 已收到的 final 响应 */
  responses: AnalysisResponse[]
  resolve: (responses: AnalysisResponse[]) => void
  reject: (err: Error) => void
  onUpdate: ((r: AnalysisResponse) => void) | null
}

interface PendingAction<T> {
  resolve: (response: T) => void
  reject: (err: Error) => void
}

export class AnalysisEngineError extends Error {
  override readonly name = 'AnalysisEngineError'
}

export class AnalysisEngine {
  private child: ChildProcessByStdio<Writable, Readable, Readable> | null = null
  private readonly pendingAnalyses = new Map<string, PendingQuery>()
  private readonly pendingActions = new Map<string, PendingAction<unknown>>()
  private startPromise: Promise<void> | null = null
  private exited = false

  constructor(private readonly opts: AnalysisEngineOptions) {}

  /** 用 KataGo 默认参数构造（业务代码常用入口） */
  static forKataGo(o: KatagoAnalysisOptions): AnalysisEngine {
    return new AnalysisEngine({
      binaryPath: o.binaryPath,
      args: [
        'analysis',
        '-config',
        o.configPath,
        '-model',
        o.modelPath,
        ...(o.extraArgs ?? []),
      ],
      ...(o.onStderrLine !== undefined ? { onStderrLine: o.onStderrLine } : {}),
      ...(o.onExit !== undefined ? { onExit: o.onExit } : {}),
    })
  }

  /**
   * 启动子进程。多次调用安全（返回同一个 promise）。
   *
   * 注意：本方法只确保子进程已 spawn，不等待 KataGo "ready" 信号
   * （KataGo 启动时间从几秒到几十秒，取决于权重大小与 GPU 编译）。
   * 第一次 analyze() 调用会一直等到引擎吐出第一条响应为止。
   */
  start(): Promise<void> {
    if (this.startPromise !== null) return this.startPromise
    this.startPromise = this.spawnEngine()
    return this.startPromise
  }

  private spawnEngine(): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.opts.binaryPath, this.opts.args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
      this.child = child as ChildProcessByStdio<Writable, Readable, Readable>

      const stdout = createInterface({ input: child.stdout })
      stdout.on('line', (line) => this.handleStdoutLine(line))

      const stderr = createInterface({ input: child.stderr })
      stderr.on('line', (line) => {
        this.opts.onStderrLine?.(line)
      })

      child.on('error', (err) => {
        this.exited = true
        this.failAllPending(err)
        reject(err)
      })

      child.on('exit', (code, signal) => {
        this.exited = true
        this.failAllPending(
          new AnalysisEngineError(
            `KataGo Analysis Engine 子进程退出（code=${String(code)}, signal=${String(signal)}）`,
          ),
        )
        this.opts.onExit?.(code, signal)
      })

      // spawn 异步成功前没有 'spawn' 事件可监听？ Node 18+ 有 'spawn' 事件
      child.once('spawn', () => resolve())
    })
  }

  private handleStdoutLine(line: string): void {
    if (line.length === 0) return
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(line) as Record<string, unknown>
    } catch (e) {
      this.opts.onStderrLine?.(`[parse-error] ${line}`)
      return
    }
    const id = typeof parsed['id'] === 'string' ? parsed['id'] : null
    if (id === null) {
      this.opts.onStderrLine?.(`[no-id] ${line}`)
      return
    }

    // 错误响应（KataGo 把请求级错误回成 {id, error: "..."}）
    if (typeof parsed['error'] === 'string') {
      const err = new AnalysisEngineError(
        `KataGo error (id=${id}): ${parsed['error']}`,
      )
      const ana = this.pendingAnalyses.get(id)
      if (ana !== undefined) {
        this.pendingAnalyses.delete(id)
        ana.reject(err)
        return
      }
      const act = this.pendingActions.get(id)
      if (act !== undefined) {
        this.pendingActions.delete(id)
        act.reject(err)
        return
      }
      this.opts.onStderrLine?.(`[orphan-error] ${line}`)
      return
    }

    // 特殊动作响应
    const act = this.pendingActions.get(id)
    if (act !== undefined) {
      this.pendingActions.delete(id)
      act.resolve(parsed)
      return
    }

    // 分析响应
    const resp = parsed as unknown as AnalysisResponse
    const pending = this.pendingAnalyses.get(id)
    if (pending === undefined) {
      this.opts.onStderrLine?.(`[unknown-id] ${line.substring(0, 200)}`)
      return
    }
    if (resp.isDuringSearch) {
      pending.onUpdate?.(resp)
      return
    }
    pending.responses.push(resp)
    pending.remainingTurns -= 1
    if (pending.remainingTurns <= 0) {
      this.pendingAnalyses.delete(id)
      pending.resolve(pending.responses)
    }
  }

  /**
   * 分析一个查询，返回所有 final 响应（每个 analyzeTurn 一条）。
   * 若 query.analyzeTurns 未指定，KataGo 默认只分析最后一手 → 返回长度 1。
   */
  analyzeAll(
    query: AnalysisQuery,
    onUpdate?: (r: AnalysisResponse) => void,
  ): Promise<AnalysisResponse[]> {
    if (this.child === null) {
      throw new AnalysisEngineError('engine 未 start()')
    }
    if (this.exited) {
      throw new AnalysisEngineError('engine 已退出')
    }
    const turnsCount = query.analyzeTurns?.length ?? 1
    return new Promise((resolve, reject) => {
      this.pendingAnalyses.set(query.id, {
        remainingTurns: turnsCount,
        responses: [],
        resolve,
        reject,
        onUpdate: onUpdate ?? null,
      })
      this.writeJsonLine(query)
    })
  }

  /** 便利方法：当 analyzeTurns 只有一个时，直接拿到那一条响应 */
  async analyze(query: AnalysisQuery): Promise<AnalysisResponse> {
    const all = await this.analyzeAll(query)
    if (all.length !== 1) {
      throw new AnalysisEngineError(
        `analyze() 期望 1 条响应，实际 ${all.length} 条；多回合请用 analyzeAll()`,
      )
    }
    return all[0] as AnalysisResponse
  }

  /** 查询引擎版本（特殊动作） */
  queryVersion(id = `_version_${Date.now()}`): Promise<VersionResponse> {
    return this.sendAction<VersionResponse>({
      id,
      action: 'query_version',
    })
  }

  /** 清掉 KataGo 内部 NN 缓存（特殊动作；返回 {id} 即视为成功） */
  clearCache(id = `_clear_${Date.now()}`): Promise<{ id: string }> {
    return this.sendAction({ id, action: 'clear_cache' })
  }

  /** 中止某个 in-flight 分析查询 */
  terminate(
    queryId: string,
    id = `_term_${Date.now()}`,
  ): Promise<{ id: string }> {
    return this.sendAction({ id, action: 'terminate', terminateId: queryId })
  }

  private sendAction<T>(action: ActionQuery): Promise<T> {
    if (this.child === null) {
      throw new AnalysisEngineError('engine 未 start()')
    }
    return new Promise<T>((resolve, reject) => {
      this.pendingActions.set(action.id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      })
      this.writeJsonLine(action)
    })
  }

  private writeJsonLine(obj: unknown): void {
    if (this.child === null) {
      throw new AnalysisEngineError('engine 未 start()')
    }
    const line = JSON.stringify(obj) + '\n'
    this.child.stdin.write(line)
  }

  /** 关闭子进程。等待干净退出，失败则强制 kill。 */
  async stop(): Promise<void> {
    if (this.child === null || this.exited) return
    const child = this.child
    return new Promise((resolve) => {
      child.once('exit', () => resolve())
      try {
        child.stdin.end()
      } catch {
        /* ignore */
      }
      // 给 1.5s 自然退出，否则 SIGKILL
      const t = setTimeout(() => {
        try {
          child.kill('SIGKILL')
        } catch {
          /* ignore */
        }
      }, 1500)
      child.once('exit', () => clearTimeout(t))
    })
  }

  private failAllPending(err: Error): void {
    for (const p of this.pendingAnalyses.values()) p.reject(err)
    for (const p of this.pendingActions.values()) p.reject(err)
    this.pendingAnalyses.clear()
    this.pendingActions.clear()
  }
}
