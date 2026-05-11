import { join } from 'node:path'
import type { KatagoBinaryEntry, NetworkEntry } from './manifest.js'

let _cacheRoot: string | null = null

/**
 * Main 进程在初始化时必须调用：
 *   setCacheRoot(join(app.getPath('userData'), 'assets'))
 *
 * CLI 也可以指向临时目录测试。
 */
export function setCacheRoot(absPath: string): void {
  _cacheRoot = absPath
}

export function cacheRoot(): string {
  if (_cacheRoot === null) {
    throw new Error(
      '@goa/assets: cacheRoot 未设置。请在 main 进程启动早期调用 setCacheRoot(absPath)。',
    )
  }
  return _cacheRoot
}

export function katagoInstallDir(entry: KatagoBinaryEntry): string {
  const folder = `${entry.version}-${entry.backend}-${entry.os}-${entry.arch}`
  return join(cacheRoot(), 'katago', folder)
}

export function networksDir(): string {
  return join(cacheRoot(), 'networks')
}

export function binaryPathFor(entry: KatagoBinaryEntry): string {
  return join(katagoInstallDir(entry), entry.binaryRelativePath)
}

export function networkPathFor(entry: NetworkEntry): string {
  return join(networksDir(), `${entry.name}.bin.gz`)
}
