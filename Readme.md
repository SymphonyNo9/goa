# goa

围棋（go / 围棋 / 바둑）学习 AI 助手。开源、自托管、跨平台桌面应用。

**两条硬约束**：
- 棋力分析只用**开源** AI（[KataGo](https://github.com/lightvector/KataGo)），不依赖商业围棋服务
- 自然语言教学层是可选增强（开源权重 LLM 远程 API），**核心程序不依赖 LLM 也完整可用**

## 现状（第一期 v0.1）

| 场景 | 状态 |
|---|---|
| 复盘（SGF 导入 / 整盘分析 / 胜率曲线 / 失误榜） | ✅ |
| 陪练对弈（4 档棋力，人 vs KataGo） | ✅ |
| 出题练习（6 道内嵌死活题，KataGo 校验） | ✅ |
| 知识问答（依赖 LLM） | 🟡 设计已定，第二期接 |

附加：暗色模式 / tab 切换状态保活 / 跨平台 KataGo 资产下载。

## 快速开始

需要 Node 22+ 与 pnpm 11+。Windows 上 KataGo 二进制走 npmmirror 镜像，国内网络也能下。

```powershell
pnpm install
pnpm -C apps/desktop dev          # 启动 Electron + 热更新
```

首次启动 / 第一次点 KataGo 分析时会触发 KataGo 二进制 + 神经网络权重下载（约 100~500 MB，缓存到 `%TMP%\goa-assets`）。

也可以单独触发：

```powershell
pnpm -C packages/assets cli:doctor                       # 探测平台 / 推荐 backend
pnpm -C packages/assets cli:install                      # 下默认 OpenCL + b18c384
pnpm -C packages/assets cli:install --backend=eigen      # 单独下 CPU 后端（陪练/出题用）
```

## 技术栈一句话

**Electron 42 + electron-vite 5 + Preact 10 + Tailwind 4** 渲染；**TypeScript 5**（strict + verbatimModuleSyntax）；**pnpm 11 monorepo**；棋盘组件 [`@sabaki/shudan`](https://github.com/SabakiHQ/Shudan)；SGF 解析 [`@sabaki/sgf`](https://github.com/SabakiHQ/sgf)；KataGo Analysis Engine via JSON over stdio。

## 仓库导航

| 想了解… | 看这里 |
|---|---|
| 项目目标与整体架构 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 各模块实现细节 | [doc/](doc/) 目录（索引：[doc/README.md](doc/README.md)） |
| 还没做的事 | [doc/TODO.md](doc/TODO.md) |
| 我想跑起来怎么搞 | [doc/scaffolding.md](doc/scaffolding.md) |

## 给下一位接手的 LLM / 人

阅读顺序：

1. **[ARCHITECTURE.md](ARCHITECTURE.md)** —— 总体设计、4 大场景的数据流、目录结构（实际版）、回溯路线
2. **[doc/README.md](doc/README.md)** —— 模块文档索引
3. 想动哪个模块就读对应的 `doc/<模块>.md`；每篇都有"目的 / 实现要点 / 公开 API / 已知限制"
4. **[doc/TODO.md](doc/TODO.md)** —— 已识别但未做的事项；动手前先看一遍，避免重复或踩到坑

**重要约定**：
- 任何超出 ARCHITECTURE.md 的能力，**先更新文档**再写代码（用户明确要求避免文档与代码漂移）
- 第二期清单只是占位，**不要把它当承诺**
- LLM 不是核心，加入它之前确认它能让程序"更好用"而非"必需"
