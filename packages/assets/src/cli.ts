// 开发期手动测试用 CLI。
//
//   pnpm -C packages/assets cli:doctor                       # 平台检测
//   pnpm -C packages/assets cli:install                      # 默认 backend
//   pnpm -C packages/assets cli:install --backend=eigen      # 指定 backend
//   pnpm -C packages/assets cli:install --no-network         # 只下二进制
//
// 缓存目录默认指向 OS 临时目录下的 goa-assets/，避免污染用户数据。
// 可用 GOA_ASSETS_CACHE=<path> 覆盖。

import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  detectPlatform,
  setCacheRoot,
  cacheRoot,
  ensureKatago,
  ensureNetwork,
  listInstalledKatago,
  listInstalledNetworks,
  KATAGO_VERSION_DEFAULT,
  DEFAULT_NETWORK_NAME,
  type KatagoBackend,
} from './index.js'

const BACKENDS = ['opencl', 'eigen', 'metal', 'cuda12', 'trt10'] as const

interface InstallFlags {
  backend?: KatagoBackend
  network: boolean
}

function parseInstallFlags(argv: string[]): InstallFlags {
  let backend: KatagoBackend | undefined
  let network = true
  for (const a of argv) {
    if (a.startsWith('--backend=')) {
      const v = a.slice('--backend='.length) as KatagoBackend
      if (!BACKENDS.includes(v)) {
        throw new Error(`未知 backend: ${v}（可用：${BACKENDS.join(', ')}）`)
      }
      backend = v
    } else if (a === '--no-network') {
      network = false
    }
  }
  return backend !== undefined ? { backend, network } : { network }
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? 'doctor'
  const root = process.env['GOA_ASSETS_CACHE'] ?? join(tmpdir(), 'goa-assets')
  await mkdir(root, { recursive: true })
  setCacheRoot(root)

  switch (cmd) {
    case 'doctor':
      await doctor()
      break
    case 'install':
      await install(parseInstallFlags(process.argv.slice(3)))
      break
    default:
      console.error(`未知命令：${cmd}（可用：doctor | install）`)
      process.exit(2)
  }
}

async function doctor(): Promise<void> {
  const platform = detectPlatform()
  console.log('--- platform ---')
  console.log(JSON.stringify(platform, null, 2))
  console.log(`\n--- cache root ---\n${cacheRoot()}`)
  console.log(`\n--- KataGo 版本目标 ---\n${KATAGO_VERSION_DEFAULT}`)
  console.log(`\n--- 默认网络 ---\n${DEFAULT_NETWORK_NAME}`)
  console.log('\n--- 已安装 KataGo ---')
  console.log(JSON.stringify(await listInstalledKatago(), null, 2))
  console.log('\n--- 已安装网络 ---')
  console.log(JSON.stringify(await listInstalledNetworks(), null, 2))

  if (platform.needsExternalKatago) {
    console.log(
      '\n[提示] 当前平台（macOS）没有 KataGo 官方预编译二进制。' +
        '推荐：`brew install katago`，然后在设置里指定二进制路径。',
    )
  }
}

async function install(flags: InstallFlags): Promise<void> {
  console.log(
    `正在确保 KataGo${flags.backend !== undefined ? `(${flags.backend})` : ''}` +
      `${flags.network ? ' 与默认网络' : ''}可用（缓存：${cacheRoot()}）...`,
  )
  try {
    const k = await ensureKatago(
      flags.backend !== undefined ? { backend: flags.backend } : undefined,
    )
    console.log(`KataGo OK：${k.binaryPath}`)
  } catch (e) {
    console.error(`KataGo 失败：${(e as Error).message}`)
  }
  if (flags.network) {
    try {
      const n = await ensureNetwork()
      console.log(`网络 OK：${n.weightsPath}`)
    } catch (e) {
      console.error(`网络失败：${(e as Error).message}`)
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
