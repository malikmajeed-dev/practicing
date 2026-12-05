import { QrCaption, QrCode } from '../components/QrCard'
import type { GlobeStyle } from '../components/GlobeView'
import { compact, timeAgo } from '../lib/format'
import { CATEGORY_LABEL } from '../types'
import { SkinGlobe, statList, useNow, useShare, type SkinProps } from './shared'

const GLOBE: GlobeStyle = {
  surface: { kind: 'photo', image: '/earth-blue-marble.jpg', bump: '/earth-topology.png' },
  atmosphere: '#9cc4ff',
  mono: null,
  labelColor: '#ffffff',
  labels: 8,
}

/** 5. Daylight: a light, quiet layout. Top bar, big daylight globe, a bar race below. */
export function Daylight({ b }: SkinProps) {
  const now = useNow()
  const { share, copied } = useShare()
  const race = b.ranked.slice(0, 10)

  return (
    <div className="flex h-full flex-col overflow-y-auto font-day md:overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line bg-panel px-5 py-3 md:px-8">
        <h1 className="text-xl font-bold tracking-tight">
          Boli{' '}
          <span className="font-urdu text-base font-normal text-muted" lang="ur" dir="rtl">
            بولی
          </span>
        </h1>
        <dl className="flex flex-1 flex-wrap gap-x-7 gap-y-1">
          {statList(b).map((s) => (
            <div key={s.label}>
              <dd className="text-base font-semibold leading-tight tabular-nums">{s.value}</dd>
              <dt className="text-xs text-muted">{s.label}</dt>
            </div>
          ))}
        </dl>
        {b.alias && <span className="hidden text-sm text-muted lg:inline">{b.alias}</span>}
        <div className="flex gap-2">
          <button onClick={share} className="rounded-lg border border-line px-4 py-2 text-sm font-medium">
            {copied ? 'Copied' : 'Share'}
          </button>
          <button
            onClick={b.openPost}
            disabled={!b.canPost}
            className="rounded-lg bg-saffron px-4 py-2 text-sm font-semibold text-onaccent disabled:opacity-40"
          >
            {b.postLabel}
          </button>
        </div>
      </header>

      <div className="grid shrink-0 grid-cols-1 md:min-h-0 md:flex-1 md:shrink md:grid-cols-[1fr_300px]">
        <main className="relative isolate z-0 h-[48vh] overflow-hidden md:h-auto">
          <SkinGlobe b={b} style={GLOBE} />
          <p className="pointer-events-none absolute left-5 top-5 max-w-xs text-2xl font-semibold leading-tight tracking-tight md:left-8 md:top-7 md:text-3xl">
            Put your mother tongue on the map.
          </p>
          <div className="absolute bottom-5 left-5 hidden items-center gap-3 rounded-xl border border-line bg-panel p-2.5 md:left-8 md:flex">
            <QrCode size={76} />
            <p className="pr-2 text-sm">
              <span className="block font-semibold">Join from your phone</span>
              <span className="block max-w-[140px] text-xs text-muted">
                <QrCaption />
              </span>
            </p>
          </div>
        </main>

        <aside className="flex min-h-0 flex-col border-t border-line bg-panel md:border-l md:border-t-0">
          <h2 className="px-5 pb-2 pt-4 text-sm font-semibold">Just posted</h2>
          <ul className="min-h-0 flex-1 overflow-y-auto px-5">
            {b.posts.slice(0, 12).map((p) => {
              const lang = b.byId.get(p.language_id)
              if (!lang) return null
              return (
                <li key={p.id} className="flex items-center gap-3 border-t border-line py-2.5 text-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: lang.color }} />
                  <button onClick={() => b.select(lang.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-medium">{lang.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {p.label ?? CATEGORY_LABEL[p.category]}
                    </span>
                  </button>
                  <span className="text-xs text-muted">{timeAgo(p.created_at, now)}</span>
                </li>
              )
            })}
          </ul>
        </aside>
      </div>

      <section className="border-t border-line bg-panel px-5 py-4 md:px-8" aria-label="Leaderboard">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Leaderboard</h2>
          <p className="text-xs text-muted">Top {race.length} of {b.ranked.length}. Tap a language for more.</p>
        </div>
        {race.length === 0 && !b.loading && (
          <p className="py-3 text-sm text-muted">Nobody has posted yet. The first post takes first place.</p>
        )}
        <ol className="grid grid-cols-1 gap-x-10 gap-y-1.5 md:grid-flow-col md:grid-cols-2 md:grid-rows-5">
          {race.map((r) => (
            <li key={r.lang.id}>
              <button onClick={() => b.select(r.lang.id)} className="flex w-full items-center gap-3 text-left text-sm">
                <span className="w-4 text-right text-xs tabular-nums text-muted">{r.rank}</span>
                <span className="w-28 truncate font-medium">
                  {r.lang.name}
                  {b.myLanguageId === r.lang.id && <span className="ml-1 text-xs text-saffron">· you</span>}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink">
                  <span
                    className="block h-full rounded-full transition-all duration-700"
                    style={{ width: `${Math.max(3, r.share * 100)}%`, background: r.lang.color }}
                  />
                </span>
                <span className="w-9 text-right font-semibold tabular-nums">{compact(r.pts)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
