import { letter } from './model'
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowDown, Trash2, Copy, Replace } from 'lucide-react'
import {
  type Color,
  type Pattern,
  type Cell,
  type Patch,
  clamp,
  ink,
  trimUses,
  nextLetter,
  uid,
} from './model'
import { Modal, Actions } from './ui'
const hex = (rgb: number[]) =>
  '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')
const rgb = (s: string) =>
  s
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16))
function hsv(s: string) {
  const [r, g, b] = rgb(s).map((v) => v / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  return [
    d ? ((v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 : 0,
    v ? d / v : 0,
    v,
  ]
}
function values([h, s, v]: number[]) {
  return [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
  })
}
export function Swatch({ color }: { color?: Color }) {
  return color ? (
    <i className="swatch" style={{ background: color.hex, color: ink(color.hex) }}>
      {color.letter}
    </i>
  ) : (
    <i className="swatch blank" />
  )
}
export function ColorPicker({
  p,
  current,
  patch,
  close,
  select,
}: {
  p: Pattern
  current?: Color
  patch: Patch
  close: () => void
  select: (id: Cell) => void
}) {
  const [c, change] = useState<Color>(
    () => current || { name: '', hex: '#bd777d', code: '', id: uid(), letter: nextLetter(p.palette) },
  )
  const [model, set] = useState(hsv(c.hex)),
    [h, s, v] = model
  const [input, type] = useState(c.hex),
    [mode, ask] = useState(''),
    [target, pick] = useState('')
  const wheel = useRef<HTMLCanvasElement>(null)
  const index = p.palette.findIndex((b) => b.id === c.id)
  const count = p.cells.filter((b) => b === c.id).length
  const usedInTrim = trimUses(p.trim, c.id)
  const validHex = /^#?[a-f\d]{6}$/i.test(input)
  const other = p.palette.filter((b) => b.id !== c.id)
  function apply(m: number[], exact = hex(values(m))) {
    change({ ...c, hex: exact })
    set(m)
    type(exact)
  }
  useEffect(() => {
    const canvas = wheel.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!,
      im = ctx.createImageData(300, 300)
    for (let y = 0; y < 300; y++)
      for (let x = 0; x < 300; x++) {
        const r = Math.hypot(x - 150, y - 150) / 150
        if (r <= 1)
          im.data.set(
            [...values([((Math.atan2(y - 150, x - 150) * 180) / Math.PI + 360) % 360, r, 1]), 255],
            4 * (300 * y + x),
          )
      }
    ctx.putImageData(im, 0, 0)
  }, [mode])
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - r.left) / r.width) * 2 - 1,
      y = ((e.clientY - r.top) / r.height) * 2 - 1
    apply([((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, Math.min(1, Math.hypot(x, y)), v || 1])
  }
  function reorder(d: number) {
    const palette = p.palette.slice()
    palette.splice(index, 1)
    palette.splice(index + d, 0, current!)
    patch({ palette })
  }
  function save(duplicate = false) {
    if ((!current || duplicate) && p.palette.length >= 4096) {
      alert('This palette already has 4,096 colors.')
      return
    }
    const copy = {
      ...c,
      id: duplicate ? uid() : c.id,
      letter: duplicate ? nextLetter(p.palette) : c.letter,
      name: ((c.name.trim() || 'Color ' + c.letter) + (duplicate ? ' copy' : '')).slice(0, 120),
    }
    patch({
      palette:
        current && !duplicate
          ? p.palette.map((b) => (b.id === copy.id ? copy : b))
          : [...p.palette, copy],
    })
    select(copy.id)
    close()
  }
  if (mode)
    return (
      <Modal title={mode + ' ' + current!.name} close={() => ask('')}>
        <p>
          {count || usedInTrim
            ? count + ' loom beads use this color. Choose what to do with them.'
            : 'Remove this unused color from the palette?'}
        </p>
        {usedInTrim && (
          <p>
            This color is also used in the side trim. Choose a replacement for the trim or edit the edge
            guide first.
          </p>
        )}
        {(!!count || usedInTrim) && (
          <label>
            Replace beads with
            <select value={target} onChange={(e) => pick(e.target.value)}>
              <option value="">
                {usedInTrim ? 'Choose replacement' : 'No bead · Clear positions'}
              </option>
              {other.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.letter} · {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Actions
          disabled={!!usedInTrim && !target}
          label={mode === 'Delete' ? 'Delete color' : 'Replace beads'}
          close={() => ask('')}
          go={() => {
            const swap = (v: string) => (v === c.id ? target : v),
              t = p.trim
            patch({
              trim:
                t && usedInTrim
                  ? {
                      ...t,
                      inner: swap(t.inner),
                      outer: swap(t.outer),
                      rows: t.rows.map((r) => ({ ...r, left: swap(r.left), right: swap(r.right) })),
                    }
                  : t,
              palette: mode === 'Delete' ? other : p.palette,
              cells: p.cells.map((b) => (b === c.id ? target || null : b)),
            })
            select(target || null)
            close()
          }}
        />
      </Modal>
    )
  return (
    <Modal title={current ? 'Edit color' : 'Add color'} close={close}>
      <div className="picker">
        <div className="wheel">
          <canvas
            ref={wheel}
            width={300}
            height={300}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              point(e)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
            }}
          />
          <span
            style={{
              left: 50 + 49 * s * Math.cos((h * Math.PI) / 180) + '%',
              top: 50 + 49 * s * Math.sin((h * Math.PI) / 180) + '%',
            }}
          />
        </div>
        <div>
          <div className="previewColor" style={{ background: c.hex, color: ink(c.hex) }}>
            {c.letter}
          </div>
          {['Saturation', 'Brightness'].map((t, i) => (
            <label key={t}>
              {t} · {Math.round(model[i + 1] * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(model[i + 1] * 100)}
                onChange={(e) =>
                  apply(i ? [h, s, +e.target.value / 100] : [h, +e.target.value / 100, v])
                }
              />
            </label>
          ))}
        </div>
      </div>
      <div className="channels">
        <label>
          HEX
          <input
            maxLength={7}
            value={input}
            onChange={(e) => {
              const str = e.target.value
              type(str)
              if (/^#?[a-f\d]{6}$/i.test(str)) {
                const x = '#' + str.replace('#', '')
                apply(hsv(x), x)
              }
            }}
            aria-invalid={!validHex}
          />
        </label>
        {rgb(c.hex).map((n, i) => (
          <label key={i}>
            {'RGB'[i]}
            <input
              type="number"
              min={0}
              max={255}
              value={n}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const a = rgb(c.hex)
                a[i] = +e.target.value
                const x = hex(a)
                apply(hsv(x), x)
              }}
            />
          </label>
        ))}
      </div>
      {!validHex && <small className="danger">Enter six hexadecimal digits, such as #A69480.</small>}
      <div className="pair">
        <label>
          Color name
          <input
            autoFocus
            maxLength={60}
            placeholder={'Color ' + c.letter}
            value={c.name}
            onChange={(e) => change({ ...c, name: e.target.value })}
          />
        </label>
        <label>
          Product code <small>Optional</small>
          <input
            maxLength={40}
            value={c.code}
            onChange={(e) => change({ ...c, code: e.target.value })}
          />
        </label>
      </div>
      {current && (
        <div className="row editColors">
          <button title="Move up" disabled={!index} onClick={() => reorder(-1)}>
            <ArrowUp />
          </button>
          <button
            title="Move down"
            disabled={index === p.palette.length - 1}
            onClick={() => reorder(1)}
          >
            <ArrowDown />
          </button>
          <button title="Duplicate color" disabled={!validHex} onClick={() => save(true)}>
            <Copy />
            Duplicate
          </button>
          <button title="Replace color" disabled={!count && !usedInTrim} onClick={() => ask('Replace')}>
            <Replace />
            Replace
          </button>
          <button className="danger" title="Delete color" onClick={() => ask('Delete')}>
            <Trash2 />
          </button>
        </div>
      )}
      <Actions close={close} label="Save color" disabled={!validHex} go={() => save()} />
    </Modal>
  )
}
export function PaletteImport({
  p,
  others,
  close,
  patch,
}: {
  p: Pattern
  others: Pattern[]
  close: () => void
  patch: Patch
}) {
  const [id, pick] = useState(others[0]?.id),
    item = others.find((o) => o.id === id)
  return (
    <Modal title="Reuse a palette" close={close}>
      {item ? (
        <>
          <label>
            From pattern
            <select value={id} onChange={(e) => pick(e.target.value)}>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row wrap">
            {item.palette.map((c) => (
              <Swatch key={c.id} color={c} />
            ))}
          </div>
          <p>Add independent copies of these colors to your current palette.</p>
          <Actions
            label="Add palette"
            close={close}
            go={() => {
              if (p.palette.length + item.palette.length > 4096) {
                alert('The combined palette would exceed 4,096 colors.')
                return
              }
              const palette = p.palette.slice()
              const used = new Set(palette.map((c) => c.letter))
              let i = 0
              for (const c of item.palette) {
                while (used.has(letter(i))) i++
                palette.push({ ...c, id: uid(), letter: letter(i++) })
              }
              patch({ palette })
              close()
            }}
          />
        </>
      ) : (
        <p>Save a second pattern to reuse its palette here.</p>
      )}
    </Modal>
  )
}
