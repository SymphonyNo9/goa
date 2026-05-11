# KataGo 资产管理子系统

## 目的

KataGo 二进制（数十 MB ~ 几百 MB，按平台/后端不同）和神经网络权重（100~600MB）不打进 Electron 安装包，改为**首启动联网下载，缓存到用户数据目录**。本模块（`packages/assets`）负责：

1. 检测当前平台并推荐合适的 KataGo 后端
2. 维护已知二进制 / 权重的清单（manifest）
3. 下载、sha256 校验、解压、缓存
4. 暴露查询 API：`已安装？` / `缓存路径` / `推荐升级`

## 关键决定

| 决定 | 理由 |
|---|---|
| 不打进安装包 | 平台×后端组合多（Win/Mac × CUDA/TensorRT/OpenCL/Metal/Eigen），全部内置安装包会膨胀到 GB 级 |
| 缓存到 `app.getPath('userData')` | Electron 标准用户数据目录，跨平台一致；卸载应用时不带走（用户 SGF 也在这） |
| sha256 校验 | KataGo Releases 提供 sha256 清单，避免下载损坏或中间人替换 |
| 默认网络 `b18c384nbt` | 学习场景够用，对显存友好（4~6GB 可跑） |
| macOS 不依赖 GitHub Releases | 官方未提供 macOS 预编译包；优先检测 `brew install katago`，否则提示用户手动装 |

## 平台 → 后端推荐表

| 平台 | 默认后端 | 备选 | 说明 |
|---|---|---|---|
| Windows + NVIDIA GPU | `opencl` | `cuda12.x` / `trt10.x` | OpenCL 通用、零依赖；CUDA/TensorRT 更快但需对应驱动 |
| Windows 无独显 | `eigen` | — | 纯 CPU，慢但能跑 |
| macOS Apple Silicon | `metal` | `eigen` | Metal 后端为 M 系列芯片优化 |
| macOS Intel | `eigen` | — | Metal 仅 Apple Silicon 受益明显 |
| Linux + NVIDIA GPU | `opencl` | `cuda12.x` | 同 Windows |
| Linux 无独显 | `eigen` | — | |

## 公开 API

```ts
// packages/assets/src/index.ts
export interface PlatformInfo {
  os: 'windows' | 'macos' | 'linux'
  arch: 'x64' | 'arm64'
  recommendedBackend: KatagoBackend
}

export type KatagoBackend = 'opencl' | 'eigen' | 'metal' | 'cuda12' | 'trt10'

export interface InstalledKatago {
  version: string
  backend: KatagoBackend
  binaryPath: string        // 可执行文件绝对路径
}

export interface InstalledNetwork {
  name: string              // 如 'kata1-b18c384nbt-s9131461376-d4087399203'
  sizeBytes: number
  sha256: string
  weightsPath: string       // .bin.gz 绝对路径
}

export function detectPlatform(): PlatformInfo
export function listInstalledKatago(): Promise<InstalledKatago[]>
export function listInstalledNetworks(): Promise<InstalledNetwork[]>
export function ensureKatago(opts?: { backend?: KatagoBackend, version?: string }): Promise<InstalledKatago>
export function ensureNetwork(opts?: { name?: string }): Promise<InstalledNetwork>
export function cacheRoot(): string  // 由 main 进程在初始化时通过 setCacheRoot 注入
export function setCacheRoot(absPath: string): void
```

> **实现状态（2026-05-09 更新）**：HTTPS 下载 + 进度回调 + sha256 校验 + zip 解压全部真实可用。macOS 走 `brew --prefix katago` 探测系统已装的 katago。第一期 manifest 中所有 `archiveSha256` / 网络 `sha256` 都是 null —— 首次下载时会打印实测值（控制台 `console.warn`），方便后续手动钉到 manifest.ts。

## 缓存目录布局

```
<userData>/assets/
├─ katago/
│  ├─ v1.16.2-opencl-windows-x64/
│  │  ├─ katago.exe
│  │  └─ ...DLL...
│  └─ v1.16.2-eigen-macos-arm64/
│     └─ katago
└─ networks/
   ├─ kata1-b18c384nbt-s9131461376-d4087399203.bin.gz
   └─ checksums.json
```

`<userData>` 在不同平台：
- Windows：`%APPDATA%\goa\assets\`
- macOS：`~/Library/Application Support/goa/assets/`
- Linux：`~/.config/goa/assets/`

## 失败处理

| 情况 | 当前行为 |
|---|---|
| HTTPS 失败（DNS / 4xx / 5xx） | 抛错 + 删除 `.part` 临时文件 |
| 下载途中断流 | 删除 `.part`；下次重新整文件下载（不做断点续传，简单可靠） |
| sha256 不一致 | 删文件 + 抛 `AssetError`，不降级 |
| sha256 在 manifest 为 null | `console.warn` 打印实测值，继续解压（信任首次下载，TOFU 模式） |
| 解压失败 | extract-zip 抛错，目标目录在解压前已被清空 |
| 解压成功但找不到二进制 | 抛 `AssetError`，提示 manifest 中 `binaryRelativePath` 可能配错 |
| macOS 未装 katago | 抛 `AssetError`，提示 `brew install katago` |

## 与 main 进程的耦合点

`packages/assets` 是**纯 TS 库**，不直接依赖 Electron。但缓存根目录需要 `app.getPath('userData')`，所以 main 进程在启动早期必须调用 `setCacheRoot(app.getPath('userData') + '/assets')`。

> 这样设计的好处：CLI（开发期手动调）也能用，把 `setCacheRoot` 指到任意临时目录即可。

## CLI（开发期手动测试用）

```powershell
pnpm -C packages/assets cli:doctor    # 打印平台检测结果
pnpm -C packages/assets cli:install   # 真实触发 KataGo 二进制 + 默认网络下载
```

CLI 会把缓存指向 `%TMP%\goa-assets`（或 `$GOA_ASSETS_CACHE` 环境变量），不污染应用真实 userData 目录。

## 内部模块拆分

```
packages/assets/src/
├─ index.ts          公开 API 出口
├─ platform.ts       OS / arch / 推荐 backend 检测
├─ manifest.ts       已知 KataGo 二进制 + 网络的清单
├─ cache.ts          缓存路径计算（依赖 setCacheRoot 注入根目录）
├─ installer.ts      ensureKatago / ensureNetwork 编排
├─ download.ts       fetch → 文件流 + 进度 + .part 临时文件
├─ extract.ts        zip 解压（用 extract-zip）
├─ hash.ts           sha256 流式计算
├─ macos-detect.ts   brew --prefix katago / command -v katago
├─ errors.ts         AssetError
├─ fs-util.ts        pathExists 等
└─ cli.ts            doctor / install 子命令
```
