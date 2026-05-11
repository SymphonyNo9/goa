# KataGo Analysis Engine 客户端

## 目的

封装 KataGo Analysis Engine 子进程通信，让上层（陪练 / 复盘 / 出题）只关心"问什么、得到什么"，不关心 stdin/stdout 字节流和 query 路由。

模块位置：[`packages/core/src/katago/`](../packages/core/src/katago/)。

## 协议背景

KataGo Analysis Engine 启动方式：

```
katago analysis -config <cfg> -model <model.bin.gz>
```

启动后：

- **stdin**：每行一条 JSON 查询
- **stdout**：每行一条 JSON 响应
- **stderr**：日志、警告、启动信息

一个查询可能产生**多条响应**：

| 情况 | 响应数 |
|---|---|
| `analyzeTurns` 未指定 | 1 条（默认分析最后一手） |
| `analyzeTurns: [a, b, c]` | 3 条 final，每条对应一个回合 |
| 设了 `reportDuringSearchEvery: N` | 每个 final 之前还会有若干条 `isDuringSearch: true` 的中间报告 |

所有响应都通过 `id` 字段路由回发起方。客户端要按 `id` 维护 pending 表。

## 类型一览

完整定义见 [`types.ts`](../packages/core/src/katago/types.ts)。核心：

- `AnalysisQuery` —— `id`、`moves`、`rules`、`komi`、`boardXSize/YSize`、可选 `analyzeTurns` / `maxVisits` / `includeOwnership` / `reportDuringSearchEvery`
- `AnalysisResponse` —— `id`、`isDuringSearch`、`turnNumber`、`moveInfos[]`、`rootInfo`、可选 `ownership` / `policy`
- `MoveInfo` —— `move` / `visits` / `winrate` / `scoreLead` / `pv` 等（每个候选着手）
- `RootInfo` —— 当前局面整体评估
- 特殊动作：`query_version` / `clear_cache` / `terminate`

## 公开 API

```ts
import {
  AnalysisEngine,
  AnalysisEngineError,
  makeAnalysisConfig,
} from '@goa/core/katago' // 或 import { katago } from '@goa/core'
```

### 构造与启动

```ts
// 业务方常用：给 KataGo 拼好默认参数
const engine = AnalysisEngine.forKataGo({
  binaryPath: katago.binaryPath,    // 来自 @goa/assets ensureKatago()
  modelPath:  network.weightsPath,  // 来自 @goa/assets ensureNetwork()
  configPath: '/path/to/analysis.cfg',
  onStderrLine: (l) => log.debug('[katago]', l),
  onExit: (code) => log.warn('katago exited', code),
})

await engine.start()
```

### 三种查询方法

```ts
// 单回合（默认行为：分析 moves 列表的最后一手）
const r = await engine.analyze({
  id: crypto.randomUUID(),
  moves: [['B', 'Q4'], ['W', 'D4']],
  rules: 'tromp-taylor', komi: 7.5,
  boardXSize: 19, boardYSize: 19,
  maxVisits: 1000,
})
// r: AnalysisResponse

// 多回合（一次拿到整盘各回合的评估，用于复盘）
const all = await engine.analyzeAll({
  id: crypto.randomUUID(),
  moves: gameMoves,
  rules: 'chinese', komi: 7.5,
  boardXSize: 19, boardYSize: 19,
  analyzeTurns: gameMoves.map((_, i) => i),
  maxVisits: 500,
})
// all: AnalysisResponse[]，长度 = analyzeTurns.length

// 带中间进度（陪练实时点评）
const final = await engine.analyzeAll(
  { ...query, reportDuringSearchEvery: 0.5 },
  (intermediate) => updateBoardOverlay(intermediate),
)
```

### 特殊动作

```ts
const v = await engine.queryVersion()  // 引擎版本
await engine.clearCache()              // 清 NN 缓存
await engine.terminate('q-id-123')     // 中止某个 in-flight 查询
```

### 关闭

```ts
await engine.stop()  // 关闭 stdin → 等待 1.5s → 否则 SIGKILL
```

## 配置生成

KataGo 自带的 `analysis_example.cfg` 有几百行注释，绝大多数键我们不需要碰。`makeAnalysisConfig()` 只输出实际生效的几个键，让默认行为接管其余：

```ts
import { writeFile } from 'node:fs/promises'
import { makeAnalysisConfig } from '@goa/core/katago'

const cfg = makeAnalysisConfig({
  backend: 'opencl',                       // 必填
  maxVisits: 500,                          // 默认 500
  numAnalysisThreads: 1,                   // 单 query 场景给 1 即可
  numSearchThreadsPerAnalysisThread: 8,    // 单 GPU 8 线程
  nnMaxBatchSize: 16,                      // OpenCL 16 / CUDA 64
  // logDir: '/path/to/log',               // 不设则不落盘日志
})
await writeFile(configPath, cfg)
```

需要更精细调优时（例如 `wideRootNoise`、`avoidAnalysisRepetitions`），用户可手写完整 cfg 直接传 `configPath`。

## 错误处理

| 来源 | 表现 |
|---|---|
| 子进程 spawn 失败 | `start()` reject `Error` |
| KataGo 返回 `{id, error: "..."}` | 对应 in-flight `analyze*()` reject `AnalysisEngineError` |
| 子进程退出 | 所有 in-flight 查询 reject，`onExit` 回调被触发 |
| 解析失败的 stdout 行 | 走 `onStderrLine` 回调（前缀 `[parse-error]`） |
| 收到未知 id 的响应 | 走 `onStderrLine` 回调（前缀 `[unknown-id]`），不影响其他查询 |

## 验证

`packages/core/src/katago/__test__/` 提供：

- **`mock-engine.mjs`** —— 不依赖 KataGo 二进制，模拟协议层。处理 `query_version` / `clear_cache` / `terminate` / 单回合 / 多回合 / `reportDuringSearchEvery` / 错误响应。
- **`analysis.smoke.mts`** —— 10 个断言覆盖：版本查询、单回合 id 匹配、turnNumber、多回合 fan-out、中间报告 onUpdate、错误响应转 `AnalysisEngineError`。

跑法：

```powershell
pnpm -C packages/core exec tsx src/katago/__test__/analysis.smoke.mts
```

> **真实 KataGo 端到端**还没接（要先跑 `pnpm -C packages/assets cli:install` 把二进制和权重拉到本地，约 100~500MB）。但 mock 已覆盖所有协议层逻辑，真实跑只是替换 `binaryPath` 和 `args`。

## 与 @goa/assets 的协作

```ts
import { ensureKatago, ensureNetwork, setCacheRoot } from '@goa/assets'
import { app } from 'electron'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { AnalysisEngine, makeAnalysisConfig } from '@goa/core/katago'

setCacheRoot(join(app.getPath('userData'), 'assets'))
const katago = await ensureKatago()           // 自动下载或定位
const network = await ensureNetwork()         // 自动下载

const cfgPath = join(tmpdir(), `goa-katago-${process.pid}.cfg`)
await writeFile(cfgPath, makeAnalysisConfig({ backend: katago.backend }))

const engine = AnalysisEngine.forKataGo({
  binaryPath: katago.binaryPath,
  modelPath:  network.weightsPath,
  configPath: cfgPath,
})
await engine.start()
```

## 仍未做（后续按需补）

- GTP 客户端（`packages/core/src/katago/gtp.ts`）—— 实时对弈才需要 GTP，复盘走 Analysis 即可
- KataGo 启动健康检查（首次 `queryVersion` 超时则重试 / 报错）
- 进程崩溃自动重启策略（目前是"挂了就 reject 全部，由调用方重建 engine"）
- 多 engine pool（同时分析多盘棋的并行场景）
