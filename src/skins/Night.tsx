import { QrCaption, QrCode } from '../components/QrCard'
import type { GlobeStyle } from '../components/GlobeView'
import { compact, timeAgo } from '../lib/format'
import { CATEGORY_LABEL } from '../types'
import { SkinGlobe, statList, useNow, useShare, type SkinProps } from './shared'

const GLOBE: GlobeStyle = {
  surface: { kind: 'photo', image: '/earth-night.jpg', bump: '/earth-topology.png' },
  atmosphere: '#7aa2ff',
  mono: null,
  labelColor: 'rgba(242,244,248,0.92)',
  labels: 10,
}

/** 1. Night: the dark photo globe with a side panel. */
export function Night({ b }: SkinProps) {
  const now = useNow()
  const { share, copied } = useShare()

  return (
    <div className="flex h-full flex-col font-sans md:flex-row">
      <main className="relative isolate z-0 h-[45%] shrink-0 overflow-hidden md:h-full md:flex-1">
        <header className="pointer-events-none absolute left-0 top-0 z-10 p-5 md:p-7">
          <h1 className="flex items-baseline gap-3 text-2xl font-semibold tracking-tight md:text-3xl">
            Boli
            <span className="font-urdu text-xl text-saffron" lang="ur" dir="rtl">
              بولی
            </span>
          </h1>
          <p className="mt-1 text-sm text-muted">Put your mother tongue on the map.</p>
        </header>
        <SkinGlobe b={b} style={GLOBE} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden items-end justify-between p-7 md:flex">
          <div className="pointer-events-auto flex items-end gap-3">
            <QrCode size={104} className="rounded-sm" />
            <div className="pb-1">
              <p className="text-sm font-medium">Scan to join</p>
              <p className="max-w-[150px] text-xs text-muted">
                <QrCaption />
              </p>
            </div>
          </div>
          <ul className="pointer-events-auto w-60 text-xs">
            {b.posts.slice(0, 4).map((p) => {
              const lang = b.byId.get(p.language_id)
              if (!lang) return null
              return (
                <li key={p.id} className="flex items-baseline gap-2 border-t border-white/10 py-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: lang.color }} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{lang.name}</span>{' '}
                    <span className="text-muted">{p.label ?? CATEGORY_LABEL[p.category]}</span>
                  </span>
                  <span className="text-muted">{timeAgo(p.created_at, now)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      </main>

      <aside className="flex min-h-0 flex-1 flex-col border-t border-line bg-panel md:w-[340px] md:flex-none md:border-l md:border-t-0">
        <dl className="grid grid-cols-4 border-b border-line">
          {statList(b).map((s) => (
            <div key={s.label} className="px-3 py-4">
              <dd className="text-lg font-semibold tabular-nums">{s.value}</dd>
              <dt className="text-[10px] uppercase tracking-wider text-muted">{s.label}</dt>
            </div>
          ))}
        </dl>
        <ol className="min-h-0 flex-1 overflow-y-auto">
          {b.ranked.length === 0 && !b.loading && (
            <li className="p-6 text-sm text-muted">The map is empty. Post once and you lead.</li>
          )}
          {b.ranked.map((r) => (
            <li key={r.lang.id}>
              <button
                onClick={() => b.select(r.lang.id)}
                className="flex w-full items-center gap-3 border-b border-line/60 px-4 py-2.5 text-left hover:bg-fg/5"
              >
                <span className="w-5 text-right text-xs tabular-nums text-muted">{r.rank}</span>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.lang.color }} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {r.lang.name}
                  {b.myLanguageId === r.lang.id && <span className="ml-2 text-xs text-saffron">you</span>}
                </span>
                <span className="text-sm font-semibold tabular-nums">{compact(r.pts)}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="border-t border-line p-3">
          {b.alias && <p className="mb-2 text-center text-xs text-muted">Playing as {b.alias}</p>}
          <div className="flex gap-2">
            <button
              onClick={b.openPost}
              disabled={!b.canPost}
              className="flex-1 rounded-md bg-saffron px-4 py-3 text-sm font-semibold text-onaccent disabled:opacity-40"
            >
              {b.postLabel}
            </button>
            <button onClick={share} className="rounded-md border border-line px-4 text-sm hover:bg-fg/5">
              {copied ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
