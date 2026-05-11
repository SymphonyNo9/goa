interface Props {
  current: number
  total: number
  onChange: (n: number) => void
  disabled: boolean
}

export function MoveControls(props: Props) {
  const clamp = (n: number): number => Math.max(0, Math.min(props.total, n))

  const Btn = (p: { label: string; onClick: () => void; disabled?: boolean }) => (
    <button
      class="px-2 py-1 rounded border border-stone-300 dark:border-stone-600 text-sm hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-40 disabled:hover:bg-transparent"
      onClick={p.onClick}
      disabled={props.disabled || (p.disabled ?? false)}
    >
      {p.label}
    </button>
  )

  return (
    <div class="flex items-center gap-2">
      <Btn label="⏮" onClick={() => props.onChange(0)} disabled={props.current === 0} />
      <Btn
        label="◀"
        onClick={() => props.onChange(clamp(props.current - 1))}
        disabled={props.current === 0}
      />
      <input
        type="range"
        min={0}
        max={props.total}
        value={props.current}
        disabled={props.disabled}
        class="flex-1"
        onInput={(e) =>
          props.onChange(
            clamp(Number.parseInt((e.target as HTMLInputElement).value, 10)),
          )
        }
      />
      <Btn
        label="▶"
        onClick={() => props.onChange(clamp(props.current + 1))}
        disabled={props.current >= props.total}
      />
      <Btn
        label="⏭"
        onClick={() => props.onChange(props.total)}
        disabled={props.current >= props.total}
      />
      <span class="text-xs text-stone-500 dark:text-stone-400 tabular-nums w-20 text-right">
        {props.current} / {props.total}
      </span>
    </div>
  )
}
