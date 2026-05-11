// Main 进程内的 KataGo 引擎单例池：懒启动、跨 IPC 复用、app 退出时清理。
//
// 不在主线程里：
//   - 多查询并发  ← AnalysisEngine 本身按 id 路由 query，可同时收 N 条 query
//   - 多 backend / 多权重 ← 第一期固定 eigen + 默认 b18c384；以后再扩

import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureKatago, ensureNetwork } from '@goa/assets'
import { AnalysisEngine } from '@goa/core/node'
import { makeAnalysisConfig, type KatagoBackend } from '@goa/core'

interface PoolEntry {
  engine: AnalysisEngine
  version: string
  backend: KatagoBackend
}

let pending: Promise<PoolEntry> | null = null
let current: PoolEntry | null = null

/** 共享单例：第一次调用时启动 KataGo，之后直接复用。 */
export async function getSharedEngine(): Promise<PoolEntry> {
  if (current !== null) return current
  if (pending !== null) return pending
  pending = startEngine()
  try {
    current = await pending
    return current
  } finally {
    pending = null
  }
}

async function startEngine(): Promise<PoolEntry> {
  const t0 = Date.now()
  const backend: KatagoBackend = 'eigen'
  const katago = await ensureKatago({ backend })
  const network = await ensureNetwork()

  const cfgPath = join(
    tmpdir(),
    `goa-katago-shared-${process.pid}-${Date.now()}.cfg`,
  )
  await writeFile(
    cfgPath,
    makeAnalysisConfig({
      backend,
      // shared engine 的全局 maxVisits 上限——单条 query 仍然可以传更小的 maxVisits 覆盖。
      maxVisits: 1000,
      numAnalysisThreads: 2,
      numSearchThreadsPerAnalysisThread: 4,
      nnMaxBatchSize: 4,
    }),
  )

  const engine = AnalysisEngine.forKataGo({
    binaryPath: katago.binaryPath,
    modelPath: network.weightsPath,
    configPath: cfgPath,
    onStderrLine: (l) => {
      if (/error|fail|exception/i.test(l)) {
        console.warn('[katago shared stderr]', l)
      }
    },
    onExit: (code) => {
      console.warn(`[katago shared] engine exited code=${String(code)}`)
      // 清掉 current，让下次调用重新 spawn
      if (current?.engine === engine) current = null
    },
  })

  await engine.start()
  const v = await engine.queryVersion()
  console.log(
    `[katago shared] ready in ${((Date.now() - t0) / 1000).toFixed(1)}s; version=${v.version} backend=${backend}`,
  )
  return { engine, version: v.version, backend }
}

/** App 退出时调用。 */
export async function shutdownSharedEngine(): Promise<void> {
  const e = current
  current = null
  if (e !== null) {
    try {
      await e.engine.stop()
    } catch (err) {
      console.warn('[katago shared] stop error:', (err as Error).message)
    }
  }
}
