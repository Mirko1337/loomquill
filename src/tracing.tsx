import { checkImage } from './images'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Check, ImagePlus, Maximize, RotateCcw, RotateCw, Trash2, Move } from 'lucide-react'
import { type Trace, type Patch, type Box } from './model'
import { ExactValue } from './ui'

async function readImage(file: File) {
  if (file.size > 32000000) throw Error()
  checkImage(new Uint8Array(await file.arrayBuffer()), 16384)
  const url = URL.createObjectURL(file)
  try {
    const source = new Image()
    source.src = url
    await source.decode()
    if (!source.naturalWidth || !source.naturalHeight || file.type === 'image/svg+xml') throw Error()
    const factor = Math.min(1, 2048 / Math.max(source.naturalWidth, source.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(source.naturalWidth * factor))
    canvas.height = Math.max(1, Math.round(source.naturalHeight * factor))
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)

    const src = canvas.toDataURL('image/png')
    if (!src.startsWith('data:image/')) throw Error()
    return { src, aspect: canvas.width / canvas.height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function placement(area: Box, ratio: number, aspect: number, angle = 0) {
  const a = (angle * Math.PI) / 180,
    cos = Math.abs(Math.cos(a)),
    sin = Math.abs(Math.sin(a))
  return {
    x: area.x + area.w / 2,
    y: area.y + area.h / 2,
    ratio,
    angle,
    scale: 100,
    height: Math.min((area.w * ratio) / (aspect * cos + sin), area.h / (cos + aspect * sin)),
  }
}

function traceMatrix(
  img: HTMLImageElement,
  t: Trace,
  origin: { x: number; y: number },
  dx: number,
  dy: number,
) {
  const scale = (t.height * t.scale) / (100 * img.naturalHeight)
  return new DOMMatrix()
    .translate(origin.x + t.x * dx, origin.y + t.y * dy)
    .scale(dx / t.ratio, dy)
    .rotate(t.angle)
    .scale(scale)
    .translate(-img.naturalWidth / 2, -img.naturalHeight / 2)
}

let pixel: CanvasRenderingContext2D | undefined
export function sampleTrace(
  img: HTMLImageElement,
  t: Trace,
  origin: { x: number; y: number },
  dx: number,
  dy: number,
  at: { x: number; y: number },
) {
  const pos = traceMatrix(img, t, origin, dx, dy).inverse().transformPoint(at)
  const x = Math.floor(pos.x),
    y = Math.floor(pos.y)
  if (!(x >= 0 && y >= 0 && x < img.naturalWidth && y < img.naturalHeight)) return null

  if (!pixel) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    pixel = canvas.getContext('2d', { willReadFrequently: true })!
    pixel.imageSmoothingEnabled = false
  }
  pixel.clearRect(0, 0, 1, 1)
  pixel.drawImage(img, x, y, 1, 1, 0, 0, 1, 1)
  const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data
  if (!a) return null
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')
}

export function paintTrace(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  t: Trace,
  grid: Box,
  dx: number,
  dy: number,
) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(grid.x, grid.y, grid.w, grid.h)
  ctx.clip()
  ctx.globalAlpha = t.opacity / 100
  const m = traceMatrix(img, t, grid, dx, dy)
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f)
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

export type TraceMode = {
  input: RefObject<HTMLInputElement | null>
  moving: boolean
  setMoving: (v: boolean) => void
}

export function useTracing(
  t: Trace | undefined,
  mode: TraceMode,
  patch: Patch,
  ratio: number,
  area: () => Box,
) {
  const [image, show] = useState<HTMLImageElement>()
  const [error, warn] = useState('')
  const [busy, loading] = useState(false)
  const generation = useRef(0)
  const latest = useRef({ area, ratio, mode })
  latest.current = { area, ratio, mode }
  const [draft, setDraft] = useState<{ base: Trace; next: Trace }>()
  const pending = useRef<typeof draft>(undefined)
  const trace = t && draft?.base === t ? draft.next : t
  const src = t?.src
  useEffect(() => {
    show(undefined)
    if (!src) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled) show(img)
    }
    img.onerror = () => {
      if (!cancelled)
        warn('This tracing image could not be opened. Replace it with a PNG, JPEG or WebP.')
    }
    img.src = src
    return () => {
      cancelled = true
    }
  }, [src])
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  async function load(file?: File) {
    if (!file) return
    const n = ++generation.current
    loading(true)
    warn('')
    try {
      const data = await readImage(file)
      if (n !== generation.current) return
      const { area, ratio, mode } = latest.current
      patch({
        trace: { src: data.src, ...placement(area(), ratio, data.aspect), opacity: 30, visible: true },
      })
      mode.setMoving(true)
    } catch {
      if (n === generation.current) warn('Could not read the image. Try a PNG, JPEG or WebP file.')
    } finally {
      if (n === generation.current) loading(false)
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement)?.matches('input:not([type=range]),textarea,select')
      )
        return
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'))
      if (file) {
        e.preventDefault()
        void load(file)
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  function update(u: Partial<Trace>) {
    if (t) patch({ trace: { ...t, ...u } })
  }
  function finish() {
    const d = pending.current
    pending.current = undefined
    setDraft(undefined)
    if (d && d.base === t) patch({ trace: d.next })
  }
  function slider(key: 'opacity' | 'angle' | 'scale', label: string, min: number, max: number) {
    const value = trace![key]
    return (
      <div className="traceSlider">
        <span>
          {label}
          <ExactValue
            label={label + ' value'}
            value={value}
            min={min}
            max={max}
            unit={key === 'angle' ? '°' : '%'}
            preview={(n) =>
              setDraft(n === undefined ? undefined : { base: t!, next: { ...t!, [key]: n } })
            }
            commit={(n) => {
              if (n !== t![key]) update({ [key]: n })
            }}
          />
        </span>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const next = { base: t!, next: { ...t!, [key]: Number(e.target.value) } }
            pending.current = next
            setDraft(next)
          }}
          onPointerUp={finish}
          onPointerCancel={finish}
          onKeyUp={finish}
          onBlur={finish}
        />
      </div>
    )
  }
  function turn(deg: number) {
    if (t) {
      const angle = t.angle + deg
      update({ angle: +(Math.abs(angle) > 360 ? angle % 360 : angle).toFixed(6) })
    }
  }
  const controls = (
    <>
      <input
        ref={mode.input}
        type="file"
        aria-label="Choose tracing image"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
        hidden
        onChange={(e) => {
          void load(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {(busy || error) && (
        <div className="traceMessage row" role="status">
          {busy ? 'Preparing image…' : error}
          {error && <button onClick={() => warn('')}>Dismiss</button>}
        </div>
      )}
      {mode.moving && t && (
        <section className="tracePanel" aria-label="Tracing image controls">
          <div className="traceControls">
            {slider('opacity', 'Opacity', 0, 100)}
            {slider('scale', 'Size', 5, 800)}
            {slider('angle', 'Rotation', -360, 360)}
            <div className="traceActions row">
              <button title="Rotate left 90°" onClick={() => turn(-90)}>
                <RotateCcw />
              </button>
              <button title="Rotate right 90°" onClick={() => turn(90)}>
                <RotateCw />
              </button>
              <button
                title="Fit image to visible grid"
                disabled={!image}
                onClick={() =>
                  image &&
                  update(placement(area(), ratio, image.naturalWidth / image.naturalHeight, t.angle))
                }
              >
                <Maximize />
              </button>
              <button title="Replace tracing image" onClick={() => mode.input.current?.click()}>
                <ImagePlus />
              </button>
              <button
                title="Remove tracing image"
                className="danger"
                onClick={() => {
                  patch({ trace: undefined })
                  mode.setMoving(false)
                  warn('')
                }}
              >
                <Trash2 />
              </button>
              <button className="primary" onClick={() => mode.setMoving(false)}>
                <Check />
                Done
              </button>
            </div>
          </div>
          <small>
            <Move size={14} /> Drag on the grid to move the image. Choose Done to draw.{' '}
            <span>Saved in your project, excluded from PDFs.</span>
          </small>
        </section>
      )}
    </>
  )
  return { image, trace, controls, load }
}
