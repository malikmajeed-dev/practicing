import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Send, X } from 'lucide-react'
import { aliasOf } from '../lib/format'
import type { Connection } from '../types'
import type { Boli } from '../useBoli'
import type { Chat } from '../useChat'

interface Props {
  b: Boli
  chat: Chat
}

/** People online, connection requests and one-to-one chats. */
export function PeoplePanel({ b, chat }: Props) {
  const me = b.userId
  const countryName = (code: string | null) =>
    code ? (b.countries.find((c) => c.code === code)?.name ?? code) : null

  const describe = (userId: string) => {
    const peer = chat.peers[userId] ?? b.people.find((p) => p.userId === userId)
    if (!peer) return ''
    const lang = b.byId.get(peer.languageId)?.name
    return [lang, countryName(peer.country)].filter(Boolean).join(' · ')
  }

  const other = (c: Connection) => (c.requester === me ? c.addressee : c.requester)
  const online = new Set(b.people.map((p) => p.userId))
  const accepted = chat.connections.filter((c) => c.status === 'accepted')
  const linked = new Map(chat.connections.map((c) => [other(c), c]))
  const thread = accepted.find((c) => c.id === chat.openId) ?? null
  // People we already chat with are listed under Chats, not again under Online.
  const strangers = b.people.filter((p) => linked.get(p.userId)?.status !== 'accepted')

  return (
    <aside
      aria-label="People"
      className="fixed inset-x-0 bottom-0 z-20 flex h-[75vh] flex-col border-t border-line bg-panel md:inset-y-0 md:left-auto md:right-0 md:h-auto md:w-[380px] md:border-l md:border-t-0"
    >
      {thread ? (
        <Thread b={b} chat={chat} connection={thread} title={aliasOf(other(thread))} subtitle={describe(other(thread))} />
      ) : (
        <>
          <div className="flex items-start justify-between border-b border-line p-5">
            <div>
              <h2 className="text-lg font-semibold">People</h2>
              <p className="mt-0.5 text-sm text-muted">
                Send a request. Once it is accepted, the two of you can chat.
              </p>
            </div>
            <button onClick={b.closePeople} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-fg/5 hover:text-fg">
              <X size={18} />
            </button>
          </div>

          {!b.myLanguage ? (
            <div className="p-5">
              <p className="text-sm text-muted">Join with your language first, then you can connect with people.</p>
              <button onClick={b.openPost} className="mt-4 w-full rounded-md bg-saffron px-4 py-2.5 text-sm font-semibold text-onaccent">
                Join with your language
              </button>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              {chat.incoming.length > 0 && (
                <Section title="Requests">
                  {chat.incoming.map((c) => (
                    <Row key={c.id} name={aliasOf(c.requester)} detail={describe(c.requester)} online={online.has(c.requester)}>
                      <button onClick={() => chat.answer(c.id, true)} className="rounded-md bg-saffron px-3 py-1.5 text-xs font-semibold text-onaccent">
                        Accept
                      </button>
                      <button onClick={() => chat.answer(c.id, false)} className="rounded-md border border-line px-3 py-1.5 text-xs hover:bg-fg/5">
                        Decline
                      </button>
                    </Row>
                  ))}
                </Section>
              )}

              {accepted.length > 0 && (
                <Section title="Chats">
                  {accepted.map((c) => {
                    const count = chat.unread[c.id] ?? 0
                    return (
                      <Row key={c.id} name={aliasOf(other(c))} detail={describe(other(c))} online={online.has(other(c))}>
                        {count > 0 && (
                          <span className="rounded-full bg-saffron px-2 py-0.5 text-xs font-semibold text-onaccent">{count}</span>
                        )}
                        <button onClick={() => chat.open(c.id)} className="rounded-md border border-line px-3 py-1.5 text-xs hover:bg-fg/5">
                          Open chat
                        </button>
                      </Row>
                    )
                  })}
                </Section>
              )}

              <Section title={`Online now (${strangers.length})`}>
                {strangers.length === 0 && (
                  <p className="px-5 py-4 text-sm text-muted">
                    Nobody new is online right now. Share the link to bring people in.
                  </p>
                )}
                {strangers.map((p) => {
                  const c = linked.get(p.userId)
                  return (
                    <Row key={p.userId} name={aliasOf(p.userId)} detail={describe(p.userId)} online>
                      {!c ? (
                        <ConnectButton onConnect={() => chat.request(p.userId)} />
                      ) : (
                        <span className="text-xs text-muted">
                          {c.status === 'declined' ? 'Declined' : c.requester === me ? 'Requested' : 'Wants to connect'}
                        </span>
                      )}
                    </Row>
                  )
                })}
              </Section>
            </div>
          )}
        </>
      )}
    </aside>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line">
      <h3 className="px-5 pt-4 text-[10px] font-medium uppercase tracking-wider text-muted">{title}</h3>
      <div className="pb-2">{children}</div>
    </section>
  )
}

function Row({
  name,
  detail,
  online,
  children,
}: {
  name: string
  detail: string
  online: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-2.5">
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'bg-line'}`}
        title={online ? 'Online' : 'Offline'}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

function ConnectButton({ onConnect }: { onConnect: () => Promise<string | null> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (error) return <span className="text-xs text-red-300">{error}</span>
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        setError(await onConnect())
        setBusy(false)
      }}
      className="rounded-md bg-saffron px-3 py-1.5 text-xs font-semibold text-onaccent disabled:opacity-50"
    >
      Connect
    </button>
  )
}

function Thread({
  b,
  chat,
  connection,
  title,
  subtitle,
}: {
  b: Boli
  chat: Chat
  connection: Connection
  title: string
  subtitle: string
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const list = chat.messages[connection.id] ?? []

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [list.length])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const body = text
    if (!body.trim()) return
    setText('')
    const err = await chat.send(connection.id, body)
    setError(err)
    if (err) setText(body)
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line p-4">
        <button onClick={() => chat.open(null)} aria-label="Back to people" className="rounded-md p-1 text-muted hover:bg-fg/5 hover:text-fg">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
        <button onClick={b.closePeople} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-fg/5 hover:text-fg">
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {list.length === 0 && <p className="text-center text-sm text-muted">You are connected. Say hello.</p>}
        {list.map((m) => {
          const mine = m.sender === b.userId
          return (
            <p
              key={m.id}
              className={`w-fit max-w-[80%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${
                mine ? 'ml-auto bg-saffron text-onaccent' : 'bg-ink'
              }`}
            >
              {m.body}
            </p>
          )
        })}
        <div ref={endRef} />
      </div>
      {error && <p role="alert" className="px-4 pb-1 text-xs text-red-300">{error}</p>}
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Write a message"
          aria-label="Message"
          className="min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-saffron"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send"
          className="rounded-md bg-saffron px-3 text-onaccent disabled:opacity-40"
        >
          <Send size={16} />
        </button>
      </form>
    </>
  )
}
