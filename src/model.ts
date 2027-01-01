import { projectExtension, projectFormat } from './brand'
import { preferences } from './preferences'
import { checkImage } from './images'
export type Gauge = { x: number; y: number; measured?: boolean }

export const defaults = {
  '1/0': { x: 5.1, y: 6.6 },
  '2/0': { x: 4.7, y: 6.1 },
  '3/0': { x: 4.3, y: 5.6 },
  '4/0': { x: 3.9, y: 5.1 },
  '5/0': { x: 3.5, y: 4.6 },
  '6/0': { x: 3.2, y: 4.1 },
  '7/0': { x: 2.7, y: 3.5 },
  '8/0': { x: 2.2, y: 2.9 },
  '9/0': { x: 2.0, y: 2.6 },
  '10/0': { x: 1.8, y: 2.3 },
  '11/0': { x: 1.6, y: 2.1 },
  '12/0': { x: 1.5, y: 1.9 },
  '13/0': { x: 1.3, y: 1.7 },
  '14/0': { x: 1.2, y: 1.6 },
  '15/0': { x: 1.2, y: 1.5 },
} satisfies Record<string, Gauge>
export type Size = keyof typeof defaults
export type Color = { id: string; name: string; hex: string; letter: string; code: string }
export type Cell = string | null

export type Trace = {
  src: string
  x: number
  y: number
  ratio: number
  height: number
  scale: number
  angle: number
  opacity: number
  visible: boolean
}
export type View = {
  beads: boolean
  squareGrid?: boolean
  grid: boolean
  numbers: boolean
  letters: boolean
  center: boolean
  mirror: string
  spare: boolean
}
export type Trim = {
  rows: { row: number; left: string; right: string }[]
  inner: string
  outer: string
  a: number
  b: number
}
export function trimUses(t: Trim | undefined, id: string) {
  return t && (t.inner === id || t.outer === id || t.rows.some((r) => r.left === id || r.right === id))
}
export type Pattern = {
  trace?: Trace
  trim?: Trim
  id: string
  name: string
  created: number
  edited: number
  favorite: boolean
  size: Size
  w: number
  h: number
  gauge: Gauge
  palette: Color[]
  cells: Cell[]
  view: View
}
export type Patch = (patch: Partial<Pattern>) => void
export type Box = { x: number; y: number; w: number; h: number }
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const fmt = (n: number) => n.toLocaleString('en-US')
export const uid = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
export function letter(i: number): string {
  return (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode((i % 26) + 65)
}
export function nextLetter(p: Color[]) {
  let i = 0
  while (p.some((c) => c.letter === letter(i))) i++
  return letter(i)
}
export function ink(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff'
}
export function fresh(
  pal = [
    ['Forest', '#28594d'],
    ['Sage', '#94ac8d'],
    ['Antique gold', '#d6a858'],
    ['Pearl white', '#ffffff'],
    ['Dusty rose', '#cc8790'],
    ['Onyx', '#26252c'],
  ],
): Pattern {
  return {
    id: uid(),
    name: '',
    w: 15,
    h: 80,
    created: Date.now(),
    edited: Date.now(),
    favorite: false,
    size: '10/0',
    gauge: remembered('10/0'),
    cells: Array(1200).fill(null),
    palette: pal.map(([name, hex], i) => ({ id: uid(), name, hex, code: '', letter: letter(i) })),
    view: {
      beads: true,
      grid: true,
      numbers: true,
      letters: false,
      center: false,
      mirror: 'Off',
      spare: false,
    },
  }
}
export function remembered(size: Size): Gauge {
  try {
    return JSON.parse(preferences.getItem('pitch:' + size) ?? 'null') || defaults[size]
  } catch {
    return defaults[size]
  }
}
export function remember(s: Size, g: Gauge) {
  try {
    preferences.setItem('pitch:' + s, JSON.stringify(g))
  } catch {}
}
export const dimensions = (p: Pick<Pattern, 'w' | 'h' | 'gauge'>, w = p.w, h = p.h) =>
  ((w * p.gauge.x) / 10).toFixed(1) + ' × ' + ((h * p.gauge.y) / 10).toFixed(1) + ' cm'
export function stats(p: Pattern) {
  const counts = new Map<string, number>()
  let minX = p.w,
    minY = p.h,
    maxX = -1,
    maxY = -1,
    n = 0
  p.cells.forEach((v, i) => {
    if (v === null) return
    counts.set(v, (counts.get(v) || 0) + 1)
    n++
    const x = i % p.w,
      y = Math.floor(i / p.w)
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  })
  return {
    counts,
    n,
    used: p.palette.filter((c) => counts.has(c.id)),
    w: n ? maxX - minX + 1 : 0,
    h: n ? maxY - minY + 1 : 0,
  }
}
export function copyProject(p: Pattern, name = p.name + ' copy'): Pattern {
  return {
    ...p,
    id: uid(),
    name: name.slice(0, 100),
    favorite: false,
    created: Date.now(),
    edited: Date.now(),
  }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function serializeProject(project: Pattern) {
  return JSON.stringify({ format: projectFormat, version: 1, project })
}
export function backup(p: Pattern) {
  download(
    new Blob([serializeProject(p)], {
      type: 'application/json',
    }),
    p.name + projectExtension,
  )
}
export function readProject(text: string): Pattern {
  if (text.length > 112000000) throw Error()
  let quoted = false,
    depth = 0,
    containers = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted && c === '\\') {
      i++
      continue
    }
    if (c === '"') quoted = !quoted
    if (quoted) continue
    if (c === '{' || c === '[') {
      if (++depth > 8 || ++containers > 105000) throw Error('Project structure is too large')
    } else if (c === '}' || c === ']') depth--
  }
  const root = JSON.parse(text)
  const { format, version, project: p } = root
  const positive = (n: number) => Number.isInteger(n) && n >= 1
  const fail = () => {
    throw Error('This file is damaged or uses an unsupported project version.')
  }
  const exact = (value: unknown, keys: string) =>
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).every((k) => keys.split(' ').includes(k))
  const id = (s: unknown) =>
    typeof s === 'string' &&
    /^[a-z0-9_-]{1,64}$/i.test(s) &&
    !['__proto__', 'constructor', 'prototype'].includes(s)
  const string = (s: unknown, n: number) =>
    typeof s === 'string' && s.length <= n && !/[\x00-\x1f\x7f]/.test(s)
  if (
    !exact(root, 'format version project') ||
    !exact(p, 'id name w h created edited favorite size gauge cells palette view trace trim') ||
    !id(p.id) ||
    !string(p.name, 160) ||
    typeof p.favorite !== 'boolean' ||
    ![p.created, p.edited].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000) ||
    p.w > 10000 ||
    p.h > 100000 ||
    !exact(p.gauge, 'x y measured') ||
    ('measured' in p.gauge && typeof p.gauge.measured !== 'boolean') ||
    !exact(p.view, 'beads squareGrid grid numbers letters center mirror spare') ||
    !['Off', 'Horizontal', 'Vertical', 'Both'].includes(p.view.mirror)
  )
    fail()
  if (
    format !== projectFormat ||
    version !== 1 ||
    !p ||
    !positive(p.w) ||
    !positive(p.h) ||
    p.w * p.h > 2000000 ||
    typeof p.size !== 'string' ||
    !Object.hasOwn(defaults, p.size) ||
    !p.name?.trim() ||
    !Array.isArray(p.cells) ||
    p.cells.length !== p.w * p.h ||
    !Array.isArray(p.palette) ||
    p.palette.length > 4096
  )
    fail()
  for (const n of [p.gauge.x, p.gauge.y]) if (!Number.isFinite(n) || n < 0.000001 || n > 100) fail()
  const ids = new Set(),
    letters = new Set()
  for (const c of p.palette) {
    if (
      !exact(c, 'id name hex letter code') ||
      !id(c.id) ||
      !string(c.name, 120) ||
      !string(c.code, 80) ||
      !c.id ||
      ids.has(c.id) ||
      letters.has(c.letter) ||
      typeof c.name !== 'string' ||
      typeof c.code !== 'string' ||
      typeof c.hex !== 'string' ||
      !/^#[\da-f]{6}$/i.test(c.hex) ||
      typeof c.letter !== 'string' ||
      !/^[A-Z]{1,6}$/.test(c.letter)
    )
      fail()
    ids.add(c.id)
    letters.add(c.letter)
  }
  if (p.cells.some((id: Cell) => id !== null && !ids.has(id))) fail()
  if (p.trace !== undefined) {
    const t: Trace = p.trace
    if (
      !exact(t, 'src x y ratio height scale angle opacity visible') ||
      typeof t.src !== 'string' ||
      t.src.length > 24000000 ||
      !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(t.src) ||
      typeof t.visible !== 'boolean' ||
      ![t.x, t.y, t.ratio, t.height, t.scale, t.angle, t.opacity].every(Number.isFinite) ||
      Math.abs(t.x) > 1e8 ||
      Math.abs(t.y) > 1e8 ||
      t.height <= 0 ||
      t.height > 1e8 ||
      t.ratio < 0.15 ||
      t.ratio > 4 ||
      t.scale < 5 ||
      t.scale > 800 ||
      Math.abs(t.angle) > 360 ||
      t.opacity < 0 ||
      t.opacity > 100
    )
      fail()
    const binary = atob(t.src.slice(t.src.indexOf(',') + 1))
    checkImage(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
      2048,
    )
  }
  if (p.trim !== undefined) {
    const t: Trim = p.trim
    if (
      !exact(t, 'rows inner outer a b') ||
      ![t.inner, t.outer].every((id) => ids.has(id)) ||
      ![t.a, t.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 100) ||
      !Array.isArray(t.rows) ||
      !t.rows.length ||
      t.rows.length > p.h ||
      t.rows.some(
        (r, i) =>
          !exact(r, 'row left right') ||
          !positive(r.row) ||
          r.row > p.h ||
          (i && r.row <= t.rows[i - 1].row) ||
          !ids.has(r.left) ||
          !ids.has(r.right),
      )
    )
      fail()
  }
  const view = fresh().view
  if (p.view?.squareGrid !== undefined && typeof p.view.squareGrid !== 'boolean') fail()
  for (const [k, v] of Object.entries(view)) if (typeof p.view?.[k] !== typeof v) fail()
  return p
}
export function resize(
  p: Pattern,
  w: number,
  h: number,
  anchor: string,
  axis: string,
  pos: number,
  insert: number,
) {
  const cells: Cell[] = Array(w * h).fill(null)
  const dx = Math.round((w - p.w) * (Number(anchor[0]) / 2)),
    dy = Math.round((h - p.h) * (Number(anchor[1]) / 2))
  let lost = 0
  p.cells.forEach((v, i) => {
    if (v === null) return
    let x = i % p.w,
      y = Math.floor(i / p.w)
    if (axis === 'Rows' && y >= pos) y += insert
    if (axis === 'Columns' && x >= pos) x += insert
    if (!axis) {
      x += dx
      y += dy
    }
    if (x >= 0 && y >= 0 && x < w && y < h) cells[y * w + x] = v
    else lost++
  })
  const rows = p.trim?.rows
    .map((r) => ({ ...r, row: r.row + (axis === 'Rows' && r.row > pos ? insert : axis ? 0 : dy) }))
    .filter((r) => r.row >= 1 && r.row <= h)
  const trace = p.trace && {
    ...p.trace,
    x: p.trace.x + (!axis ? dx : axis === 'Columns' && p.trace.x >= pos ? insert : 0),
    y: p.trace.y + (!axis ? dy : axis === 'Rows' && p.trace.y >= pos ? insert : 0),
  }
  return { cells, lost, trace, trim: p.trim && rows?.length ? { ...p.trim, rows } : undefined }
}
export function taper(p: Pattern, end: string, rows: number, tip: number, alignment: number) {
  const mask = p.cells.map((_, i) => {
    const y = Math.floor(i / p.w),
      x = i % p.w
    const d = end === 'Both' ? Math.min(y, p.h - y - 1) : end === 'Top' ? y : p.h - 1 - y
    if (d >= rows) return true
    const left = Math.round((p.w - tip) * alignment)
    const right = p.w - tip - left
    return x >= Math.round(left * (1 - d / rows)) && x < p.w - Math.round(right * (1 - d / rows))
  })
  return { mask, cells: p.cells.map((v, i) => (mask[i] ? v : null)) }
}
export function flood(cells: Cell[], w: number, i: number, value: Cell) {
  const target = cells[i]
  if (target === value) return
  const stack = [i]
  cells[i] = value
  function add(k: number) {
    if (cells[k] === target) {
      stack.push(k)
      cells[k] = value
    }
  }
  while (stack.length) {
    const j = stack.pop()!
    if (j % w) add(j - 1)
    if (j % w !== w - 1) add(j + 1)
    add(j - w)
    add(j + w)
  }
}
export function segment(
  x: number,
  y: number,
  x2: number,
  y2: number,
  paint: (x: number, y: number) => void,
) {
  const steps = Math.max(Math.abs(x2 - x), Math.abs(y2 - y)) || 1
  for (let j = 0; j <= steps; j++)
    paint(Math.round(x + ((x2 - x) * j) / steps), Math.round(y + ((y2 - y) * j) / steps))
}
