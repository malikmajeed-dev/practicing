import { useState, type ComponentType } from 'react'
import { LanguagePicker } from './components/LanguagePicker'
import { PostSheet } from './components/PostSheet'
import { Atlas } from './skins/Atlas'
import { Board } from './skins/Board'
import { Daylight } from './skins/Daylight'
import { Night } from './skins/Night'
import { Poster } from './skins/Poster'
import { LanguageSheet, type SkinProps } from './skins/shared'
import { useBoli } from './useBoli'

const SKINS: { id: string; name: string; view: ComponentType<SkinProps> }[] = [
  { id: 'night', name: 'Night', view: Night },
  { id: 'atlas', name: 'Atlas', view: Atlas },
  { id: 'board', name: 'Board', view: Board },
  { id: 'poster', name: 'Poster', view: Poster },
  { id: 'daylight', name: 'Daylight', view: Daylight },
]
const STORAGE_KEY = 'boli-design'

function initialSkin(): string {
  const fromUrl = new URLSearchParams(window.location.search).get('ui')
  const saved = fromUrl ?? window.localStorage.getItem(STORAGE_KEY)
  return SKINS.some((s) => s.id === saved) ? (saved as string) : SKINS[0].id
}

export default function App() {
  const b = useBoli()
  const [skinId, setSkinId] = useState(initialSkin)
  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0]
  const View = skin.view

  const choose = (id: string) => {
    setSkinId(id)
    window.localStorage.setItem(STORAGE_KEY, id)
  }

  return (
    <div className="flex h-full flex-col">
      <nav
        aria-label="Design"
        className="flex shrink-0 items-center gap-1 overflow-x-auto bg-[#1c1c1e] px-3 py-1.5 font-sans text-xs text-[#c7c7cc]"
      >
        <span className="mr-2 shrink-0 text-[#8e8e93]">Design</span>
        {SKINS.map((s, i) => (
          <button
            key={s.id}
            onClick={() => choose(s.id)}
            aria-pressed={s.id === skin.id}
            className={`shrink-0 rounded px-2.5 py-1 ${
              s.id === skin.id ? 'bg-white font-semibold text-black' : 'hover:bg-white/10'
            }`}
          >
            {i + 1}. {s.name}
          </button>
        ))}
      </nav>

      <div data-skin={skin.id} className="relative min-h-0 flex-1">
        {/* Remount per design so each globe starts clean. */}
        <View key={skin.id} b={b} />

        {b.loadError && (
          <p
            role="alert"
            className="absolute inset-x-4 top-4 z-20 bg-red-600 p-3 text-center text-sm text-white"
          >
            {b.loadError}
          </p>
        )}

        <LanguageSheet b={b} />

        {b.modal === 'picker' && (
          <LanguagePicker
            languages={b.languages}
            onPick={b.pickLanguage}
            onClose={() => b.setModal(null)}
          />
        )}
        {b.modal === 'post' && b.myLanguage && b.userId && (
          <PostSheet
            userId={b.userId}
            language={b.myLanguage}
            used={b.myCategories}
            onPosted={b.onPosted}
            onClose={() => b.setModal(null)}
          />
        )}
      </div>
    </div>
  )
}
