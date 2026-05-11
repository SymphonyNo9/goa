// 真实 KataGo 子进程的 smoke 测试。
//
// 前置：
//   pnpm -C packages/assets cli:install --backend=eigen --no-network
//   pnpm -C packages/assets cli:install --backend=eigen   # 含网络
//
// 跑法：
//   pnpm -C packages/core exec tsx src/katago/__test__/real.smoke.mts
//
// 用 eigen (CPU) 后端 + maxVisits=1，避免 OpenCL 首次启动时长达数分钟的 GPU tuning。
// 即便如此，CPU 加载 b18c384 模型 + 跑 1 个 visit 也要数秒到十几秒。

import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  setCacheRoot,
  ensureKatago,
  ensureNetwork,
} from '@goa/assets'
import { AnalysisEngine, makeAnalysisConfig } from '../index.js'
import type { AnalysisQuery } from '../index.js'

let exitCode = 0
const expect = (label: string, cond: boolean, detail = ''): void => {
  if (cond) {
    console.log(`✓ ${label}`)
  } else {
    console.error(`✗ ${label}${detail ? ` — ${detail}` : ''}`)
    exitCode = 1
  }
}

const cacheRoot = process.env['GOA_ASSETS_CACHE'] ?? join(tmpdir(), 'goa-assets')
await mkdir(cacheRoot, { recursive: true })
setCacheRoot(cacheRoot)

console.log(`[setup] cache: ${cacheRoot}`)
console.log('[setup] 定位 KataGo (eigen) 与默认网络…')

const katago = await ensureKatago({ backend: 'eigen' })
const network = await ensureNetwork()
expect('a. KataGo 二进制就位', katago.binaryPath.endsWith('katago.exe') || katago.binaryPath.endsWith('katago'))
expect('b. 网络权重就位', network.weightsPath.endsWith('.bin.gz'))

const cfgPath = join(tmpdir(), `goa-katago-real-${process.pid}.cfg`)
await writeFile(
  cfgPath,
  makeAnalysisConfig({
    backend: 'eigen',
    // 5 visits 是 CPU 上仍然秒级、又能让 MCTS 真的展开几个候选着手的下限
    maxVisits: 5,
    numAnalysisThreads: 1,
    numSearchThreadsPerAnalysisThread: 1,
    nnMaxBatchSize: 1,
  }),
)
console.log(`[setup] 配置：${cfgPath}`)

const stderrTail: string[] = []
const engine = AnalysisEngine.forKataGo({
  binaryPath: katago.binaryPath,
  modelPath: network.weightsPath,
  configPath: cfgPath,
  onStderrLine: (l) => {
    stderrTail.push(l)
    if (stderrTail.length > 20) stderrTail.shift()
  },
})

console.log('[setup] 启动子进程（CPU 加载 b18c384 模型，可能 5-30s）…')
const t0 = Date.now()
await engine.start()

try {
  // 1) version 查询：等引擎启动+加载完毕
  const v = await engine.queryVersion()
  expect(
    'c. queryVersion 拿到非空 version 字段',
    typeof v.version === 'string' && v.version.length > 0,
    `actual=${JSON.stringify(v.version)}`,
  )
  console.log(`   引擎 version: ${v.version}, git=${v.git_hash ?? '?'}`)
  console.log(`   启动 + 模型加载耗时: ${((Date.now() - t0) / 1000).toFixed(1)}s`)

  // 2) 分析一个空棋盘开局
  const t1 = Date.now()
  const query: AnalysisQuery = {
    id: 'real-1',
    moves: [],
    rules: 'tromp-taylor',
    komi: 7.5,
    boardXSize: 19,
    boardYSize: 19,
    maxVisits: 5,
    includeOwnership: false,
  }
  const r = await engine.analyze(query)
  expect('d. 分析响应 id 匹配', r.id === 'real-1')
  if (r.moveInfos.length === 0) {
    console.error('[debug] response keys:', Object.keys(r))
    console.error('[debug] full response:', JSON.stringify(r).substring(0, 500))
  }
  expect('e. moveInfos 非空', r.moveInfos.length > 0)
  const top = r.moveInfos[0]
  expect('f. 顶手 move 字符串非空', typeof top?.move === 'string' && (top?.move ?? '').length > 0)
  expect(
    'g. winrate 在 [0,1]',
    typeof top?.winrate === 'number' &&
      (top?.winrate ?? -1) >= 0 &&
      (top?.winrate ?? 2) <= 1,
    `actual=${top?.winrate}`,
  )
  expect('h. visits >= 1', (top?.visits ?? 0) >= 1)
  console.log(
    `   首选 ${top?.move}, winrate=${top?.winrate?.toFixed(3)}, scoreLead=${top?.scoreLead?.toFixed(2)}`,
  )
  console.log(`   1-visit 分析耗时: ${((Date.now() - t1) / 1000).toFixed(1)}s`)
} catch (e) {
  exitCode = 1
  console.error('[error]', (e as Error).message)
  console.error('[stderr 末 20 行]')
  for (const l of stderrTail) console.error('   ' + l)
} finally {
  await engine.stop()
}

process.exit(exitCode)
