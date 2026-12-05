import { useEffect, useState } from 'react'
import { CATEGORY_EMOJI, CATEGORY_LABEL, type Language, type Post } from '../types'

interface Props {
  posts: Post[]
  languages: Map<number, Language>
  freshIds: Set<string>
  onSelect: (id: number) => void
}

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

export function ActivityFeed({ posts, languages, freshIds, onSelect }: Props) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 20_000)
    return () => window.clearInterval(t)
  }, [])

  const recent = posts.slice(0, 5)
  if (recent.length === 0) return null

  return (
    <div className="w-64 rounded-xl border border-line bg-panel/90 p-2 backdrop-blur">
      <p className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        Latest posts
      </p>
      <ul>
        {recent.map((p) => {
          const lang = languages.get(p.language_id)
          if (!lang) return null
          return (
            <li key={p.id}>
              <button
                onClick={() => onSelect(lang.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/5 ${
                  freshIds.has(p.id) ? 'bg-white/10' : ''
                }`}
              >
                <span className="text-base leading-none">{CATEGORY_EMOJI[p.category]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium" style={{ color: lang.color }}>
                    +1 {lang.name}
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {p.label ?? CATEGORY_LABEL[p.category]}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] text-muted">{ago(p.created_at, now)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
