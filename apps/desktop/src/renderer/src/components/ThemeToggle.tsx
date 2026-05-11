import { useEffect, useState } from 'preact/hooks'
import {
  applyTheme,
  effectiveDark,
  getStoredMode,
  setStoredMode,
  type ThemeMode,
} from '../theme'

const ICON: Record<ThemeMode, string> = {
  light: '☀',
  dark: '☾',
  auto: '◐',
}

const LABEL: Record<ThemeMode, string> = {
  light: '亮',
  dark: '暗',
  auto: '跟随系统',
}

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(getStoredMode())

  useEffect(() => {
    applyTheme(mode)
    setStoredMode(mode)
  }, [mode])

  // auto 模式下，监听 OS preference 变化
  useEffect(() => {
    if (mode !== 'auto' || typeof window === 'undefined') return
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (): void => applyTheme('auto')
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [mode])

  const cycle = (): void => {
    setMode((m) => (m === 'auto' ? 'light' : m === 'light' ? 'dark' : 'auto'))
  }

  const isDarkNow = effectiveDark(mode)
  return (
    <button
      onClick={cycle}
      title={`主题：${LABEL[mode]}（点击切换）`}
      class={`px-2 py-1 rounded text-sm border ${
        isDarkNow
          ? 'border-stone-600 text-stone-200 hover:bg-stone-700'
          : 'border-stone-300 text-stone-600 hover:bg-stone-100'
      }`}
    >
      {ICON[mode]} {LABEL[mode]}
    </button>
  )
}
