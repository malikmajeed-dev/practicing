import { QrCode } from '../components/QrCard'
import type { GlobeStyle } from '../components/GlobeView'
import { compact, timeAgo } from '../lib/format'
import { CATEGORY_LABEL } from '../types'
import { SkinGlobe, statList, useNow, useShare, type SkinProps } from './shared'

const GLOBE: GlobeStyle = {
  surface: { kind: 'hex', sphere: '#1f3fff', land: '#ffffff' },
  atmosphere: null,
  mono: '#ffd400',
  labelColor: '#ffffff',
  labels: 6,
}

const PODIUM = ['#ffd400', '#ff4f1f', '#1f3fff']
const PODIUM_TEXT = ['#111111', '#ffffff', '#ffffff']

/** 4. Poster: thick black rules, flat colour blocks, very large type. */
export function Poster({ b }: SkinProps) {
  const now = useNow()
  const { share, copied } = useShare()
  const podium = b.ranked.slice(0, 3)
  const rest = b.ranked.slice(3)

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 font-poster md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)] md:overflow-hidden md:p-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-4 border-line bg-panel p-4 md:col-span-2">
        <div>
          <h1 className="text-6xl font-black uppercase leading-[0.85] tracking-tighter md:text-8xl">
            Boli
            <span className="ml-3 font-urdu text-4xl text-saffron md:text-6xl" lang="ur" dir="rtl">
              بولی
            </span>
          </h1>
          <p className="mt-2 text-base font-semibold uppercase md:text-lg">
            Put your mother tongue on the map.
          </p>
        </div>
        <dl className="grid w-full grid-cols-4 gap-2 md:flex md:w-auto">
          {statList(b).map((s) => (
            <div key={s.label} className="border-4 border-line px-1 py-1.5 text-center md:px-3">
              <dd className="text-lg font-black tabular-nums md:text-2xl">{s.value}</dd>
              <dt className="text-[10px] font-bold uppercase">{s.label}</dt>
            </div>
          ))}
        </dl>
      </header>

      <section className="relative isolate z-0 h-[46vh] shrink-0 overflow-hidden border-4 border-line bg-[#1f3fff] md:h-auto">
        <SkinGlobe b={b} style={GLOBE} />
        <div className="absolute bottom-3 left-3 hidden border-4 border-line bg-white p-1.5 md:block">
          <QrCode size={96} />
          <p className="mt-1 text-center text-[11px] font-black uppercase text-[#111]">Scan · join</p>
        </div>
        <ul className="absolute right-3 top-3 hidden w-52 border-4 border-line bg-panel text-xs font-semibold md:block">
          {b.posts.slice(0, 4).map((p) => {
            const lang = b.byId.get(p.language_id)
            if (!lang) return null
            return (
              <li key={p.id} className="flex justify-between gap-2 border-b-2 border-line px-2 py-1 last:border-b-0">
                <span className="truncate">
                  +1 {lang.name}{' '}
                  <span className="font-normal text-muted">{p.label ?? CATEGORY_LABEL[p.category]}</span>
                </span>
                <span className="shrink-0 text-muted">{timeAgo(p.created_at, now)}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="flex min-h-0 flex-col gap-3">
        <ol className="grid grid-cols-3 gap-3">
          {podium.map((r, i) => (
            <li key={r.lang.id}>
              <button
                onClick={() => b.select(r.lang.id)}
                className="block w-full border-4 border-line p-3 text-left shadow-[5px_5px_0_0_#111] transition-transform hover:-translate-y-0.5"
                style={{ background: PODIUM[i], color: PODIUM_TEXT[i] }}
              >
                <span className="block text-5xl font-black leading-none">{r.rank}</span>
                <span className="mt-2 block truncate text-lg font-black uppercase">{r.lang.name}</span>
                <span className="block truncate text-sm font-semibold">{r.lang.native_name}</span>
                <span className="mt-2 block text-2xl font-black tabular-nums">{compact(r.pts)}</span>
              </button>
            </li>
          ))}
          {podium.length === 0 && !b.loading && (
            <li className="col-span-3 border-4 border-line bg-panel p-4 font-bold uppercase">
              Nobody on the board yet. Go first.
            </li>
          )}
        </ol>

        <ol className="h-64 shrink-0 overflow-y-auto border-4 border-line bg-panel md:h-auto md:min-h-0 md:flex-1 md:shrink">
          {rest.map((r) => (
            <li key={r.lang.id}>
              <button
                onClick={() => b.select(r.lang.id)}
                className="flex w-full items-center gap-3 border-b-2 border-line px-3 py-2 text-left font-bold uppercase hover:bg-[#ffd400]"
              >
                <span className="w-7 text-lg font-black tabular-nums">{r.rank}</span>
                <span className="min-w-0 flex-1 truncate">
                  {r.lang.name}
                  {b.myLanguageId === r.lang.id && (
                    <span className="ml-2 bg-line px-1.5 text-[10px] text-white">You</span>
                  )}
                </span>
                <span className="h-3 border-2 border-line bg-saffron" style={{ width: `${r.share * 90}px` }} />
                <span className="w-10 text-right font-black tabular-nums">{compact(r.pts)}</span>
              </button>
            </li>
          ))}
        </ol>

        <div className="flex items-center gap-3">
          <button
            onClick={b.openPost}
            disabled={!b.canPost}
            className="flex-1 border-4 border-line bg-line px-4 py-3.5 text-lg font-black uppercase text-white shadow-[5px_5px_0_0_#ff4f1f] disabled:opacity-40"
          >
            {b.postLabel}
          </button>
          <button onClick={share} className="border-4 border-line bg-panel px-4 py-3.5 text-lg font-black uppercase">
            {copied ? 'Copied' : 'Share'}
          </button>
        </div>
        {b.alias && <p className="text-xs font-bold uppercase text-muted">Playing as {b.alias}</p>}
      </section>
    </div>
  )
}
