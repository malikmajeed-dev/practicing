import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import type { Connection, Message } from './types'

export interface Peer {
  languageId: number
  country: string | null
}

/** Connection requests and one-to-one chat. Row level security keeps both private to the two people. */
export function useChat(userId: string | null, joined: boolean) {
  const [connections, setConnections] = useState<Connection[]>([])
  const [messages, setMessages] = useState<Record<string, Message[]>>({})
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [peers, setPeers] = useState<Record<string, Peer>>({})
  const openRef = useRef<string | null>(null)
  const loaded = useRef(new Set<string>())

  const upsert = useCallback((row: Connection) => {
    setConnections((prev) => [row, ...prev.filter((c) => c.id !== row.id)])
  }, [])

  const addMessage = useCallback((m: Message) => {
    setMessages((prev) => {
      const list = prev[m.connection_id] ?? []
      if (list.some((x) => x.id === m.id)) return prev
      return { ...prev, [m.connection_id]: [...list, m] }
    })
  }, [])

  useEffect(() => {
    if (!userId || !joined) return
    let alive = true
    void supabase
      .from('connections')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (alive && data) setConnections(data as Connection[])
      })

    // Realtime only delivers rows this user is allowed to read.
    const channel = supabase
      .channel(`chat-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, (payload) => {
        if (payload.eventType !== 'DELETE') upsert(payload.new as Connection)
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as Message
        addMessage(m)
        if (m.sender !== userId && openRef.current !== m.connection_id) {
          setUnread((prev) => ({ ...prev, [m.connection_id]: (prev[m.connection_id] ?? 0) + 1 }))
        }
      })
      .subscribe()
    return () => {
      alive = false
      void supabase.removeChannel(channel)
    }
  }, [userId, joined, upsert, addMessage])

  // Look up the language and country of everyone we are connected to.
  const otherIds = useMemo(
    () => connections.map((c) => (c.requester === userId ? c.addressee : c.requester)),
    [connections, userId],
  )
  useEffect(() => {
    const missing = otherIds.filter((id) => !peers[id])
    if (missing.length === 0) return
    let alive = true
    void supabase
      .from('profiles')
      .select('user_id,language_id,country')
      .in('user_id', missing)
      .then(({ data }) => {
        if (!alive || !data) return
        setPeers((prev) => {
          const next = { ...prev }
          for (const r of data) {
            next[r.user_id as string] = {
              languageId: r.language_id as number,
              country: r.country as string | null,
            }
          }
          return next
        })
      })
    return () => {
      alive = false
    }
  }, [otherIds, peers])

  const open = (id: string | null) => {
    openRef.current = id
    setOpenId(id)
    if (!id) return
    setUnread((prev) => ({ ...prev, [id]: 0 }))
    if (loaded.current.has(id)) return
    loaded.current.add(id)
    void supabase
      .from('messages')
      .select('*')
      .eq('connection_id', id)
      .order('created_at', { ascending: true })
      .limit(200)
      .then(({ data }) => {
        if (!data) return
        setMessages((prev) => {
          const have = new Set(data.map((m) => m.id as number))
          const extra = (prev[id] ?? []).filter((m) => !have.has(m.id))
          return { ...prev, [id]: [...(data as Message[]), ...extra] }
        })
      })
  }

  const request = async (addressee: string): Promise<string | null> => {
    if (!userId) return 'Still connecting.'
    const { data, error } = await supabase
      .from('connections')
      .insert({ requester: userId, addressee })
      .select()
      .single()
    if (error) return error.code === '23505' ? 'You are already connected.' : 'Could not send the request.'
    upsert(data as Connection)
    return null
  }

  const answer = async (id: string, accept: boolean): Promise<void> => {
    const { data } = await supabase
      .from('connections')
      .update({ status: accept ? 'accepted' : 'declined' })
      .eq('id', id)
      .select()
      .single()
    if (data) upsert(data as Connection)
  }

  const send = async (connectionId: string, body: string): Promise<string | null> => {
    const text = body.trim()
    if (!userId || !text) return null
    const { data, error } = await supabase
      .from('messages')
      .insert({ connection_id: connectionId, sender: userId, body: text.slice(0, 300) })
      .select()
      .single()
    if (error) return error.message.includes('Slow down') ? 'Slow down a little.' : 'Could not send. Try again.'
    addMessage(data as Message)
    return null
  }

  const incoming = connections.filter((c) => c.status === 'pending' && c.addressee === userId)
  const badge = incoming.length + Object.values(unread).reduce((a, b) => a + b, 0)

  return { connections, incoming, messages, unread, peers, openId, open, request, answer, send, badge }
}

export type Chat = ReturnType<typeof useChat>
