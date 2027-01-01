import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { type Pattern, type Patch, type Trim } from './model'
import { Modal, Actions } from './ui'
export function TrimDialog({ p, patch, close }: { p: Pattern; patch: Patch; close: () => void }) {
  const initial = p.palette[0]?.id
  const [t, set] = useState<Trim>(p.trim || { inner: initial, outer: initial, a: 2, b: 4, rows: [] })
  if (!initial)
    return (
      <Modal title="Side trim" close={close}>
        <p>Add a palette color to design your finishing trim.</p>
      </Modal>
    )
  const valid =
    t.rows.length > 0 &&
    t.rows.every((r) => r.row >= 1 && r.row <= p.h && Number.isInteger(r.row)) &&
    new Set(t.rows.map((r) => r.row)).size === t.rows.length
  const options = p.palette.map((c) => (
    <option key={c.id} value={c.id}>
      {c.letter} · {c.name}
    </option>
  ))
  function add() {
    const last = t.rows.at(-1),
      used = new Set(t.rows.map((r) => r.row))
    let row = (last?.row || 0) + 1
    while (row > p.h || used.has(row)) row = row >= p.h ? 1 : row + 1
    set({
      ...t,
      rows: [...t.rows, { row, left: last?.left || initial, right: last?.right || initial }],
    })
  }
  return (
    <Modal title="Side trim" close={close}>
      <p>
        List the rows where you’ll add one bead on each side after weaving. The PDF edge guide keeps
        these counts separate.
      </p>
      <div className="trimList">
        <div className="trimRow">
          <b>Row</b>
          <b>Left</b>
          <b>Right</b>
        </div>
        {t.rows.map((r, i) => {
          const change = (x: Partial<typeof r>) =>
            set({ ...t, rows: t.rows.map((q, j) => (i === j ? { ...q, ...x } : q)) })
          return (
            <div className="trimRow" key={i}>
              <input
                aria-label={'Row ' + (i + 1)}
                type="number"
                value={r.row || ''}
                min={1}
                max={p.h}
                onChange={(e) => change({ row: +e.target.value })}
              />
              {(['left', 'right'] as const).map((k) => (
                <select
                  key={k}
                  aria-label={k + ' color ' + (i + 1)}
                  value={r[k]}
                  onChange={(e) => change({ [k]: e.target.value })}
                >
                  {options}
                </select>
              ))}
              <button
                className="icon"
                title="Remove trim row"
                onClick={() => set({ ...t, rows: t.rows.filter((_, j) => i !== j) })}
              >
                <Trash2 />
              </button>
            </div>
          )
        })}
      </div>
      <button disabled={t.rows.length >= p.h} onClick={add}>
        <Plus />
        Add trim row
      </button>
      {!!t.rows.length && !valid && <small>Use unique whole row numbers from 1 to {p.h}.</small>}
      <h3>Beads between neighboring placements</h3>
      {(['inner', 'outer'] as const).map((key, i) => {
        const k = i ? 'b' : 'a'
        return (
          <div className="trimGap" key={key}>
            <span>{i ? 'Outer edge' : 'Beside band'}</span>
            <input
              aria-label={key + ' bead count'}
              type="number"
              min={0}
              max={100}
              value={t[k]}
              onChange={(e) =>
                set({ ...t, [k]: Math.max(0, Math.min(100, Math.round(+e.target.value))) })
              }
            />
            <select
              aria-label={key + ' color'}
              value={t[key]}
              onChange={(e) => set({ ...t, [key]: e.target.value })}
            >
              {options}
            </select>
          </div>
        )
      })}
      {p.trim && (
        <button
          className="danger"
          onClick={() => {
            patch({ trim: undefined })
            close()
          }}
        >
          Remove side trim
        </button>
      )}
      <Actions
        label="Save trim"
        go={() => {
          patch({ trim: { ...t, rows: [...t.rows].sort((a, b) => a.row - b.row) } })
          close()
        }}
        close={close}
        disabled={!valid}
      />
    </Modal>
  )
}
