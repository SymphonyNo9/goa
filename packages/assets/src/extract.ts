import { createRequire } from 'node:module'
import { mkdir, rm } from 'node:fs/promises'

// extract-zip 是 CJS，且默认导出函数；用 createRequire 拿到原始函数
const require = createRequire(import.meta.url)
const extractZipImpl: (
  zipPath: string,
  opts: { dir: string },
) => Promise<void> = require('extract-zip')

/**
 * 解压 zip 到目标目录。
 *
 * 行为：
 *   - 目标目录存在时先清空（解压前清扫，避免旧文件污染）
 *   - 仅支持 zip；KataGo 的 release 是 zip
 */
export async function extractZipTo(
  zipPath: string,
  destDir: string,
): Promise<void> {
  await rm(destDir, { recursive: true, force: true })
  await mkdir(destDir, { recursive: true })
  // extract-zip 内部用 yauzl，对 Windows 路径与权限处理稳妥
  await extractZipImpl(zipPath, { dir: destDir })
}
