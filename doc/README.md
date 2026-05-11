# goa 文档目录

本目录记录各模块的**实现逻辑**与**使用方法**，是对 [`../ARCHITECTURE.md`](../ARCHITECTURE.md) 的细化。

入口：[../Readme.md](../Readme.md) → [../ARCHITECTURE.md](../ARCHITECTURE.md) → 本目录。

## 文档约定

- 一个模块/功能对应一个 `.md` 文件
- 每个文档建议包含：**目的 / 实现要点 / 公开 API / 已知限制 / 待办**
- 修改代码时同步修改对应文档
- 文档面向"半年后回来读这段代码的自己或下一个 LLM" —— 写够 why 和踩坑提示，不要复述显而易见的 what

## 索引

### 工程基建

| 文档 | 范围 |
|---|---|
| [scaffolding.md](scaffolding.md) | monorepo / 构建管线 / 本地开发命令 / @goa/core 双入口 / main 共享引擎 / 6 条踩坑笔记 |
| [asset-management.md](asset-management.md) | KataGo 二进制 + 神经网络的下载、sha256 校验、解压、缓存；macOS brew 探测；CLI |
| [ipc.md](ipc.md) | preload `window.goa` API 总表；6 个 IPC channel 的契约、耗时、错误处理 |
| [ui-state.md](ui-state.md) | 4 个 page 的状态结构；module-level cache 模式；切 tab 不丢东西 |

### 核心运行时

| 文档 | 范围 |
|---|---|
| [katago-client.md](katago-client.md) | `AnalysisEngine` 子进程客户端；spawn / readline / JSON 路由 / 多回合 fan-out / 中间报告 |
| [sgf.md](sgf.md) | SGF FF[4] 解析、三套坐标互转（SGF/XY/GTP）、棋谱回放、最小提子规则 |
| [analysis.md](analysis.md) | 整盘分析数据流（KataGo → summarizeAnalysis → AnalysisPanel）；失误识别 |

### 4 大 P0 场景

| 文档 | 状态 | 范围 |
|---|---|---|
| **复盘** = [analysis.md](analysis.md) | ✅ | ReplayPage + AnalysisPanel + summarizeAnalysis |
| **陪练对弈** = [play.md](play.md) | ✅ | PlayPage 状态机、4 档棋力、悔棋、SGF 导出 |
| **出题练习** = [problems.md](problems.md) | ✅ | 题库格式、6 道内嵌题、KataGo 校验 |
| **知识问答** | 🟡 | 设计已定，待 LLM provider 接入；后续 doc/llm-provider.md |

### 视觉 / 体验

| 文档 | 范围 |
|---|---|
| [theme.md](theme.md) | 暗色模式：3 种模式（light/dark/auto）、Tailwind 4 dark variant、配色映射 |

### 路线图

| 文档 | 范围 |
|---|---|
| [TODO.md](TODO.md) | 已识别但未做的事项；动手前先看 |

## 模块文档与代码的对应关系

```
ARCHITECTURE.md         ←→ 跨模块总体设计
scaffolding.md          ←→ apps/desktop/, packages/, pnpm-workspace.yaml
asset-management.md     ←→ packages/assets/
ipc.md                  ←→ apps/desktop/src/main/index.ts (IPC handlers)
                            apps/desktop/src/preload/index.ts
ui-state.md             ←→ apps/desktop/src/renderer/src/pages/*.tsx
                            apps/desktop/src/renderer/src/App.tsx
katago-client.md        ←→ packages/core/src/katago/
sgf.md                  ←→ packages/core/src/sgf/
                            packages/core/src/board/
analysis.md             ←→ packages/core/src/analysis/
                            apps/desktop/src/renderer/src/components/AnalysisPanel.tsx
                            apps/desktop/src/main/katago-pool.ts
play.md                 ←→ apps/desktop/src/renderer/src/pages/PlayPage.tsx
problems.md             ←→ apps/desktop/src/renderer/src/pages/ProblemsPage.tsx
                            apps/desktop/src/renderer/src/data/problems.ts
theme.md                ←→ apps/desktop/src/renderer/src/theme.ts
                            apps/desktop/src/renderer/src/components/ThemeToggle.tsx
                            apps/desktop/src/renderer/src/index.css (dark variant)
TODO.md                 ←→ （cross-cutting）
```
