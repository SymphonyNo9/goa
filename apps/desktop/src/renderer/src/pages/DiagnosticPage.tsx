import { useEffect, useState } from 'preact/hooks'
import { Goban } from '../components/Goban'

interface DoctorResult {
  platform: {
    os: string
    arch: string
    recommendedBackend: string
    needsExternalKatago: boolean
  }
  installedKatago: unknown[]
  installedNetworks: unknown[]
}

export function DiagnosticPage() {
  const [doctor, setDoctor] = useState<DoctorResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    window.goa.assets
      .doctor()
      .then((r) => setDoctor(r as DoctorResult))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_22rem] h-full">
      <section class="flex items-center justify-center p-6">
        <div class="w-full max-w-[720px] aspect-square">
          <Goban />
        </div>
      </section>

      <aside class="border-l border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 text-sm overflow-auto">
        <h2 class="font-medium text-stone-700 dark:text-stone-200 mb-2">资产状态</h2>
        {error !== null && (
          <pre class="text-red-600 whitespace-pre-wrap">{error}</pre>
        )}
        {doctor !== null && (
          <pre class="text-stone-700 dark:text-stone-200 whitespace-pre-wrap text-xs leading-relaxed">
            {JSON.stringify(doctor, null, 2)}
          </pre>
        )}
        {doctor === null && error === null && (
          <p class="text-stone-400 dark:text-stone-500">检测中…</p>
        )}
      </aside>
    </div>
  )
}
