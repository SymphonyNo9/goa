// KataGo backend 类型在 @goa/assets 与 @goa/core 都需要用到。
// 此处独立声明一份，避免 core 反向依赖 assets。
export type KatagoBackend =
  | 'opencl'
  | 'eigen'
  | 'metal'
  | 'cuda12'
  | 'trt10'
