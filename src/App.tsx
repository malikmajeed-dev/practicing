import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GlobeView } from './components/GlobeView'
import { LanguagePicker } from './components/LanguagePicker'
import { Panel } from './components/Panel'
import { PostSheet } from './components/PostSheet'
import { supabase } from './lib/supabase'
import type { Category, Language, Post } from './types'

const POST_COLUMNS =
  'id,user_id,language_id,category,lat,lng,photo_path,label,photo_visible,created_at'
const FRESH_MS = 7000

type Modal = 'picker' | 'post' | null

export default function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [languages, setLanguages] = useState<Language[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [points, setPoints] = useState<Record<number, number>>({})
  const [myLanguageId, setMyLanguageId] = useState<number | null>(null)
  const [myCategories, setMyCategories] = useState<Set<Category>>(new Set())
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set())
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const seenIds = useRef(new Set<string>())

  const addPost = useCallback((post: Post, fresh: boolean) => {
    // Our own post arrives twice (function response and realtime), so dedupe.
    if (seenIds.current.has(post.id)) return
    seenIds.current.add(post.id)
    setPosts((prev) => [post, ...prev])
    setPoints((prev) => ({
      ...prev,
      [post.language_id]: (prev[post.language_id] ?? 0) + 1,
    }))
    if (fresh) {
      setFreshIds((prev) => new Set(prev).add(post.id))
      window.setTimeout(() => {
        setFreshIds((prev) => {
          const next = new Set(prev)
          next.delete(post.id)
          return next
        })
      }, FRESH_MS)
    }
  }, [])

  // Sign in anonymously so every visitor has a stable identity.
  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        if (alive) setUserId(data.session.user.id)
        return
      }
      const { data: anon, error } = await supabase.auth.signInAnonymously()
      if (!alive) return
      if (error || !anon.user) {
        setAuthError('You can watch, but posting is unavailable right now.')
        return
      }
      setUserId(anon.user.id)
    })()
    return () => {
      alive = false
    }
  }, [])

  // Public data: languages, scores, recent posts.
  useEffect(() => {
    let alive = true
    ;(async () => {
      const [langs, scores, recent] = await Promise.all([
        supabase.from('languages').select('*'),
        supabase.from('language_scores').select('language_id,points'),
        supabase
          .from('posts')
          .select(POST_COLUMNS)
          .order('created_at', { ascending: false })
          .limit(500),
      ])
      if (!alive) return
      if (langs.error || scores.error || recent.error) {
        setLoadError('Could not load the map. Check your connection and reload.')
        setLoading(false)
        return
      }
      setLanguages(langs.data as Language[])
      const map: Record<number, number> = {}
      for (const row of scores.data as { language_id: number; points: number }[]) {
        map[row.language_id] = row.points
      }
      setPoints(map)
      for (const p of recent.data as Post[]) seenIds.current.add(p.id)
      setPosts(recent.data as Post[])
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [])

  // The visitor's own language and the categories they have used.
  useEffect(() => {
    if (!userId) return
    let alive = true
    ;(async () => {
      const [profile, mine] = await Promise.all([
        supabase.from('profiles').select('language_id').eq('user_id', userId).maybeSingle(),
        supabase.from('posts').select('category').eq('user_id', userId),
      ])
      if (!alive) return
      if (profile.data) setMyLanguageId(profile.data.language_id as number)
      if (mine.data) {
        setMyCategories(new Set(mine.data.map((r) => r.category as Category)))
      }
    })()
    return () => {
      alive = false
    }
  }, [userId])

  // Live posts from everyone.
  useEffect(() => {
    const channel = supabase
      .channel('posts-feed')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => addPost(payload.new as Post, true),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [addPost])

  const byId = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages])
  const myLanguage = myLanguageId != null ? (byId.get(myLanguageId) ?? null) : null
  const selected = selectedId != null ? (byId.get(selectedId) ?? null) : null
  const totalPosts = useMemo(() => Object.values(points).reduce((a, b) => a + b, 0), [points])

  const pickLanguage = async (language: Language): Promise<string | null> => {
    if (!userId) return 'Still connecting. Try again in a moment.'
    const { error } = await supabase
      .from('profiles')
      .insert({ user_id: userId, language_id: language.id })
    if (error && error.code !== '23505') return 'Could not save your language. Try again.'
    if (error) {
      // A profile already exists, so read back the language that was saved.
      const { data } = await supabase
        .from('profiles')
        .select('language_id')
        .eq('user_id', userId)
        .maybeSingle()
      setMyLanguageId((data?.language_id as number | undefined) ?? language.id)
    } else {
      setMyLanguageId(language.id)
    }
    setModal('post')
    return null
  }

  const openPost = () => setModal(myLanguage ? 'post' : 'picker')

  const postLabel = !userId
    ? authError
      ? 'Posting unavailable'
      : 'Connecting…'
    : myLanguage
      ? `Post for ${myLanguage.name}`
      : 'Join with your language'

  return (
    <div className="flex h-full flex-col md:flex-row">
      <main className="relative h-[45%] shrink-0 md:h-full md:flex-1">
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-4 md:p-6">
          <div>
            <h1 className="flex items-baseline gap-3 text-2xl font-bold tracking-tight md:text-3xl">
              Boli
              <span className="font-urdu text-xl text-saffron md:text-2xl" lang="ur" dir="rtl">
                بولی
              </span>
            </h1>
            <p className="mt-1 text-sm text-muted">Put your mother tongue on the map.</p>
          </div>
        </header>
        <GlobeView
          languages={languages}
          posts={posts}
          points={points}
          freshIds={freshIds}
          selectedId={selectedId}
          myLanguageId={myLanguageId}
          onSelect={setSelectedId}
        />
        {loadError && (
          <p
            role="alert"
            className="absolute inset-x-4 bottom-4 rounded-lg bg-red-500/15 p-3 text-center text-sm text-red-200"
          >
            {loadError}
          </p>
        )}
      </main>

      <aside className="flex min-h-0 flex-1 flex-col border-t border-line bg-panel md:w-[360px] md:flex-none md:border-l md:border-t-0">
        <div className="min-h-0 flex-1">
          <Panel
            languages={languages}
            posts={posts}
            points={points}
            totalPosts={totalPosts}
            selected={selected}
            myLanguage={myLanguage}
            loading={loading}
            onSelect={setSelectedId}
          />
        </div>
        <div className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {authError && <p className="mb-2 text-center text-xs text-muted">{authError}</p>}
          <button
            onClick={openPost}
            disabled={!userId || loading || !!loadError}
            className="w-full rounded-lg bg-saffron px-4 py-3 text-sm font-semibold text-ink disabled:opacity-40"
          >
            {postLabel}
          </button>
        </div>
      </aside>

      {modal === 'picker' && (
        <LanguagePicker
          languages={languages}
          onPick={pickLanguage}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'post' && myLanguage && userId && (
        <PostSheet
          userId={userId}
          language={myLanguage}
          used={myCategories}
          onPosted={(post) => {
            setMyCategories((prev) => new Set(prev).add(post.category))
            addPost(post, true)
            setSelectedId(null)
          }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
