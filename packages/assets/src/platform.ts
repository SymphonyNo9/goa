import { arch as nodeArch, platform as nodePlatform } from 'node:os'

export type KatagoBackend = 'opencl' | 'eigen' | 'metal' | 'cuda12' | 'trt10'
export type Os = 'windows' | 'macos' | 'linux'
export type Arch = 'x64' | 'arm64'

export interface PlatformInfo {
  os: Os
  arch: Arch
  recommendedBackend: KatagoBackend
  /** macOS 上 KataGo 官方未提供 release 二进制；需走 brew 或自编译 */
  needsExternalKatago: boolean
}

export function detectPlatform(): PlatformInfo {
  const os = mapOs(nodePlatform())
  const arch = mapArch(nodeArch())
  const recommendedBackend = recommendBackend(os, arch)
  return {
    os,
    arch,
    recommendedBackend,
    needsExternalKatago: os === 'macos',
  }
}

function mapOs(p: NodeJS.Platform): Os {
  switch (p) {
    case 'win32':
      return 'windows'
    case 'darwin':
      return 'macos'
    case 'linux':
      return 'linux'
    default:
      throw new Error(`Unsupported OS: ${p}`)
  }
}

function mapArch(a: string): Arch {
  if (a === 'x64' || a === 'arm64') return a
  throw new Error(`Unsupported architecture: ${a}`)
}

function recommendBackend(os: Os, arch: Arch): KatagoBackend {
  if (os === 'macos') return arch === 'arm64' ? 'metal' : 'eigen'
  // Win/Linux: OpenCL 通用零依赖；CPU 兜底
  // 真正的 GPU 探测（CUDA/TensorRT 是否可用）在 MVP 阶段加。
  return 'opencl'
}
