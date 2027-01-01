import { brand } from './brand'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Minus, Plus } from 'lucide-react'
import { clamp } from './model'

export function ExactValue({
  label,
  value,
  min,
  max,
  unit = '%',
  preview,
  commit,
}: {
  label: string
  value: number
  min: number
  max: number
  unit?: string
  preview?: (value: number | undefined) => void
  commit: (value: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState<string>()
  const cancelled = useRef(false)
  function parse(raw: string) {
    const number = raw.trim().replace(',', '.').replace(/[°%]$/, '').trim()
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(number)) return undefined
    const n = Number(number)
    return Number.isFinite(n) ? clamp(n, min, max) : undefined
  }
  function change(raw: string) {
    setText(raw)
    preview?.(parse(raw))
  }
  if (!editing) {
    return (
      <button
        type="button"
        className="exactValue valueReadout"
        aria-label={label}
        title={'Click to edit ' + label.toLowerCase()}
        onClick={() => setEditing(true)}
      >
        {value}
        {unit}
      </button>
    )
  }
  return (
    <label className="exactValue" title={label + ' (' + min + ' to ' + max + unit + ')'}>
      <input
        autoFocus
        type="text"
        inputMode="decimal"
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        value={text ?? String(value)}
        onFocus={(e) => {
          cancelled.current = false
          e.currentTarget.select()
        }}
        onChange={(e) => change(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === 'Enter') {
            e.preventDefault()
            cancelled.current = e.key === 'Escape'
            e.currentTarget.blur()
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const next =
              (parse(e.currentTarget.value) ?? value) +
              (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)
            change(String(+clamp(next, min, max).toFixed(6)))
          }
        }}
        onBlur={(e) => {
          const n = parse(e.currentTarget.value)
          if (!cancelled.current && text !== undefined && n !== undefined) commit(n)
          preview?.(undefined)
          setText(undefined)
          setEditing(false)
        }}
      />
      <i aria-hidden>{unit}</i>
    </label>
  )
}
export function Logo() {
  return (
    <div className="logo">
      <svg width="40" height="40" viewBox="0 0 42 42" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={'rotate(' + i * 45 + ' 21 21)'}>
            <rect x="17" y="2" width="8" height="12" rx="4" fill={i % 2 ? '#8aa38a' : '#577861'} />
            <path d="M21 5v5" stroke="white" opacity=".8" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        ))}
        <circle cx="21" cy="21" r="4.7" fill="#ca8b82" />
        <circle cx="21" cy="21" r="1.7" fill="white" />
      </svg>
      {brand}
    </div>
  )
}
export function Thread() {
  return (
    <svg className="thread" viewBox="0 0 216 66" fill="none" aria-hidden>
      <path
        d="M2 42C41 3 65 65 103 45C134 29 109 10 101 27C91 52 146 60 163 36"
        stroke="#ab8d78"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {[
        [14, 34, -26],
        [26, 31, 1],
        [38, 33, 16],
        [50, 38, 26],
        [62, 43, 20],
        [74, 47, 12],
        [86, 48, -5],
        [132, 50, 5],
        [144, 48, -17],
      ].map(([x, y, a], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${a})`}>
          <rect
            x="-4.7"
            y="-6"
            width="9.4"
            height="12"
            rx="3.6"
            fill={
              [
                '#76947c',
                '#9bb29b',
                '#d5a657',
                '#cd8d87',
                '#dfa69b',
                '#d6aa60',
                '#76947c',
                '#d49a8e',
                '#8ba388',
              ][i]
            }
          />
          <path d="M-2 -3h3" stroke="white" strokeWidth="1.6" strokeLinecap="round" opacity=".65" />
        </g>
      ))}
      <path
        d="M165 38Q159 42 158 38Q157 36 162 33L212 7Z"
        stroke="#8e8782"
        fill="#b5ada4"
        strokeLinejoin="round"
      />
      <path d="M161 37l7-4" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M163 36q6-7 11 0" stroke="#ab8d78" strokeWidth="1.4" />
    </svg>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Step({
  label,
  value,
  set,
  max = 10000,
  min = 1,
}: {
  label: string
  value: number
  set: (n: number) => void
  max?: number
  min?: number
}) {
  return (
    <div className="field">
      {label}
      <div className="step">
        <button
          title={'Decrease ' + label}
          type="button"
          disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          <Minus />
        </button>
        <input
          aria-label={label}
          type="number"
          min={min}
          max={max}
          value={value || ''}
          onChange={(e) =>
            set(e.target.value === '' ? 0 : clamp(Math.round(+e.target.value), min, max))
          }
          onBlur={() => set(clamp(value, min, max))}
        />
        <button
          type="button"
          title={'Increase ' + label}
          disabled={value >= max}
          onClick={() => set(value + 1)}
        >
          <Plus />
        </button>
      </div>
    </div>
  )
}
export function Actions({
  close,
  go,
  label,
  disabled = false,
}: {
  close: () => void
  go: () => void
  label: string
  disabled?: boolean
}) {
  return (
    <div className="actions row">
      <button onClick={close}>Cancel</button>
      <button className="primary" disabled={disabled} onClick={go}>
        {label}
      </button>
    </div>
  )
}
export function Switch({
  label,
  value,
  set,
}: {
  label: string
  value: boolean
  set: (b: boolean) => void
}) {
  return (
    <label className="switch">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
}
export function NameDialog({
  title,
  initial,
  close,
  go,
}: {
  title: string
  initial: string
  close: () => void
  go: (s: string) => void
}) {
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const n = String(new FormData(e.currentTarget).get('name')).trim()
          if (n) go(n)
        }}
      >
        <label>
          Pattern name
          <input
            name="name"
            defaultValue={initial}
            required
            autoFocus
            maxLength={100}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <div className="actions row">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary">Save</button>
        </div>
      </form>
    </Modal>
  )
}
