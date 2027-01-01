import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  mode: 'online',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => server.close())
const { fresh, readProject, stats, defaults, resize, flood } =
  await server.ssrLoadModule('/src/model.ts')
const { unpack, archive } = await server.ssrLoadModule('/src/archive.ts')
const sample = () => {
  const p = fresh()
  p.name = 'Grid test'
  p.cells[0] = p.palette[0].id
  return p
}
const serialize = (p) => JSON.stringify({ format: 'loomly', version: 1, project: p })
test('project round trip preserves blanks, colors and all sizes', () => {
  for (const [size, gauge] of Object.entries(defaults)) {
    const p = { ...sample(), size, gauge }
    assert.deepEqual(readProject(serialize(p)), p)
    assert.equal(stats(p).n, 1)
  }
})
test('grid resizing and flood fill', () => {
  const p = sample()
  const { cells } = resize(p, 16, 80, '00', '', 0, 0)
  flood(cells, 16, 1, p.palette[1].id)
  assert.equal(cells[0], p.cells[0])
  assert.equal(cells.at(-1), p.palette[1].id)
})
test('invalid input rejected without executing it', () => {
  const p = sample()
  for (const fields of [
    { w: 0 },
    { h: 1e9 },
    { view: {} },
    { cells: [] },
    { id: '__proto__' },
    { gauge: { x: -2, y: 0 } },
    { size: '0/0' },
    { name: 'z'.repeat(500) },
    { palette: [{ ...p.palette[0], hex: 'red' }] },
    { trace: { src: 'data:text/html,invalid' } },
  ]) {
    assert.throws(() => readProject(serialize({ ...p, ...fields })))
  }
  assert.throws(() => readProject(serialize(p).replace('"version":1', '"version":2')))
})
test('backup validation and integrity', () => {
  const items = [sample(), sample()]
  const bytes = archive(items)
  assert.deepEqual(unpack(bytes).projects, items)
  for (const i of [0, 8, 18, 30, 55, bytes.length - 6]) {
    const broken = bytes.slice()
    broken[i] ^= 7
    assert.throws(() => unpack(broken))
  }
  assert.throws(() => unpack(bytes.slice(0, -1)))
  assert.throws(() => unpack(archive([items[0], items[0]])))
})
