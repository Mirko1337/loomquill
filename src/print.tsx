import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Minus, Plus } from 'lucide-react'
import { jsPDF } from 'jspdf'
import regular from './LiberationSans-Regular.ttf?inline'
import bold from './LiberationSans-Bold.ttf?inline'
import { stats, dimensions, fmt, ink, download, type Pattern, type Color } from './model'
import { Modal, Switch } from './ui'
export const standard = {
  mode: 'Color with letters',
  legend: true,
  counts: true,
  measure: true,
  trim: true,
  paper: 'A4',
  overview: true,
}
type Options = typeof standard
type Page = {
  W: number
  H: number
  kind: string
  x: number
  y: number
  nx: number
  ny: number
  d: number
  key: Color[]
  num: number
}
const dark = '#19181c',
  green = '#245940',
  gray = '#5c6060'
export function booklet(p: Pattern, o: Options) {
  const s = stats(p),
    colors = new Map(p.palette.map((c) => [c.id, c]))
  const landscape = p.w > p.h * 1.12 || p.w > 36
  const [short, long] = o.paper === 'A4' ? [595.28, 841.89] : [612, 792]
  const W = landscape ? long : short,
    H = landscape ? short : long
  const used = o.legend ? s.used : [],
    wideNames = used.some((c) => c.name.length > 18 || c.code.length > 16)
  const cols = wideNames ? 2 : used.length > 6 ? Math.floor((W - 88) / 99) : 3
  const keyHeight = used.some((c) => c.code) ? 48 : 39
  const separate = used.length > cols * 3
  const legend = separate ? [] : used
  const foot = legend.length ? Math.max(145, Math.ceil(legend.length / cols) * keyHeight + 73) : 67
  const across = Math.ceil(p.w / Math.floor((W - 105) / 13)),
    maxW = Math.ceil(p.w / across)
  const chartHeight = H - 140 - foot,
    per = Math.max(1, Math.floor(chartHeight / 15.75))
  const down = Math.ceil(p.h / per),
    maxH = Math.ceil(p.h / down)
  const d = Math.min(21, (W - 105) / maxW, chartHeight / maxH)
  const pages: Page[] = []
  const empty = { x: 0, y: 0, nx: p.w, ny: p.h, num: 0 }
  const coverCols = wideNames ? 3 : Math.min(6, Math.max(3, legend.length))
  const coverFoot = 110 + Math.ceil(legend.length / coverCols) * keyHeight
  if (o.overview && p.h <= 600 && p.w <= 160) {
    const step = Math.min(18, 1150 / p.w, 8500 / p.h)
    const width = Math.max(830, 2 * p.w * step + 200)
    pages.push({
      ...empty,
      W: width,
      H: Math.max(550, 210 + step * p.h + coverFoot),
      kind: 'Full chart',
      key: legend,
      d: step,
    })
  }
  for (let r = 0; r < down; r++)
    for (let c = 0; c < across; c++) {
      const x = Math.floor((c * p.w) / across),
        y = Math.floor((r * p.h) / down)
      pages.push({
        W,
        H,
        x,
        y,
        nx: Math.floor(((c + 1) * p.w) / across) - x,
        ny: Math.floor(((r + 1) * p.h) / down) - y,
        d,
        key: legend,
        kind: 'Section',
        num: r * across + c + 1,
      })
    }
  if (separate) {
    const capacity = Math.floor((H - 165) / keyHeight) * cols
    for (let i = 0; i < used.length; i += capacity)
      pages.push({
        ...empty,
        W,
        H,
        d: 0,
        kind: 'Color key',
        num: 1 + i / capacity,
        key: used.slice(i, i + capacity),
      })
  }
  const trimColors = p.trim ? Array.from(new Set(p.trim.rows.flatMap((r) => [r.left, r.right]))) : []
  const edgeCount = Math.min(
    Math.floor((long - 204) / 25),
    Math.ceil((p.trim?.rows.length || 1) / Math.max(1, Math.ceil(trimColors.length / 12))),
  )
  if (p.trim && o.trim) {
    for (let i = 0; i < p.trim.rows.length; i += edgeCount)
      pages.push({
        ...empty,
        W: short,
        H: long,
        d: 0,
        kind: 'Edge guide',
        num: i / edgeCount + 1,
        key: [],
      })
  }
  const bw = o.mode === 'Black & white symbols',
    symbols = o.mode !== 'Full color'
  const totals =
    p.w + ' columns  ×  ' + p.h + ' rows' + (o.counts ? '   ·   ' + fmt(s.n) + ' beads' : '')
  const measure = o.measure
    ? '   ·   Approx. ' + dimensions(p, s.w, s.h) + (s.w !== p.w || s.h !== p.h ? ' occupied' : '')
    : ''
  const measureText = document.createElement('canvas').getContext('2d')!

  function render(page: Page, ctx?: CanvasRenderingContext2D, pdf?: jsPDF) {
    const { W, H, d, key, x, y, nx, ny, kind, num } = page,
      cover = kind === 'Full chart',
      index = kind === 'Color key'
    function text(
      str: string,
      u: number,
      v: number,
      sz = 10,
      style = 'normal',
      color = dark,
      align: 'left' | 'center' | 'right' = 'left',
      max = Infinity,
    ) {
      const face = style === 'serif' ? 'Georgia' : 'Arial',
        weight = style === 'bold' ? 'bold' : 'normal'
      measureText.font = weight + ' ' + sz + 'px ' + face
      const size = Math.min(sz, (sz * max) / Math.max(1, measureText.measureText(str).width))
      if (ctx) {
        ctx.font = weight + ' ' + size + 'px ' + face
        ctx.textAlign = align
        ctx.fillStyle = color
        ctx.fillText(str, u, v)
      } else if (pdf) {
        pdf.setTextColor(color)
        pdf.setFont(style === 'serif' ? 'times' : 'Liberation', weight)
        pdf.setFontSize(size)
        pdf.text(str, u, v, { align })
      }
    }
    function box(u: number, v: number, w: number, h: number, fill: string, border?: string, lw = 0.5) {
      if (ctx) {
        ctx.fillStyle = fill
        ctx.fillRect(u, v, w, h)
        if (border) {
          ctx.lineWidth = lw
          ctx.strokeStyle = border
          ctx.strokeRect(u, v, w, h)
        }
      }
      if (pdf) {
        pdf.setFillColor(fill)
        if (border) {
          pdf.setLineWidth(lw)
          pdf.setDrawColor(border)
        }
        pdf.rect(u, v, w, h, border ? 'FD' : 'F')
      }
    }
    const m = 46,
      rule = (v: number) => box(m, v, W - m * 2, 0.75, '#969d99')
    if (kind === 'Edge guide' && p.trim) {
      const t = p.trim,
        all = t.rows,
        rows = all.slice((num - 1) * edgeCount, num * edgeCount),
        gaps = all.length - 1
      const ids = all.flatMap((r) => [r.left, r.right]),
        u = 268
      function chip(id: string, x: number, y: number) {
        const c = colors.get(id)!,
          fill = bw ? '#ffffff' : c.hex
        box(x, y, 18, 18, fill, '#333333', 0.65)
        text(c.letter, x + 9, y + 12, 9, 'bold', ink(fill), 'center', 16)
      }
      text(p.name + '   /   FINISHING', m, 30, 10, 'bold', green, 'left', W - 240)
      text('EDGE GUIDE   /   ' + num, W - m, 30, 10, 'bold', green, 'right')
      text('Optional side trim', m, 60, 23, 'serif')
      text('Rows ' + rows[0].row + '–' + rows.at(-1)!.row, W - m, 58, 12, 'bold', dark, 'right')
      rule(75)
      ;['No.', 'Row', 'Left', 'Right'].forEach((a, i) =>
        text(a, m + 14 + i * 49, 106, 10, 'bold', green, 'center'),
      )
      rows.forEach((r, i) => {
        const y = 125 + i * 25
        text(String((num - 1) * edgeCount + i + 1), m + 14, y + 12, 9, 'normal', gray, 'center')
        text(String(r.row), m + 63, y + 12, 10, 'bold', dark, 'center')
        chip(r.left, m + 103, y)
        chip(r.right, m + 152, y)
        box(m, y - 4, 184, 0.35, '#c7c7c7')
      })
      text('Bead placement', u, 110, 18, 'serif')
      ;[
        'Read down the table with row 1 at the top. After weaving,',
        'add one bead at each end of every listed row. Left aligns',
        'with column 1 and right with column ' + p.w + '.',
      ].forEach((line, i) => text(line, u, 139 + i * 16, 10))
      text('Spacing between placements', u, 215, 16, 'serif')
      ;[
        [t.outer, t.b, 'Outer edge'],
        [t.inner, t.a, 'Beside the band'],
      ].forEach(([id, n, label], i) => {
        const y = 234 + 32 * i
        chip(String(id), u, y)
        text(
          label +
            '   ·   ' +
            n +
            ' per gap' +
            (o.legend ? '   ·   ' + colors.get(String(id))!.name : ''),
          u + 28,
          y + 12,
          10,
          'bold',
          dark,
          'left',
          W - u - m - 78,
        )
        if (o.counts) text(fmt(Number(n) * 2 * gaps), W - m, y + 12, 10, 'bold', dark, 'right')
      })
      text('Repeat for ' + gaps + ' gaps on each side. Check tension as you sew.', u, 314, 10)
      if (o.legend) {
        text('Side placements by color', u, 355, 16, 'serif')

        const offset = (num - 1) * 12
        trimColors.slice(offset, offset + 12).forEach((id, i) => {
          const y = 375 + i * 27,
            c = colors.get(id)!
          chip(id, u, y)
          text(c.name, u + 28, y + 13, 10, 'bold', dark, 'left', W - m - u - 85)
          if (o.counts)
            text(fmt(ids.filter((x) => x === id).length), W - m, y + 13, 10, 'bold', dark, 'right')
        })
      }
      rule(H - 72)
      text('Trim only', m, H - 51, 11, 'bold', green)
      if (o.counts)
        text(
          fmt(all.length * 2) +
            ' side beads   ·   ' +
            fmt(2 * gaps * (t.a + t.b)) +
            ' spacing beads   ·   ' +
            fmt(all.length * 2 + 2 * gaps * (t.a + t.b)) +
            ' additional beads',
          W - m,
          H - 51,
          10,
          'bold',
          dark,
          'right',
        )
      text(
        'Trim is separate from the ' + p.w + ' loom columns and the color totals on the pattern pages.',
        m,
        H - 29,
        9,
        'normal',
        gray,
      )
      return
    }
    const heading = cover
      ? 'FULL CHART'
      : index
        ? 'COLOR KEY   /   ' + num
        : 'SECTION ' + num + ' OF ' + down * across
    text('L O O M   S T I T C H     /     P R E C I O S A   ' + p.size, m, 29, 9, 'bold', green)
    text(heading, W - m, 29, 10, 'bold', green, 'right')
    text(
      p.name,
      m,
      60,
      cover ? 29 : 23,
      /[^\u0020-\u00ff]/.test(p.name) ? 'normal' : 'serif',
      dark,
      'left',
      W * 0.52,
    )
    text(
      cover || index
        ? totals
        : 'Rows ' +
            (y + 1) +
            '–' +
            (y + ny) +
            (across > 1 ? '   ·   Cols ' + (x + 1) + '–' + (x + nx) : ''),
      W - m,
      57,
      cover ? 14 : 12,
      'bold',
      dark,
      'right',
      W * 0.32,
    )
    rule(75)
    const bottom = H - (cover ? coverFoot : foot),
      keyTop = index ? 104 : bottom + 15
    const columns = cover ? coverCols : cols
    if (key.length) {
      const width = (W - m * 2) / columns
      key.forEach((c, i) => {
        const u = m + (i % columns) * width,
          v = keyTop + Math.floor(i / columns) * keyHeight
        const fill = bw ? '#ffffff' : c.hex
        box(u, v, 24, 24, fill, '#343638', 0.7)
        text(c.letter, u + 12, v + 16, 12, 'bold', ink(fill), 'center', 21)
        text(c.name, u + 31, v + 10, 10.5, 'bold', dark, 'left', width - 38)
        if (c.code) text(c.code, u + 31, v + 22, 9, 'normal', gray, 'left', width - 38)
        if (o.counts)
          text(fmt(s.counts.get(c.id)!) + ' beads', u + 31, v + (c.code ? 33 : 22), 9, 'normal', gray)
      })
    }
    if (index) {
      rule(H - 55)
      text('PRECIOSA Czech Rocailles  ' + p.size + measure, m, H - 32)
      return
    }
    rule(bottom)
    let placed = 0
    function chart(cx: number, simple: boolean) {
      const x0 = cx - (d * nx) / 2,
        y0 = (bottom + (cover ? 130 : 77) - d * ny) / 2
      const fs = Math.min(d * 0.53, 10)
      if (cover)
        text(
          simple ? (bw ? 'SILHOUETTE' : 'COLOR PREVIEW') : symbols ? 'SYMBOL CHART' : 'COLOR CHART',
          cx,
          108,
          11,
          'bold',
          green,
          'center',
        )
      if (!simple) {
        for (let i = 0; i < nx; i++)
          for (const v of [y0 - 12, y0 + ny * d + 16])
            text(
              '' + (x + i + 1),
              x0 + (i + 0.5) * d,
              v,
              fs,
              'bold',
              (x + i + 1) % 5 ? dark : green,
              'center',
              d * 0.94,
            )
        for (let j = 0; j < ny; j++)
          for (const u of [x0 - 16, x0 + nx * d + 16])
            text(
              '' + (y + j + 1),
              u,
              y0 + (j + 0.5) * d + fs * 0.35,
              fs,
              'bold',
              (y + j + 1) % 5 ? dark : green,
              'center',
              28,
            )
      }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const id = p.cells[(y + j) * p.w + x + i]
          if (id === null) continue
          const c = colors.get(id)!,
            u = x0 + i * d,
            v = y0 + j * d,
            fill = bw ? (simple ? dark : '#ffffff') : c.hex
          if (!simple) placed++
          box(
            u,
            v,
            d + (simple ? 0.08 : 0),
            d + (simple ? 0.08 : 0),
            fill,
            simple
              ? fill.toLowerCase() === '#ffffff'
                ? '#d7d7d7'
                : undefined
              : bw
                ? '#5e6060'
                : '#939ca6',
            Math.min(d * 0.05, 0.65),
          )
          if (symbols && !simple)
            text(c.letter, u + d / 2, v + d * 0.69, d * 0.55, 'bold', ink(fill), 'center', d * 0.87)
        }
    }
    if (cover) chart(W * 0.25, true)
    chart(cover ? W * 0.75 : W * 0.5, false)
    if (key.length) rule(H - (cover ? 76 : 54))
    if (cover && s.n) {
      const describe = (row: number) => {
        const line = p.cells.slice(row * p.w, (row + 1) * p.w)
        const first = line.findIndex(Boolean) + 1,
          last = p.w - line.slice().reverse().findIndex(Boolean)
        const span = first === last ? 'column ' + first : 'columns ' + first + '–' + last
        return 'row ' + (row + 1) + ' at ' + span
      }
      const first = Math.floor(p.cells.findIndex(Boolean) / p.w),
        last = Math.floor((p.cells.length - 1 - p.cells.slice().reverse().findIndex(Boolean)) / p.w)
      text(
        'Start on ' + describe(first) + '. Finish on ' + describe(last) + '.',
        m,
        H - 54,
        11,
        'bold',
        dark,
        'left',
        W - 2 * m,
      )
    }
    const size = cover ? 11 : 8.8
    text(
      'PRECIOSA Czech Rocailles  ' + p.size + measure,
      m,
      H - 35,
      size,
      'normal',
      gray,
      'left',
      W * 0.46,
    )
    text(totals, W - m, H - 35, size, 'normal', gray, 'right', W * 0.37)
    const next = pages[pages.indexOf(page) + 1]
    const link = cover
      ? 'Print the following sections on ' + o.paper + ' paper.'
      : next?.kind === 'Section'
        ? 'Continue at row ' + (next.y + 1) + (across > 1 ? ', column ' + (next.x + 1) : '') + '.'
        : 'Row ' + p.h + ' completes the pattern.'
    text(link, m, H - 19, size, 'bold', dark)
    text(
      'Skip blank spaces.' + (!cover && o.counts ? '  ' + fmt(placed) + ' beads in this section.' : ''),
      W - m,
      H - 19,
      size,
      'bold',
      dark,
      'right',
    )
  }
  async function exportPdf(progress: (n: number) => void) {
    const first = pages[0],
      orientation = (page: Page) => (page.W > page.H ? 'landscape' : 'portrait')
    const pdf = new jsPDF({
      unit: 'pt',
      format: [first.W, first.H],
      orientation: orientation(first),
      compress: true,
      putOnlyUsedFonts: true,
      precision: 6,
    })
    pdf.setProperties({ title: p.name })
    for (const [font, style] of [
      [regular, 'normal'],
      [bold, 'bold'],
    ]) {
      const file = style + '.ttf'
      pdf.addFileToVFS(file, font.split(',')[1])
      pdf.addFont(file, 'Liberation', style)
    }
    for (const [i, page] of pages.entries()) {
      if (i) pdf.addPage([page.W, page.H], orientation(page))
      progress(i + 1)
      if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0))
      render(page, undefined, pdf)
    }
    return pdf.output('blob')
  }
  return { pages, render, exportPdf }
}
export function PrintDialog({ p, close }: { p: Pattern; close: () => void }) {
  const [o, set] = useState(standard),
    [index, page] = useState(0),
    [busy, progress] = useState(0),
    [scale, zoom] = useState(1)
  const { pages, render, exportPdf } = useMemo(() => booklet(p, o), [p, o])
  const current = pages[index] || pages[0]
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      k = Math.min(2.5, 5000 / Math.max(current.W, current.H))
    canvas.width = current.W * k
    canvas.height = current.H * k
    ctx.scale(k, k)
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, current.W, current.H)
    render(current, ctx)
    canvas.parentElement!.scrollTop = 0
  }, [current, render])
  const update = (patch: Partial<Options>) => {
    page(0)
    set({ ...o, ...patch })
  }
  return (
    <Modal
      title="Export PDF"
      close={() => {
        if (!busy) close()
      }}
      wide
    >
      <div className="print">
        <div>
          <div className="paper">
            <canvas ref={ref} style={{ width: scale * 100 + '%', height: scale * 100 + '%' }} />
          </div>
          <div className="row pager">
            <button title="Previous page" disabled={!index} onClick={() => page(index - 1)}>
              <ChevronLeft />
            </button>
            {index + 1} / {pages.length}
            <button
              title="Next page"
              disabled={index >= pages.length - 1}
              onClick={() => page(index + 1)}
            >
              <ChevronRight />
            </button>
            <button title="Zoom out" disabled={scale <= 1} onClick={() => zoom(scale - 0.5)}>
              <Minus />
            </button>
            <button title="Zoom in" disabled={scale >= 5} onClick={() => zoom(scale + 0.5)}>
              <Plus />
            </button>
          </div>
        </div>
        <fieldset disabled={!!busy}>
          <label>
            Chart style
            <select value={o.mode} onChange={(e) => update({ mode: e.target.value })}>
              {['Color with letters', 'Full color', 'Black & white symbols'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Paper for sections
            <select value={o.paper} onChange={(e) => update({ paper: e.target.value })}>
              <option>A4</option>
              <option>US Letter</option>
            </select>
          </label>
          {(
            [
              ['legend', 'Color legend'],
              ['counts', 'Bead counts'],
              ['measure', 'Estimated dimensions'],
              ['overview', 'Full chart overview'],
            ] as const
          ).map(([k, label]) =>
            k === 'overview' && (p.h > 600 || p.w > 160) ? (
              <small key={k}>Large grid · Section pages only</small>
            ) : (
              <Switch key={k} label={label} value={o[k]} set={(v) => update({ [k]: v })} />
            ),
          )}
          {p.trim && <Switch label="Side trim guide" value={o.trim} set={(trim) => update({ trim })} />}
          <small>
            Orientation is automatic. The optional overview uses a custom page size. Print the section
            pages for weaving.
          </small>
          <button
            className="primary"
            onClick={async () => {
              if (
                pages.length > 500 &&
                !confirm(
                  'This PDF contains ' +
                    pages.length +
                    ' pages and may exceed browser memory. Keep a project backup first. Continue?',
                )
              )
                return
              try {
                download(await exportPdf(progress), p.name + '.pdf')
              } catch {
                alert('Could not generate the PDF. Try exporting without the overview.')
              } finally {
                progress(0)
              }
            }}
          >
            <Download />
            {busy ? 'Preparing ' + busy + ' / ' + pages.length : 'Download PDF'}
          </button>
        </fieldset>
      </div>
    </Modal>
  )
}
