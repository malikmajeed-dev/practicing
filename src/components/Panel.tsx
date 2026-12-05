import { useMemo, useState } from 'react'
import { photoUrl } from '../lib/supabase'
import { CATEGORIES, CATEGORY_EMOJI, CATEGORY_LABEL, type Language, type Post } from '../types'

interface Props {
  languages: Language[]
  posts: Post[]
  points: Record<number, number>
  totalPosts: number
  players: number | null
  live: number
  selected: Language | null
  myLanguage: Language | null
  loading: boolean
  onSelect: (id: number | null) => void
}

type Tab = 'top' | 'weight'

function formatSpeakers(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(1)}B`
  if (m >= 1) return `${Math.round(m)}M`
  return `${Math.round(m * 1000)}K`
}

function Stat({ label, value, live }: { label: string; value: string; live?: boolean }) {
  return (
    <div className="rounded-lg bg-ink px-2 py-2 text-center">
      <p className="flex items-center justify-center gap-1.5 text-base font-bold tabular-nums">
        {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />}
        {value}
      </p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted">{label}</p>
    </div>
  )
}

export function Panel({
  languages,
  posts,
  points,
  totalPosts,
  players,
  live,
  selected,
  myLanguage,
  loading,
  onSelect,
}: Props) {
  const [tab, setTab] = useState<Tab>('top')

  const ranked = useMemo(() => {
    const rows = languages
      .map((l) => {
        const pts = points[l.id] ?? 0
        return { lang: l, pts, perMillion: pts / l.speakers_millions }
      })
      .filter((r) => r.pts > 0)
    rows.sort((a, b) =>
      tab === 'top'
        ? b.pts - a.pts || a.lang.name.localeCompare(b.lang.name)
        : b.perMillion - a.perMillion || a.lang.name.localeCompare(b.lang.name),
    )
    return rows
  }, [languages, points, tab])

  const topValue = Math.max(
    1e-9,
    ...ranked.map((r) => (tab === 'top' ? r.pts : r.perMillion)),
  )

  const selectedPosts = useMemo(
    () => (selected ? posts.filter((p) => p.language_id === selected.id) : []),
    [posts, selected],
  )

  if (selected) {
    const pts = points[selected.id] ?? 0
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-line p-4">
          <button
            onClick={() => onSelect(null)}
            className="text-xs font-medium text-muted hover:text-white"
          >
            ← All languages
          </button>
          <div className="mt-3 flex items-center gap-3">
            <span className="h-3 w-3 rounded-full" style={{ background: selected.color }} />
            <h2 className="text-xl font-semibold">{selected.name}</h2>
            <span className="text-muted">{selected.native_name}</span>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Headquarters: {selected.hq_name} · approx. {formatSpeakers(selected.speakers_millions)}{' '}
            speakers
          </p>
          <p className="mt-3 text-3xl font-bold tabular-nums">
            {pts} <span className="text-sm font-medium text-muted">points</span>
          </p>
          <ul className="mt-3 grid grid-cols-4 gap-1.5">
            {CATEGORIES.map((c) => (
              <li key={c} className="rounded-lg bg-ink px-1 py-1.5 text-center text-xs">
                <span className="mr-1">{CATEGORY_EMOJI[c]}</span>
                <span className="font-semibold tabular-nums">
                  {selectedPosts.filter((p) => p.category === c).length}
                </span>
                <span className="block text-[10px] text-muted">{CATEGORY_LABEL[c]}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {selectedPosts.length === 0 ? (
            <p className="text-sm text-muted">
              No posts yet. Be the first to put {selected.name} on the map.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-2.5">
              {selectedPosts.map((p) => (
                <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-ink">
                  {p.photo_visible && p.photo_path ? (
                    <img
                      src={photoUrl(p.photo_path)}
                      alt={p.label ?? CATEGORY_LABEL[p.category]}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center text-3xl">
                      {CATEGORY_EMOJI[p.category]}
                    </div>
                  )}
                  <p className="truncate px-2.5 py-2 text-xs text-muted">
                    {p.label ?? CATEGORY_LABEL[p.category]}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4">
        <div className="grid grid-cols-4 gap-1.5">
          <Stat label="Languages" value={`${ranked.length}/${languages.length}`} />
          <Stat label="Players" value={players == null ? '–' : String(players)} />
          <Stat label="Live now" value={String(live)} live />
          <Stat label="Posts" value={String(totalPosts)} />
        </div>
        <h2 className="mt-4 text-sm font-semibold uppercase tracking-wider text-muted">
          Leaderboard
        </h2>
        <div role="tablist" className="mt-3 grid grid-cols-2 rounded-lg bg-ink p-1 text-xs font-medium">
          <button
            role="tab"
            aria-selected={tab === 'top'}
            onClick={() => setTab('top')}
            className={`rounded-md px-2 py-1.5 ${tab === 'top' ? 'bg-panel text-white' : 'text-muted'}`}
          >
            Top
          </button>
          <button
            role="tab"
            aria-selected={tab === 'weight'}
            onClick={() => setTab('weight')}
            className={`rounded-md px-2 py-1.5 ${tab === 'weight' ? 'bg-panel text-white' : 'text-muted'}`}
          >
            Punching above its weight
          </button>
        </div>
        {tab === 'weight' && (
          <p className="mt-2 text-xs text-muted">
            Points per million speakers. Speaker counts are approximate.
          </p>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {loading ? (
          <ul className="space-y-2 p-2">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="h-10 animate-pulse rounded-lg bg-white/5" />
            ))}
          </ul>
        ) : ranked.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-sm font-medium">The map is empty.</p>
            <p className="mt-1 text-sm text-muted">
              Post one photo and your language takes first place.
            </p>
          </div>
        ) : (
          <ol>
            {ranked.map((r, i) => (
              <li key={r.lang.id}>
                <button
                  onClick={() => onSelect(r.lang.id)}
                  className="relative flex w-full items-center gap-3 overflow-hidden rounded-lg px-3 py-2.5 text-left hover:bg-white/5"
                >
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 opacity-15 transition-all duration-500"
                    style={{
                      background: r.lang.color,
                      width: `${(100 * (tab === 'top' ? r.pts : r.perMillion)) / topValue}%`,
                    }}
                  />
                  <span className="relative w-5 text-right text-sm tabular-nums text-muted">{i + 1}</span>
                  <span
                    className="relative h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: r.lang.color }}
                  />
                  <span className="relative min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {r.lang.name}
                      {myLanguage?.id === r.lang.id && (
                        <span className="ml-2 rounded bg-saffron/15 px-1.5 py-0.5 text-[10px] font-semibold text-saffron">
                          YOU
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {r.lang.native_name} · {r.lang.hq_name}
                    </span>
                  </span>
                  <span className="relative text-right">
                    <span className="block text-sm font-semibold tabular-nums">
                      {tab === 'top' ? r.pts : r.perMillion.toFixed(r.perMillion < 1 ? 3 : 1)}
                    </span>
                    <span className="block text-[10px] text-muted">
                      {tab === 'top' ? 'points' : 'per million'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
