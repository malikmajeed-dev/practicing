import { useEffect, useState } from 'react'
import { GlobeView, type GlobeStyle } from '../components/GlobeView'
import { compact } from '../lib/format'
import { shareLink } from '../lib/share'
import { photoUrl } from '../lib/supabase'
import { CATEGORIES, CATEGORY_LABEL } from '../types'
import type { Boli } from '../useBoli'

export interface SkinProps {
  b: Boli
}

/** A clock that ticks every 20 seconds, for "3m ago" labels. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 20_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

export function useShare(): { share: () => void; copied: boolean } {
  const [copied, setCopied] = useState(false)
  const share = () => {
    void shareLink().then((didCopy) => {
      if (!didCopy) return
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }
  return { share, copied }
}

export function SkinGlobe({ b, style }: SkinProps & { style: GlobeStyle }) {
  return (
    <GlobeView
      style={style}
      languages={b.languages}
      posts={b.posts}
      points={b.points}
      freshIds={b.freshIds}
      selectedId={b.selectedId}
      myLanguageId={b.myLanguageId}
      onSelect={b.select}
    />
  )
}

/** The four headline numbers every design shows. */
export function statList(b: Boli): { label: string; value: string }[] {
  return [
    { label: 'Languages', value: `${b.ranked.length}/${b.languages.length}` },
    { label: 'Players', value: b.players == null ? '–' : compact(b.players) },
    { label: 'Live now', value: compact(b.live) },
    { label: 'Posts', value: compact(b.totalPosts) },
  ]
}

/** One language's page. Slides over any design and takes its colours from the theme. */
export function LanguageSheet({ b }: SkinProps) {
  const lang = b.selected
  if (!lang) return null
  const posts = b.posts.filter((p) => p.language_id === lang.id)
  const row = b.ranked.find((r) => r.lang.id === lang.id)
  const speakers = compact(lang.speakers_millions * 1_000_000)

  return (
    <aside
      aria-label={lang.name}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[70vh] flex-col border-t border-line bg-panel text-fg md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[380px] md:border-l md:border-t-0"
    >
      <div className="border-b border-line p-5">
        <button onClick={() => b.select(null)} className="text-xs font-medium text-muted hover:text-fg">
          ← Back to the board
        </button>
        <h2 className="mt-3 text-2xl font-semibold">{lang.name}</h2>
        <p className="mt-0.5 text-lg text-muted">{lang.native_name}</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Rank</dt>
            <dd className="font-semibold tabular-nums">{row ? `#${row.rank}` : '–'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Points</dt>
            <dd className="font-semibold tabular-nums">{compact(row?.pts ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Speakers (approx.)</dt>
            <dd className="font-semibold tabular-nums">{speakers}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted">Headquarters: {lang.hq_name}</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {CATEGORIES.map((c) => (
            <li key={c}>
              <span className="font-semibold tabular-nums">
                {posts.filter((p) => p.category === c).length}
              </span>{' '}
              <span className="text-muted">{CATEGORY_LABEL[c]}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {posts.length === 0 ? (
          <p className="text-sm text-muted">No posts yet. Be the first to put {lang.name} on the map.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {posts.map((p) => (
              <li key={p.id} className="border border-line">
                {p.photo_visible && p.photo_path ? (
                  <img
                    src={photoUrl(p.photo_path)}
                    alt={p.label ?? CATEGORY_LABEL[p.category]}
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center bg-ink text-xs uppercase tracking-widest text-muted">
                    {CATEGORY_LABEL[p.category]}
                  </div>
                )}
                <p className="truncate border-t border-line px-2 py-1.5 text-xs">
                  {p.label ?? CATEGORY_LABEL[p.category]}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  )
}
