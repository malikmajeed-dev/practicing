import { LanguagePicker } from './components/LanguagePicker'
import { PeoplePanel } from './components/PeoplePanel'
import { PostSheet } from './components/PostSheet'
import { LanguageSheet } from './skins/LanguageSheet'
import { Night } from './skins/Night'
import { useBoli } from './useBoli'
import { useChat } from './useChat'

export default function App() {
  const b = useBoli()
  const chat = useChat(b.userId, b.myLanguageId != null)

  return (
    <div className="relative h-full">
      <Night b={b} chatBadge={chat.badge} />

      {b.loadError && (
        <p role="alert" className="absolute inset-x-4 top-4 z-20 bg-red-600 p-3 text-center text-sm text-white">
          {b.loadError}
        </p>
      )}

      <LanguageSheet b={b} />
      {b.peopleOpen && <PeoplePanel b={b} chat={chat} />}

      {b.modal === 'picker' && (
        <LanguagePicker
          languages={b.languages}
          countries={b.countries}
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
  )
}
