import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { CategoryIcon } from './icons'
import { clipExtension, VoiceRecorder } from './VoiceRecorder'
import { COUNTRIES } from '../lib/countries'
import { locate, resizeToJpeg } from '../lib/image'
import { supabase } from '../lib/supabase'
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type Category,
  type Language,
  type Post,
  type SubmitResult,
} from '../types'

interface Props {
  userId: string
  language: Language
  used: Set<Category>
  onPosted: (post: Post) => void
  onClose: () => void
}

type Stage = 'form' | 'sending' | 'done'

export function PostSheet({ userId, language, used, onPosted, onClose }: Props) {
  const firstFree = CATEGORIES.find((c) => !used.has(c)) ?? null
  const [category, setCategory] = useState<Category | null>(firstFree)
  const [file, setFile] = useState<File | null>(null)
  const [clip, setClip] = useState<Blob | null>(null)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [locating, setLocating] = useState(true)
  const [country, setCountry] = useState('')
  const [stage, setStage] = useState<Stage>('form')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ post: Post; note: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    locate().then((c) => {
      if (!alive) return
      setCoords(c)
      setLocating(false)
    })
    return () => {
      alive = false
    }
  }, [])

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const place = coords ?? COUNTRIES.find((c) => c.name === country) ?? null
  const allUsed = firstFree === null
  const isVoice = category === 'voice'
  const canSend = !!category && !!(isVoice ? clip : file) && !!place && stage === 'form'

  const send = async () => {
    if (!category || !place) return
    setStage('sending')
    setError(null)

    if (category === 'voice') {
      if (!clip) return
      setStatus('Uploading…')
      const type = clip.type.split(';')[0] || 'audio/webm'
      const path = `${userId}/${crypto.randomUUID()}.${clipExtension(type)}`
      const up = await supabase.storage.from('voices').upload(path, clip, { contentType: type })
      if (up.error) {
        setError('Could not upload the recording. Try again.')
        setStage('form')
        return
      }
      const saved = await supabase.rpc('submit_voice', {
        p_lat: place.lat,
        p_lng: place.lng,
        p_audio_path: path,
      })
      if (saved.error || !saved.data) {
        setError(saved.error?.message ?? 'Could not save your clip. Try again.')
        setStage('form')
        return
      }
      const post = saved.data as Post
      setResult({ post, note: `Your voice is on the map for ${language.name}.` })
      setStage('done')
      onPosted(post)
      return
    }
    if (!file) return
    let photoPath: string | null = null
    let uploadFailed = false
    try {
      setStatus('Preparing photo…')
      const blob = await resizeToJpeg(file)
      setStatus('Uploading…')
      const path = `${userId}/${crypto.randomUUID()}.jpg`
      const { error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, blob, { contentType: 'image/jpeg' })
      if (upErr) throw upErr
      photoPath = path
    } catch {
      uploadFailed = true
    }

    setStatus('Checking and scoring…')
    const { data, error: fnErr } = await supabase.functions.invoke<SubmitResult>('submit-post', {
      body: { category, lat: place.lat, lng: place.lng, photo_path: photoPath },
    })

    let message: string | null = null
    if (fnErr) {
      message = 'Could not reach the server. Check your connection and try again.'
      const ctx = (fnErr as { context?: Response }).context
      if (ctx && typeof ctx.json === 'function') {
        try {
          const body = (await ctx.json()) as SubmitResult
          if (body.error) message = body.error
        } catch {
          // keep the generic message
        }
      }
    } else if (data?.error) {
      message = data.error
    }

    if (message || !data?.post) {
      setError(message ?? 'Something went wrong. Try again.')
      setStage('form')
      return
    }

    const note = uploadFailed
      ? 'The photo could not be uploaded, so your point counts without it.'
      : data.verified
        ? data.post.label
          ? `Spotted: ${data.post.label}.`
          : 'Photo checked.'
        : 'Your point counts. The photo stays hidden because it could not be checked right now.'
    setResult({ post: data.post, note })
    setStage('done')
    onPosted(data.post)
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Post for your language"
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              Post for <span style={{ color: language.color }}>{language.name}</span>
            </h2>
            <p className="mt-1 text-sm text-muted">
              Four photos and one voice clip. Each post is one point.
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

        {stage === 'done' && result ? (
          <div className="mt-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-saffron/15 text-saffron">
              <CategoryIcon category={result.post.category} size={26} />
            </div>
            <p className="mt-3 text-base font-semibold">+1 for {language.name}</p>
            <p className="mt-1 text-sm text-muted">{result.note}</p>
            <button
              onClick={onClose}
              className="mt-6 w-full rounded-lg bg-saffron px-4 py-2.5 text-sm font-semibold text-onaccent"
            >
              Watch it land
            </button>
          </div>
        ) : allUsed ? (
          <p className="mt-6 rounded-lg border border-line p-4 text-sm text-muted">
            You have posted in every category. Share the link so more{' '}
            {language.name} speakers join.
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-5 gap-1.5">
              {CATEGORIES.map((c) => {
                const taken = used.has(c)
                return (
                  <button
                    key={c}
                    disabled={taken || stage !== 'form'}
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                    className={`rounded-xl border px-1 py-3 text-center text-xs font-medium ${
                      category === c
                        ? 'border-saffron bg-saffron/10 text-fg'
                        : 'border-line text-muted hover:text-fg'
                    } disabled:opacity-35`}
                  >
                    <div className="flex justify-center">
                      <CategoryIcon category={c} size={22} />
                    </div>
                    <div className="mt-1">{taken ? 'Done' : CATEGORY_LABEL[c]}</div>
                  </button>
                )
              })}
            </div>

            {isVoice ? (
              <VoiceRecorder disabled={stage !== 'form'} onChange={setClip} />
            ) : (
              <>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null)
                    setError(null)
                  }}
                />
                <button
                  onClick={() => inputRef.current?.click()}
                  disabled={stage !== 'form'}
                  className="mt-4 flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-ink text-sm text-muted hover:border-saffron"
                >
                  {preview ? (
                    <img src={preview} alt="Your photo" className="h-full w-full object-cover" />
                  ) : (
                    <span>Tap to take or choose a photo</span>
                  )}
                </button>
              </>
            )}

            <div className="mt-4 text-sm">
              {locating ? (
                <p className="text-muted">Finding your location…</p>
              ) : coords ? (
                <p className="text-muted">
                  Posting from {coords.lat.toFixed(1)}°, {coords.lng.toFixed(1)}° (rounded to
                  your city area).
                </p>
              ) : (
                <label className="block">
                  <span className="text-muted">Location is off. Where are you posting from?</span>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-saffron"
                  >
                    <option value="">Choose a country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </p>
            )}

            <button
              onClick={send}
              disabled={!canSend}
              className="mt-5 w-full rounded-lg bg-saffron px-4 py-2.5 text-sm font-semibold text-onaccent disabled:opacity-40"
            >
              {stage === 'sending' ? status : 'Post it'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
