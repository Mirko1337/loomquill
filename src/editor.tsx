import { online, projectExtension } from './brand'
import { memoryOnly, notify } from './preferences'
import { write, list, Conflict, conflictText } from './storage'
import { downloadAll } from './archive'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Check,
  Save,
  Settings2,
  FileDown,
  Pencil,
  Eraser,
  PaintBucket,
  Pipette,
  Minus,
  Square,
  SquareDashed,
  Hand,
  PanelLeft,
  PanelRight,
  Plus,
  Palette,
  SlidersHorizontal,
  Copy,
  Download,
  ChevronDown,
  Scissors,
  Triangle,
  SquarePen,
  FlipHorizontal2,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Keyboard,
} from 'lucide-react'
import {
  type Color,
  type Pattern,
  type Cell,
  type Patch,
  stats,
  fmt,
  dimensions,
  backup,
  copyProject,
  remember,
} from './model'
import { Board } from './board'
import { Settings, Taper } from './settings'
import { Modal, NameDialog, Switch } from './ui'
import { Swatch, ColorPicker, PaletteImport } from './colors'
import { TrimDialog } from './trim'
import { PrintDialog } from './print'
import { Shortcuts, useKeys, shortcutFor, slots, badge, ariaKey, displayKey } from './shortcuts'
const tools = [
  ['Pencil', Pencil],
  ['Eraser', Eraser],
  ['Fill', PaintBucket],
  ['Eyedropper', Pipette],
  ['Line', Minus],
  ['Rectangle', Square],
  ['Filled rectangle', Square],
  ['Select', SquareDashed],
  ['Pan', Hand],
] as const
const small = () => innerWidth <= 800
export function Editor({
  initial,
  items,
  leave,
  open,
}: {
  initial: Pattern
  items: Pattern[]
  leave: () => void
  open: (p: Pattern) => void
}) {
  const keys = useKeys()
  const hint = (name: string) => name + ' (' + displayKey(keys[name]) + ')'
  const [p, display] = useState(initial),
    live = useRef(initial),
    saved = useRef(initial)
  const [tool, choose] = useState('Pencil'),
    [id, pick] = useState<Cell>(p.palette[0]?.id || null)
  const color = p.palette.find((c) => c.id === id),
    [editing, edit] = useState<Color>()
  const [left, toggleLeft] = useState(!small()),
    [right, toggleRight] = useState(innerWidth >= 1220)
  const paletteList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (id !== null && !color) pick(p.palette[0]?.id ?? null)
    if (color) paletteList.current?.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' })
  }, [color, id, p.palette, left])
  const [modal, show] = useState(''),
    close = () => show('')
  useEffect(() => {
    const toolsOverlay = window.matchMedia('(max-width: 800px)')
    const materialsOverlay = window.matchMedia('(max-width: 960px)')
    const adapt = () => {
      if (toolsOverlay.matches) toggleLeft(false)
      if (materialsOverlay.matches) toggleRight(false)
    }
    toolsOverlay.addEventListener('change', adapt)
    materialsOverlay.addEventListener('change', adapt)
    return () => {
      toolsOverlay.removeEventListener('change', adapt)
      materialsOverlay.removeEventListener('change', adapt)
    }
  }, [])
  const savedLabel = online ? 'Saved on this device' : 'Saved'
  const [state, status] = useState(memoryOnly ? 'Unsaved changes' : savedLabel),
    [menu, more] = useState(''),
    [name, title] = useState(p.name)
  const history = useRef<Pattern[]>([]),
    future = useRef<Pattern[]>([])
  const [draft, preview] = useState<Cell[] | null>(null)
  const traceFile = useRef<HTMLInputElement>(null)
  const [placing, place] = useState(false)
  const moving = !!p.trace && placing && p.trace.visible
  function setMoving(on: boolean) {
    place(on)
    if (on) {
      choose('Pencil')
      if (small()) toggleLeft(false)
      if (innerWidth <= 960) toggleRight(false)
    }
  }
  useEffect(() => {
    if (!p.trace?.visible) place(false)
  }, [p.trace?.visible])
  const s = useMemo(() => stats(draft ? { ...p, cells: draft } : p), [p, draft])
  const actual = dimensions(p, s.w, s.h)
  const changed = (q: Pattern) => {
    live.current = q
    display(q)
    status(online ? 'Unsaved changes' : 'Saving…')
    title(q.name)
  }
  const patch: Patch = (u) => {
    const q = live.current

    history.current.push(q)
    if (history.current.length > Math.min(120, Math.max(4, Math.floor(6000000 / q.cells.length))))
      history.current.shift()
    future.current = []
    changed({ ...q, ...u, edited: Date.now() })
  }
  function view(u: Partial<Pattern['view']>) {
    const q = live.current

    changed({
      ...q,
      view: { ...q.view, squareGrid: q.view.squareGrid ?? !q.view.beads, ...u },
      edited: Date.now(),
    })
  }
  function undo(redo = false) {
    const from = redo ? future : history,
      to = redo ? history : future,
      q = from.current.pop()
    if (!q) return
    to.current.push(live.current)
    if (q.gauge !== live.current.gauge) remember(q.size, q.gauge)
    changed({ ...q, view: live.current.view, edited: Date.now() })
  }

  const queue = useRef(Promise.resolve())
  async function flush() {
    const q = live.current
    if (q === saved.current) return true
    if (!memoryOnly) status('Saving…')
    let ok = true
    queue.current = queue.current.then(async () => {
      if (q === saved.current) return
      try {
        await write(q, saved.current)
        saved.current = q
        if (q === live.current) status(memoryOnly ? 'Unsaved changes' : savedLabel)
      } catch (err) {
        ok = false
        status(online ? 'Unable to save' : 'Save failed')
        if (online)
          notify(
            err instanceof Conflict
              ? conflictText
              : 'Unable to save. Download your project now, then check available storage and retry.',
          )
      }
    })
    await queue.current
    return ok && saved.current === live.current
  }
  useEffect(() => {
    if (p === saved.current) return
    const t = setTimeout(flush, online ? 700 : 250)
    return () => clearTimeout(t)
  }, [p])
  useEffect(() => {
    const save = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const prevent = (e: BeforeUnloadEvent) => {
      if (memoryOnly || live.current !== saved.current) {
        void flush()
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', save)
    window.addEventListener('beforeunload', prevent)
    return () => {
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', save)
      window.removeEventListener('beforeunload', prevent)
    }
  }, [])
  const lastColor = useRef<Cell>(p.palette[1]?.id ?? null)
  function select(v: Cell) {
    if (color && v !== id) lastColor.current = id
    place(false)
    pick(v)
    if (['Eraser', 'Eyedropper', 'Pan', 'Select'].includes(tool)) choose('Pencil')
    if (small()) toggleLeft(false)
  }
  function toggleTrace() {
    if (!p.trace) return
    place(false)
    patch({ trace: { ...p.trace, visible: !p.trace.visible } })
  }
  function activate(t: string) {
    place(false)
    choose(t)
    if (small()) toggleLeft(false)
  }
  function finish() {
    const n = name.trim() || p.name
    if (n !== p.name) patch({ name: n })
    title(n)
  }

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {})
  keyHandler.current = (e: KeyboardEvent) => {
    if (modal || e.isComposing || document.querySelector('dialog[open]')) return
    const action = shortcutFor(e, keys)
    if (!action) return
    const target = e.target as HTMLElement
    if (
      target?.closest('input:not([type=range]),select,textarea,[contenteditable]') &&
      !(action === 'Save' && (e.ctrlKey || e.metaKey))
    )
      return
    if (action === 'Save') {
      e.preventDefault()
      if (target?.closest('.exactValue')) target.blur()
      finish()
      void flush()
      return
    }
    if (action === 'Undo' || action === 'Redo') {
      e.preventDefault()
      undo(action === 'Redo')
      return
    }
    if (['Keyboard shortcuts', 'Beads / flat color', 'Show / hide tracing image'].includes(action)) {
      e.preventDefault()
      if (e.repeat) return
      more('')
      if (action === 'Keyboard shortcuts') show('shortcuts')
      if (action === 'Show / hide tracing image') toggleTrace()
      if (action === 'Beads / flat color') view({ beads: !live.current.view.beads })
      return
    }
    const slot = slots.indexOf(action)
    if (slot >= 0 || ['Previous swatch', 'Next swatch', 'Swap last two colors'].includes(action)) {
      e.preventDefault()
      if (e.repeat && action === 'Swap last two colors') return
      const palette = p.palette
      const index = palette.findIndex((c) => c.id === id)
      const next =
        action === 'Swap last two colors'
          ? (palette.find((c) => c.id === lastColor.current) ?? palette.find((c) => c.id !== id))
          : action === 'Previous swatch'
            ? palette[index <= 0 ? palette.length - 1 : index - 1]
            : action === 'Next swatch'
              ? palette[(index + 1) % palette.length]
              : palette[slot]
      if (next) select(next.id)
      return
    }
    if (tools.some(([name]) => name === action)) {
      e.preventDefault()
      more('')
      activate(action)
    }
    if (action === 'Cancel / deselect') {
      e.preventDefault()
      place(false)
      more('')
      if (small()) {
        toggleLeft(false)
        toggleRight(false)
      }
    }
  }
  useEffect(() => {
    const keys = (event: KeyboardEvent) => keyHandler.current(event)
    window.addEventListener('keydown', keys, true)
    return () => window.removeEventListener('keydown', keys, true)
  }, [])
  const buy = (n: number) => Math.ceil((n * 11) / 10)
  const totalBuy = s.used.reduce((n, c) => n + buy(s.counts.get(c.id)!), 0)
  const toggle = (s: string) => more(menu === s ? '' : s)
  return (
    <div
      className="editor"
      onPointerDown={(e) => {
        if (!(e.target as Element).closest('.popup')) more('')
      }}
    >
      <header className="editHead row">
        <button
          className="icon"
          title="Back to projects"
          onClick={async () => {
            if ((await flush()) || confirm('Saving failed. Leave without the latest changes?')) leave()
          }}
        >
          <ArrowLeft />
        </button>
        <input
          aria-label="Project name"
          maxLength={100}
          value={name}
          onChange={(e) => title(e.target.value)}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') title(p.name)
          }}
        />
        <small
          role="status"
          className={
            'row saveState ' + (state.includes('failed') || state === 'Unable to save' ? 'danger' : '')
          }
        >
          {state === savedLabel && <Check />}
          {state}
        </small>
        <div className="spacer" />
        <button
          className="icon"
          title={hint('Undo')}
          aria-keyshortcuts={ariaKey(keys.Undo)}
          disabled={!history.current.length}
          onClick={() => undo()}
        >
          <Undo2 />
        </button>
        <button
          className="icon"
          title={hint('Redo')}
          aria-keyshortcuts={ariaKey(keys.Redo)}
          disabled={!future.current.length}
          onClick={() => undo(true)}
        >
          <Redo2 />
        </button>
        <div className="divider" />
        <button
          className="icon"
          title="Save"
          aria-keyshortcuts={ariaKey(keys.Save)}
          onClick={() => flush()}
        >
          <Save />
          <span>Save</span>
        </button>
        <div className="popup">
          <button className="icon" title="More save options" onClick={() => toggle('save')}>
            <ChevronDown />
          </button>
          {menu === 'save' && (
            <div className="menu">
              <button
                onClick={() => {
                  show('as')
                  more('')
                }}
              >
                <Copy />
                Save as new pattern
              </button>
              <button
                onClick={() => {
                  backup(p)
                  more('')
                }}
              >
                <Download />
                {online ? 'Download project' : 'Download ' + projectExtension}
              </button>
              {online && (
                <button
                  onClick={async () => {
                    more('')
                    if (await flush()) downloadAll(await list())
                    else notify('Download this project first. Its edits are not saved.')
                  }}
                >
                  <Download />
                  Backup all projects
                </button>
              )}
              <small>
                Local saves stay in this browser. Download a file to keep a portable backup.
              </small>
            </div>
          )}
        </div>
        <button className="icon" title="Pattern settings" onClick={() => show('settings')}>
          <Settings2 />
          <span>Settings</span>
        </button>
        <button className="primary" title="Export PDF" onClick={() => show('pdf')}>
          <FileDown />
          <span>Export PDF</span>
        </button>
      </header>
      <div className="editMain">
        {left && (
          <aside className="tools">
            <div className="toolGroup">
              <h3>Tools</h3>
              <div className="toolGrid">
                {tools.map(([t, Icon]) => (
                  <button
                    key={t}
                    title={hint(t)}
                    aria-keyshortcuts={ariaKey(keys[t])}
                    aria-pressed={!moving && tool === t}
                    className={!moving && tool === t ? 'chosen' : ''}
                    onClick={() => activate(t)}
                  >
                    <Icon fill={t === 'Filled rectangle' ? 'currentColor' : 'none'} />
                    <kbd aria-hidden>{badge(keys[t])}</kbd>
                  </button>
                ))}
                <button
                  title={hint('Keyboard shortcuts')}
                  aria-keyshortcuts={ariaKey(keys['Keyboard shortcuts'])}
                  onClick={() => show('shortcuts')}
                >
                  <Keyboard />
                  <kbd aria-hidden>{badge(keys['Keyboard shortcuts'])}</kbd>
                </button>
              </div>
              <div className="row mirror">
                <FlipHorizontal2 />
                Mirror
                <select
                  aria-label="Symmetry"
                  value={p.view.mirror}
                  onChange={(e) => view({ mirror: e.target.value })}
                >
                  {['Off', 'Horizontal', 'Vertical', 'Both'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <button className="full" onClick={() => show('taper')}>
                <Triangle />
                Taper ends
              </button>
            </div>
            <div className="paletteHeading row between">
              <h3>Palette</h3>
              <button className="icon" title="Reuse a palette" onClick={() => show('reuse')}>
                <Palette />
              </button>
            </div>
            <button
              className={'swatchRow blankRow ' + (!color ? 'chosen' : '')}
              onClick={() => select(null)}
            >
              <Swatch />
              No bead
            </button>
            <div className="colors" ref={paletteList}>
              {p.palette.map((c, i) => (
                <div key={c.id} className={'swatchRow ' + (c === color ? 'chosen' : '')}>
                  <button
                    title={c.name}
                    aria-keyshortcuts={slots[i] ? ariaKey(keys[slots[i]]) : undefined}
                    onClick={() => select(c.id)}
                  >
                    <Swatch color={c} />
                    <span>
                      {c.name}
                      <small>{fmt(s.counts.get(c.id) || 0)} beads</small>
                    </span>
                    {slots[i] && <kbd aria-hidden>{badge(keys[slots[i]])}</kbd>}
                  </button>
                  <button
                    title={'Edit ' + c.name}
                    onClick={() => {
                      edit(c)
                      show('color')
                    }}
                  >
                    <SquarePen />
                  </button>
                </div>
              ))}
            </div>
            <button
              className="add"
              onClick={() => {
                edit(undefined)
                show('color')
              }}
            >
              <Plus />
              Add color
            </button>
          </aside>
        )}
        <main className="workspace">
          <div className="viewbar row">
            <button
              title="Toggle tools"
              className={'icon ' + (left ? 'active' : '')}
              onClick={() => {
                toggleLeft(!left)
                if (small()) toggleRight(false)
              }}
            >
              <PanelLeft />
            </button>
            <button
              title="Current color"
              className="current"
              onClick={() => {
                toggleLeft(true)
                if (small()) toggleRight(false)
              }}
            >
              <Swatch color={tool === 'Eraser' ? undefined : color} />
              <span>{moving ? 'Move image' : tool}</span>
            </button>
            <div className="spacer" />
            <div className="segment row" role="group" aria-label="Paint appearance">
              <button
                className={p.view.beads ? 'active' : ''}
                title="Bead view"
                aria-pressed={p.view.beads}
                onClick={() => view({ beads: true })}
              >
                <i
                  className="paintSample glassSample"
                  aria-hidden
                  style={{ backgroundColor: color?.hex }}
                />
                <span>Beads</span>
              </button>
              <button
                title="Flat chart view"
                aria-pressed={!p.view.beads}
                className={!p.view.beads ? 'active' : ''}
                onClick={() => view({ beads: false })}
              >
                <i className="paintSample" aria-hidden style={{ backgroundColor: color?.hex }} />
                <span>Flat color</span>
              </button>
              <kbd title={hint('Beads / flat color')}>{badge(keys['Beads / flat color'])}</kbd>
            </div>
            <div className="popup">
              <button title="Display options" className="icon" onClick={() => toggle('view')}>
                <SlidersHorizontal />
              </button>
              {menu === 'view' && (
                <div className="menu">
                  {(
                    [
                      ['grid', 'Grid lines'],
                      ['squareGrid', 'Square cells'],
                      ['numbers', 'Numbering'],
                      ['letters', 'Color letters'],
                      ['center', 'Center guides'],
                    ] as const
                  ).map(([k, label]) => (
                    <Switch
                      key={k}
                      label={label}
                      value={p.view[k] ?? !p.view.beads}
                      set={(v) => view({ [k]: v })}
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="traceButtons row">
              <button
                type="button"
                className={'icon ' + (moving ? 'active' : '')}
                title="Trace image"
                aria-pressed={moving}
                onClick={() => {
                  if (!p.trace) {
                    traceFile.current?.click()
                    return
                  }
                  if (!p.trace.visible) patch({ trace: { ...p.trace, visible: true } })
                  setMoving(!moving)
                }}
              >
                <ImageIcon />
                <span>Trace image</span>
              </button>
              {p.trace && (
                <button
                  type="button"
                  className="icon"
                  title={p.trace.visible ? 'Hide tracing image' : 'Show tracing image'}
                  aria-keyshortcuts={ariaKey(keys['Show / hide tracing image'])}
                  onClick={toggleTrace}
                >
                  {p.trace.visible ? <Eye /> : <EyeOff />}
                </button>
              )}
            </div>
            <div className="spacer" />
            <button
              title="Materials"
              className={'icon ' + (right ? 'active' : '')}
              onClick={() => {
                toggleRight(!right)
                if (small()) toggleLeft(false)
              }}
            >
              <PanelRight />
              <span>Materials</span>
            </button>
          </div>
          <Board
            tracing={{ input: traceFile, moving, setMoving }}
            p={p}
            patch={patch}
            preview={preview}
            tool={tool}
            select={select}
            color={color?.id || null}
            total={fmt(s.n) + ' beads'}
            status={p.size + ' · ' + (s.n ? actual : dimensions(p))}
          />
        </main>
        {right && (
          <aside className="materials">
            <h3>Materials</h3>
            <p>PRECIOSA Czech Rocailles · {p.size}</p>
            <div className="counts">
              <div>
                <strong>{fmt(s.n)}</strong>Beads
              </div>
              <div>
                <strong>{s.used.length}</strong>Colors
              </div>
            </div>
            <section className="measure">
              <small>Estimated occupied size</small>
              <strong>{actual}</strong>
              <small>
                Full grid · {dimensions(p)}
                <br />
                {p.w} columns × {p.h} rows
              </small>
            </section>
            <Switch
              label="Include 10% spare beads"
              value={p.view.spare}
              set={(spare) => view({ spare })}
            />
            <div className="matRow">
              <small>Color</small>
              <small>Exact</small>
              {p.view.spare && <small>Buy</small>}
            </div>
            {s.used.map((c) => (
              <div key={c.id} className="matRow">
                <span>
                  <Swatch color={c} />
                  <span>
                    {c.name}
                    {c.code && <small>{c.code}</small>}
                  </span>
                </span>
                <b>{fmt(s.counts.get(c.id)!)}</b>
                {p.view.spare && <b>{fmt(buy(s.counts.get(c.id)!))}</b>}
              </div>
            ))}
            <div className="matRow">
              <b>Total</b>
              <b>{fmt(s.n)}</b>
              {p.view.spare && <b>{fmt(totalBuy)}</b>}
            </div>
            <button
              className="full trimBtn"
              title="Plan extra beads sewn onto the edges after weaving"
              onClick={() => show('trim')}
            >
              <Scissors />
              {p.trim ? 'Edit side trim' : 'Add side trim'}
            </button>
            <small>
              Optional beads sewn along the edges after weaving. The PDF counts them separately.
            </small>
          </aside>
        )}
      </div>
      {modal === 'shortcuts' && (
        <Modal title="Keyboard shortcuts" close={close} wide>
          <Shortcuts />
        </Modal>
      )}
      {modal === 'settings' && (
        <Settings
          existing={p}
          save={(q) => {
            patch(q)
            close()
          }}
          close={close}
        />
      )}
      {modal === 'taper' && <Taper p={p} patch={patch} close={close} />}
      {modal === 'color' && (
        <ColorPicker p={p} patch={patch} select={select} current={editing} close={close} />
      )}
      {modal === 'reuse' && (
        <PaletteImport p={p} patch={patch} others={items.filter((i) => i.id !== p.id)} close={close} />
      )}
      {modal === 'trim' && <TrimDialog p={p} patch={patch} close={close} />}
      {modal === 'pdf' && <PrintDialog p={p} close={close} />}
      {modal === 'as' && (
        <NameDialog
          title="Save as new pattern"
          initial={p.name + ' copy'}
          close={close}
          go={async (name) => {
            const q = copyProject(p, name)
            try {
              if ((await flush()) || online) {
                await write(q)
                open(q)
              }
            } catch {
              alert('Could not save this copy. Please download your project.')
            }
          }}
        />
      )}
    </div>
  )
}
