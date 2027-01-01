import Dexie, { type Table } from 'dexie'
import { brand, online, shortcutKey } from './brand'
import { uid, copyProject, type Pattern } from './model'
import { memoryOnly, fallback, settings, events, notify, preferences } from './preferences'
import { loadKeys, validKeys } from './shortcuts'

type Row = {
  id: string
  rev: string
  edited: number
  p: Pattern
  thumbnail: string
  snapshot: number
  deleted: number
}
export type Version = { id: string; project: string; time: number; p: Pattern }
const local = new Dexie(brand + '.portable.editor') as Dexie & { patterns: Table<Pattern, string> }
local.version(1).stores({ patterns: 'id,edited', flags: 'key' })
const db = new Dexie(brand + '.pages.editor') as Dexie & {
  projects: Table<Row, string>
  versions: Table<Version, string>
  settings: Table<{ key: string; value: string }, string>
}
db.version(1).stores({ projects: 'id,edited', settings: 'key' })
db.version(2)
  .stores({ projects: 'id,edited,deleted', versions: 'id,project,time' })
  .upgrade(async (tx) => {
    await tx
      .table('projects')
      .toCollection()
      .modify((row: Row) => {
        row.deleted ??= 0
        row.rev ??= uid()
        row.snapshot ??= 0
        row.thumbnail ??= thumbnail(row.p)
      })
  })
const session = new Map<string, Pattern>()
const revisions = new WeakMap<Pattern, string>()
const day = 86400000
const tables = [db.projects, db.settings, db.versions]
export class Conflict extends Error {}
export const conflictText =
  'Another tab changed or removed this pattern. Download your edits or save them as a new pattern.'
const memoryWarning =
  'Browser storage is unavailable. Work is in memory only. Download each project before leaving.'
function toPattern(row: Row) {
  revisions.set(row.p, row.rev)
  return row.p
}
const cutoff = () => Date.now() - 30 * day
async function loadSettings() {
  const entries = await db.settings.toArray()
  for (const { key, value } of entries) settings.set(key, value)
  if (settings.has(shortcutKey)) return
  const previous = entries.find(({ key }) => key.endsWith('.shortcuts.v1'))
  if (!previous) return
  try {
    if (!validKeys(JSON.parse(previous.value))) return
    const value = await db.transaction('rw', db.settings, async () => {
      const saved = await db.settings.get(shortcutKey)
      if (saved) return saved.value
      await db.settings.put({ key: shortcutKey, value: previous.value })
      await db.settings.delete(previous.key)
      return previous.value
    })
    settings.set(shortcutKey, value)
    settings.delete(previous.key)
  } catch {
    notify('Unable to transfer your shortcuts. Check your keyboard settings.')
  }
}
export async function initialize() {
  if (!online) {
    await local.open()
    return
  }
  try {
    await db.open()
    await loadSettings()
    loadKeys()
    await purge(false)
    if (settings.get('reminders') === 'yes') markDay()
  } catch {
    fallback()
    notify(memoryWarning)
  }
}
events.addEventListener('preference', (e) => {
  const key = (e as CustomEvent<string>).detail
  if (!memoryOnly)
    void db.settings
      .put({ key, value: settings.get(key)! })
      .catch(() => notify('Unable to save browser settings. Download a backup.'))
})
export function markDay() {
  const now = Math.floor(Date.now() / day)
  if (Number(settings.get('activeDay')) !== now) {
    preferences.setItem('activeDay', String(now))
    preferences.setItem('activeDays', String(Number(settings.get('activeDays') || 0) + 1))
  }
}
export async function usage() {
  try {
    const { usage, quota } = await navigator.storage.estimate()
    if (quota && usage !== undefined && (usage / quota > 0.9 || quota - usage < 10000000))
      notify('Browser space is low. Download a backup and free some space.')
    return usage === undefined ? 'Unavailable' : (usage / 1048576).toFixed(2) + ' MB for this origin'
  } catch {
    return 'Unavailable'
  }
}
export async function persistence() {
  try {
    return (await navigator.storage.persisted()) ? 'Granted' : 'Not granted'
  } catch {
    return 'Unavailable'
  }
}
async function requestPersistence() {
  try {
    if (!navigator.storage?.persist || (await navigator.storage.persisted())) return
    const ask = await db.transaction('rw', db.settings, async () => {
      if (await db.settings.get('persistenceRequested')) return false
      await db.settings.put({ key: 'persistenceRequested', value: 'yes' })
      return true
    })
    if (ask) await navigator.storage.persist()
  } catch {}
}
let checked = false,
  lastSpaceCheck = 0
export function savedHere() {
  if (!online || memoryOnly) return
  if (!checked) {
    checked = true
    void requestPersistence()
  }
  if (Date.now() - lastSpaceCheck > 60000) {
    lastSpaceCheck = Date.now()
    void usage()
  }
  if (!settings.has('notice')) events.dispatchEvent(new Event('firstSave'))
}
export async function list() {
  if (!online) return local.patterns.orderBy('edited').reverse().toArray()
  if (!memoryOnly) {
    try {
      const rows = await db.projects.where('deleted').equals(0).toArray()
      session.clear()
      rows.forEach((r) => session.set(r.id, toPattern(r)))
    } catch {
      fallback()
      notify(memoryWarning)
    }
  }
  return [...session.values()].sort((a, b) => b.edited - a.edited)
}
function thumbnail(p: Pattern) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(5, 160 / Math.max(p.w, p.h))
  canvas.width = Math.ceil(p.w * scale)
  canvas.height = Math.ceil(p.h * scale)
  const c = canvas.getContext('2d')!
  const colors = new Map(p.palette.map((x) => [x.id, x.hex]))
  p.cells.forEach((v, i) => {
    if (v) {
      c.fillStyle = colors.get(v)!
      c.fillRect((i % p.w) * scale, Math.floor(i / p.w) * scale, Math.ceil(scale), Math.ceil(scale))
    }
  })
  return canvas.toDataURL()
}
async function snapshot(r: Row) {
  const time = Date.now()
  const previous = await db.versions.where('project').equals(r.id).sortBy('time')
  if (previous.length >= 5)
    await db.versions.bulkDelete(previous.slice(0, previous.length - 4).map((x) => x.id))
  await db.versions.add({ id: uid(), project: r.id, time, p: r.p })
  return time
}
async function put(p: Pattern, old?: Row, force = false, allow = true) {
  let last = old?.snapshot || 0
  if (old && allow && (force || !last || Date.now() - last >= 120000)) last = await snapshot(old)
  const r: Row = {
    p,
    id: p.id,
    edited: p.edited,
    deleted: 0,
    rev: uid(),
    thumbnail: thumbnail(p),
    snapshot: last,
  }
  await db.projects.put(r)
  return r
}
function match(old: Row | undefined, base?: Pattern) {
  if (old ? !base || old.rev !== revisions.get(base) || !!old.deleted : !!base) throw new Conflict()
}
export async function write(p: Pattern, base?: Pattern, force = false) {
  if (!online) {
    await local.patterns.put(p)
    return
  }
  if (memoryOnly) {
    session.set(p.id, p)
    notify(memoryWarning)
    return
  }
  const run = (allow: boolean) =>
    db.transaction('rw', tables, async () => {
      const old = await db.projects.get(p.id)
      match(old, base)
      return put(p, old, force, allow)
    })
  let r: Row
  try {
    r = await run(true)
  } catch (err) {
    if (force || !(err instanceof Error) || err.name !== 'QuotaExceededError') throw err
    r = await run(false)
    notify('Low storage. Saved without a recovery copy. Download a backup.')
  }
  session.set(p.id, toPattern(r))
  savedHere()
}
export async function remove(p: Pattern) {
  if (!online) return local.patterns.delete(p.id)
  if (memoryOnly) {
    session.delete(p.id)
    return
  }
  await db.transaction('rw', db.projects, async () => {
    match(await db.projects.get(p.id), p)
    await db.projects.update(p.id, { deleted: Date.now(), rev: uid() })
  })
  session.delete(p.id)
}
export async function trash() {
  if (memoryOnly) return []
  return db.projects.where('deleted').above(cutoff()).reverse().toArray()
}
export async function restoreDeleted(id: string) {
  await db.transaction('rw', db.projects, async () => {
    const r = await db.projects.get(id)
    if (!r || r.deleted <= cutoff()) throw new Conflict()
    await db.projects.update(id, { deleted: 0, rev: uid() })
  })
}
export async function purge(all: boolean, id?: string) {
  await db.transaction('rw', tables, async () => {
    const ids = id
      ? [await db.projects.get(id)].filter((r) => r?.deleted).map((r) => r!.id)
      : await db.projects
          .where('deleted')
          .between(1, all ? Infinity : cutoff(), true, true)
          .primaryKeys()
    await db.versions.where('project').anyOf(ids).delete()
    await db.projects.bulkDelete(ids)
  })
}
export async function versions(p: Pattern) {
  if (memoryOnly) return []
  return (await db.versions.where('project').equals(p.id).sortBy('time')).reverse()
}
export async function restoreVersion(p: Pattern, v: Version, copy: boolean) {
  if (copy) return write(copyProject(v.p, v.p.name.slice(0, 85) + ' (recovered)'))
  await write({ ...v.p, id: p.id, edited: Date.now() }, p, true)
}
export async function erase() {
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()))
  })
  settings.clear()
  session.clear()
  loadKeys()
}
export type Policy = 'keep' | 'replace' | 'skip'
export type Bundle = { projects: Pattern[]; prefs?: Record<string, string> }
const same = (p: Pattern, q: Pattern) =>
  p.id === q.id || p.name.trim().toLowerCase() === q.name.trim().toLowerCase()
export function overlaps(bundle: Bundle, items: Pattern[]) {
  return bundle.projects.some((p) => items.some((q) => same(p, q)))
}
export async function importBundle(bundle: Bundle, policy: Policy, items: Pattern[], apply: boolean) {
  const selected: Pattern[] = []
  const taken = [...items]
  const replacements = new Set<string>()
  const plan = bundle.projects.flatMap((original) => {
    const matches = items.filter((x) => same(x, original))
    if (matches.length && policy === 'skip') return []
    let p = { ...original },
      base: Pattern | undefined
    if (matches.length && policy === 'replace') {
      base = matches.find((x) => x.id === p.id) ?? matches[0]
      if ((matches.length > 1 && !matches.some((x) => x.id === p.id)) || replacements.has(base.id))
        throw Error('Ambiguous duplicate')
      replacements.add(base.id)
      p.id = base.id
    } else {
      if (taken.some((x) => x.id === p.id)) p.id = uid()
      let n = 1
      while (taken.some((x) => same(x, p))) p.name = original.name.slice(0, 85) + ' (' + ++n + ')'
    }
    taken.push(p)
    selected.push(p)
    return [{ p, base }]
  })
  const prefs = apply ? Object.entries(bundle.prefs || {}) : []
  if (memoryOnly) {
    selected.forEach((p) => session.set(p.id, p))
  } else {
    const rows = await db.transaction('rw', tables, async () => {
      const live = await db.projects.where('deleted').equals(0).toArray()
      if (
        live.length !== items.length ||
        live.some((r) => !items.some((p) => p.id === r.id && revisions.get(p) === r.rev))
      )
        throw new Conflict()
      const result: Row[] = []
      for (const { p, base } of plan) {
        let old = await db.projects.get(p.id)
        if (old?.deleted && !base) {
          p.id = uid()
          old = undefined
        }
        match(old, base)
        result.push(await put(p, old, true))
      }
      for (const [key, value] of prefs) await db.settings.put({ key, value })
      return result
    })
    rows.forEach(toPattern)
    if (rows.length) savedHere()
  }
  for (const [k, v] of prefs) settings.set(k, v)
  if (apply) loadKeys()
  return selected
}
