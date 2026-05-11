// 模拟 KataGo Analysis Engine 的最小实现，用于 AnalysisEngine 客户端的协议自检。
// 不需要任何 KataGo 二进制 / 模型权重。
//
// 行为：
//   - 读取 stdin 的每行 JSON
//   - {action:'query_version'} → 回 {id, version: 'mock-1.0', git_hash:'mock'}
//   - {action:'clear_cache'}   → 回 {id}
//   - {action:'terminate'}     → 回 {id}
//   - 其余视为分析请求；按 analyzeTurns（默认 [moves.length]）依次回 final 响应；
//     若 reportDuringSearchEvery > 0，每个 final 响应前先发 1 条 isDuringSearch=true
//   - 特殊：moves 中包含 'BAD' 顶点时回错误响应

import { createInterface } from 'node:readline'

const rl = createInterface({ input: process.stdin })

rl.on('line', (line) => {
  let q
  try {
    q = JSON.parse(line)
  } catch {
    return
  }
  if (typeof q.id !== 'string') return

  if (q.action === 'query_version') {
    out({ id: q.id, version: 'mock-1.0', git_hash: 'mock' })
    return
  }
  if (q.action === 'clear_cache' || q.action === 'terminate') {
    out({ id: q.id })
    return
  }

  if (Array.isArray(q.moves) && q.moves.some((m) => m[1] === 'BAD')) {
    out({ id: q.id, error: 'mock: bad move detected' })
    return
  }

  const turns =
    Array.isArray(q.analyzeTurns) && q.analyzeTurns.length > 0
      ? q.analyzeTurns
      : [Array.isArray(q.moves) ? q.moves.length : 0]

  for (const t of turns) {
    if (typeof q.reportDuringSearchEvery === 'number' && q.reportDuringSearchEvery > 0) {
      out(makeResp(q.id, t, /*duringSearch*/ true))
    }
    out(makeResp(q.id, t, /*duringSearch*/ false))
  }
})

function makeResp(id, turn, duringSearch) {
  return {
    id,
    isDuringSearch: duringSearch,
    turnNumber: turn,
    moveInfos: [
      {
        move: 'Q16',
        visits: duringSearch ? 50 : 100,
        winrate: 0.512,
        scoreLead: 0.3,
        scoreMean: 0.3,
        scoreStdev: 16.2,
        prior: 0.18,
        lcb: 0.41,
        utility: 0.012,
        utilityLcb: -0.022,
        order: 0,
        pv: ['Q16', 'D16'],
      },
    ],
    rootInfo: {
      visits: duringSearch ? 50 : 100,
      winrate: 0.5,
      scoreLead: 0.0,
      scoreMean: 0.0,
      scoreStdev: 16.0,
      utility: 0.0,
      currentPlayer: turn % 2 === 0 ? 'B' : 'W',
    },
  }
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}
