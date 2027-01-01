import { useEffect, useState } from 'react'
import { Modal } from './ui'
import { Thumbnail } from './beads'
import { backup, stats, type Pattern } from './model'
import { online, brand, repo } from './brand'
import { settings, events, preferences, memoryOnly } from './preferences'
import {
  list,
  usage,
  persistence,
  trash,
  purge,
  restoreDeleted,
  versions,
  restoreVersion,
  erase,
  markDay,
  type Version,
  type Bundle,
  type Policy,
} from './storage'
import { downloadAll } from './archive'
import privacy from '../PRIVACY.md?raw'
import terms from '../TERMS.md?raw'
import license from '../LICENSE.md?raw'
import notices from './notices.txt?raw'

const info =
  "Your designs are saved privately in this browser on this device. Clearing your browser's site data or using private browsing may remove them. Download a backup to keep your work safe or transfer it to another device."
export function Notices() {
  const [first, show] = useState(false),
    [warning, warn] = useState('')
  useEffect(() => {
    function saved() {
      show(true)
    }
    function notice(e: Event) {
      warn((e as CustomEvent).detail)
    }
    events.addEventListener('firstSave', saved)
    events.addEventListener('warning', notice)
    return () => {
      events.removeEventListener('firstSave', saved)
      events.removeEventListener('warning', notice)
    }
  }, [])
  if (!online || (!warning && !first && !memoryOnly)) return null
  const text = memoryOnly
    ? 'Storage unavailable. Work is in memory only. Download your project before closing this page.'
    : warning || info
  return (
    <aside className="saveNotice" role="status">
      {text}
      {!memoryOnly && (
        <button
          onClick={() => {
            if (warning) warn('')
            else {
              preferences.setItem('notice', 'yes')
              show(false)
            }
          }}
        >
          Got it
        </button>
      )}
    </aside>
  )
}
let reminded = false
export function Reminder({ items }: { items: Pattern[] }) {
  const [hide, dismiss] = useState(false)
  if (
    !online ||
    hide ||
    reminded ||
    !items.length ||
    settings.get('reminders') !== 'yes' ||
    Number(settings.get('activeDays') || 0) < 14
  )
    return null
  function done() {
    dismiss(true)
    reminded = true
  }
  return (
    <div className="backupBar row">
      Keep your designs safe by downloading a backup.
      <button
        onClick={async () => {
          if (downloadAll(await list())) done()
        }}
      >
        Download backup
      </button>
      <button
        onClick={() => {
          preferences.setItem('activeDays', '0')
          done()
        }}
      >
        Remind me later
      </button>
      <button
        onClick={() => {
          preferences.setItem('reminders', 'no')
          done()
        }}
      >
        Don’t remind me again
      </button>
    </div>
  )
}
export function ImportPanel({
  bundle,
  conflict,
  apply,
  close,
}: {
  bundle: Bundle
  conflict: boolean
  apply: (policy: Policy, prefs: boolean) => Promise<void>
  close: () => void
}) {
  const [usePrefs, toggle] = useState(false),
    [busy, wait] = useState(false)
  const go = async (policy: Policy) => {
    wait(true)
    try {
      await apply(policy, usePrefs)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={bundle.prefs ? 'Restore backup' : 'Import project'} close={close}>
      <p>
        {bundle.projects.length} {bundle.projects.length === 1 ? 'project' : 'projects'} checked.{' '}
        {conflict
          ? 'Some names or IDs already exist. Replace uses the matching ID first, then a unique name.'
          : 'Ready to import.'}
      </p>
      {bundle.prefs && (
        <label className="inlineCheck">
          <input type="checkbox" checked={usePrefs} onChange={(e) => toggle(e.target.checked)} />{' '}
          Restore saved preferences and calibration
        </label>
      )}
      <div className="row storageButtons">
        <button className="primary" disabled={busy} onClick={() => go('keep')}>
          {conflict ? 'Keep both' : 'Import'}
        </button>
        {conflict && (
          <>
            <button disabled={busy} onClick={() => go('skip')}>
              Skip duplicates
            </button>
            <button
              disabled={busy || memoryOnly}
              onClick={() => {
                if (confirm('Replace matching saved patterns?')) void go('replace')
              }}
            >
              Replace existing
            </button>
          </>
        )}
        <button disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </Modal>
  )
}
export function Legal() {
  return (
    <div className="legal">
      {[
        ['Privacy', privacy],
        ['Terms of use', terms],
        ['MIT License', license],
        ['Third-party notices', notices],
      ].map(([label, body]) => (
        <details key={label}>
          <summary>{label}</summary>
          <pre>{body.replace(/^#+ /gm, '')}</pre>
          {label === 'Privacy' && (
            <a
              href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Privacy Statement
            </a>
          )}
        </details>
      ))}
    </div>
  )
}
export function StoragePanel({
  items,
  project,
  refresh,
  close,
  chooseFile,
}: {
  items: Pattern[]
  project?: Pattern
  refresh: () => Promise<void>
  close: () => void
  chooseFile: () => void
}) {
  const [tab, go] = useState(project ? 'Recovery' : 'Settings'),
    [id, pick] = useState(project?.id || items[0]?.id || '')
  const [deleted, setTrash] = useState<Awaited<ReturnType<typeof trash>>>([])
  const [history, setVersions] = useState<Version[]>([])
  const [space, setSpace] = useState('Checking…'),
    [persistent, setPersistent] = useState('Checking…')
  const [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [tick, update] = useState(0)
  const p = items.find((i) => i.id === id)
  useEffect(() => {
    let active = true
    setVersions([])
    if (memoryOnly) return
    void usage().then(setSpace)
    void persistence().then(setPersistent)
    if (tab === 'Recently deleted')
      void trash()
        .then((x) => {
          if (active) setTrash(x)
        })
        .catch(() => warn('Cannot load deleted projects.'))
    if (tab === 'Recovery' && p)
      void versions(p)
        .then((x) => {
          if (active) setVersions(x)
        })
        .catch(() => warn('Cannot load recovery versions.'))
    return () => {
      active = false
    }
  }, [tab, p, tick])
  async function perform(task: () => Promise<unknown>) {
    wait(true)
    warn('')
    try {
      await task()
      await refresh()
      update((n) => n + 1)
    } catch {
      warn(
        'Unable to complete that action. Check available space or reopen the library for the latest changes.',
      )
    } finally {
      wait(false)
    }
  }
  const date = settings.get('backupDate')
  return (
    <Modal title="Storage and backups" close={close}>
      <div className="row storageButtons">
        {['Settings', 'Recovery', 'Recently deleted'].map((x) => (
          <button
            key={x}
            className={x === tab ? 'chosen' : ''}
            onClick={() => {
              go(x)
              warn('')
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {tab === 'Settings' && (
        <>
          <p>{memoryOnly ? 'Work is in memory. Download a copy before closing.' : info}</p>
          <section className="estimate">
            <div>Saved projects · {memoryOnly ? 'Unavailable' : items.length}</div>
            <div>Storage used · {memoryOnly ? 'Unavailable' : space}</div>
            <div>Persistence · {memoryOnly ? 'Unavailable' : persistent}</div>
            <div>Last backup download · {date ? new Date(date).toLocaleString() : 'None yet'}</div>
          </section>
          <div className="row storageButtons">
            <button
              className="primary"
              onClick={async () => {
                if (downloadAll(await list())) update((n) => n + 1)
              }}
            >
              Backup all projects
            </button>
            <button onClick={chooseFile}>Restore backup</button>
          </div>
          <small>
            Includes active projects, palettes, shortcuts and calibration. Deleted projects and recovery
            versions stay in this browser. Check the ZIP in Downloads.
          </small>
          <label className="inlineCheck">
            <input
              type="checkbox"
              checked={settings.get('reminders') === 'yes'}
              onChange={(e) => {
                preferences.setItem('reminders', e.target.checked ? 'yes' : 'no')
                if (e.target.checked) markDay()
                update((n) => n + 1)
              }}
            />
            Remind me after 14 days of use without a backup
          </label>
          <Legal />
          <a href={repo + '/releases/latest'} target="_blank" rel="noopener noreferrer">
            Download desktop version
          </a>
          <button
            className="danger"
            disabled={busy || memoryOnly}
            onClick={() => {
              if (
                prompt(
                  'This permanently deletes all ' +
                    brand +
                    ' projects, recovery versions, trash and settings here. Type DELETE to confirm.',
                ) === 'DELETE'
              )
                void perform(async () => {
                  await erase()
                  location.reload()
                })
            }}
          >
            Delete all local application data
          </button>
        </>
      )}
      {tab === 'Recovery' && (
        <>
          <p>
            Up to five earlier versions are kept in this browser. Clearing site data or losing your
            device also removes them.
          </p>
          {items.length > 0 && (
            <select aria-label="Recovery project" value={id} onChange={(e) => pick(e.target.value)}>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          )}
          {!history.length && <p>No recovery versions yet.</p>}
          {p &&
            history.map((v) => (
              <section className="recovery" key={v.id}>
                <div className="fabric">
                  <Thumbnail p={v.p} />
                </div>
                <b>
                  {v.p.name} · {new Date(v.time).toLocaleString()}
                </b>
                <small>
                  {v.p.w} × {v.p.h} · {stats(v.p).n} beads
                </small>
                <div className="row storageButtons">
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm('Restore this version and keep the current version in recovery?'))
                        void perform(() => restoreVersion(p, v, false))
                    }}
                  >
                    Restore
                  </button>
                  <button disabled={busy} onClick={() => perform(() => restoreVersion(p, v, true))}>
                    Restore as copy
                  </button>
                  <button onClick={() => backup(v.p)}>Download</button>
                </div>
              </section>
            ))}
        </>
      )}
      {tab === 'Recently deleted' && (
        <>
          <p>Projects can be restored for 30 days while browser storage remains available.</p>
          {!deleted.length ? (
            <p>Trash is empty.</p>
          ) : (
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (confirm('Permanently remove every deleted project and its recovery versions?'))
                  void perform(() => purge(true))
              }}
            >
              Empty trash
            </button>
          )}
          {deleted.map((r) => (
            <section className="recovery" key={r.id}>
              <div className="fabric">
                <Thumbnail p={r.p} />
              </div>
              <b>{r.p.name}</b>
              <small>Deleted {new Date(r.deleted).toLocaleString()}</small>
              <div className="row storageButtons">
                <button disabled={busy} onClick={() => perform(() => restoreDeleted(r.id))}>
                  Restore
                </button>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Permanently delete this project and all its recovery versions?'))
                      void perform(() => purge(true, r.id))
                  }}
                >
                  Delete permanently
                </button>
              </div>
            </section>
          ))}
        </>
      )}
    </Modal>
  )
}
