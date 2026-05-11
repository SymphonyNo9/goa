// @goa/core/katago — KataGo Analysis Engine 客户端
//
// 详见 doc/katago-client.md

export type { KatagoBackend } from './backend.js'
export {
  AnalysisEngine,
  AnalysisEngineError,
  type AnalysisEngineOptions,
  type KatagoAnalysisOptions,
} from './analysis.js'
export { makeAnalysisConfig, type MakeConfigOptions } from './config.js'
export type {
  AnalysisQuery,
  AnalysisResponse,
  MoveInfo,
  RootInfo,
  Move,
  Color,
  GtpVertex,
  Rules,
  RulesSpec,
  ActionQuery,
  VersionResponse,
} from './types.js'
