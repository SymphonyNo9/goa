import { spawn } from 'node:child_process'
import { access, constants } from 'node:fs/promises'

/**
 * 在 macOS 上探测系统中已存在的 katago 二进制。
 * 优先级：
 *   1. brew --prefix katago → bin/katago
 *   2. PATH 中 `which katago`
 *
 * 返回 katago 可执行文件绝对路径，或 null。
 */
export async function detectMacosKatago(): Promise<string | null> {
  const brewPath = await tryBrewPrefix()
  if (brewPath !== null) {
    const candidate = `${brewPath}/bin/katago`
    if (await pathExists(candidate)) return candidate
  }
  const which = await tryWhich('katago')
  if (which !== null && (await pathExists(which))) return which
  return null
}

async function tryBrewPrefix(): Promise<string | null> {
  const out = await runCapture('brew', ['--prefix', 'katago'])
  if (out === null) return null
  const trimmed = out.trim()
  return trimmed.length > 0 ? trimmed : null
}

async function tryWhich(cmd: string): Promise<string | null> {
  // macOS / Linux：用 `command -v`，比 `which` 更可移植
  const out = await runCapture('sh', ['-c', `command -v ${cmd}`])
  if (out === null) return null
  const trimmed = out.trim()
  return trimmed.length > 0 ? trimmed : null
}

function runCapture(
  cmd: string,
  args: string[],
): Promise<string | null> {
  return new Promise((resolve) => {
    let buf = ''
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] })
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString('utf8')
    })
    child.on('error', () => resolve(null))
    child.on('close', (code) => {
      if (code !== 0) resolve(null)
      else resolve(buf)
    })
  })
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await access(p, constants.F_OK)
    return true
  } catch {
    return false
  }
}
