import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { Boli } from '../useBoli'

/** Find a country (filters the map to it) or a language (opens it). */
export function SearchBox({ b }: { b: Boli }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return { countries: [], languages: [] }
    const rank = (name: string) => (name.toLowerCase().startsWith(q) ? 0 : 1)
    return {
      countries: b.countries
        .filter((c) => c.name.toLowerCase().includes(q))
        .sort((x, y) => rank(x.name) - rank(y.name))
        .slice(0, 5),
      languages: b.languages
        .filter((l) => l.name.toLowerCase().includes(q) || l.native_name.toLowerCase().includes(q))
        .sort((x, y) => rank(x.name) - rank(y.name))
        .slice(0, 4),
    }
  }, [query, b.countries, b.languages])

  const done = () => {
    setQuery('')
    setOpen(false)
  }
  const empty = results.countries.length === 0 && results.languages.length === 0

  return (
    <div className="relative">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') done()
          if (e.key === 'Enter' && results.countries[0]) {
            b.setCountry(results.countries[0].code)
            done()
          }
        }}
        placeholder="Search a country or language"
        aria-label="Search a country or language"
        className="w-full rounded-md border border-line bg-panel/90 py-2 pl-9 pr-3 text-sm outline-none backdrop-blur placeholder:text-muted focus:border-saffron"
      />
      {open && query.trim() && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-line bg-panel text-sm shadow-xl">
          {empty && <p className="px-3 py-3 text-muted">Nothing matches "{query.trim()}".</p>}
          {results.countries.length > 0 && <p className="px-3 pt-2 text-[10px] uppercase tracking-wider text-muted">Countries</p>}
          {results.countries.map((c) => (
            <button
              key={c.code}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                b.setCountry(c.code)
                done()
              }}
              className="block w-full px-3 py-1.5 text-left hover:bg-fg/5"
            >
              {c.name}
            </button>
          ))}
          {results.languages.length > 0 && <p className="px-3 pt-2 text-[10px] uppercase tracking-wider text-muted">Languages</p>}
          {results.languages.map((l) => (
            <button
              key={l.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                b.select(l.id)
                done()
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-fg/5"
            >
              <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
              {l.name}
              <span className="text-muted">{l.native_name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
