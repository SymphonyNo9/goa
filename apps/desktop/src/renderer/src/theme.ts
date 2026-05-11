// 暗色模式：在 <html> 元素上加/去 'dark' class，Tailwind v4 默认走 class 策略。
// 偏好持久化到 localStorage；未设置时跟随 OS prefers-color-scheme。

const STORAGE_KEY = 'goa-theme'

export type ThemeMode = 'light' | 'dark' | 'auto'

export function getStoredMode(): ThemeMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'auto') return v
  } catch {
    /* ignore */
  }
  return 'auto'
}

export function setStoredMode(m: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, m)
  } catch {
    /* ignore */
  }
}

/** 根据 mode + OS 偏好实际决定要不要给 html 加 .dark */
export function effectiveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  // auto：跟随 OS
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  return false
}

export function applyTheme(mode: ThemeMode): void {
  const dark = effectiveDark(mode)
  const html = document.documentElement
  if (dark) html.classList.add('dark')
  else html.classList.remove('dark')
}
