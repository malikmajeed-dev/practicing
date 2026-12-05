import { QrCaption, QrCode } from '../components/QrCard'
import type { GlobeStyle } from '../components/GlobeView'
import { compact, timeAgo } from '../lib/format'
import { CATEGORY_LABEL } from '../types'
import { SkinGlobe, statList, useNow, useShare, type SkinProps } from './shared'

const GLOBE: GlobeStyle = {
  surface: { kind: 'hex', sphere: '#e9e2d2', land: '#1b1a17' },
  atmosphere: null,
  mono: '#b3261e',
  labelColor: '#1b1a17',
  labels: 8,
}

/** 2. Atlas: a printed gazette. Serif type, hairline rules, one red ink. */
export function Atlas({ b }: SkinProps) {
  const now = useNow()
  const { share, copied } = useShare()
  const today = new Date(now).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="flex h-full flex-col overflow-y-auto font-serif md:overflow-hidden">
      <header className="border-b-4 border-double border-line px-5 pb-3 pt-4 md:px-10">
        <div className="flex items-center justify-between font-sans text-[11px] uppercase tracking-[0.18em] text-muted">
          <span>{today}</span>
          <span className="hidden md:inline">{b.alias ?? 'Connecting'}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-5xl font-semibold leading-none tracking-tight md:text-7xl">
            Boli{' '}
            <span className="font-urdu text-3xl text-saffron md:text-5xl" lang="ur" dir="rtl">
              بولی
            </span>
          </h1>
          <p className="max-w-xs text-lg italic leading-snug">
            A living atlas of mother tongues, drawn by the people who speak them.
          </p>
          <div className="flex gap-2 font-sans">
            <button
              onClick={b.openPost}
              disabled={!b.canPost}
              className="bg-saffron px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-onaccent disabled:opacity-40"
            >
              {b.postLabel}
            </button>
            <button onClick={share} className="border border-line px-4 text-sm uppercase tracking-wider">
              {copied ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>
      </header>

      <dl className="grid grid-cols-4 border-b border-line px-5 md:px-10">
        {statList(b).map((s, i) => (
          <div key={s.label} className={`py-2.5 ${i > 0 ? 'border-l border-line pl-4' : ''}`}>
            <dt className="font-sans text-[10px] uppercase tracking-[0.18em] text-muted">{s.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid shrink-0 grid-cols-1 md:min-h-0 md:flex-1 md:shrink md:grid-cols-[300px_1fr_260px]">
        <section className="flex min-h-0 flex-col border-b border-line px-5 py-4 md:border-b-0 md:border-r md:pl-10">
          <h2 className="border-b border-line pb-1 font-sans text-[11px] font-semibold uppercase tracking-[0.18em]">
            The standings
          </h2>
          <ol className="h-64 overflow-y-auto md:h-auto md:min-h-0 md:flex-1">
            {b.ranked.length === 0 && !b.loading && (
              <li className="py-4 italic text-muted">No language has scored yet.</li>
            )}
            {b.ranked.map((r) => (
              <li key={r.lang.id} className="border-b border-line/25">
                <button
                  onClick={() => b.select(r.lang.id)}
                  className="flex w-full items-baseline gap-2 py-1.5 text-left hover:text-saffron"
                >
                  <span className="w-6 font-sans text-xs tabular-nums text-muted">{r.rank}.</span>
                  <span className={`text-[17px] ${r.rank <= 3 ? 'font-semibold' : ''}`}>{r.lang.name}</span>
                  {b.myLanguageId === r.lang.id && (
                    <span className="font-sans text-[10px] uppercase tracking-wider text-saffron">yours</span>
                  )}
                  <span className="mx-1 min-w-4 flex-1 border-b border-dotted border-line/50" />
                  <span className="font-sans text-sm font-semibold tabular-nums">{compact(r.pts)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="relative isolate z-0 h-[52vh] overflow-hidden md:h-auto">
          <SkinGlobe b={b} style={GLOBE} />
          <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm italic text-muted">
            Fig. 1. Each mark is a language at its place of origin; each line, a post sent home.
          </p>
        </section>

        <section className="flex flex-col border-t border-line px-5 py-4 md:border-l md:border-t-0 md:pr-10">
          <h2 className="border-b border-line pb-1 font-sans text-[11px] font-semibold uppercase tracking-[0.18em]">
            Dispatches
          </h2>
          <ul className="flex-1">
            {b.posts.slice(0, 6).map((p) => {
              const lang = b.byId.get(p.language_id)
              if (!lang) return null
              return (
                <li key={p.id} className="border-b border-line/25 py-2 leading-snug">
                  <span className="font-semibold">{lang.name}.</span>{' '}
                  <span className="italic">{p.label ?? CATEGORY_LABEL[p.category]}.</span>{' '}
                  <span className="font-sans text-[11px] text-muted">{timeAgo(p.created_at, now)}</span>
                </li>
              )
            })}
          </ul>
          <div className="mt-4 hidden items-center gap-3 border border-line p-3 md:flex">
            <QrCode size={84} />
            <p className="font-sans text-xs leading-snug">
              <span className="block font-semibold uppercase tracking-wider">Join by phone</span>
              <span className="text-muted">
                <QrCaption />
              </span>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
