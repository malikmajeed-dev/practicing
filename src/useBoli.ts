import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import type { Category, Language, Post } from './types'

const POST_COLUMNS =
  'id,user_id,language_id,category,lat,lng,photo_path,label,photo_visible,created_at'
const FRESH_MS = 7000
// One presence key per tab, so a remounted effect never counts the tab twice.
const PRESENCE_KEY = crypto.randomUUID()

export type Modal = 'picker' | 'post' | null

export interface RankedRow {
  rank: number
  lang: Language
  pts: number
  /** Share of the leader's points, 0 to 1. */
  share: number
}

/** All live game state and actions, shared by every UI design. */
export function useBoli() {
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
  const [players, setPlayers] = useState<number | null>(null)
  const [live, setLive] = useState(1)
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

  // Signed-up players. Profiles are private, so this comes from a counting function.
  const postCount = posts.length
  useEffect(() => {
    let alive = true
    const load = async () => {
      const { data } = await supabase.rpc('get_stats')
      if (alive && data && typeof data.players === 'number') setPlayers(data.players)
    }
    const debounce = window.setTimeout(load, 400)
    const interval = window.setInterval(load, 30_000)
    return () => {
      alive = false
      window.clearTimeout(debounce)
      window.clearInterval(interval)
    }
  }, [postCount, myLanguageId])

  // Who has the site open right now.
  useEffect(() => {
    const channel = supabase.channel('lobby', {
      config: { presence: { key: PRESENCE_KEY } },
    })
    channel
      .on('presence', { event: 'sync' }, () => {
        setLive(Math.max(1, Object.keys(channel.presenceState()).length))
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void channel.track({ at: Date.now() })
      })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const byId = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages])
  const myLanguage = myLanguageId != null ? (byId.get(myLanguageId) ?? null) : null
  const selected = selectedId != null ? (byId.get(selectedId) ?? null) : null
  const totalPosts = useMemo(() => Object.values(points).reduce((a, b) => a + b, 0), [points])

  const ranked = useMemo<RankedRow[]>(() => {
    const rows = languages
      .map((lang) => ({ lang, pts: points[lang.id] ?? 0 }))
      .filter((r) => r.pts > 0)
      .sort((a, b) => b.pts - a.pts || a.lang.name.localeCompare(b.lang.name))
    const top = rows[0]?.pts ?? 1
    return rows.map((r, i) => ({ ...r, rank: i + 1, share: r.pts / top }))
  }, [languages, points])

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

  const onPosted = (post: Post) => {
    setMyCategories((prev) => new Set(prev).add(post.category))
    addPost(post, true)
    setSelectedId(null)
  }

  const canPost = !!userId && !loading && !loadError
  const postLabel = !userId
    ? authError
      ? 'Posting unavailable'
      : 'Connecting…'
    : myLanguage
      ? `Post for ${myLanguage.name}`
      : 'Join with your language'

  /** Shown instead of a name: visitors stay anonymous. */
  const alias = userId ? `Anonymous #${userId.slice(0, 4).toUpperCase()}` : null

  return {
    userId,
    alias,
    authError,
    languages,
    byId,
    posts,
    points,
    ranked,
    totalPosts,
    players,
    live,
    myLanguage,
    myLanguageId,
    myCategories,
    freshIds,
    selected,
    selectedId,
    select: setSelectedId,
    modal,
    setModal,
    openPost: () => setModal(myLanguage ? 'post' : 'picker'),
    pickLanguage,
    onPosted,
    canPost,
    postLabel,
    loading,
    loadError,
  }
}

export type Boli = ReturnType<typeof useBoli>
