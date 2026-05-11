// AnalysisEngine 协议端到端自检（用 mock-engine.mjs 替代真实 KataGo）。
//
//   pnpm -C packages/core exec tsx src/katago/__test__/analysis.smoke.mts

import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { AnalysisEngine, AnalysisEngineError } from '../index.js'
import type { AnalysisQuery } from '../index.js'

const here = dirname(fileURLToPath(import.meta.url))
const mockEngine = join(here, 'mock-engine.mjs')

const engine = new AnalysisEngine({
  binaryPath: process.execPath,
  args: [mockEngine],
  onStderrLine: (l) => console.error('[stderr]', l),
})

let exitCode = 0
const expect = (label: string, cond: boolean, detail = ''): void => {
  if (cond) {
    console.log(`✓ ${label}`)
  } else {
    console.error(`✗ ${label}${detail ? ` — ${detail}` : ''}`)
    exitCode = 1
  }
}

await engine.start()

// 1) version 特殊查询
const v = await engine.queryVersion('q-version')
expect(
  '1. queryVersion → mock-1.0',
  v.version === 'mock-1.0' && v.id === 'q-version',
)

// 2) 单回合 analyze（默认只分析最后一手）
const single: AnalysisQuery = {
  id: 'q-single',
  moves: [
    ['B', 'Q4'],
    ['W', 'D4'],
  ],
  rules: 'tromp-taylor',
  komi: 7.5,
  boardXSize: 19,
  boardYSize: 19,
  maxVisits: 100,
}
const r1 = await engine.analyze(single)
expect('2a. single response.id 匹配', r1.id === 'q-single')
expect('2b. turnNumber === moves.length(2)', r1.turnNumber === 2)
expect('2c. 至少 1 个 moveInfo', r1.moveInfos.length >= 1)
expect(
  '2d. moveInfos[0].pv 是字符串数组',
  Array.isArray(r1.moveInfos[0]?.pv),
)

// 3) 多回合 analyzeAll
const multi: AnalysisQuery = {
  id: 'q-multi',
  moves: [
    ['B', 'Q4'],
    ['W', 'D4'],
    ['B', 'Q16'],
    ['W', 'D16'],
  ],
  rules: 'chinese',
  komi: 7.5,
  boardXSize: 19,
  boardYSize: 19,
  analyzeTurns: [1, 3],
  maxVisits: 100,
}
const all = await engine.analyzeAll(multi)
expect('3a. analyzeAll 返回 2 条', all.length === 2)
expect(
  '3b. 两条对应 turnNumber 1 和 3',
  all.map((r) => r.turnNumber).join(',') === '1,3',
)

// 4) 中间报告（reportDuringSearchEvery）
const updates: number[] = []
const stream: AnalysisQuery = {
  id: 'q-stream',
  moves: [['B', 'Q4']],
  rules: 'tromp-taylor',
  komi: 7.5,
  boardXSize: 19,
  boardYSize: 19,
  reportDuringSearchEvery: 0.5,
  maxVisits: 100,
}
const streamResp = await engine.analyzeAll(stream, (r) => {
  updates.push(r.moveInfos[0]?.visits ?? -1)
})
expect('4a. 中间报告 onUpdate 被调用 1 次', updates.length === 1)
expect(
  '4b. 中间访问数 < final 访问数',
  (updates[0] ?? 0) < (streamResp[0]?.moveInfos[0]?.visits ?? 0),
)

// 5) 错误响应（mock 在 move 顶点为 'BAD' 时返回 error）
let caught: Error | null = null
try {
  await engine.analyze({
    id: 'q-err',
    moves: [['B', 'BAD']],
    rules: 'tromp-taylor',
    komi: 7.5,
    boardXSize: 19,
    boardYSize: 19,
  })
} catch (e) {
  caught = e as Error
}
expect(
  '5. error 响应被转成 AnalysisEngineError',
  caught instanceof AnalysisEngineError &&
    /bad move/.test(caught.message),
)

await engine.stop()
process.exit(exitCode)
