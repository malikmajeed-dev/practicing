import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { guessCountry, type Country } from '../lib/geo'
import type { Language } from '../types'

interface Props {
  languages: Language[]
  countries: Country[]
  onPick: (language: Language, country: string) => Promise<string | null>
  onClose: () => void
}

export function LanguagePicker({ languages, countries, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Language | null>(null)
  const [country, setCountry] = useState(() => guessCountry() ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...languages].sort((a, b) => a.name.localeCompare(b.name))
    if (!q) return sorted
    return sorted.filter(
      (l) => l.name.toLowerCase().includes(q) || l.native_name.toLowerCase().includes(q),
    )
  }, [languages, query])

  const known = countries.some((c) => c.code === country)

  const confirm = async () => {
    if (!chosen || !known) return
    setSaving(true)
    setError(null)
    const err = await onPick(chosen, country)
    setSaving(false)
    if (err) setError(err)
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose your mother tongue"
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl border border-line bg-panel sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-3">
          <div>
            <h2 className="text-lg font-semibold">What is your mother tongue?</h2>
            <p className="mt-1 text-sm text-muted">
              You play for one language. This can't be changed later.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-fg/5 hover:text-fg"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-5">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search languages"
            aria-label="Search languages"
            className="w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-saffron"
          />
        </div>
        <ul className="mt-3 flex-1 overflow-y-auto px-2">
          {filtered.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">
              No language matches "{query}".
            </li>
          )}
          {filtered.map((l) => (
            <li key={l.id}>
              <button
                onClick={() => setChosen(l)}
                aria-pressed={chosen?.id === l.id}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-fg/5 ${
                  chosen?.id === l.id ? 'bg-fg/10' : ''
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: l.color }}
                />
                <span className="font-medium">{l.name}</span>
                <span className="text-muted">{l.native_name}</span>
                <span className="ml-auto text-xs text-muted">{l.hq_name}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-line p-4">
          <label className="mb-3 block text-sm">
            <span className="text-muted">Where do you live?</span>
            <select
              value={known ? country : ''}
              onChange={(e) => setCountry(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-saffron"
            >
              <option value="">Choose a country</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="mb-2 text-sm text-red-400">{error}</p>}
          <button
            onClick={confirm}
            disabled={!chosen || !known || saving}
            className="w-full rounded-lg bg-saffron px-4 py-2.5 text-sm font-semibold text-onaccent disabled:opacity-40"
          >
            {saving ? 'Saving…' : chosen ? `Play for ${chosen.name}` : 'Pick a language'}
          </button>
        </div>
      </div>
    </div>
  )
}
