import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { aliasOf } from './lib/format'
import { guessCountry, loadCountries, type Country } from './lib/geo'
import { supabase } from './lib/supabase'
import type { Category, Language, Person, Post } from './types'

export const POST_COLUMNS =
  'id,user_id,language_id,category,lat,lng,photo_path,photo_url,photo_source,audio_path,demo_player,label,photo_visible,country,created_at'
const FRESH_MS = 7000
// One presence key per tab, so a remounted effect never counts the tab twice.
const PRESENCE_KEY = crypto.randomUUID()

let userPromise: Promise<string | null> | null = null
/** One sign-in per page load, even when the effect that asks for it runs twice. */
function ensureUser(): Promise<string | null> {
  userPromise ??= (async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) return data.session.user.id
    const { data: anon, error } = await supabase.auth.signInAnonymously()
    return error || !anon.user ? null : anon.user.id
  })()
  return userPromise
}

export type Modal = 'picker' | 'post' | null

export interface RankedRow {
  /** Place on the world board, or null with no points yet. */
  rank: number | null
  lang: Language
  pts: number
}

interface PresenceMeta {
  user_id?: string
  language_id?: number
  country?: string | null
}

/** All live game state and actions. */
export function useBoli() {
  const [userId, setUserId] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [languages, setLanguages] = useState<Language[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [points, setPoints] = useState<Record<number, number>>({})
  const [myLanguageId, setMyLanguageId] = useState<number | null>(null)
  const [myCountry, setMyCountry] = useState<string | null>(null)
  const [myCategories, setMyCategories] = useState<Set<Category>>(new Set())
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set())
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [players, setPlayers] = useState<number | null>(null)
  const [presence, setPresence] = useState<PresenceMeta[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const [countryCode, setCountryCode] = useState<string | null>(null)
  const [countryStats, setCountryStats] = useState<{ players: number; posts: number } | null>(null)
  const seenIds = useRef(new Set<string>())
  const lobby = useRef<RealtimeChannel | null>(null)
  const lobbyReady = useRef(false)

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
    void ensureUser().then((id) => {
      if (!alive) return
      if (id) setUserId(id)
      else setAuthError('You can watch, but posting is unavailable right now.')
    })
    return () => {
      alive = false
    }
  }, [])

  // Public data: languages, scores, recent posts, country borders.
  useEffect(() => {
    let alive = true
    void loadCountries().then((c) => {
      if (alive) setCountries(c)
    })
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

  // The visitor's own language, country and the categories they have used.
  useEffect(() => {
    if (!userId) return
    let alive = true
    ;(async () => {
      const [profile, mine] = await Promise.all([
        supabase.from('profiles').select('language_id,country').eq('user_id', userId).maybeSingle(),
        supabase.from('posts').select('category').eq('user_id', userId),
      ])
      if (!alive) return
      if (profile.data) {
        setMyLanguageId(profile.data.language_id as number)
        let country = profile.data.country as string | null
        if (!country) {
          // Profiles made before countries existed: fill in a best guess once.
          country = guessCountry()
          if (country) {
            await supabase.from('profiles').update({ country }).eq('user_id', userId)
          }
        }
        if (alive) setMyCountry(country)
      }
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

  // Signed-up players, for the world and for the filtered country.
  const postCount = posts.length
  useEffect(() => {
    let alive = true
    const load = async () => {
      const { data } = await supabase.rpc('get_stats')
      if (alive && data && typeof data.players === 'number') setPlayers(data.players)
      if (countryCode) {
        const { data: c } = await supabase.rpc('get_country_stats', { code: countryCode })
        if (alive && c && typeof c.players === 'number') setCountryStats(c)
      }
    }
    const debounce = window.setTimeout(load, 300)
    const interval = window.setInterval(load, 30_000)
    return () => {
      alive = false
      window.clearTimeout(debounce)
      window.clearInterval(interval)
    }
  }, [postCount, myLanguageId, countryCode])

  // Who has the site open right now, and what they play for.
  useEffect(() => {
    const channel = supabase.channel('lobby', {
      config: { presence: { key: PRESENCE_KEY } },
    })
    lobby.current = channel
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceMeta>()
        setPresence(Object.values(state).map((metas) => metas[metas.length - 1]))
      })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        lobbyReady.current = true
        void channel.track({ at: Date.now() })
      })
    return () => {
      lobbyReady.current = false
      lobby.current = null
      void supabase.removeChannel(channel)
    }
  }, [])

  // Tell the lobby who we are once we know.
  useEffect(() => {
    if (!userId) return
    const meta = { user_id: userId, language_id: myLanguageId ?? undefined, country: myCountry }
    const send = () => {
      if (lobbyReady.current) void lobby.current?.track(meta)
    }
    send()
    // The channel may still be joining, so try once more shortly after.
    const retry = window.setTimeout(send, 1500)
    return () => window.clearTimeout(retry)
  }, [userId, myLanguageId, myCountry])

  const byId = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages])
  const myLanguage = myLanguageId != null ? (byId.get(myLanguageId) ?? null) : null
  const selected = selectedId != null ? (byId.get(selectedId) ?? null) : null
  const totalPosts = useMemo(() => Object.values(points).reduce((a, b) => a + b, 0), [points])
  const country = useMemo(
    () => countries.find((c) => c.code === countryCode) ?? null,
    [countries, countryCode],
  )

  const worldRanked = useMemo<RankedRow[]>(
    () =>
      languages
        .map((lang) => ({ lang, pts: points[lang.id] ?? 0 }))
        .filter((r) => r.pts > 0)
        .sort((a, b) => b.pts - a.pts || a.lang.name.localeCompare(b.lang.name))
        .map((r, i) => ({ ...r, rank: i + 1 })),
    [languages, points],
  )

  const countryLangIds = useMemo(
    () =>
      countryCode
        ? new Set(languages.filter((l) => l.countries.includes(countryCode)).map((l) => l.id))
        : null,
    [languages, countryCode],
  )

  /** The board on screen: the world, or only the filtered country's languages. */
  const ranked = useMemo<RankedRow[]>(() => {
    if (!countryLangIds) return worldRanked
    const scored = worldRanked.filter((r) => countryLangIds.has(r.lang.id))
    const silent = languages
      .filter((l) => countryLangIds.has(l.id) && !(points[l.id] > 0))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((lang) => ({ lang, pts: 0, rank: null }))
    return [...scored, ...silent]
  }, [worldRanked, countryLangIds, languages, points])

  /** Players online, one entry per person, without ourselves. */
  const people = useMemo<Person[]>(() => {
    const seen = new Map<string, Person>()
    for (const m of presence) {
      if (!m.user_id || m.language_id == null || m.user_id === userId) continue
      seen.set(m.user_id, { userId: m.user_id, languageId: m.language_id, country: m.country ?? null })
    }
    return [...seen.values()]
  }, [presence, userId])

  const live = Math.max(1, presence.length)
  const stats = useMemo(() => {
    if (!countryCode || !countryLangIds) {
      return {
        languages: `${worldRanked.length}/${languages.length}`,
        players,
        live,
        posts: totalPosts as number | null,
      }
    }
    const scored = worldRanked.filter((r) => countryLangIds.has(r.lang.id)).length
    return {
      languages: `${scored}/${countryLangIds.size}`,
      players: countryStats?.players ?? null,
      live: presence.filter((m) => m.country === countryCode).length,
      posts: countryStats?.posts ?? null,
    }
  }, [countryCode, countryLangIds, worldRanked, languages.length, players, live, totalPosts, countryStats, presence])

  const pickLanguage = async (language: Language, homeCountry: string): Promise<string | null> => {
    if (!userId) return 'Still connecting. Try again in a moment.'
    const { error } = await supabase
      .from('profiles')
      .insert({ user_id: userId, language_id: language.id, country: homeCountry })
    if (error && error.code !== '23505') return 'Could not save your language. Try again.'
    if (error) {
      // A profile already exists, so read back what was saved.
      const { data } = await supabase
        .from('profiles')
        .select('language_id,country')
        .eq('user_id', userId)
        .maybeSingle()
      setMyLanguageId((data?.language_id as number | undefined) ?? language.id)
      setMyCountry((data?.country as string | null | undefined) ?? homeCountry)
    } else {
      setMyLanguageId(language.id)
      setMyCountry(homeCountry)
    }
    setModal('post')
    return null
  }

  const onPosted = (post: Post) => {
    setMyCategories((prev) => new Set(prev).add(post.category))
    addPost(post, true)
    setSelectedId(null)
  }

  const select = (id: number | null) => {
    setSelectedId(id)
    if (id != null) setPeopleOpen(false)
  }

  const setCountry = (code: string | null) => {
    setCountryCode(code)
    setCountryStats(null)
    setSelectedId(null)
  }

  /** Back to the whole world: no language selected, no country filter. */
  const resetView = () => {
    setSelectedId(null)
    setCountryCode(null)
    setCountryStats(null)
  }

  const canPost = !!userId && !loading && !loadError
  const postLabel = !userId
    ? authError
      ? 'Posting unavailable'
      : 'Connecting…'
    : myLanguage
      ? `Post for ${myLanguage.name}`
      : 'Join with your language'

  return {
    userId,
    alias: userId ? aliasOf(userId) : null,
    authError,
    languages,
    byId,
    posts,
    points,
    ranked,
    stats,
    people,
    countries,
    country,
    countryLangIds,
    setCountry,
    resetView,
    myLanguage,
    myLanguageId,
    myCountry,
    myCategories,
    freshIds,
    selected,
    selectedId,
    select,
    modal,
    setModal,
    peopleOpen,
    openPeople: () => {
      setSelectedId(null)
      setPeopleOpen(true)
    },
    closePeople: () => setPeopleOpen(false),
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
