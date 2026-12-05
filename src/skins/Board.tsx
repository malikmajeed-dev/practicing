import { QrCode } from '../components/QrCard'
import type { GlobeStyle } from '../components/GlobeView'
import { compact, timeAgo } from '../lib/format'
import { CATEGORY_LABEL } from '../types'
import { SkinGlobe, statList, useNow, useShare, type SkinProps } from './shared'

const GLOBE: GlobeStyle = {
  surface: { kind: 'hex', sphere: '#0d0d0d', land: '#6b5a14' },
  atmosphere: null,
  mono: '#ffc914',
  labelColor: '#ffc914',
  labels: 6,
}

/** 3. Board: a station departures board. Monospace, amber on black, a ticker. */
export function Board({ b }: SkinProps) {
  const now = useNow()
  const { share, copied } = useShare()
  const freshLangs = new Set(
    b.posts.filter((p) => b.freshIds.has(p.id)).map((p) => p.language_id),
  )
  const ticker = b.posts.slice(0, 14)

  return (
    <div className="flex h-full flex-col overflow-y-auto font-mono uppercase md:overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-line px-4 py-3 md:px-6">
        <h1 className="text-2xl font-bold tracking-[0.2em]">
          BOLI<span className="text-muted">/</span>
          <span className="font-urdu text-lg normal-case tracking-normal" lang="ur" dir="rtl">
            بولی
          </span>
        </h1>
        <dl className="flex flex-1 flex-wrap gap-x-7 gap-y-1 text-xs">
          {statList(b).map((s) => (
            <div key={s.label} className="flex items-baseline gap-2">
              <dt className="text-muted">{s.label}</dt>
              <dd className="text-lg font-bold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex gap-2 text-xs">
          <button
            onClick={b.openPost}
            disabled={!b.canPost}
            className="bg-saffron px-4 py-2 font-bold text-onaccent disabled:opacity-40"
          >
            {b.postLabel}
          </button>
          <button onClick={share} className="border border-saffron px-3 py-2">
            {copied ? 'Copied' : 'Share'}
          </button>
        </div>
      </header>

      <div className="grid shrink-0 grid-cols-1 md:min-h-0 md:flex-1 md:shrink md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-b border-line md:border-b-0 md:border-r">
          <div className="grid grid-cols-[3rem_1fr_8rem_5rem] border-b border-line px-4 py-1.5 text-[10px] tracking-widest text-muted md:px-6">
            <span>Pos</span>
            <span>Language</span>
            <span className="hidden sm:block">Origin</span>
            <span className="col-start-4 text-right">Pts</span>
          </div>
          <ol className="h-72 overflow-y-auto md:h-auto md:min-h-0 md:flex-1">
            {b.ranked.length === 0 && !b.loading && (
              <li className="px-6 py-4 text-sm text-muted">No arrivals yet.</li>
            )}
            {b.ranked.map((r) => (
              <li key={`${r.lang.id}-${freshLangs.has(r.lang.id) ? r.pts : 0}`}>
                <button
                  onClick={() => b.select(r.lang.id)}
                  className={`grid w-full grid-cols-[3rem_1fr_8rem_5rem] items-baseline border-b border-line/60 px-4 py-2 text-left hover:bg-saffron hover:text-onaccent md:px-6 ${
                    freshLangs.has(r.lang.id) ? 'animate-flash' : ''
                  }`}
                >
                  <span className="tabular-nums text-muted">{String(r.rank).padStart(2, '0')}</span>
                  <span className="truncate text-base font-bold tracking-wider md:text-lg">
                    {r.lang.name}
                    {b.myLanguageId === r.lang.id && <span className="ml-2 text-xs font-normal">◀ you</span>}
                  </span>
                  <span className="hidden truncate text-xs text-muted sm:block">{r.lang.hq_name}</span>
                  <span className="col-start-4 text-right text-lg font-bold tabular-nums">
                    {compact(r.pts)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="relative isolate z-0 h-[48vh] overflow-hidden md:h-auto">
          <SkinGlobe b={b} style={GLOBE} />
          <div className="absolute bottom-4 right-4 hidden items-center gap-3 border border-line bg-ink p-2 md:flex">
            <QrCode size={88} />
            <p className="pr-2 text-[10px] leading-relaxed tracking-widest">
              Scan
              <br />
              to board
            </p>
          </div>
          {b.alias && (
            <p className="absolute left-4 top-3 text-[10px] tracking-widest text-muted">{b.alias}</p>
          )}
        </section>
      </div>

      <footer className="overflow-hidden border-t border-line py-2 text-xs" aria-label="Latest posts">
        {ticker.length > 0 && (
          <div className="flex w-max animate-ticker gap-10 whitespace-nowrap pl-6">
            {[...ticker, ...ticker].map((p, i) => {
              const lang = b.byId.get(p.language_id)
              if (!lang) return null
              return (
                <span key={`${p.id}-${i}`} aria-hidden={i >= ticker.length}>
                  <span className="font-bold">+1 {lang.name}</span>{' '}
                  <span className="text-muted">
                    {p.label ?? CATEGORY_LABEL[p.category]} · {timeAgo(p.created_at, now)}
                  </span>
                </span>
              )
            })}
          </div>
        )}
      </footer>
    </div>
  )
}
