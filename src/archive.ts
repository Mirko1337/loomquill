import { zipSync, strToU8 } from 'fflate'
import { download, readProject, serializeProject, defaults, type Pattern } from './model'
import { brand, projectExtension, shortcutKey } from './brand'
import { preferences, settings } from './preferences'
import { validKeys } from './shortcuts'
import type { Bundle } from './storage'

const limit = 160000000
const maxFiles = 501
const decoder = new TextDecoder('utf-8', { fatal: true })
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1
  return i
})
function crc(bytes: Uint8Array) {
  let n = 0xffffffff
  for (const b of bytes) n = crcTable[(n ^ b) & 255] ^ (n >>> 8)
  return ~n >>> 0
}
function validatePrefs(prefs: Record<string, string>) {
  if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) throw Error()
  for (const [key, text] of Object.entries(prefs)) {
    if (typeof text !== 'string' || text.length > 10000) throw Error()
    if (key === 'reminders' && ['yes', 'no'].includes(text)) continue
    const obj = JSON.parse(text)
    if (key === shortcutKey && validKeys(obj)) continue
    if (
      key.startsWith('pitch:') &&
      Object.hasOwn(defaults, key.slice(6)) &&
      obj &&
      Object.keys(obj).every((k) => ['x', 'y', 'measured'].includes(k)) &&
      [obj.x, obj.y].every((n) => Number.isFinite(n) && n >= 0.000001 && n <= 100) &&
      (!('measured' in obj) || typeof obj.measured === 'boolean')
    )
      continue
    throw Error()
  }
  return prefs
}
export function archive(items: Pattern[]) {
  if (items.length >= maxFiles) throw Error()
  const prefs = validatePrefs(
    Object.fromEntries(
      [...settings].filter(([k]) => k.startsWith('pitch:') || k === shortcutKey || k === 'reminders'),
    ),
  )
  const files: Record<string, Uint8Array> = {
    'backup.json': strToU8(JSON.stringify({ version: 1, count: items.length, prefs })),
  }
  let size = files['backup.json'].length
  for (const [i, p] of items.entries()) {
    const json = serializeProject(p)
    readProject(json)
    const data = strToU8(json)
    size += data.length
    if (size > limit - 100000) throw Error()
    files['project-' + i + projectExtension] = data
  }
  return zipSync(files, { level: 0 })
}
export function downloadAll(items: Pattern[]) {
  try {
    const bytes = archive(items)
    const date = new Date()
    const day = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    download(
      new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
      brand + '-Backup-' + day + '.zip',
    )
    preferences.setItem('backupDate', date.toISOString())
    preferences.setItem('activeDays', '0')
    return true
  } catch {
    alert(
      'Unable to build the ZIP. Backups support up to 500 patterns and 160 MB. Download individual projects from their menus.',
    )
    return false
  }
}
export function unpack(bytes: Uint8Array): Bundle {
  if (bytes.length > limit || bytes.length < 22) throw Error()
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u = (i: number) => v.getUint16(i, true),
    d = (i: number) => v.getUint32(i, true)
  const end = bytes.length - 22,
    count = u(end + 10),
    directory = d(end + 16)
  if (
    d(end) !== 0x06054b50 ||
    d(end + 4) !== 0 ||
    u(end + 20) ||
    count !== u(end + 8) ||
    !count ||
    count > maxFiles ||
    directory + d(end + 12) !== end
  )
    throw Error()
  let offset = 0,
    central = directory
  const projects: Pattern[] = []
  const ids = new Set<string>()
  let prefs: Record<string, string> | undefined
  for (let i = 0; i < count; i++) {
    const path = i === 0 ? 'backup.json' : 'project-' + (i - 1) + projectExtension
    const length = d(offset + 18),
      start = offset + 30 + path.length
    if (
      d(offset) !== 0x04034b50 ||
      d(offset + 6) !== 0 ||
      d(offset + 22) !== length ||
      u(offset + 26) !== path.length ||
      u(offset + 28) ||
      start + length > directory ||
      decoder.decode(bytes.subarray(offset + 30, start)) !== path
    )
      throw Error()
    if (
      d(central) !== 0x02014b50 ||
      d(central + 42) !== offset ||
      d(central + 8) !== 0 ||
      d(central + 20) !== length ||
      d(central + 24) !== length ||
      u(central + 28) !== path.length ||
      d(central + 30) ||
      u(central + 34) ||
      decoder.decode(bytes.subarray(central + 46, central + 46 + path.length)) !== path
    )
      throw Error()
    const data = bytes.subarray(start, start + length)
    if (crc(data) !== d(offset + 14) || d(offset + 14) !== d(central + 16)) throw Error()
    if (i === 0) {
      if (length > 100000) throw Error()
      const manifest = JSON.parse(decoder.decode(data))
      if (manifest.version !== 1 || manifest.count !== count - 1 || Object.keys(manifest).length !== 3)
        throw Error()
      prefs = validatePrefs(manifest.prefs)
    } else {
      const p = readProject(decoder.decode(data))
      if (ids.has(p.id)) throw Error()
      ids.add(p.id)
      projects.push(p)
    }
    offset = start + length
    central += 46 + path.length
  }
  if (offset !== directory || central !== end) throw Error()
  return { projects, prefs }
}
export async function readBundle(file: File, zip: boolean) {
  if (!zip && !file.name.toLowerCase().endsWith(projectExtension)) throw Error()
  if (file.size > (zip ? limit : 112000000)) throw Error()
  const bytes = new Uint8Array(await file.arrayBuffer())
  const result = zip ? unpack(bytes) : { projects: [readProject(decoder.decode(bytes))] }
  for (const p of result.projects)
    if (p.trace) {
      const img = new Image()
      img.src = p.trace.src
      await img.decode()
      if (img.naturalWidth > 2048 || img.naturalHeight > 2048) throw Error()
    }
  return result
}
