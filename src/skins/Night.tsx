import { useMemo } from 'react'
import { Users, X } from 'lucide-react'
import { Contributors } from '../components/Contributors'
import { GlobeView, type Spot } from '../components/GlobeView'
import { QrCaption, QrCode } from '../components/QrCard'
import { SearchBox } from '../components/SearchBox'
import { compact, timeAgo } from '../lib/format'
import { regionName } from '../lib/geo'
import { CATEGORY_LABEL } from '../types'
import type { Boli } from '../useBoli'
import type { Chat } from '../useChat'
import { useNow, useShare } from './shared'

const show = (n: number | null) => (n == null ? '–' : compact(n))

/** The dark photo globe with the board beside it. */
export function Night({ b, chat }: { b: Boli; chat: Chat }) {
  const now = useNow()
  const chatBadge = chat.badge
  // Everywhere the selected language was posted from: one mark per place, one name per country.
  const spots = useMemo<Spot[]>(() => {
    if (!b.selected) return []
    const places = new Map<string, Spot & { country: string | null }>()
    for (const p of b.posts) {
      if (p.language_id !== b.selected.id) continue
      const key = `${p.lat},${p.lng}`
      const spot = places.get(key)
      if (spot) spot.count += 1
      else places.set(key, { lat: p.lat, lng: p.lng, count: 1, color: b.selected.color, country: p.country })
    }
    const list = [...places.values()]
    const byCountry = new Map<string, typeof list>()
    for (const s of list) {
      if (!s.country) continue
      byCountry.set(s.country, [...(byCountry.get(s.country) ?? []), s])
    }
    // The busiest place in each country carries that country's name and total.
    for (const [code, group] of byCountry) {
      const anchor = group.reduce((x, y) => (y.count > x.count ? y : x))
      anchor.name = regionName(code, b.countries) ?? code
      anchor.total = group.reduce((n, s) => n + s.count, 0)
    }
    return list
  }, [b.posts, b.selected, b.countries])
  const { share, copied } = useShare()
  const stats = [
    { label: 'Languages', value: b.stats.languages },
    { label: 'Players', value: show(b.stats.players) },
    { label: 'Live now', value: show(b.stats.live) },
    { label: 'Posts', value: show(b.stats.posts) },
  ]

  return (
    <div className="flex h-full flex-col md:flex-row">
      <main className="relative isolate z-0 h-[45%] shrink-0 overflow-hidden md:h-full md:flex-1">
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-5 md:p-7">
          <div>
            <h1 className="flex items-baseline gap-3 text-2xl font-semibold tracking-tight md:text-3xl">
              Boli
              <span className="font-urdu text-xl text-saffron" lang="ur" dir="rtl">
                بولی
              </span>
            </h1>
            <p className="mt-1 hidden text-sm text-muted sm:block">Put your mother tongue on the map.</p>
          </div>
          <div className="pointer-events-auto flex min-w-0 flex-1 items-center justify-end gap-2">
            {(b.selected || b.country) && (
              <button
                onClick={b.resetView}
                className="flex h-[38px] shrink-0 items-center gap-1.5 rounded-md border border-saffron bg-ink/85 px-3 text-xs font-medium text-saffron backdrop-blur hover:bg-saffron hover:text-onaccent"
              >
                <X size={14} /> Clear
              </button>
            )}
            <div className="w-full max-w-[17rem]">
              <SearchBox b={b} />
            </div>
          </div>
        </header>
        <GlobeView
          languages={b.languages}
          posts={b.posts}
          points={b.points}
          freshIds={b.freshIds}
          selectedId={b.selectedId}
          myLanguageId={b.myLanguageId}
          country={b.country}
          countryLangIds={b.countryLangIds}
          spots={spots}
          onSelect={b.select}
        />
        <Contributors b={b} chat={chat} now={now} />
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
        {b.country && (
          <div className="flex items-center justify-between gap-3 border-b border-line bg-saffron/10 px-4 py-2.5">
            <p className="min-w-0 truncate text-sm">
              <span className="text-muted">Showing</span> <span className="font-semibold">{b.country.name}</span>
            </p>
            <button
              onClick={() => b.setCountry(null)}
              className="flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 text-xs hover:bg-fg/5"
            >
              <X size={13} /> Clear filter
            </button>
          </div>
        )}
        <dl className="grid grid-cols-4 border-b border-line">
          {stats.map((s) => (
            <div key={s.label} className="px-3 py-4">
              <dd className="text-lg font-semibold tabular-nums">{s.value}</dd>
              <dt className="text-[10px] uppercase tracking-wider text-muted">{s.label}</dt>
            </div>
          ))}
        </dl>
        <ol className="min-h-0 flex-1 overflow-y-auto">
          {b.ranked.length === 0 && !b.loading && (
            <li className="p-6 text-sm text-muted">
              {b.country
                ? `No language on the list is spoken in ${b.country.name} yet.`
                : 'The map is empty. Post once and you lead.'}
            </li>
          )}
          {b.ranked.map((r) => (
            <li key={r.lang.id}>
              <button
                onClick={() => b.select(r.lang.id)}
                className={`flex w-full items-center gap-3 border-b border-line/60 px-4 py-2.5 text-left hover:bg-fg/5 ${
                  b.selectedId === r.lang.id ? 'bg-fg/10' : ''
                }`}
              >
                <span className="w-5 text-right text-xs tabular-nums text-muted">{r.rank ?? '–'}</span>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.lang.color }} />
                <span className={`min-w-0 flex-1 truncate text-sm ${r.pts === 0 ? 'text-muted' : ''}`}>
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
            <button
              onClick={b.openPeople}
              aria-label={chatBadge > 0 ? `People, ${chatBadge} new` : 'People'}
              className="relative flex items-center gap-2 rounded-md border border-line px-3 text-sm hover:bg-fg/5"
            >
              <Users size={16} /> People
              {chatBadge > 0 && (
                <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-saffron px-1.5 text-center text-xs font-semibold text-onaccent">
                  {chatBadge}
                </span>
              )}
            </button>
            <button onClick={share} className="rounded-md border border-line px-3 text-sm hover:bg-fg/5">
              {copied ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
