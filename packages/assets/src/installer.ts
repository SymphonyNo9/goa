import { mkdir, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { detectPlatform, type KatagoBackend } from './platform.js'
import {
  KATAGO_BINARY_MANIFEST,
  KATAGO_NETWORK_MANIFEST,
  KATAGO_VERSION_DEFAULT,
  DEFAULT_NETWORK_NAME,
  type KatagoBinaryEntry,
  type NetworkEntry,
} from './manifest.js'
import {
  binaryPathFor,
  cacheRoot,
  katagoInstallDir,
  networkPathFor,
  networksDir,
} from './cache.js'
import { downloadFile, type ProgressCallback } from './download.js'
import { extractZipTo } from './extract.js'
import { sha256OfFile } from './hash.js'
import { detectMacosKatago } from './macos-detect.js'
import { AssetError } from './errors.js'
import { pathExists } from './fs-util.js'

export interface InstalledKatago {
  /** "v1.16.2" 或 "system"（macOS 走 brew 时） */
  version: string
  backend: KatagoBackend
  binaryPath: string
}

export interface InstalledNetwork {
  name: string
  weightsPath: string
}

export interface EnsureKatagoOptions {
  backend?: KatagoBackend
  version?: string
  onProgress?: ProgressCallback
  signal?: AbortSignal
}

export interface EnsureNetworkOptions {
  name?: string
  onProgress?: ProgressCallback
  signal?: AbortSignal
}

export async function listInstalledKatago(): Promise<InstalledKatago[]> {
  const out: InstalledKatago[] = []
  for (const entry of KATAGO_BINARY_MANIFEST) {
    const p = binaryPathFor(entry)
    if (await pathExists(p)) {
      out.push({
        version: entry.version,
        backend: entry.backend,
        binaryPath: p,
      })
    }
  }
  return out
}

export async function listInstalledNetworks(): Promise<InstalledNetwork[]> {
  const out: InstalledNetwork[] = []
  for (const entry of KATAGO_NETWORK_MANIFEST) {
    const p = networkPathFor(entry)
    if (await pathExists(p)) {
      out.push({ name: entry.name, weightsPath: p })
    }
  }
  return out
}

export async function ensureKatago(
  opts?: EnsureKatagoOptions,
): Promise<InstalledKatago> {
  const platform = detectPlatform()
  const version = opts?.version ?? KATAGO_VERSION_DEFAULT
  const backend = opts?.backend ?? platform.recommendedBackend

  // macOS：官方未发布二进制，走系统 brew
  if (platform.os === 'macos') {
    const sysPath = await detectMacosKatago()
    if (sysPath !== null) {
      return { version: 'system', backend, binaryPath: sysPath }
    }
    throw new AssetError(
      'macOS 上未找到 katago。建议执行 `brew install katago`，然后重试。' +
        '若已用其他方式安装，可在设置里手动配置 katago 二进制路径。',
    )
  }

  // Windows / Linux：清单 → 已安装直接返回 → 否则下载 + 校验 + 解压
  const entry = pickBinaryEntry(version, platform.os, platform.arch, backend)
  const binaryPath = binaryPathFor(entry)
  if (await pathExists(binaryPath)) {
    return { version, backend, binaryPath }
  }

  if (entry.downloadUrl === null) {
    throw new AssetError(
      `本平台无可下载的 KataGo 二进制：${platform.os}/${platform.arch}/${backend}`,
    )
  }

  const downloadsDir = join(cacheRoot(), 'downloads')
  await mkdir(downloadsDir, { recursive: true })
  const archivePath = join(downloadsDir, basename(entry.downloadUrl))

  try {
    await downloadFile({
      url: entry.downloadUrl,
      destPath: archivePath,
      ...(opts?.onProgress !== undefined ? { onProgress: opts.onProgress } : {}),
      ...(opts?.signal !== undefined ? { signal: opts.signal } : {}),
      overwrite: true,
    })

    await verifySha256IfPinned(archivePath, entry.archiveSha256, entry.downloadUrl)

    const installDir = katagoInstallDir(entry)
    await extractZipTo(archivePath, installDir)

    if (!(await pathExists(binaryPath))) {
      throw new AssetError(
        `解压完成但未在预期路径找到二进制：${binaryPath}\n` +
          `请检查 manifest 中 binaryRelativePath（当前 = "${entry.binaryRelativePath}"）`,
      )
    }
    return { version, backend, binaryPath }
  } finally {
    // 解压成功后归档文件不再有用；失败时也清理避免残留
    await rm(archivePath, { force: true })
  }
}

export async function ensureNetwork(
  opts?: EnsureNetworkOptions,
): Promise<InstalledNetwork> {
  const name = opts?.name ?? DEFAULT_NETWORK_NAME
  const entry = pickNetworkEntry(name)
  const weightsPath = networkPathFor(entry)

  if (await pathExists(weightsPath)) {
    return { name: entry.name, weightsPath }
  }

  await mkdir(networksDir(), { recursive: true })
  await downloadFile({
    url: entry.downloadUrl,
    destPath: weightsPath,
    ...(opts?.onProgress !== undefined ? { onProgress: opts.onProgress } : {}),
    ...(opts?.signal !== undefined ? { signal: opts.signal } : {}),
  })

  await verifySha256IfPinned(weightsPath, entry.sha256, entry.downloadUrl)

  return { name: entry.name, weightsPath }
}

async function verifySha256IfPinned(
  filePath: string,
  expected: string | null,
  sourceUrl: string,
): Promise<void> {
  const actual = await sha256OfFile(filePath)
  if (expected === null) {
    // manifest 没钉死 sha256 —— 第一次下载时打印观察值，方便后续手动钉到 manifest
    console.warn(
      `[@goa/assets] 未校验 sha256（manifest 无值），下载源：${sourceUrl}\n` +
        `             实测 sha256 = ${actual}\n` +
        `             如需固化，请把这个值填回 manifest.ts`,
    )
    return
  }
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    await rm(filePath, { force: true })
    throw new AssetError(
      `sha256 校验失败：${sourceUrl}\n` +
        `  期望 ${expected}\n  实际 ${actual}\n（已删除疑似损坏的文件）`,
    )
  }
}

function pickBinaryEntry(
  version: string,
  os: KatagoBinaryEntry['os'],
  arch: KatagoBinaryEntry['arch'],
  backend: KatagoBackend,
): KatagoBinaryEntry {
  const entry = KATAGO_BINARY_MANIFEST.find(
    (e) =>
      e.version === version &&
      e.os === os &&
      e.arch === arch &&
      e.backend === backend,
  )
  if (entry === undefined) {
    const alts = KATAGO_BINARY_MANIFEST.filter(
      (e) => e.os === os && e.arch === arch,
    )
      .map((e) => e.backend)
      .join(', ')
    throw new AssetError(
      `manifest 中找不到 KataGo ${version}/${os}/${arch}/${backend}。` +
        `本平台可用 backend：${alts.length > 0 ? alts : '(无)'}`,
    )
  }
  return entry
}

function pickNetworkEntry(name: string): NetworkEntry {
  const entry = KATAGO_NETWORK_MANIFEST.find((e) => e.name === name)
  if (entry === undefined) {
    throw new AssetError(`未知网络：${name}`)
  }
  return entry
}
