// 小型自检：验证 sha256OfFile / sha256OfBuffer 与已知向量一致。
//   pnpm -C packages/assets exec tsx src/__test__/hash.smoke.mts
import { writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sha256OfFile, sha256OfBuffer } from '../index.js'

// 已知 sha256("hello world\n") = a948904f...a447
const EXPECTED =
  'a948904f2f0f479b8f8197694b30184b0d2ed1c1cd2a1ec0fb85d299a192a447'

const tmp = join(tmpdir(), `goa-hash-${process.pid}.bin`)
await writeFile(tmp, 'hello world\n')
const fromFile = await sha256OfFile(tmp)
const fromBuf = sha256OfBuffer(Buffer.from('hello world\n'))
await rm(tmp, { force: true })

const fileOk = fromFile === EXPECTED
const bufOk = fromBuf === EXPECTED
console.log(`sha256OfFile  : ${fromFile} ${fileOk ? 'OK' : 'MISMATCH'}`)
console.log(`sha256OfBuffer: ${fromBuf} ${bufOk ? 'OK' : 'MISMATCH'}`)
process.exit(fileOk && bufOk ? 0 : 1)
