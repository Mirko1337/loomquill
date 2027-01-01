import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  HardDrive,
  ChevronDown,
  Plus,
  Upload,
  Search,
  ArrowDownWideNarrow,
  Heart,
  Clock3,
  LayoutGrid,
  CircleHelp,
  Ellipsis,
  Grid3x3,
  Ruler,
  Pencil,
  Copy,
  Trash2,
  Download,
  FolderOpen,
  Check,
  NotebookTabs,
} from 'lucide-react'
import { copyProject, backup, dimensions, type Pattern } from './model'
import { Thumbnail } from './beads'
import { Editor } from './editor'
import { Shortcuts, useKeys, displayKey } from './shortcuts'
import { Settings } from './settings'
import { Modal, NameDialog, Logo, Thread } from './ui'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/lora/latin-500.css'
import '@fontsource/lora/latin-600.css'
import './style.css'
import { brand, online, repo, projectExtension } from './brand'
import {
  initialize,
  list as library,
  write as store,
  remove,
  overlaps,
  importBundle,
  Conflict,
  conflictText,
  type Bundle,
} from './storage'
import { memoryOnly, fallback } from './preferences'
import { Notices, Reminder, StoragePanel, ImportPanel, Legal } from './StoragePanel'
import { readBundle, downloadAll } from './archive'

function Home() {
  const keys = useKeys()
  const [items, set] = useState<Pattern[]>([]),
    [current, edit] = useState<Pattern>(),
    [ready, done] = useState(false)
  const [q, query] = useState(''),
    [sort, order] = useState('Recently edited'),
    [tab, choose] = useState('All patterns')
  const [menu, more] = useState(''),
    [modal, show] = useState(''),
    [target, pick] = useState<Pattern>()
  const zipInput = useRef<HTMLInputElement>(null)
  const [pending, prepare] = useState<Bundle>()
  const input = useRef<HTMLInputElement>(null)
  async function refresh() {
    set(await library())
    done(true)
  }
  useEffect(() => {
    initialize()
      .then(refresh)
      .catch(() => show('storage'))
    function clear(e: Event) {
      if (
        !(e.target as Element).closest?.('.popup') ||
        (e.type === 'keydown' && (e as KeyboardEvent).key === 'Escape')
      )
        more('')
    }
    window.addEventListener('pointerdown', clear)
    window.addEventListener('keydown', clear)
    return () => {
      window.removeEventListener('pointerdown', clear)
      window.removeEventListener('keydown', clear)
    }
  }, [])
  const close = () => show('')
  async function write(p: Pattern, open = false) {
    try {
      await store(
        p,
        items.find((i) => i.id === p.id),
      )
      await refresh()
      close()
      if (open) {
        edit(p)
        query('')
        choose('All patterns')
      }
    } catch (err) {
      if (online && err instanceof Conflict) {
        alert(conflictText)
        await refresh()
        close()
        return
      }
      if (
        online &&
        open &&
        confirm('Unable to save. Continue in memory and download your work manually?')
      ) {
        fallback()
        await write(p, true)
        return
      }
      show('storage')
    }
  }
  async function load(file?: File, zip = false) {
    if (!file) return
    try {
      const bundle = await readBundle(file, zip)
      if (online && (zip || overlaps(bundle, items))) {
        prepare(bundle)
        show('import')
        return
      }
      const original = bundle.projects[0]
      const name = items.some((i) => i.name === original.name)
        ? original.name + ' (imported)'
        : original.name
      const p = copyProject(original, name)
      p.favorite = original.favorite
      await write(p, true)
    } catch {
      show('invalid')
    }
  }
  if (!ready && !modal)
    return (
      <main className="contain">
        <p>Opening patterns…</p>
      </main>
    )
  if (current)
    return (
      <Editor
        key={current.id}
        initial={current}
        items={items}
        leave={async () => {
          await refresh()
          edit(undefined)
        }}
        open={(p) => {
          void refresh()
          edit(p)
        }}
      />
    )
  const list = (tab === 'Recent' ? items.slice(0, 4) : items).filter(
    (i) => (tab !== 'Favorites' || i.favorite) && i.name.toLowerCase().includes(q.trim().toLowerCase()),
  )
  if (sort === 'Alphabetical') list.sort((a, b) => a.name.localeCompare(b.name))
  const toggle = (s: string) => more(menu === s ? '' : s)
  const act = (s: string, i: Pattern) => {
    more('')
    pick(i)
    show(s)
  }
  return (
    <>
      <header className="homeHead">
        <div className="contain row between">
          <Logo />
          <div className="row utilities">
            <button
              className="icon"
              title={online ? 'Storage and backups' : 'Local storage'}
              onClick={() => show(online ? 'manage' : 'local')}
            >
              <HardDrive />
              <span>{online ? 'Storage and backups' : 'Saved on this device'}</span>
            </button>
            <div className="divider" />
            <button className="icon" title="Help & shortcuts" onClick={() => show('help')}>
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      <main className="contain home">
        <div className="row intro">
          <h1>My patterns</h1>
          <Thread />
          <div className="spacer" />
          <div className="row calls">
            <button onClick={() => input.current?.click()}>
              <Upload />
              Import project
            </button>
            <button className="primary" onClick={() => show('new')}>
              <Plus />
              New pattern
            </button>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept={projectExtension}
            onChange={(e) => {
              load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        {online && (
          <>
            <input
              hidden
              ref={zipInput}
              type="file"
              accept=".zip,application/zip"
              onChange={(e) => {
                void load(e.target.files?.[0], true)
                e.target.value = ''
              }}
            />
            <Reminder items={items} />
            <div className="row libraryActions">
              <button className="textbtn" onClick={() => show('manage')}>
                Storage and backups
              </button>
              <button className="textbtn" onClick={async () => downloadAll(await library())}>
                Backup all projects
              </button>
              <a href={repo + '/releases/latest'} target="_blank" rel="noopener noreferrer">
                Download desktop version
              </a>
            </div>
          </>
        )}
        <div className="row filters">
          <nav className="row">
            {(
              [
                ['All patterns', LayoutGrid],
                ['Recent', Clock3],
                ['Favorites', Heart],
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                onClick={() => choose(name)}
                className={tab === name ? 'selected' : ''}
              >
                <Icon />
                {name}
                {name === 'All patterns' && <b>{items.length}</b>}
              </button>
            ))}
          </nav>
          <div className="spacer" />
          <div className="row find">
            <div className="search">
              <Search />
              <input
                type="search"
                aria-label="Search patterns"
                placeholder="Search patterns…"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            <div className="popup">
              <button className="sort" title="Sort patterns" onClick={() => toggle('sort')}>
                <ArrowDownWideNarrow />
                <span>{sort}</span>
                <ChevronDown />
              </button>
              {menu === 'sort' && (
                <div className="menu">
                  {['Recently edited', 'Alphabetical'].map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        order(t)
                        more('')
                      }}
                    >
                      {t}
                      {sort === t && <Check />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="gallery">
          {list.map((p) => (
            <article key={p.id}>
              <button className="openCard" aria-label={'Open ' + p.name} onClick={() => edit(p)}>
                <div className="fabric">
                  <Thumbnail p={p} />
                </div>
                <div className="cardInfo">
                  <h2>{p.name}</h2>
                  <div className="row specs">
                    <span>{p.size}</span>
                    <i />
                    <span className="row">
                      <Grid3x3 />
                      {p.w} × {p.h}
                    </span>
                    <i />
                    <span className="row">
                      <Ruler />
                      {dimensions(p)}
                    </span>
                  </div>
                  <div className="row between bottom">
                    <div className="chips">
                      {p.palette.slice(0, 7).map((c) => (
                        <i key={c.id} title={c.name} style={{ background: c.hex }} />
                      ))}
                      {p.palette.length > 7 && <small>+{p.palette.length - 7}</small>}
                    </div>
                    <small title={new Date(p.edited).toLocaleString()}>
                      Edited{' '}
                      {new Date(p.edited).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </small>
                  </div>
                </div>
              </button>
              <button
                className={'favorite ' + (p.favorite ? 'liked' : '')}
                title={p.favorite ? 'Remove favorite' : 'Add favorite'}
                onClick={() => write({ ...p, favorite: !p.favorite })}
              >
                <Heart fill={p.favorite ? 'currentColor' : 'none'} />
              </button>
              <div className="popup options">
                <button title={'Options for ' + p.name} className="icon" onClick={() => toggle(p.id)}>
                  <Ellipsis />
                </button>
                {menu === p.id && (
                  <div className="menu">
                    <button
                      onClick={() => {
                        edit(p)
                        more('')
                      }}
                    >
                      <FolderOpen />
                      Open
                    </button>
                    {online && (
                      <button onClick={() => act('history', p)}>
                        <Clock3 />
                        Recovery versions
                      </button>
                    )}
                    <button onClick={() => act('rename', p)}>
                      <Pencil />
                      Rename
                    </button>
                    <button
                      onClick={() => {
                        more('')
                        write(copyProject(p))
                      }}
                    >
                      <Copy />
                      Duplicate
                    </button>
                    <button
                      onClick={() => {
                        backup(p)
                        more('')
                      }}
                    >
                      <Download />
                      {online ? 'Download project' : 'Download ' + projectExtension}
                    </button>
                    <button className="danger" onClick={() => act('delete', p)}>
                      <Trash2 />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
        {ready && !list.length && (
          <div className="empty">
            <NotebookTabs />
            <h2>
              {q
                ? 'No matching patterns'
                : tab === 'Favorites'
                  ? 'No favorites yet'
                  : 'Your next pattern starts here'}
            </h2>
            <p>
              {q
                ? 'Try another name.'
                : tab === 'Favorites'
                  ? 'Tap the heart on a pattern to save it here.'
                  : 'Create a pattern or import a ' + projectExtension + ' file.'}
            </p>
          </div>
        )}
      </main>
      {online && (modal === 'manage' || modal === 'history') && (
        <StoragePanel
          items={items}
          project={modal === 'history' ? target : undefined}
          close={close}
          refresh={refresh}
          chooseFile={() => zipInput.current?.click()}
        />
      )}
      {online && modal === 'import' && pending && (
        <ImportPanel
          bundle={pending}
          conflict={overlaps(pending, items)}
          close={() => {
            prepare(undefined)
            close()
          }}
          apply={async (policy, apply) => {
            try {
              const added = await importBundle(pending, policy, items, apply)
              await refresh()
              if (!pending.prefs && added.length) edit(added[0])
              else alert(added.length + ' projects imported.')
              prepare(undefined)
              close()
            } catch (err) {
              alert(
                err instanceof Conflict
                  ? 'The library changed. Refresh and retry.'
                  : 'Could not restore. Check available space or keep both when names overlap. No saved projects were replaced.',
              )
            }
          }}
        />
      )}
      {modal === 'new' && (
        <Settings
          close={close}
          save={(p) => write({ ...p, created: Date.now(), edited: Date.now() }, true)}
        />
      )}
      {modal === 'rename' && target && (
        <NameDialog
          title="Rename pattern"
          initial={target.name}
          close={close}
          go={(name) => write({ ...target, name, edited: Date.now() })}
        />
      )}
      {modal === 'delete' && target && (
        <Modal title="Delete pattern?" close={close}>
          <p>
            “{target.name}”{' '}
            {online && !memoryOnly
              ? 'will move to Recently deleted for up to 30 days.'
              : 'will be permanently deleted. You cannot undo this.'}
          </p>
          <div className="row actions">
            <button onClick={close}>Cancel</button>
            <button
              className="remove"
              onClick={async () => {
                try {
                  await remove(target)
                } catch {
                  alert('Could not delete this pattern. Check for changes in another tab.')
                }
                await refresh()
                close()
              }}
            >
              Delete pattern
            </button>
          </div>
        </Modal>
      )}
      {modal === 'invalid' && (
        <Modal title="Couldn’t open this file" close={close}>
          <p>
            Choose a valid {projectExtension} project up to 112 MB
            {online ? ' or an unmodified backup ZIP up to 160 MB' : ''}. PDFs are for printing.
          </p>
        </Modal>
      )}
      {modal === 'storage' && (
        <Modal title="Storage unavailable" close={close}>
          <p>
            {brand} needs local browser storage to save projects. Check available space and enable site
            data in a regular browser window, then reopen {brand}.
          </p>
        </Modal>
      )}
      {(modal === 'help' || modal === 'local') && (
        <Modal
          wide={modal === 'help'}
          title={modal === 'help' ? 'Using ' + brand : 'Saved on this device'}
          close={close}
        >
          <p>
            Patterns are saved automatically in this browser on this device. Clearing site data or using
            private browsing can erase your work.
          </p>
          <p>
            Choose <b>{online ? 'Download project' : 'Download ' + projectExtension}</b> from a
            pattern’s menu or next to Save to keep an editable backup. Use Import project to open a copy
            on another device.
          </p>
          {modal === 'help' && (
            <>
              <h3>At the loom</h3>
              <p>
                Choose <b>Trace image</b>, paste a picture or drop it onto the grid. Drag to position
                it, type the opacity, size and rotation or use the sliders, then choose <b>Done</b> to
                draw. The eye hides the picture. Use an empty grid so the beads won’t cover your
                reference.
              </p>
              <p>
                Press <b>{displayKey(keys.Eyedropper)}</b> for the eyedropper. A bead takes priority. On
                an empty cell, the eyedropper samples the tracing image at full color. Drag to preview,
                then release to add the color or select an exact match.
              </p>
              <p>
                Choose a color and draw. Use Fill on an empty grid before tapering the ends. The slashed
                swatch removes beads. Select a region, then drag inside it to move.
              </p>
              <p>
                Scroll to zoom or type a zoom percentage. Hold{' '}
                <b>{displayKey(keys['Pan temporarily'])}</b> and drag to pan, or move and pinch with two
                fingers. Use the sliders icon for grid labels and guides.
              </p>
              <p>
                Press <b>{displayKey(keys['Keyboard shortcuts'])}</b> while editing to see the keyboard
                shortcuts.
              </p>
              <Shortcuts />
            </>
          )}
          <Legal />
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <>
    <Notices />
    <Home />
  </>,
)
