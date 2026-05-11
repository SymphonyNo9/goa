import { useEffect, useState } from 'preact/hooks'
import { DiagnosticPage } from './pages/DiagnosticPage'
import { ReplayPage } from './pages/ReplayPage'
import { PlayPage } from './pages/PlayPage'
import { ProblemsPage } from './pages/ProblemsPage'
import { ThemeToggle } from './components/ThemeToggle'
import { applyTheme, getStoredMode } from './theme'
import type { GoaApi } from '../../preload/index'

declare global {
  interface Window {
    goa: GoaApi
  }
}

type Tab = 'play' | 'replay' | 'problems' | 'diagnostic'

const TAB_LABELS: Record<Tab, string> = {
  play: '陪练',
  replay: '复盘',
  problems: '做题',
  diagnostic: '诊断',
}

export function App() {
  const [tab, setTab] = useState<Tab>('replay')

  // 启动时应用持久化的主题
  useEffect(() => {
    applyTheme(getStoredMode())
  }, [])

  return (
    <div class="h-screen flex flex-col bg-stone-50 dark:bg-stone-900">
      <header class="px-6 py-2 border-b border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 flex items-end justify-between shrink-0">
        <div>
          <h1 class="text-lg font-semibold text-stone-800 dark:text-stone-100">
            goa
          </h1>
          <p class="text-xs text-stone-500 dark:text-stone-400">
            围棋学习助手 · 第一期
          </p>
        </div>
        <nav class="flex gap-1 items-center">
          {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
            <TabButton active={tab === t} onClick={() => setTab(t)}>
              {TAB_LABELS[t]}
            </TabButton>
          ))}
          <span class="ml-2">
            <ThemeToggle />
          </span>
        </nav>
      </header>

      <main class="flex-1 min-h-0 overflow-hidden">
        {tab === 'replay' && <ReplayPage />}
        {tab === 'play' && <PlayPage />}
        {tab === 'problems' && <ProblemsPage />}
        {tab === 'diagnostic' && <DiagnosticPage />}
      </main>
    </div>
  )
}

function TabButton(p: {
  active: boolean
  onClick: () => void
  children: preact.ComponentChildren
}) {
  return (
    <button
      onClick={p.onClick}
      class={`px-3 py-1.5 text-sm rounded ${
        p.active
          ? 'bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900'
          : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
      }`}
    >
      {p.children}
    </button>
  )
}
