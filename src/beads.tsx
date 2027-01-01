import { useEffect, useRef } from 'react'
import { type Pattern } from './model'
export function sprite(hex: string, size: number) {
  const tile = document.createElement('canvas'),
    s = Math.max(16, Math.min(192, Math.ceil(size)))
  tile.width = tile.height = s
  const c = tile.getContext('2d')!
  c.scale(s / 100, s / 100)
  c.beginPath()
  c.roundRect(2, 2, 96, 96, 30)
  c.clip()
  c.fillStyle = hex
  c.fillRect(0, 0, 100, 100)
  const shade = c.createLinearGradient(0, 0, 0, 100)
  for (const [k, v] of [
    [0, 0.38],
    [0.13, 0.08],
    [0.25, 0.25],
    [0.38, 0.03],
    [0.56, -0.02],
    [0.73, -0.17],
    [0.87, -0.08],
    [1, -0.46],
  ] as const)
    shade.addColorStop(k, v > 0 ? 'rgba(255,255,255,' + v + ')' : 'rgba(0,0,0,' + -v + ')')
  c.fillStyle = shade
  c.fillRect(0, 0, 100, 100)
  const edge = c.createLinearGradient(0, 0, 100, 0)
  edge.addColorStop(0, '#0006')
  edge.addColorStop(0.15, '#fff2')
  edge.addColorStop(0.4, '#fff0')
  edge.addColorStop(0.84, '#0001')
  edge.addColorStop(1, '#0006')
  c.fillStyle = edge
  c.fillRect(0, 0, 100, 100)
  c.lineWidth = 4
  c.strokeStyle = '#0003'
  c.stroke()
  c.fillStyle = '#fffd'
  c.beginPath()
  c.ellipse(32, 23, 15, 5, -0.17, 0, Math.PI * 2)
  c.fill()
  return tile
}
export function Thumbnail({ p }: { p: Pattern }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const colors = new Map(p.palette.map((c) => [c.id, c.hex]))
    const sprites = new Map<string, HTMLCanvasElement>()
    function draw() {
      const width = canvas.clientWidth,
        height = canvas.clientHeight
      canvas.width = width * 3
      canvas.height = height * 3
      const x = canvas.width,
        y = canvas.height
      const horizontal = p.h >= p.w,
        cols = horizontal ? p.h : p.w,
        rows = horizontal ? p.w : p.h
      const dx = Math.min((x * 0.89) / cols, (y * 0.68) / rows / 1.26),
        dy = dx * 1.26
      ctx.translate((x - dx * cols) / 2, (y - dy * rows) / 2)
      p.cells.forEach((v, i) => {
        if (!v) return
        const a = i % p.w,
          b = Math.floor(i / p.w),
          u = horizontal ? b : a,
          t = horizontal ? p.w - a - 1 : b
        const color = colors.get(v)!
        if (dx < 2 || p.palette.length > 512) {
          ctx.fillStyle = color
          ctx.fillRect(u * dx, t * dy, dx + 0.22, dy + 0.22)
          return
        }
        if (!sprites.has(color)) sprites.set(color, sprite(color, 32))
        ctx.drawImage(sprites.get(color)!, u * dx, t * dy, dx + 0.22, dy + 0.22)
      })
      if (!p.cells.some(Boolean)) {
        ctx.strokeStyle = '#b4aea5'
        ctx.lineWidth = 3
        ctx.setLineDash([12, 10])
        ctx.strokeRect(0, 0, cols * dx, rows * dy)
      }
    }
    const obs = new ResizeObserver(draw)
    obs.observe(canvas)
    draw()
    return () => obs.disconnect()
  }, [p])
  return <canvas aria-label={p.name + ' preview'} ref={ref} />
}
