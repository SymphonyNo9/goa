# goa — 架构设计

> **版本**：v0.1（第一期）
> **状态**：4 大 P0 场景全部实现并跑通；进入完善 / 美化期
> **范围说明**：本文档定义第一期的总体架构与功能范围。任何超出本文档的能力请在新增前先更新本文档（避免文档与代码漂移）。各模块实现细节见 [doc/](doc/)。

---

## 1. 项目目标

构建一个**自托管、跨平台（macOS + Windows）**的围棋（Go / 围棋 / 베도크）学习 AI 助手。

**两条硬约束**：
1. 棋力分析层只用**开源**引擎，不依赖商业围棋 AI 服务。
2. 自然语言教学层使用**开源权重 LLM 的远程 API**（DeepSeek、Qwen、Llama via OpenRouter 等），不锁定单一供应商。

---

## 2. 第一期功能范围（P0）

| 场景 | 实现状态 | 落点 |
|---|---|---|
| **AI 陪练对弈** | ✅ 已实现 | [PlayPage.tsx](apps/desktop/src/renderer/src/pages/PlayPage.tsx) + [doc/play.md](doc/play.md) |
| **复盘** | ✅ 已实现 | [ReplayPage.tsx](apps/desktop/src/renderer/src/pages/ReplayPage.tsx) + [AnalysisPanel.tsx](apps/desktop/src/renderer/src/components/AnalysisPanel.tsx) + [doc/analysis.md](doc/analysis.md) |
| **出题与练习** | ✅ 已实现（6 道内嵌题） | [ProblemsPage.tsx](apps/desktop/src/renderer/src/pages/ProblemsPage.tsx) + [doc/problems.md](doc/problems.md) |
| **知识问答 / 概念讲解** | 🟡 设计已定，待 LLM provider 接入；非 P0 阻塞项 | 后续 doc/llm-provider.md |

**LLM 定位**：核心程序不依赖 LLM 也完整可用（陪练 + 复盘 + 出题 + 暗色模式都已脱离 LLM 跑通）。LLM 是"让结果更好读"的增强层（把 KataGo 给的数字翻成人话讲解、出题讲错因等），后续接入。

**明确不在第一期**（已识别但延后，见 [doc/TODO.md](doc/TODO.md)）：
- 在线棋谱抓取（OGS API / 野狐 / 弈城等）
- KataGo 自生成死活题
- 个性化进度跟踪 / 定制化训练计划
- 多用户 / 同步 / 云端账户
- 移动端 / Web 端发布
- RAG 知识库
- 变化图（branches）导航与编辑
- LLM provider 接入（推后到第二期）

---

## 3. 引擎职责矩阵

| 功能 | KataGo 角色 | LLM 角色 | SGF 角色 |
|---|---|---|---|
| 陪练对弈 | 出着（限 visits 模拟段位）+ 实时评估数据 | 把数据翻成人话点评 | 自动记谱 |
| 复盘 | 整盘 Analysis（一次性批量） | 排序失误并讲解、建议替代下法 | 棋谱导入 |
| 出题 | 验证答案、给出最佳 PV | 题目背景、错因分析 | 题库存储格式 |
| 问答 | 按需验证 LLM 回答中涉及的棋形 | 主答 | 引用现成局面 |

---

## 4. 模块架构（5 层）

```
┌─────────────────────────────────────────────────────────────┐
│  [1] Electron Renderer (UI)                                 │
│      Preact + 棋盘组件 (@sabaki/shudan)                     │
│      路由：陪练 / 复盘 / 题库 / 问答                          │
└────────────────────────┬────────────────────────────────────┘
                         │  IPC (electron preload)
┌────────────────────────▼────────────────────────────────────┐
│  [2] Electron Main (Orchestrator)                           │
│      - 窗口 / 进程生命周期 / 自动更新                          │
│      - LLM Provider 抽象层                                   │
│      - 任务编排：陪练循环、复盘 pipeline、问答管线             │
└────┬──────────────────┬──────────────────┬─────────────────┘
     │ stdin/stdout     │ HTTPS            │ FS / SQLite
┌────▼──────────┐  ┌────▼──────────┐  ┌────▼──────────────┐
│ [3a] KataGo   │  │ [3b] LLM      │  │ [3c] Local Store  │
│  子进程        │  │ Provider API  │  │  - SGF 棋谱库      │
│  Analysis     │  │  (远程)       │  │  - 题库            │
│  Engine (JSON)│  │               │  │  - 对局历史        │
│  GTP (备选)   │  │               │  │  - API key (kc)   │
└───────────────┘  └───────────────┘  └───────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  [4] 共享 TS 库 (packages/core)                              │
│      - SGF 解析/序列化 (@sabaki/sgf)                         │
│      - GTP / Analysis JSON 客户端                           │
│      - 棋盘逻辑（合法落子、提子、ko、score）                  │
│      - LLM prompt 模板 + 输出 schema                         │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  [5] 资产管理子系统（首启动初始化）                            │
│      - 检测平台 → 下载 KataGo 二进制（Win/Mac × 后端）         │
│      - 下载选定的网络权重                                     │
│      - 校验 sha256，缓存到 userData/                          │
└─────────────────────────────────────────────────────────────┘
```

---

## 5. 关键技术选型

| 维度 | 选型 | 理由 |
|---|---|---|
| 包管理 | **pnpm + monorepo (workspaces)** | 主进程/渲染/core 共享类型 |
| 语言 | **TypeScript 全栈** | 棋盘逻辑、SGF、Analysis JSON 强类型受益巨大 |
| Electron 脚手架 | **electron-vite + electron-builder** | Vite HMR + 跨平台打包 |
| 前端框架 | **Preact 10 + Tailwind 4 + Zustand** | `@sabaki/shudan` 原生兼容 Preact；运行时更小；API 与 React hooks 一致；如需用 React 库可 alias `react→preact/compat` |
| 棋盘 UI | **@sabaki/shudan** | 现成 Preact 棋盘，可叠加 KataGo 的 ownership / PV 热力图 |
| SGF 库 | **@sabaki/sgf** | FF[4] 兼容，原生支持变化树 |
| KataGo 默认后端 | **macOS → Metal**；**Windows → OpenCL**；CPU 兜底 → **Eigen** | 用户零配置，无需安装 CUDA |
| KataGo 默认网络 | **`b18c384nbt`** | 学习场景够用，对显存友好；提供 `b28c512` / `b40c768` 升级档 |
| KataGo 通信 | **Analysis Engine (JSON over stdio)** 主，**GTP** 备 | 复盘需要 batching；陪练逐手也用 Analysis 单点查询 |
| LLM provider 抽象 | 自写 `LLMProvider` 接口；首发支持 **DeepSeek / OpenRouter / 智谱 GLM** | 全开源权重托管，可秒切换 |
| API key 存储 | **keytar**（macOS Keychain / Windows Credential Manager） | 不落明文磁盘 |
| 本地数据库 | **better-sqlite3** | 棋谱元数据、题库、用户进度、对局历史 |

---

## 6. 核心数据流

### 6.1 陪练（一手循环）

```
玩家落子 → renderer → main 校验合法性
       → 写入对局 SGF 节点
       → 发 Analysis 单点查询 (visits 按段位调节)
       → KataGo 返回最佳 PV + scoreLead
       → main 决定 AI 着手（按选定段位采样而非取最优）
       → 同时把「玩家上一手 vs 最佳手」差值送 LLM 做点评
       → 返回 renderer 渲染
```

### 6.2 复盘（已实现，无 LLM）

```
导入 SGF / 粘贴 / 启动自动加载示例
       → 主进程 parseSgf(content) → 主进程 IPC 回 ParsedSgfGame[]
       → 渲染层 replayToMove(game, moveIndex) 推到任意手
       → 点"用 KataGo 分析此盘"
            → 主进程拿 shared engine
            → 一次 Analysis 查询 (analyzeTurns=[0..N])
            → summarizeAnalysis() 算逐回合 winrate + 失误榜
            → IPC 回 GameAnalysis
       → AnalysisPanel 渲染胜率 SVG sparkline + 失误榜 + 跳转回合
```
详细见 [doc/analysis.md](doc/analysis.md)。

### 6.3 出题（已实现，无 LLM）

```
PROBLEMS 数组（src/renderer/src/data/problems.ts）
       → 选题 → 解析 setupSgf → 显示初始局面
       → 用户点棋盘 → 命中 correctMoves 任一 = 正确
       → 没命中 → KataGo queryPosition 拿候选 → "引擎更喜欢: X" 提示
```
详细见 [doc/problems.md](doc/problems.md)。

### 6.4 陪练对弈（已实现，无 LLM）

```
PlayPage 设置（执黑/白 + 4 档棋力 + 贴目）→ 点开始
       → 人点棋盘空点 → @goa/core/board playMove 算提子 → 写入 moves
       → 若 AI 该走 → IPC katago:pickMove(moves, strength)
            → 主进程 shared engine analyze(maxVisits=按 strength)
            → 按棋力档采样 top-K 候选 → 返回 PickedMove
       → 应用到 board，更新 lastBlackWinrate
       → 双 pass / 认输 = 终局；可导出 SGF
```
详细见 [doc/play.md](doc/play.md)。

### 6.5 知识问答（设计已定，LLM 待接）

```
用户问题 → LLM 主答
       → 若回答涉及具体棋形 → 抽出局面 → KataGo queryPosition 验证 → 修正
```

---

## 7. 跨平台资产管理

1. **不把 KataGo 二进制打进安装包**：太大且按平台/后端组合多。改为首启动联网下载，缓存到 `app.getPath('userData')`。
2. KataGo 二进制源：GitHub Releases（`lightvector/KataGo`），校验 sha256。
3. 模型权重源：`https://media.katagotraining.org/`，单文件 100~600MB。
4. 用户可在设置切「网络档位 / 后端」，触发重新下载。
5. Windows 注意 OpenCL 加载有时被 Defender 误报。
6. macOS 公证（notarization）：开发期不做，分发再说。

---

## 8. 目录结构（实际）

```
goa/
├─ apps/desktop/                    # Electron 应用（@goa/desktop, private）
│  ├─ src/main/
│  │  ├─ index.ts                   # 进程生命周期 + IPC handler 注册
│  │  └─ katago-pool.ts             # 共享 KataGo 引擎单例（懒启动 / 退出清理）
│  ├─ src/preload/
│  │  └─ index.ts                   # contextBridge 暴露 window.goa
│  ├─ src/renderer/
│  │  ├─ index.html
│  │  └─ src/
│  │     ├─ App.tsx                 # tab 切换 + 主题切换
│  │     ├─ theme.ts                # 暗色模式 mode + apply
│  │     ├─ index.css               # Tailwind + 自定义 dark variant
│  │     ├─ pages/                  # ReplayPage / PlayPage / ProblemsPage / DiagnosticPage
│  │     ├─ components/             # Goban / MoveControls / SgfImporter / GameInfoPanel / AnalysisPanel / ThemeToggle
│  │     ├─ data/                   # sample-sgf.ts / problems.ts
│  │     └─ types/shudan.d.ts
│  └─ electron.vite.config.ts
├─ packages/core/                   # @goa/core
│  ├─ src/index.ts                  # 浏览器安全入口（types + 纯函数）
│  ├─ src/node.ts                   # Node-only 入口（AnalysisEngine, parseSgf）
│  ├─ src/sgf/                      # SGF FF[4] 解析 + 三坐标互转 + 回放
│  ├─ src/board/                    # 19×19 棋盘规则（合法落子、BFS 提子）
│  ├─ src/katago/                   # AnalysisEngine 类 + types + config 生成
│  └─ src/analysis/                 # summarizeAnalysis：原始响应 → UI 高层结构
├─ packages/assets/                 # @goa/assets
│  └─ src/                          # platform / manifest / download / extract / installer / CLI
├─ doc/                             # 模块实现文档（本目录索引：doc/README.md）
├─ ARCHITECTURE.md                  # 本文档
├─ Readme.md                        # 项目入口
└─ pnpm-workspace.yaml
```

---

## 9. 已实现路线（回溯）

第一期开发分了 5 段，每段都有跑通的端到端 demo：

1. **脚手架 + 空棋盘**：pnpm monorepo + electron-vite + Preact + Tailwind 4 + @sabaki/shudan 渲染 19×19。验证：用户目视确认窗口。
2. **资产管理 + AnalysisEngine 客户端**：HTTPS 下载 + sha256 校验 + zip 解压 + macOS brew 探测。spawn KataGo + JSON over stdio + 按 id 路由。验证：mock-engine 10/10 + 真实 eigen 8/8。
3. **复盘 MVP**：SGF 解析 + 三坐标互转 + 回放 + KataGo 整盘分析 + summarizeAnalysis + AnalysisPanel（胜率曲线 + 失误榜）。验证：26/26 SGF smoke + 用户跑示例局成功。
4. **陪练对弈 + 出题练习**：main 共享引擎单例；4 档棋力；6 道内嵌死活题；KataGo 校验答案。验证：用户全场景目视通过。
5. **暗色模式 + 状态持久化**：theme.ts + Tailwind dark variant + module-level cache（page state 活过 tab 切换）。验证：用户确认体验流畅。

跑通后还做了 cli:install / install --backend / Goban 双层（marker + ghost）/ 文档化等收尾。剩余的"美化 + 工程"在 [doc/TODO.md](doc/TODO.md)。

---

## 10. 第二期及之后（候选清单，未承诺）

按实际使用反馈再排优先级：

- 在线棋谱抓取（OGS / 野狐 / 弈城）
- KataGo 自动生成死活题（基于 selfplay 数据 + 难度筛选）
- 个性化训练计划：根据复盘历史推荐弱项练习
- 棋谱搜索 / 局面相似度查询
- RAG 知识库（定式词典、棋手风格资料）
- 局面解说视频脚本生成
- 与人对弈（OGS / KGS / 野狐）的镜像 + 实时辅导（仅复盘用，不作弊）
- 多语言（日 / 英）UI 与术语
- 移动端 / Web 端

---

## 11. 参考资料

- [KataGo (lightvector/KataGo)](https://github.com/lightvector/KataGo)
- [KataGo Analysis Engine 协议文档](https://github.com/lightvector/KataGo/blob/master/docs/Analysis_Engine.md)
- [KataGo 网络权重列表](https://katagotraining.org/networks/)
- [GTP v2 规范](https://www.lysator.liu.se/~gunnar/gtp/gtp2-spec-draft2/gtp2-spec.html)
- [SGF FF[4] 规范](https://www.red-bean.com/sgf/)
- [KaTrain — 同类学习类前端参考](https://github.com/sanderland/katrain)
- [Sabaki — 通用 GUI / SGF 库来源](https://github.com/SabakiHQ/Sabaki)
