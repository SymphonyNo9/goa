// SGF 解析 + 棋盘回放的端到端自检。
//   pnpm -C packages/core exec tsx src/sgf/__test__/parse.smoke.mts

import { parseSgf, replayToMove, sgfVertexToGtp } from '../index.js'
import { BLACK, WHITE, EMPTY } from '../../board/index.js'

let exitCode = 0
const expect = (label: string, cond: boolean, detail = ''): void => {
  if (cond) {
    console.log(`✓ ${label}`)
  } else {
    console.error(`✗ ${label}${detail ? ` — ${detail}` : ''}`)
    exitCode = 1
  }
}

// 1) 基本解析
const small = `(;FF[4]GM[1]SZ[19]KM[7.5]PB[Lee Sedol]PW[AlphaGo]BR[9p]WR[--]RE[W+R]
DT[2016-03-09];B[pd];W[dd];B[qp];W[dq];B[fc])`
const games = parseSgf(small)
expect('1a. 解析出 1 局', games.length === 1)

const g = games[0]!
expect('1b. 棋盘 19×19', g.boardSize.width === 19 && g.boardSize.height === 19)
expect('1c. 黑方 = Lee Sedol', g.gameInfo.black === 'Lee Sedol')
expect('1d. 白方 = AlphaGo', g.gameInfo.white === 'AlphaGo')
expect('1e. 黑段位 = 9p', g.gameInfo.blackRank === '9p')
expect('1f. 结果 = W+R', g.gameInfo.result === 'W+R')
expect('1g. 贴目 = 7.5', g.gameInfo.komi === 7.5)
expect('1h. 主线 5 手', g.mainLine.length === 5)
expect('1i. 第 1 手是黑 Q16(SGF pd)', g.mainLine[0]?.color === 'B' && g.mainLine[0]?.gtp === 'Q16')
expect(
  '1j. 第 4 手是白 D3(SGF dq)',
  g.mainLine[3]?.color === 'W' && g.mainLine[3]?.gtp === 'D3',
)

// 2) 顶点工具自检
expect('2a. sgfVertexToGtp("aa")=A19', sgfVertexToGtp('aa') === 'A19')
expect('2b. sgfVertexToGtp("ss")=T1', sgfVertexToGtp('ss') === 'T1')
expect('2c. sgfVertexToGtp("")=pass', sgfVertexToGtp('') === 'pass')
// 'I' 列被跳过：SGF 列索引 8 → GTP 'J'
expect('2d. SGF 列索引 8 → GTP J', sgfVertexToGtp('ia') === 'J19')

// 3) 回放：推到第 3 手，棋盘上应只有黑、白、黑
const r3 = replayToMove(g, 3)
expect('3a. moveIndex 限位 3', r3.moveIndex === 3)
expect(
  '3b. (15,3)=黑',
  r3.board[3]?.[15] === BLACK,
  `actual=${r3.board[3]?.[15]}`,
)
expect(
  '3c. (3,3)=白',
  r3.board[3]?.[3] === WHITE,
  `actual=${r3.board[3]?.[3]}`,
)
expect(
  '3d. (16,15)=黑',
  r3.board[15]?.[16] === BLACK,
  `actual=${r3.board[15]?.[16]}`,
)
// 第 4 手白下 D3，回放到 3 不应出现
expect(
  '3e. 第 4 手位置 (3,16) 还是空',
  r3.board[16]?.[3] === EMPTY,
)

// 4) 提子回放：构造经典角部提子
//   setup 必须放在 root 节点（v0.1 限制：parser 只读 root 的 AB/AW/AE）
const captureSgf = `(;FF[4]SZ[19]AB[ab][bb][ac][bc][ad][bd]AW[aa][ba][cc];B[ca])`
//  布局（a/b/c 列，1/2/3/4 行）：
//     A B C
//   1 W W .
//   2 B B .
//   3 B B W
//   4 B B .
//   黑下 c1（SGF ca）后：白 (a1)(b1) 一团一气变零气 → 应被提
const cap = parseSgf(captureSgf)[0]!
const after = replayToMove(cap, 1)
expect('4a. 黑下 ca 后，白(0,0) 被提', after.board[0]?.[0] === EMPTY)
expect('4b. 黑下 ca 后，白(1,0) 被提', after.board[0]?.[1] === EMPTY)
// 但白(2,2) 还活着
expect('4c. 白(2,2) 仍在', after.board[2]?.[2] === WHITE)
expect(
  '4d. 提子记录 == 2',
  after.lastCaptures.length === 2,
  `actual=${after.lastCaptures.length}`,
)

// 5) replay 边界保护
const at0 = replayToMove(g, 0)
expect('5a. moveIndex=0 棋盘全空', at0.board.flat().every((s) => s === EMPTY))
const atEnd = replayToMove(g, 999)
expect('5b. moveIndex 超界被夹到 mainLine.length', atEnd.moveIndex === g.mainLine.length)

process.exit(exitCode)
