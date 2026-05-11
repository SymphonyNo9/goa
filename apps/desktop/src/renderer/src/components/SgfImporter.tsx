import { useState } from 'preact/hooks'
import type { ParsedSgfGame } from '@goa/core'
import { SAMPLE_SGF, SAMPLE_SGF_LABEL } from '../data/sample-sgf'

interface Props {
  onGames: (games: ParsedSgfGame[], label: string) => void
  onError: (msg: string) => void
}

export function SgfImporter(props: Props) {
  const [pasting, setPasting] = useState(false)
  const [text, setText] = useState('')

  const openFile = async (): Promise<void> => {
    try {
      const r = await window.goa.sgf.openFile()
      if (r === null) return // 用户取消
      props.onGames(r.games, r.path)
    } catch (e) {
      props.onError(`打开失败：${(e as Error).message}`)
    }
  }

  const submitPaste = async (): Promise<void> => {
    if (text.trim().length === 0) return
    try {
      const games = await window.goa.sgf.parseText(text)
      props.onGames(games, '（粘贴）')
      setPasting(false)
      setText('')
    } catch (e) {
      props.onError(`解析失败：${(e as Error).message}`)
    }
  }

  const loadSample = async (): Promise<void> => {
    try {
      const games = await window.goa.sgf.parseText(SAMPLE_SGF)
      props.onGames(games, SAMPLE_SGF_LABEL)
    } catch (e) {
      props.onError(`示例加载失败：${(e as Error).message}`)
    }
  }

  return (
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-2 flex-wrap">
        <button
          class="px-3 py-1.5 rounded bg-stone-800 text-white text-sm hover:bg-stone-700"
          onClick={openFile}
        >
          导入 SGF 文件
        </button>
        <button
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700"
          onClick={() => setPasting(!pasting)}
        >
          {pasting ? '收起粘贴框' : '粘贴 SGF 文本'}
        </button>
        <button
          class="px-3 py-1.5 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700"
          onClick={loadSample}
          title={SAMPLE_SGF_LABEL}
        >
          加载示例
        </button>
      </div>
      {pasting && (
        <div class="flex flex-col gap-2">
          <textarea
            class="w-full h-32 p-2 border border-stone-300 dark:border-stone-600 rounded text-xs font-mono dark:bg-stone-900 dark:text-stone-100"
            placeholder="(;FF[4]GM[1]SZ[19]KM[7.5];B[pd];W[dd]...)"
            value={text}
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          />
          <button
            class="self-start px-3 py-1.5 rounded bg-stone-800 text-white text-sm hover:bg-stone-700 disabled:bg-stone-400"
            onClick={submitPaste}
            disabled={text.trim().length === 0}
          >
            解析
          </button>
        </div>
      )}
    </div>
  )
}
