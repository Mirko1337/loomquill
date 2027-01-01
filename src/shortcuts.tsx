import { preferences } from './preferences'
import { useState, useSyncExternalStore, type KeyboardEvent as KeyEvent } from 'react'
import { RotateCcw } from 'lucide-react'

const groups = {
  'Drawing tools': {
    Pencil: 'P',
    Eraser: 'E',
    Fill: 'G',
    Eyedropper: 'I',
    Line: 'L',
    Rectangle: 'R',
    'Filled rectangle': 'F',
    Select: 'S',
    Pan: 'H',
  },
  Colors: {
    'Previous swatch': '[',
    'Next swatch': ']',
    'Swap last two colors': 'X',
    'Sample while drawing': 'Alt',
  },
  Canvas: {
    'Pan temporarily': 'Space',
    'Zoom in': '+',
    'Zoom out': '-',
    'Fit pattern': '0',
    'Beads / flat color': 'B',
    'Show / hide tracing image': 'T',
  },
  Editing: {
    'Copy selection': 'Ctrl+C',
    'Paste selection': 'Ctrl+V',
    'Clear selected beads': 'Delete',
    Undo: 'Ctrl+Z',
    Redo: 'Ctrl+Shift+Z',
    Save: 'Ctrl+S',
    'Cancel / deselect': 'Esc',
    'Keyboard shortcuts': '?',
  },
}
export const slots = Array.from({ length: 9 }, (_, i) => 'Swatch ' + (i + 1))
type Keys = Record<string, string>
const defaults: Keys = Object.assign(
  {},
  ...Object.values(groups),
  Object.fromEntries(slots.map((name, i) => [name, String(i + 1)])),
)
export const validKeys = (v: Record<string, unknown>) =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.entries(v).every(
    ([k, s]) =>
      Object.hasOwn(defaults, k) &&
      typeof s === 'string' &&
      s.length > 0 &&
      s.length < 50 &&
      !/[\x00-\x1f]/.test(s),
  )
const actions = Object.keys(defaults)
const storageKey = 'loomly.shortcuts.v1'
function read(): Keys {
  try {
    const saved = JSON.parse(preferences.getItem(storageKey) || '{}')
    const result = { ...defaults }
    for (const action of actions) {
      const key = saved?.[action]
      if (typeof key === 'string' && key.length && key.length < 50) result[action] = key
    }
    if (new Set(Object.values(result)).size === actions.length) return result
  } catch {}
  return defaults
}
let current = read()
const subscribers = new Set<() => void>()
function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}
export function useKeys() {
  return useSyncExternalStore(subscribe, () => current)
}
const mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')
export const displayKey = (key: string) =>
  mac ? key.replace('Ctrl', '⌘').replace('Alt', 'Option') : key
export const ariaKey = (key: string) =>
  key
    .replace('Ctrl', mac ? 'Meta' : 'Control')
    .replace('Esc', 'Escape')
    .replace(/\+$/, 'Plus')
export function badge(key: string) {
  return displayKey(key)
    .replace('Ctrl+', '⌃')
    .replace('⌘+', '⌘')
    .replace('Alt+', '⌥')
    .replace('Option+', '⌥')
    .replace('Shift+', '⇧')
    .replace('Space', '␣')
    .replace('Backspace', '⌫')
    .replace('Delete', 'Del')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowDown', '↓')
    .replace('ArrowUp', '↑')
}

const modifiers = ['Control', 'Meta', 'Alt', 'Shift']
const holds = ['Pan temporarily', 'Sample while drawing']
function keyName(e: KeyboardEvent) {
  if (modifiers.includes(e.key)) return e.key === 'Control' || e.key === 'Meta' ? 'Ctrl' : e.key
  const key =
    e.key === ' '
      ? 'Space'
      : e.key === 'Escape'
        ? 'Esc'
        : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key

  const shift = e.shiftKey && (e.key.length !== 1 || e.key.toLowerCase() !== e.key.toUpperCase())
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', shift ? 'Shift' : '', key]
    .filter(Boolean)
    .join('+')
}
export function shortcutFor(e: KeyboardEvent, keys: Keys) {
  const name = keyName(e)
  const direct = actions.find((a) => keys[a] === name)
  if (direct) return direct

  if (name === '=' && keys['Zoom in'] === '+') return 'Zoom in'
  if (name === 'Backspace' && keys['Clear selected beads'] === 'Delete') return 'Clear selected beads'
  if (name === 'Ctrl+Y' && keys.Redo === defaults.Redo) return 'Redo'
}
export function Shortcuts() {
  const keys = useKeys()
  const [record, listen] = useState('')
  const [conflict, warn] = useState('')
  const [message, say] = useState('')
  const [reset, confirmReset] = useState(false)
  const [temporary, setTemporary] = useState(false)
  const modified = actions.some((a) => keys[a] !== defaults[a])
  function start(action = '') {
    listen(action)
    warn('')
    say('')
    confirmReset(false)
  }
  function save(next: Keys) {
    current = next
    try {
      preferences.setItem(storageKey, JSON.stringify(next))
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
    subscribers.forEach((fn) => fn())
    start()
  }
  function capture(e: KeyEvent<HTMLButtonElement>) {
    if (!record || conflict) return
    if (e.key === 'Tab') {
      start()
      return
    }
    e.stopPropagation()
    e.preventDefault()
    if (e.repeat || e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      start()
      return
    }
    if (modifiers.includes(e.key)) {
      if (e.type === 'keydown') {
        say(
          holds.includes(record)
            ? 'Release to use this key or press another key with it.'
            : 'Press another key with this modifier.',
        )
        return
      }
      if (!holds.includes(record)) return
    } else if (e.type === 'keyup') return
    const name = keyName(e.nativeEvent)
    if (
      ['Dead', 'Process', 'Unidentified', 'AltGraph'].includes(e.key) ||
      [
        'Ctrl+R',
        'Ctrl+W',
        'Ctrl+T',
        'Ctrl+N',
        'Ctrl+L',
        'Ctrl+Shift+T',
        'Ctrl+Shift+N',
        'F5',
        'F11',
        'Alt+F4',
      ].includes(name)
    ) {
      say('Choose another key. Your browser may use this one.')
      return
    }
    if (name === keys[record]) {
      start()
      return
    }
    const other = actions.find((a) => keys[a] === name)
    if (other) {
      if (['Ctrl', 'Shift', 'Alt'].includes(keys[record]) && !holds.includes(other)) {
        say(
          displayKey(name) +
            ' is used by ' +
            other +
            '. Choose another key or change ' +
            other +
            ' first.',
        )
        return
      }
      warn(other)
      return
    }
    save({ ...keys, [record]: name })
  }
  function keyButton(action: string) {
    const active = record === action
    const label = displayKey(keys[action])
    const suffix =
      action === 'Sample while drawing' ? ' + click' : action === 'Pan temporarily' ? ' + drag' : ''
    return (
      <button
        type="button"
        key={action}
        aria-label={'Change shortcut for ' + action}
        title={action + ' (' + label + suffix + ')'}
        className={
          'keyButton' + (active ? ' recording' : keys[action] !== defaults[action] ? ' customized' : '')
        }
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          start(active ? '' : action)
        }}
        onBlur={() => {
          if (active && !conflict) start()
        }}
        onKeyDown={active ? capture : undefined}
        onKeyUp={active ? capture : undefined}
      >
        <kbd>{active && !conflict ? 'Press a key…' : label + suffix}</kbd>
      </button>
    )
  }
  function feedback() {
    if (!record) return null
    if (conflict)
      return (
        <div
          className="keyNotice"
          role="status"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              start()
            }
          }}
        >
          <span>
            <b>{displayKey(keys[conflict])}</b> is assigned to {conflict}. Swap with {record} (
            {displayKey(keys[record])})?
          </span>
          <div className="row">
            <button
              type="button"
              autoFocus
              className="primary"
              onClick={() => save({ ...keys, [record]: keys[conflict], [conflict]: keys[record] })}
            >
              Swap keys
            </button>
            <button type="button" onClick={() => start()}>
              Cancel
            </button>
          </div>
        </div>
      )
    return (
      <small className="captureHint" role="status">
        {message || 'Press a key or combination. Esc cancels.'}
      </small>
    )
  }
  return (
    <div className="shortcutSettings">
      <div className="row between shortcutBar">
        <span>
          Click a key, then press its replacement. Changes apply to all patterns in this browser.
        </span>
        {reset ? (
          <div className="row">
            <button className="primary" onClick={() => save(defaults)}>
              Reset all keys
            </button>
            <button onClick={() => start()}>Cancel</button>
          </div>
        ) : (
          <button
            disabled={!modified}
            onClick={() => {
              start()
              confirmReset(true)
            }}
          >
            <RotateCcw />
            Restore defaults
          </button>
        )}
      </div>
      {temporary && (
        <small className="danger">Browser storage is unavailable. Changes last until you reload.</small>
      )}
      <div className="shortcutList">
        {Object.entries(groups).map(([title, items]) => (
          <section key={title}>
            <h3>{title}</h3>
            {Object.keys(items).map((action) => (
              <div key={action}>
                <div className="row between">
                  <span>{action}</span>
                  {keyButton(action)}
                </div>
                {record === action && feedback()}
              </div>
            ))}
            {title === 'Colors' && (
              <div className="slotKeys">
                <div>Palette slots 1–9</div>
                <div>{slots.map(keyButton)}</div>
                {slots.includes(record) && feedback()}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

export function loadKeys() {
  current = read()
  subscribers.forEach((fn) => fn())
}
