import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  Minus,
  Plus,
  Maximize,
  MoveHorizontal,
  RotateCcw,
  Copy,
  ClipboardPaste,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  X,
} from 'lucide-react'
import {
  type Pattern,
  type Box,
  type Cell,
  type Patch,
  ink,
  clamp,
  segment,
  flood,
  nextLetter,
  uid,
} from './model'
import { sprite } from './beads'
import { useKeys, shortcutFor, ariaKey } from './shortcuts'
import { ExactValue } from './ui'
import { useTracing, paintTrace, sampleTrace, type TraceMode } from './tracing'
type Point = { x: number; y: number }
type Camera = Point & { z: number }
type Gesture = {
  tool: string
  quickPick?: boolean
  start: Point
  last: Point
  cam: Camera
  at: Point
  draft?: Cell[]
  from?: Box
  imageStart?: Point
  imageCenter?: Point
}
const inside = (b: Box, a: Point) => a.x >= b.x && a.x < b.x + b.w && a.y >= b.y && a.y < b.y + b.h
const rect = (a: Point, b: Point) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x) + 1,
  h: Math.abs(a.y - b.y) + 1,
})
function extract(p: Pattern, b: Box) {
  return Array.from(
    { length: b.w * b.h },
    (_, i) => p.cells[(b.y + Math.floor(i / b.w)) * p.w + b.x + (i % b.w)],
  )
}
function insert(p: Pattern, cells: Cell[], b: Box, data: Cell[]) {
  for (let i = 0; i < b.h; i++)
    for (let j = 0; j < b.w; j++) cells[(b.y + i) * p.w + b.x + j] = data[i * b.w + j]
}
export function Board({
  tracing,
  p,
  patch,
  preview,
  tool,
  select,
  color,
  total,
  status,
}: {
  tracing: TraceMode
  p: Pattern
  patch: Patch
  preview: (d: Cell[] | null) => void
  tool: string
  select: (id: Cell) => void
  color: Cell
  total: string
  status: string
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    cam = useRef<Camera>({ x: 0, y: 0, z: 1 })
  const touches = useRef(new Map<number, Point>()),
    gesture = useRef<Gesture | null>(null)
  const clip = useRef<{ w: number; h: number; data: Cell[] } | null>(null)
  const keys = useKeys()
  const panKey = useRef(''),
    sampleKey = useRef(''),
    hover = useRef<Point | null>(null),
    box = useRef<Box | null>(null)
  const [, refresh] = useState(0),
    frame = useRef(0)
  const redraw = () => {
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        preview(gesture.current?.draft?.slice() || null)
        refresh((x) => x + 1)
      })
  }
  const [note, tell] = useState('')
  const pointer = useRef<Point | null>(null)
  const [picked, announce] = useState<{ hex: string; message: string }>()
  useEffect(() => {
    if (!picked) return
    const timer = setTimeout(() => announce(undefined), 2100)
    return () => clearTimeout(timer)
  }, [picked])
  const ratio = (p.view.squareGrid ?? !p.view.beads) ? 1 : clamp(p.gauge.x / p.gauge.y, 0.15, 4)
  const zoom = cam.current.z,
    dy = zoom * 28,
    dx = dy * ratio
  const cache = useRef(new Map<string, HTMLCanvasElement>())
  const fit = (mode = 'all') => {
    const c = ref.current!,
      width = c.clientWidth,
      height = c.clientHeight
    const zw = (width - 82) / (28 * p.w * ratio),
      zh = (height - 82) / (28 * p.h)
    const z = Math.max(
      0.00001,
      Math.min(
        5,
        mode === 'width'
          ? zw
          : mode === 'reset'
            ? 1
            : mode === 'open'
              ? Math.min(1, zw)
              : Math.min(zw, zh),
      ),
    )
    cam.current = {
      x: (width - p.w * ratio * 28 * z) / 2,
      y: Math.max(41, (height - p.h * 28 * z) / 2),
      z,
    }
    redraw()
  }
  const magnify = (scale: number, a: Point, b = a, minZoom = Math.min(0.01, cam.current.z)) => {
    const old = cam.current,
      z = clamp(old.z * scale, minZoom, 6)
    cam.current = { x: b.x - ((a.x - old.x) * z) / old.z, y: b.y - ((a.y - old.y) * z) / old.z, z }
    redraw()
  }
  const centerZoom = (scale: number, minZoom?: number) =>
    magnify(
      scale,
      { x: ref.current!.clientWidth / 2, y: ref.current!.clientHeight / 2 },
      undefined,
      minZoom,
    )
  function visibleGrid(): Box {
    const c = ref.current!,
      { x, y, z } = cam.current
    const u = z * 28 * ratio,
      v = z * 28
    const left = Math.max(0, (40 - x) / u),
      top = Math.max(0, (30 - y) / v)
    const right = Math.min(p.w, (c.clientWidth - 40 - x) / u),
      bottom = Math.min(p.h, (c.clientHeight - 30 - y) / v)
    if (right <= left || bottom <= top) {
      fit()
      return { x: 0, y: 0, w: p.w, h: p.h }
    }
    return { x: left, y: top, w: right - left, h: bottom - top }
  }
  const { image, trace, controls, load } = useTracing(p.trace, tracing, patch, ratio, visibleGrid)
  const [draggingFile, dragFile] = useState(false)
  useLayoutEffect(() => {
    const canvas = ref.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      magnify(Math.exp(-clamp(e.deltaY, -150, 150) * 0.002), { x: e.offsetX, y: e.offsetY })
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    let last = canvas.clientWidth
    const obs = new ResizeObserver(() => {
      cam.current.x += (canvas.clientWidth - last) / 2
      last = canvas.clientWidth
      redraw()
    })
    obs.observe(canvas)
    return () => {
      obs.disconnect()
      canvas.removeEventListener('wheel', wheel)
      cancelAnimationFrame(frame.current)
    }
  }, [])
  useLayoutEffect(() => {
    box.current = null
    hover.current = null
    gesture.current = null
    fit('open')
  }, [p.w, p.h, p.id])
  useLayoutEffect(() => {
    const c = ref.current!,
      cx = c.clientWidth / 2
    cam.current.x = cx - (p.w * cam.current.z * 28 * ratio) / 2
    redraw()
  }, [ratio])
  useEffect(() => {
    if (tool !== 'Select') {
      box.current = null
      tell('')
      redraw()
    }
  }, [tool])
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const cell = (a: Point) => ({
    x: Math.floor((a.x - cam.current.x) / (28 * cam.current.z * ratio)),
    y: Math.floor((a.y - cam.current.y) / (28 * cam.current.z)),
  })
  const valid = (a: Point) => a.x >= 0 && a.y >= 0 && a.x < p.w && a.y < p.h
  function onRuler(at: Point) {
    const c = ref.current
    return (
      p.view.numbers &&
      c &&
      (at.x < 37 || at.y < 24 || at.x > c.clientWidth - 37 || at.y > c.clientHeight - 24)
    )
  }
  function sourceAt(at: Point) {
    const a = cell(at)
    if (!valid(a) || onRuler(at)) return
    const id = p.cells[a.y * p.w + a.x]
    if (id !== null) {
      const bead = p.palette.find((c) => c.id === id)!
      return { source: 'Bead', hex: bead.hex, match: bead }
    }
    if (trace?.visible && image) {
      const pitch = 28 * cam.current.z
      const hex = sampleTrace(image, trace, cam.current, pitch * ratio, pitch, at)
      if (hex)
        return { source: 'Image', hex, match: p.palette.find((c) => c.hex.toLowerCase() === hex) }
    }
    return { source: 'Empty', hex: '', match: undefined }
  }
  const canQuickPick = !tracing.moving && !['Pan', 'Select', 'Eyedropper', 'Eraser'].includes(tool)
  function pickAt(at: Point, quick = false) {
    const sample = sourceAt(at)
    if (!sample) return
    const { source, hex, match } = sample
    if (!hex) {
      if (!trace && !quick) select(null)
      return
    }
    if (!match && p.palette.length >= 4096) {
      alert('The palette is full. Reuse an existing color.')
      return
    }
    const swatch = match ?? {
      id: uid(),
      letter: nextLetter(p.palette),
      name: 'Image ' + hex.toUpperCase(),
      hex,
      code: '',
    }
    if (!match) patch({ palette: [...p.palette, swatch] })
    select(swatch.id)
    announce({ hex, message: source + ' · ' + (match ? 'Selected ' : 'Added ') + swatch.letter })
  }
  function cancel() {
    box.current = gesture.current?.from || null
    gesture.current = null
    tell('')
    redraw()
  }
  function edit(a: Point) {
    const g = gesture.current!
    if (!g || g.tool === 'pan') return
    const s = g.start,
      b = rect(s, a)
    if (g.tool === 'Select') {
      box.current = b
      redraw()
      return
    }
    if (g.tool === 'move') {
      const f = g.from!,
        dest = {
          ...f,
          x: clamp(f.x + a.x - s.x, 0, p.w - f.w),
          y: clamp(f.y + a.y - s.y, 0, p.h - f.h),
        }
      const data = extract(p, f)
      g.draft = p.cells.slice()
      insert(p, g.draft, f, Array(data.length).fill(null))
      insert(p, g.draft, dest, data)
      box.current = dest
      redraw()
      return
    }
    const brush = g.tool === 'Pencil' || g.tool === 'Eraser'
    if (!brush || !g.draft) g.draft = p.cells.slice()
    const draft = g.draft,
      v = g.tool === 'Eraser' ? null : color
    const paint = (x: number, y: number) => {
      const m = p.view.mirror
      for (const u of m === 'Horizontal' || m === 'Both' ? [x, p.w - 1 - x] : [x])
        for (const t of m === 'Vertical' || m === 'Both' ? [y, p.h - 1 - y] : [y]) {
          if (g.tool === 'Fill') flood(draft, p.w, t * p.w + u, v)
          else draft[t * p.w + u] = v
        }
    }
    if (brush) segment(g.last.x, g.last.y, a.x, a.y, paint)
    else if (g.tool === 'Line') segment(s.x, s.y, a.x, a.y, paint)
    else if (g.tool === 'Fill') paint(a.x, a.y)
    else
      for (let y = b.y; y < b.y + b.h; y++)
        for (let x = b.x; x < b.x + b.w; x++)
          if (
            g.tool === 'Filled rectangle' ||
            x === b.x ||
            x === b.x + b.w - 1 ||
            y === b.y ||
            y === b.y + b.h - 1
          )
            paint(x, y)
    g.last = a
    redraw()
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button === 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    const at = point(e),
      a = cell(at)
    touches.current.set(e.pointerId, at)
    tell('')
    if (touches.current.size > 1) {
      cancel()
      return
    }
    pointer.current = at
    announce(undefined)
    const pan = panKey.current || tool === 'Pan' || e.button === 1 || !valid(a) || onRuler(at)
    if (!pan && tracing.moving && trace) {
      gesture.current = {
        tool: 'trace',
        start: a,
        last: a,
        at,
        cam: { ...cam.current },
        imageStart: { x: trace.x, y: trace.y },
      }
      return
    }
    const quickPick =
      canQuickPick && (!!sampleKey.current || (keys['Sample while drawing'] === 'Alt' && e.altKey))
    if (!pan && (tool === 'Eyedropper' || quickPick)) {
      gesture.current = {
        tool: 'Eyedropper',
        quickPick,
        start: a,
        last: a,
        at,
        cam: { ...cam.current },
      }
      redraw()
      return
    }
    const from = box.current,
      move = tool === 'Select' && from && inside(from, a)
    gesture.current = {
      tool: pan ? 'pan' : move ? 'move' : tool,
      start: a,
      last: a,
      at,
      cam: { ...cam.current },
      from: move ? from : undefined,
    }
    if (!pan) edit(a)
  }
  function motion(e: PointerEvent<HTMLCanvasElement>) {
    const at = point(e),
      a = cell(at),
      points = touches.current,
      g = gesture.current
    pointer.current = at
    hover.current = valid(a) ? a : null
    if (points.has(e.pointerId)) {
      const old = points.get(e.pointerId)!
      points.set(e.pointerId, at)
      if (points.size === 2) {
        const other = Array.from(points.entries()).find(([i]) => i !== e.pointerId)![1]
        const mid = (q: Point) => ({ x: (q.x + other.x) / 2, y: (q.y + other.y) / 2 }),
          dist = (q: Point) => Math.hypot(q.x - other.x, q.y - other.y) || 1
        magnify(dist(at) / dist(old), mid(old), mid(at))
        return
      }
      if (g?.imageStart) {
        g.imageCenter = {
          x: g.imageStart.x + (at.x - g.at.x) / (28 * g.cam.z * ratio),
          y: g.imageStart.y + (at.y - g.at.y) / (28 * g.cam.z),
        }
      } else if (g?.tool === 'pan')
        cam.current = { ...g.cam, x: g.cam.x + at.x - g.at.x, y: g.cam.y + at.y - g.at.y }
      else if (g && g.tool !== 'Fill' && g.tool !== 'Eyedropper')
        edit({ x: clamp(a.x, 0, p.w - 1), y: clamp(a.y, 0, p.h - 1) })
    }
    redraw()
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    motion(e)
    touches.current.delete(e.pointerId)
    const cells = gesture.current?.draft
    const pos = gesture.current?.imageCenter
    const eyedrop = gesture.current?.tool === 'Eyedropper'
    const quick = gesture.current?.quickPick
    gesture.current = null
    if (eyedrop && (tool === 'Eyedropper' || (quick && canQuickPick))) pickAt(point(e), quick)
    if (pos && p.trace && tracing.moving && (p.trace.x !== pos.x || p.trace.y !== pos.y))
      patch({ trace: { ...p.trace, ...pos } })
    if (cells && cells.some((v, i) => v !== p.cells[i])) patch({ cells })
    redraw()
  }
  function action(k: string) {
    const b = box.current,
      cb = clip.current
    if (k === 'paste' && cb) {
      if (cb.w > p.w || cb.h > p.h || cb.data.some((v) => v && !p.palette.some((c) => c.id === v))) {
        tell('Copy again after resizing or changing the palette.')
        return
      }
      let origin = b || hover.current || { x: 0, y: 0 }

      if (b && b.w === cb.w && b.h === cb.h && extract(p, b).every((v, i) => v === cb.data[i])) {
        const free = [
          [0, b.h],
          [b.w, 0],
          [0, -b.h],
          [-b.w, 0],
        ]
          .map(([x, y]) => ({ ...b, x: b.x + x, y: b.y + y }))
          .find(
            (r) =>
              r.x >= 0 &&
              r.y >= 0 &&
              r.x + r.w <= p.w &&
              r.y + r.h <= p.h &&
              extract(p, r).every((v) => v === null),
          )
        if (!free) {
          tell('Select a new starting cell, then paste')
          return
        }
        origin = free
      }
      const dest = {
        x: clamp(origin.x, 0, p.w - cb.w),
        y: clamp(origin.y, 0, p.h - cb.h),
        w: cb.w,
        h: cb.h,
      }
      const cells = p.cells.slice()
      insert(p, cells, dest, cb.data)
      patch({ cells })
      box.current = dest
      tell('Drag to move')
      redraw()
      return
    }
    if (!b) return
    const data = extract(p, b)
    if (k === 'copy') {
      clip.current = { w: b.w, h: b.h, data }
      tell('Copied · Select where to paste')
      redraw()
      return
    }
    const cells = p.cells.slice()
    insert(
      p,
      cells,
      b,
      data.map((_, i) =>
        k === 'clear'
          ? null
          : k === 'x'
            ? data[i + b.w - 1 - 2 * (i % b.w)]
            : data[(b.h - 1 - Math.floor(i / b.w)) * b.w + (i % b.w)],
      ),
    )
    patch({ cells })
  }
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {})
  keyHandler.current = (e: KeyboardEvent) => {
    if (
      document.querySelector('dialog[open]') ||
      e.isComposing ||
      (e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')
    )
      return
    const name = shortcutFor(e, keys)
    if (!name) return
    if (name === 'Sample while drawing' && canQuickPick && !gesture.current) {
      e.preventDefault()
      sampleKey.current = e.code || e.key
      redraw()
    }
    if (!gesture.current && ['Zoom in', 'Zoom out', 'Fit pattern'].includes(name)) {
      e.preventDefault()
      if (name === 'Fit pattern') fit()
      else centerZoom(name === 'Zoom out' ? 0.82 : 1 / 0.82)
      return
    }
    if (name === 'Pan temporarily') {
      e.preventDefault()
      panKey.current = e.code || e.key
      redraw()
    }
    if (['Cancel / deselect', 'Undo', 'Redo'].includes(name)) cancel()
    if (
      tool === 'Select' &&
      ['Copy selection', 'Paste selection', 'Clear selected beads'].includes(name)
    ) {
      e.preventDefault()
      action(name === 'Copy selection' ? 'copy' : name === 'Paste selection' ? 'paste' : 'clear')
    }
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => keyHandler.current(event)
    const release = (e: KeyboardEvent | FocusEvent) => {
      if (!panKey.current && !sampleKey.current) return
      const code = 'key' in e ? e.code || e.key : ''
      const released = (held: string, name: string) => {
        if (!code || code === held) return true
        if (!('key' in e)) return false
        const modifier = e.key === 'Control' || e.key === 'Meta' ? 'Ctrl' : e.key
        return ['Alt', 'Ctrl', 'Shift'].includes(modifier) && keys[name].includes(modifier + '+')
      }
      if (released(panKey.current, 'Pan temporarily')) panKey.current = ''
      if (released(sampleKey.current, 'Sample while drawing')) sampleKey.current = ''
      redraw()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', release)
      panKey.current = ''
      sampleKey.current = ''
    }
  }, [keys])
  const b = box.current,
    a = hover.current
  const at = pointer.current
  const sampling =
    (tool === 'Eyedropper' || (canQuickPick && (sampleKey.current || gesture.current?.quickPick))) &&
    !panKey.current &&
    !tracing.moving &&
    gesture.current?.tool !== 'pan' &&
    touches.current.size < 2
  const sample = sampling && at ? sourceAt(at) : undefined
  useLayoutEffect(() => {
    const c = ref.current!,
      dpr = devicePixelRatio || 1,
      W = c.clientWidth,
      H = c.clientHeight
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = W * dpr
      c.height = H * dpr
    }
    const ctx = c.getContext('2d')!,
      { x, y } = cam.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const left = Math.max(0, Math.floor(-x / dx)),
      right = Math.min(p.w, Math.ceil((W - x) / dx)),
      top = Math.max(0, Math.floor(-y / dy)),
      bottom = Math.min(p.h, Math.ceil((H - y) / dy))
    const cells = gesture.current?.draft || p.cells
    const map = new Map(p.palette.map((c) => [c.id, { ...c, ink: ink(c.hex) }]))
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x, y, dx * p.w, dy * p.h)
    if (trace?.visible && image) {
      const position = gesture.current?.imageCenter
      paintTrace(
        ctx,
        image,
        position ? { ...trace, ...position } : trace,
        { x, y, w: dx * p.w, h: dy * p.h },
        dx,
        dy,
      )
    }
    ctx.strokeStyle = '#c1c6be'
    ctx.lineWidth = 1
    ctx.strokeRect(x, y, dx * p.w, dy * p.h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (cache.current.size > 400) cache.current.clear()
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const v = cells[j * p.w + i]
        if (v === null) continue
        const color = map.get(v)!,
          u = x + i * dx,
          t = y + j * dy
        if (p.view.beads && dx > 3) {
          const key = color.hex + Math.ceil((dy * dpr) / 20)
          if (!cache.current.has(key))
            cache.current.set(key, sprite(color.hex, Math.ceil((dy * dpr) / 20) * 20))
          ctx.drawImage(cache.current.get(key)!, u + dx * 0.02, t + dy * 0.018, dx * 0.96, dy * 0.964)
        } else {
          ctx.fillStyle = color.hex

          const x1 = Math.round(u * dpr),
            y1 = Math.round(t * dpr)
          ctx.fillRect(
            x1 / dpr,
            y1 / dpr,
            Math.max(1, Math.round((u + dx) * dpr) - x1) / dpr,
            Math.max(1, Math.round((t + dy) * dpr) - y1) / dpr,
          )
        }
        if (p.view.letters && dx >= 8) {
          ctx.fillStyle = color.ink
          ctx.font = 'bold ' + Math.min(dy * 0.52, (dx * 0.72) / color.letter.length) + 'px Arial'
          ctx.fillText(color.letter, u + dx / 2, t + dy * 0.53)
        }
      }
    function line(a: number, b: number, c: number, d: number, strong = false) {
      ctx.strokeStyle = strong ? '#9c5364' : '#6e746d'
      ctx.lineWidth = strong ? 1.4 : 0.75
      ctx.beginPath()
      ctx.moveTo(a, b)
      ctx.lineTo(c, d)
      ctx.stroke()
    }
    if (p.view.grid && Math.min(dx, dy) > 3) {
      for (let i = left; i <= right; i++) {
        ctx.globalAlpha = i % 5 ? 0.21 : 0.51
        line(x + i * dx, y, x + i * dx, y + dy * p.h)
      }
      for (let j = top; j <= bottom; j++) {
        ctx.globalAlpha = j % 5 ? 0.21 : 0.51
        line(x, y + j * dy, x + dx * p.w, y + j * dy)
      }
      ctx.globalAlpha = 1
    }
    if (p.view.center) {
      ctx.setLineDash([6, 3])
      line(x + (p.w * dx) / 2, y, x + (p.w * dx) / 2, y + p.h * dy, true)
      line(x, y + (p.h * dy) / 2, x + p.w * dx, y + (p.h * dy) / 2, true)
      ctx.setLineDash([])
    }
    if (a && !tracing.moving) {
      ctx.fillStyle = '#b8d5be60'
      ctx.fillRect(x + a.x * dx, y + a.y * dy, dx, dy)
      ctx.strokeStyle = '#476d53'
      ctx.lineWidth = 2
      ctx.strokeRect(x + a.x * dx, y + a.y * dy, dx, dy)
    }
    if (b) {
      ctx.fillStyle = '#7fa78c50'
      ctx.fillRect(x + b.x * dx, y + b.y * dy, b.w * dx, b.h * dy)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.strokeRect(x + b.x * dx, y + b.y * dy, b.w * dx, b.h * dy)
      ctx.strokeStyle = '#305c42'
      ctx.setLineDash([5, 4])
      ctx.strokeRect(x + b.x * dx, y + b.y * dy, b.w * dx, b.h * dy)
      ctx.setLineDash([])
    }
    if (p.view.numbers) {
      const label = (index: number, u: number, v: number) => {
        const strong = index % 5 === 0
        ctx.font = (strong ? 'bold ' : '') + '11px Arial'
        ctx.fillStyle = strong ? '#365d46' : '#626762'
        ctx.fillText(String(index), u, v)
      }
      const l = Math.max(20, x - 24),
        r = Math.min(W - 20, x + p.w * dx + 24),
        t = Math.max(12, y - 17),
        bt = Math.min(H - 12, y + p.h * dy + 17)
      ctx.fillStyle = '#faf8f5f2'
      if (x < 40) ctx.fillRect(0, 0, 38, H)
      if (x + p.w * dx > W - 40) ctx.fillRect(W - 38, 0, 38, H)
      if (y < 29) ctx.fillRect(0, 0, W, 24)
      if (y + p.h * dy > H - 29) ctx.fillRect(0, H - 24, W, 24)
      const sx = dx >= (p.w >= 100 ? 23 : 13) ? 1 : 5 * Math.ceil(6 / dx),
        sy = dy >= 13 ? 1 : 5 * Math.ceil(3 / dy)
      for (let i = left; i < right; i++) {
        const u = x + (i + 0.5) * dx
        if ((i + 1) % sx || u < 36 || u > W - 36) continue
        label(i + 1, u, t)
        label(i + 1, u, bt)
      }
      for (let j = top; j < bottom; j++) {
        const v = y + (j + 0.5) * dy
        if ((j + 1) % sy || v < 25 || v > H - 25) continue
        label(j + 1, l, v)
        label(j + 1, r, v)
      }
    }
  })
  return (
    <>
      {controls}
      <div
        className={'board' + (draggingFile ? ' dropping' : '')}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            dragFile(true)
          }
        }}
        onDragLeave={() => dragFile(false)}
        onDrop={(e) => {
          e.preventDefault()
          dragFile(false)
          void load(e.dataTransfer.files[0])
        }}
      >
        <canvas
          ref={ref}
          tabIndex={0}
          aria-label="Loom grid"
          style={{
            cursor:
              panKey.current || tool === 'Pan'
                ? 'grab'
                : tracing.moving || (a && b && inside(b, a))
                  ? 'move'
                  : 'crosshair',
          }}
          onPointerDown={down}
          onPointerMove={motion}
          onPointerUp={up}
          onPointerCancel={(e) => {
            touches.current.delete(e.pointerId)
            cancel()
          }}
          onPointerLeave={() => {
            hover.current = null
            pointer.current = null
            redraw()
          }}
        />
        {sample && at && (
          <div
            className="float samplePreview"
            style={{
              left: clamp(at.x + 16, 6, Math.max(6, (ref.current?.clientWidth || 0) - 196)),
              top: at.y < 80 ? at.y + 24 : at.y - 69,
            }}
          >
            {sample.hex ? (
              <>
                <i style={{ background: sample.hex }} />
                <div>
                  <b>
                    {sample.source} · {sample.hex.toUpperCase()}
                  </b>
                  <small>
                    {sample.match
                      ? 'Select ' + sample.match.letter + ' · ' + sample.match.name
                      : 'Add to palette'}
                  </small>
                </div>
              </>
            ) : (
              <b>{trace ? 'No color here' : 'No bead'}</b>
            )}
          </div>
        )}
        {picked && !sampling && (
          <div className="float sampleResult" role="status">
            <i style={{ background: picked.hex }} />
            {picked.message} · {picked.hex.toUpperCase()}
          </div>
        )}
        {tool === 'Select' && (b || clip.current) && (
          <div className="float selectTools">
            {note && <small>{note}</small>}
            {b && (
              <button title="Copy" onClick={() => action('copy')}>
                <Copy />
              </button>
            )}
            <button disabled={!clip.current} title="Paste" onClick={() => action('paste')}>
              <ClipboardPaste />
            </button>
            {b && (
              <>
                <button title="Flip horizontally" onClick={() => action('x')}>
                  <FlipHorizontal2 />
                </button>
                <button title="Flip vertically" onClick={() => action('y')}>
                  <FlipVertical2 />
                </button>
                <button title="Clear selection" onClick={() => action('clear')}>
                  <Trash2 />
                </button>
                <button title="Deselect" onClick={cancel}>
                  <X />
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="editorFoot row">
        <span>{a ? 'Row ' + (a.y + 1) + ' · Col ' + (a.x + 1) : p.w + ' cols × ' + p.h + ' rows'}</span>
        <span>{total}</span>
        <span>{status}</span>
        <div className="spacer" />
        <button
          title="Zoom out"
          aria-keyshortcuts={ariaKey(keys['Zoom out'])}
          onClick={() => centerZoom(0.82)}
        >
          <Minus />
        </button>
        <ExactValue
          label="Zoom percentage"
          min={0.001}
          max={600}
          value={+(zoom * 100).toFixed(zoom < 0.01 ? 3 : 1)}
          commit={(percent) => centerZoom(percent / (100 * cam.current.z), 0.00001)}
        />
        <button
          title="Zoom in"
          aria-keyshortcuts={ariaKey(keys['Zoom in'])}
          onClick={() => centerZoom(1 / 0.82)}
        >
          <Plus />
        </button>
        <button title="Reset zoom" onClick={() => fit('reset')}>
          <RotateCcw />
        </button>
        <button
          title="Fit entire pattern"
          aria-keyshortcuts={ariaKey(keys['Fit pattern'])}
          onClick={() => fit()}
        >
          <Maximize />
        </button>
        <button title="Fit width" onClick={() => fit('width')}>
          <MoveHorizontal />
        </button>
      </div>
    </>
  )
}
