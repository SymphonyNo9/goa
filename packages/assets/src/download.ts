import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export interface DownloadProgress {
  url: string
  downloaded: number
  total: number | null
  /** 0..1，未知总大小时为 null */
  ratio: number | null
}

export type ProgressCallback = (p: DownloadProgress) => void

export interface DownloadOptions {
  url: string
  /** 目标绝对路径。下载先写到 `<destPath>.part`，成功后 rename，避免半成品被当成完成 */
  destPath: string
  onProgress?: ProgressCallback
  signal?: AbortSignal
  /** 已存在时是否覆盖。默认 false（认为已下载完成，直接返回字节数） */
  overwrite?: boolean
  /** 进度回调最小间隔（毫秒），默认 250。避免 UI 刷屏 */
  progressIntervalMs?: number
}

/** 返回最终文件字节数 */
export async function downloadFile(opts: DownloadOptions): Promise<number> {
  const { url, destPath, onProgress, signal, progressIntervalMs = 250 } = opts
  const overwrite = opts.overwrite ?? false

  if (!overwrite) {
    const existing = await statSafe(destPath)
    if (existing !== null) return existing.size
  }

  await mkdir(dirname(destPath), { recursive: true })
  const partPath = `${destPath}.part`
  // 不做断点续传：每次重下，干净简单
  await rm(partPath, { force: true })

  const res = await fetch(url, { signal, redirect: 'follow' })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`)
  }
  if (res.body === null) {
    throw new Error(`空响应体：${url}`)
  }

  const totalHeader = res.headers.get('content-length')
  const total = totalHeader === null ? null : Number.parseInt(totalHeader, 10)
  let downloaded = 0
  let lastReport = 0

  const reader = Readable.fromWeb(
    res.body as Parameters<typeof Readable.fromWeb>[0],
  )
  reader.on('data', (chunk: Buffer) => {
    downloaded += chunk.length
    if (onProgress !== undefined) {
      const now = Date.now()
      if (now - lastReport >= progressIntervalMs) {
        lastReport = now
        onProgress({
          url,
          downloaded,
          total,
          ratio: total === null || total === 0 ? null : downloaded / total,
        })
      }
    }
  })

  try {
    await pipeline(reader, createWriteStream(partPath))
  } catch (err) {
    await rm(partPath, { force: true })
    throw err
  }

  if (onProgress !== undefined) {
    onProgress({ url, downloaded, total, ratio: total === null ? null : 1 })
  }

  await rename(partPath, destPath)
  return downloaded
}

async function statSafe(p: string) {
  try {
    return await stat(p)
  } catch {
    return null
  }
}
