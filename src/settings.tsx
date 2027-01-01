import { useState, useRef, useEffect } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import {
  defaults,
  fresh,
  remember,
  remembered,
  resize,
  taper,
  fmt,
  type Size,
  type Gauge,
  type Pattern,
  type Cell,
  type Patch,
} from './model'
import { Modal, Actions, Step } from './ui'
const quickSizes: Size[] = ['6/0', '8/0', '10/0', '11/0', '12/0', '15/0']
const allSizes = Object.keys(defaults) as Size[]
export function Settings({
  existing,
  close,
  save,
}: {
  existing?: Pattern
  close: () => void
  save: (p: Pattern) => void
}) {
  const [p, set] = useState(() => existing || fresh()),
    [mm, unit] = useState(false),
    [anchor, align] = useState('11')
  const [axis, mode] = useState(''),
    [pos, at] = useState(1),
    [num, amount] = useState(1)
  const [fill, bg] = useState<Cell>(null)
  const patch: Patch = (u) => set({ ...p, ...u })
  const [gauges, keep] = useState<Partial<Record<Size, Gauge>>>({ [p.size]: p.gauge })
  const [expanded, expand] = useState(!quickSizes.includes(p.size))
  const sizes = expanded
    ? allSizes
    : allSizes.filter((size) => quickSizes.includes(size) || size === p.size)
  const [wx, wy] = [p.gauge.x, p.gauge.y]
  const w = axis ? existing!.w + (axis === 'Columns' ? num : 0) : p.w,
    h = axis ? existing!.h + (axis === 'Rows' ? num : 0) : p.h
  const valid =
    w > 0 &&
    h > 0 &&
    w <= 10000 &&
    h <= 100000 &&
    w * h <= 2000000 &&
    wx >= 0.000001 &&
    wy >= 0.000001 &&
    wx <= 100 &&
    wy <= 100 &&
    (!axis || num * pos > 0)
  const change = (x: number, y: number, measured = true) => {
    const gauge = { x, y, measured }
    keep({ ...gauges, [p.size]: gauge })
    patch({ gauge })
  }
  function submit() {
    let cells: Cell[],
      trace = p.trace,
      trim = p.trim
    if (existing) {
      const result = resize(existing, w, h, anchor, axis, pos - 1, num)
      if (result.lost && !confirm('This removes ' + fmt(result.lost) + ' placed beads. Resize anyway?'))
        return
      trim = result.trim
      trace = result.trace
      if (
        (trim?.rows.length || 0) < (p.trim?.rows.length || 0) &&
        !confirm('Resizing will remove side trim outside the new rows. Continue?')
      )
        return
      cells = result.cells
    } else cells = Array(w * h).fill(fill)
    remember(p.size, p.gauge)
    save({ ...p, w, h, cells, trim, trace, name: p.name.trim() || 'Untitled pattern' })
  }
  const ratio = (w * wx) / (h * wy) || 1
  return (
    <Modal title={existing ? 'Pattern settings' : 'New pattern'} close={close}>
      <label>
        Pattern name
        <input
          autoFocus
          placeholder="Untitled pattern"
          maxLength={100}
          value={p.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <div className="field">
        <div className="row between sizeHeading">
          PRECIOSA Czech Rocailles
          <button
            type="button"
            className="textbtn"
            aria-expanded={expanded}
            aria-controls="beadSizes"
            onClick={() => expand(!expanded)}
          >
            {expanded ? 'Fewer sizes' : 'All 15 sizes'} <ChevronDown />
          </button>
        </div>
        <div className="sizes" id="beadSizes" role="group" aria-label="Bead size">
          {sizes.map((size) => {
            const d = defaults[size].y
            return (
              <button
                key={size}
                aria-pressed={p.size === size}
                title={size + ' · ' + d + ' mm nominal diameter'}
                className={p.size === size ? 'chosen' : ''}
                onClick={() => patch({ size, gauge: gauges[size] || remembered(size) })}
              >
                <i style={{ width: d * 6 }} />
                <div>
                  {size}
                  <small>{d} mm</small>
                </div>
                {p.size === size && <Check size={15} />}
              </button>
            )
          })}
        </div>
      </div>
      {existing && (
        <label>
          Grid adjustment
          <select
            value={axis}
            onChange={(e) => {
              mode(e.target.value)
              at(1)
            }}
          >
            <option value="">Resize grid</option>
            <option value="Rows">Insert rows</option>
            <option value="Columns">Insert columns</option>
          </select>
        </label>
      )}
      {axis ? (
        <div className="pair">
          <Step
            label={'Before ' + axis.slice(0, -1).toLowerCase()}
            value={pos}
            set={at}
            max={(axis === 'Rows' ? existing!.h : existing!.w) + 1}
          />
          <Step label={axis + ' to add'} value={num} set={amount} />
        </div>
      ) : (
        <div className="pair">
          <Step label="Columns" value={w} set={(w) => patch({ w })} />
          <Step label="Rows" value={h} set={(h) => patch({ h })} max={100000} />
        </div>
      )}
      {existing && !axis && (
        <label>
          Anchor artwork
          <select value={anchor} onChange={(e) => align(e.target.value)}>
            {['Top', 'Middle', 'Bottom'].flatMap((a, y) =>
              ['left', 'center', 'right'].map((b, x) => (
                <option key={x + '' + y} value={x + '' + y}>
                  {x === 1 && y === 1 ? 'Center' : a + ' ' + b}
                </option>
              )),
            )}
          </select>
        </label>
      )}
      {!existing && (
        <label>
          Starting fill
          <select value={fill || ''} onChange={(e) => bg(e.target.value || null)}>
            <option value="">Empty grid · No beads</option>
            {p.palette.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <section className="estimate">
        <div className="row between">
          <b>Estimated finished size</b>
          <button onClick={() => unit(!mm)}>{mm ? 'Show cm' : 'Show mm'}</button>
        </div>
        <div className="row between">
          <div>
            Width
            <strong>
              {((w * wx) / (mm ? 1 : 10)).toFixed(1)} {mm ? 'mm' : 'cm'}
            </strong>
          </div>
          <div>
            Length
            <strong>
              {((h * wy) / (mm ? 1 : 10)).toFixed(1)} {mm ? 'mm' : 'cm'}
            </strong>
          </div>
          <span
            className="ratio"
            style={{ width: Math.min(104, 46 / ratio) || 1, height: Math.min(46, 104 * ratio) || 1 }}
          />
        </div>
        <small>
          {p.gauge.measured ? 'Calibrated from your sample.' : 'Approximate gauge.'} Beads, thread and
          tension affect size. Excludes clasps and hardware.
        </small>
      </section>
      <details>
        <summary>
          Fine-tune measurements <ChevronDown size={16} />
        </summary>
        <p>Measure a woven sample in mm. This gauge is remembered for {p.size} beads.</p>
        <div className="pair">
          {['Width of 10 columns', 'Length of 10 rows'].map((a, i) => (
            <label key={a}>
              {a}
              <input
                type="number"
                step=".1"
                min=".1"
                max="1000"
                value={+([wx, wy][i] * 10).toFixed(3) || ''}
                onChange={(e) =>
                  i ? change(wx, +e.target.value / 10) : change(+e.target.value / 10, wy)
                }
              />
            </label>
          ))}
        </div>
        <button
          className="textbtn"
          onClick={() => change(defaults[p.size].x, defaults[p.size].y, false)}
        >
          Reset approximate gauge
        </button>
      </details>
      {(w > 10000 || h > 100000) && <p>Use at most 10,000 columns and 100,000 rows.</p>}
      {w * h > 2000000 && <p>Choose up to 2 million positions.</p>}
      <Actions
        close={close}
        go={submit}
        disabled={!valid}
        label={existing ? 'Apply changes' : 'Create pattern'}
      />
    </Modal>
  )
}
export function Taper({ p, close, patch }: { p: Pattern; close: () => void; patch: Patch }) {
  const [end, set] = useState('Both'),
    [tip, remain] = useState(p.w % 2 ? 1 : Math.min(2, p.w)),
    [rows, length] = useState(Math.max(1, Math.min(Math.floor((p.w - tip) / 2), Math.floor(p.h / 2))))
  const [custom, align] = useState(false),
    [start, move] = useState(1)
  const limit = Math.max(1, Math.floor(p.h / (end === 'Both' ? 2 : 1))),
    n = Math.min(limit, rows) || 1,
    t = tip || 1
  const a = custom && t < p.w ? (Math.min(start, p.w - t + 1) - 1) / (p.w - t) : 0.5
  const { mask, cells } = taper(p, end, n, t, a),
    lost = p.cells.filter((v, i) => v && !mask[i]).length
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!,
      ctx = c.getContext('2d')!,
      colors = new Map(p.palette.map((v) => [v.id, v.hex]))
    ctx.clearRect(0, 0, c.width, c.height)
    const count = Math.min(p.h, n + 3),
      d = Math.min(410 / p.w, 280 / count)
    for (const [i, offset] of [0, p.h - count].entries()) {
      const x0 = 220 + i * 460 - (d * p.w) / 2
      for (let y = 0; y < count; y++)
        for (let x = 0; x < p.w; x++) {
          const j = (y + offset) * p.w + x
          if (mask[j]) {
            ctx.fillStyle = colors.get(cells[j] || '') || '#cedcd0'
            ctx.fillRect(x0 + x * d, 10 + y * d, d * 0.92, d * 0.92)
          }
        }
    }
  })
  return (
    <Modal title="Taper ends" close={close}>
      <div className="taper">
        <canvas ref={ref} width={900} height={300} />
        <div className="pair">
          <span>Top</span>
          <span>Bottom</span>
        </div>
      </div>
      <p>
        Pale sage shows empty positions inside the shape. Tapering clears beads outside it and keeps all
        colors inside.
      </p>
      <label>
        Ends
        <select value={end} onChange={(e) => set(e.target.value)}>
          {['Both', 'Top', 'Bottom'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="pair">
        <Step label="Taper rows" max={limit} value={Math.min(rows, limit)} set={length} />
        <Step label="Beads at tip" value={tip} set={remain} max={p.w} />
      </div>
      <label>
        Alignment
        <select onChange={(e) => align(e.target.value === 'Custom')}>
          <option>Centered</option>
          <option>Custom</option>
        </select>
      </label>
      {custom && (
        <Step
          label="First column at tip"
          max={p.w - t + 1}
          value={Math.min(start, p.w - t + 1)}
          set={move}
        />
      )}
      <small>
        {fmt(lost)} beads will be removed. {lost === 0 ? 'Fill the area first to shape the ends.' : ''}
      </small>
      <Actions
        close={close}
        go={() => {
          patch({ cells })
          close()
        }}
        disabled={!rows || !tip || !lost}
        label="Apply taper"
      />
    </Modal>
  )
}
