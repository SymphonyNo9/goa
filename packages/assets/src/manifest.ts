import type { KatagoBackend, Os, Arch } from './platform.js'

/** 当前默认锚定的 KataGo 稳定版本 */
export const KATAGO_VERSION_DEFAULT = 'v1.16.2' as const

/** 当前默认网络（学习场景够用，对显存友好） */
export const DEFAULT_NETWORK_NAME =
  'kata1-b18c384nbt-s9131461376-d4087399203' as const

export interface KatagoBinaryEntry {
  version: string
  os: Os
  arch: Arch
  backend: KatagoBackend
  /** GitHub release 下载 URL；macOS 留空，需走 brew */
  downloadUrl: string | null
  /** 解压前的归档 sha256（小写十六进制）。占位，MVP 阶段实测填入 */
  archiveSha256: string | null
  /** 解压后可执行文件的相对路径 */
  binaryRelativePath: string
}

export interface NetworkEntry {
  name: string
  downloadUrl: string
  sha256: string | null
  sizeBytes: number | null
}

/**
 * KataGo 二进制清单。仅占位条目 —— sha256 在 MVP 阶段下载后用真实值替换。
 * 不要在生产环境信任 sha256:null 的条目（installer 会拒绝）。
 */
export const KATAGO_BINARY_MANIFEST: KatagoBinaryEntry[] = [
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'windows',
    arch: 'x64',
    backend: 'opencl',
    downloadUrl: `https://github.com/lightvector/KataGo/releases/download/${KATAGO_VERSION_DEFAULT}/katago-${KATAGO_VERSION_DEFAULT}-opencl-windows-x64.zip`,
    archiveSha256:
      'fd8134be9fc54d4eadd7d7ffa4a7d71f4c427b17ea8bc22837668fb46893004b',
    binaryRelativePath: 'katago.exe',
  },
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'windows',
    arch: 'x64',
    backend: 'eigen',
    downloadUrl: `https://github.com/lightvector/KataGo/releases/download/${KATAGO_VERSION_DEFAULT}/katago-${KATAGO_VERSION_DEFAULT}-eigen-windows-x64.zip`,
    archiveSha256:
      '7409411694cebcd415365faed4dc78d011dcc5a0b388e68ab9f1158cd1aa32ba',
    binaryRelativePath: 'katago.exe',
  },
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'linux',
    arch: 'x64',
    backend: 'opencl',
    downloadUrl: `https://github.com/lightvector/KataGo/releases/download/${KATAGO_VERSION_DEFAULT}/katago-${KATAGO_VERSION_DEFAULT}-opencl-linux-x64.zip`,
    archiveSha256: null,
    binaryRelativePath: 'katago',
  },
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'linux',
    arch: 'x64',
    backend: 'eigen',
    downloadUrl: `https://github.com/lightvector/KataGo/releases/download/${KATAGO_VERSION_DEFAULT}/katago-${KATAGO_VERSION_DEFAULT}-eigen-linux-x64.zip`,
    archiveSha256: null,
    binaryRelativePath: 'katago',
  },
  // macOS：官方未提供二进制，downloadUrl=null。installer 将走"探测 PATH 中已安装的 katago"路径。
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'macos',
    arch: 'arm64',
    backend: 'metal',
    downloadUrl: null,
    archiveSha256: null,
    binaryRelativePath: 'katago',
  },
  {
    version: KATAGO_VERSION_DEFAULT,
    os: 'macos',
    arch: 'x64',
    backend: 'eigen',
    downloadUrl: null,
    archiveSha256: null,
    binaryRelativePath: 'katago',
  },
]

export const KATAGO_NETWORK_MANIFEST: NetworkEntry[] = [
  {
    name: DEFAULT_NETWORK_NAME,
    downloadUrl: `https://media.katagotraining.org/uploaded/networks/models/kata1/${DEFAULT_NETWORK_NAME}.bin.gz`,
    sha256:
      'd266f19b4497ed19a72285a422813d8ee97e91d8a0b56f27585d0c02e61c9d38',
    sizeBytes: null,
  },
]
