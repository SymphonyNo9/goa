// @goa/assets — KataGo binary & network weight download / cache subsystem
//
// 详见 doc/asset-management.md
//
// 第一期实现状态：
//   - 平台检测、清单、缓存路径计算 ✓
//   - HTTPS 下载 + 进度 + sha256 校验 + zip 解压 ✓
//   - macOS 走 brew 探测；Windows / Linux 走 GitHub Releases ✓
//   - manifest 中 sha256 暂为 null —— 首次下载会打印实测值，方便后续手动钉死

export { detectPlatform } from './platform.js'
export type { PlatformInfo, KatagoBackend, Os, Arch } from './platform.js'

export {
  KATAGO_VERSION_DEFAULT,
  DEFAULT_NETWORK_NAME,
  KATAGO_BINARY_MANIFEST,
  KATAGO_NETWORK_MANIFEST,
} from './manifest.js'
export type { KatagoBinaryEntry, NetworkEntry } from './manifest.js'

export {
  cacheRoot,
  setCacheRoot,
  katagoInstallDir,
  networksDir,
  binaryPathFor,
  networkPathFor,
} from './cache.js'

export {
  ensureKatago,
  ensureNetwork,
  listInstalledKatago,
  listInstalledNetworks,
} from './installer.js'
export type {
  InstalledKatago,
  InstalledNetwork,
  EnsureKatagoOptions,
  EnsureNetworkOptions,
} from './installer.js'

// 低层工具按需暴露（CLI 与 main 进程都可能需要直接用）
export { downloadFile } from './download.js'
export type { DownloadOptions, DownloadProgress, ProgressCallback } from './download.js'
export { extractZipTo } from './extract.js'
export { sha256OfFile, sha256OfBuffer } from './hash.js'
export { detectMacosKatago } from './macos-detect.js'

export { AssetError } from './errors.js'
