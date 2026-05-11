// @goa/core/node — Node-only 入口
//
// 渲染层不要 import 这里的任何东西；这些模块用了 child_process / createRequire
// / @sabaki/sgf 的 Node 依赖（iconv-lite 等），在浏览器 bundle 里会报"Module
// externalized for browser compatibility"。
//
// 主进程 / 测试 / CLI 才从这里 import。

export {
  AnalysisEngine,
  AnalysisEngineError,
  type AnalysisEngineOptions,
  type KatagoAnalysisOptions,
} from './katago/analysis.js'

export { parseSgf } from './sgf/parse.js'
