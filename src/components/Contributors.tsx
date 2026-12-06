import { useMemo } from 'react'
import { regionName } from '../lib/geo'
import { aliasOf, timeAgo } from '../lib/format'
import type { Category, Post } from '../types'
import type { Boli } from '../useBoli'
import type { Chat } from '../useChat'
import { CategoryIcon } from './icons'

interface Row {
  key: string
  userId: string | null
  name: string
  country: string | null
  languageId: number
  categories: Category[]
  latest: string
}

function group(posts: Post[]): Row[] {
  const rows = new Map<string, Row>()
  for (const p of posts) {
    const key = p.user_id ?? `test-${p.demo_player ?? p.id}`
    const row = rows.get(key)
    if (row) {
      if (!row.categories.includes(p.category)) row.categories.push(p.category)
      if (p.created_at > row.latest) row.latest = p.created_at
      continue
    }
    rows.set(key, {
      key,
      userId: p.user_id,
      // Test rows have no account, so number them instead.
      name: p.user_id ? aliasOf(p.user_id) : `Anonymous #T${String(p.demo_player ?? 0).padStart(3, '0')}`,
      country: p.country,
      languageId: p.language_id,
      categories: [p.category],
      latest: p.created_at,
    })
  }
  return [...rows.values()].sort((a, b) => b.latest.localeCompare(a.latest))
}

/** Who posted for the selected language, or from the filtered country. */
export function Contributors({ b, chat, now }: { b: Boli; chat: Chat; now: number }) {
  const lang = b.selected
  const country = b.country
  const rows = useMemo(() => {
    if (lang) return group(b.posts.filter((p) => p.language_id === lang.id))
    if (country) return group(b.posts.filter((p) => p.country === country.code))
    return []
  }, [b.posts, lang, country])

  if (!lang && !country) return null
  const countryName = (code: string | null) => regionName(code, b.countries)
  const linked = new Set(
    chat.connections.flatMap((c) => [c.requester, c.addressee]).filter((id) => id !== b.userId),
  )

  return (
    <section
      aria-label="Contributors"
      className="absolute bottom-44 left-7 top-24 z-10 hidden w-60 flex-col rounded-md border border-line bg-panel/85 backdrop-blur lg:flex"
    >
      <h2 className="border-b border-line px-3 py-2.5 text-xs">
        <span className="text-muted">{lang ? 'Posted for' : 'Posting from'}</span>{' '}
        <span className="font-semibold">{lang ? lang.name : country?.name}</span>
        <span className="ml-1.5 tabular-nums text-muted">{rows.length}</span>
      </h2>
      {rows.length === 0 ? (
        <p className="p-3 text-xs text-muted">Nobody yet. The first post goes here.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => {
            const detail = lang ? countryName(r.country) : b.byId.get(r.languageId)?.name
            const canConnect =
              r.userId && r.userId !== b.userId && b.myLanguage && !linked.has(r.userId)
            return (
              <li key={r.key} className="border-b border-line/60 px-3 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-xs font-medium">
                    {r.name}
                    {r.userId === b.userId && <span className="ml-1.5 text-saffron">you</span>}
                  </p>
                  <span className="shrink-0 text-[11px] text-muted">{timeAgo(r.latest, now)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-muted">
                  <span className="min-w-0 flex-1 truncate text-[11px]">{detail ?? 'Unknown place'}</span>
                  {r.categories.map((c) => (
                    <CategoryIcon key={c} category={c} size={12} />
                  ))}
                  {canConnect && (
                    <button
                      onClick={() => void chat.request(r.userId as string)}
                      className="rounded border border-line px-1.5 text-[11px] text-fg hover:border-saffron"
                    >
                      Connect
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
