// 生成最小可用的 KataGo Analysis Engine 配置文件内容。
//
// KataGo 自带的 analysis_example.cfg 有几百行注释；我们这里只写实际生效的几个键，
// 让默认行为接管其余。如果用户需要更精细的调优，可传 customConfigPath 自行覆盖。

import type { KatagoBackend } from './backend.js'

export interface MakeConfigOptions {
  backend: KatagoBackend
  /** 默认 500，相当于业余强豆水平的实时分析量 */
  maxVisits?: number
  /** 同时分析的 query 数。1 即可，多 query 才需调大 */
  numAnalysisThreads?: number
  /** 每个 analysis thread 内 MCTS 搜索线程数 */
  numSearchThreadsPerAnalysisThread?: number
  /** GPU 单批次最大尺寸；OpenCL 默认 16，CUDA/TensorRT 可上 64 */
  nnMaxBatchSize?: number
  /** KataGo 写日志的目录。不指定则不落盘日志 */
  logDir?: string
}

export function makeAnalysisConfig(opts: MakeConfigOptions): string {
  const lines: string[] = []
  const push = (k: string, v: string | number | boolean): void => {
    lines.push(`${k} = ${String(v)}`)
  }

  // ── 日志 ──
  if (opts.logDir !== undefined) {
    push('logDir', opts.logDir)
    push('logAllRequests', false)
    push('logAllResponses', false)
    push('logSearchInfo', false)
  } else {
    push('logToStderr', false)
  }

  // ── 分析参数 ──
  push('reportAnalysisWinratesAs', 'BLACK')
  push('maxVisits', opts.maxVisits ?? 500)
  push('numAnalysisThreads', opts.numAnalysisThreads ?? 1)
  push(
    'numSearchThreadsPerAnalysisThread',
    opts.numSearchThreadsPerAnalysisThread ?? 8,
  )

  // ── 神经网络 backend ──
  push('nnMaxBatchSize', opts.nnMaxBatchSize ?? 16)
  // 让 KataGo 自动按 backend 选择默认设备
  switch (opts.backend) {
    case 'opencl':
      push('openclDeviceToUseThread0', 0)
      break
    case 'cuda12':
    case 'trt10':
      push('cudaDeviceToUseThread0', 0)
      break
    case 'metal':
      push('metalDeviceToUseThread0', 0)
      break
    case 'eigen':
      // 不显式设 numEigenThreadsPerModel；让 KataGo 按系统核数挑默认。
      // 显式设需要 1..1024，'0' 不被接受。
      break
  }

  return lines.join('\n') + '\n'
}
