import { ArrowLeft } from 'lucide-react'
import { CategoryIcon } from '../components/icons'
import { PlayButton } from '../components/PlayButton'
import { compact } from '../lib/format'
import { photoUrl, voiceUrl } from '../lib/supabase'
import { CATEGORIES, CATEGORY_LABEL, type Post } from '../types'
import type { Boli } from '../useBoli'

function photoOf(p: Post): string | null {
  if (p.photo_url) return p.photo_url
  return p.photo_visible && p.photo_path ? photoUrl(p.photo_path) : null
}

/** One language's page, sliding over the board. */
export function LanguageSheet({ b }: { b: Boli }) {
  const lang = b.selected
  if (!lang) return null
  const all = b.posts.filter((p) => p.language_id === lang.id)
  // Voice clips and photos first.
  const rich = (p: Post) => !!p.audio_path || !!photoOf(p)
  const posts = [...all.filter(rich), ...all.filter((p) => !rich(p))]
  const rank = b.ranked.find((r) => r.lang.id === lang.id)?.rank
  const speakers = compact(lang.speakers_millions * 1_000_000)
  const places = lang.countries
    .map((code) => b.countries.find((c) => c.code === code))
    .filter((c) => c !== undefined)

  return (
    <aside
      aria-label={lang.name}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[70vh] flex-col border-t border-line bg-panel md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[340px] md:border-l md:border-t-0"
    >
      <div className="border-b border-line p-5">
        <button onClick={() => b.select(null)} className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-fg">
          <ArrowLeft size={14} /> Back to the board
        </button>
        <h2 className="mt-3 text-2xl font-semibold">{lang.name}</h2>
        <p className="mt-0.5 text-lg text-muted">{lang.native_name}</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">World rank</dt>
            <dd className="font-semibold tabular-nums">{rank ? `#${rank}` : '–'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Points</dt>
            <dd className="font-semibold tabular-nums">{compact(b.points[lang.id] ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Speakers (approx.)</dt>
            <dd className="font-semibold tabular-nums">{speakers}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted">Origin: {lang.hq_name}</p>
        {places.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {places.slice(0, 8).map((c) => (
              <li key={c.code}>
                <button
                  onClick={() => b.setCountry(c.code)}
                  className="rounded-md border border-line px-2 py-0.5 text-xs text-muted hover:border-saffron hover:text-fg"
                >
                  {c.name}
                </button>
              </li>
            ))}
            {places.length > 8 && <li className="px-1 py-0.5 text-xs text-muted">+{places.length - 8} more</li>}
          </ul>
        )}
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {CATEGORIES.map((c) => (
            <li key={c} className="flex items-center gap-1.5">
              <span className="text-muted">
                <CategoryIcon category={c} size={14} />
              </span>
              <span className="font-semibold tabular-nums">{all.filter((p) => p.category === c).length}</span>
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
            {posts.map((p) => {
              const src = photoOf(p)
              const caption = p.label ?? CATEGORY_LABEL[p.category]
              return (
                <li key={p.id} className="overflow-hidden rounded-md border border-line">
                  {p.audio_path ? (
                    <div className="flex aspect-square w-full items-center justify-center bg-ink">
                      <PlayButton src={voiceUrl(p.audio_path)} label={`a ${lang.name} voice clip`} />
                    </div>
                  ) : src ? (
                    <img src={src} alt={caption} loading="lazy" className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center bg-ink text-muted">
                      <CategoryIcon category={p.category} size={30} />
                    </div>
                  )}
                  <p className="flex items-center gap-1.5 border-t border-line px-2 py-1.5 text-xs">
                    <span className="min-w-0 flex-1 truncate">{caption}</span>
                    {p.photo_source && (
                      <a href={p.photo_source} target="_blank" rel="noreferrer" className="shrink-0 text-muted underline hover:text-fg">
                        source
                      </a>
                    )}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
