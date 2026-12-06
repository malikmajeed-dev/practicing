import { useEffect, useRef, useState } from 'react'
import { Mic, RotateCcw, Square } from 'lucide-react'

export const MAX_SECONDS = 5

// AAC in MP4 plays in every browser, so prefer it; Firefox only records WebM or Ogg.
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']

export function pickFormat(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  return FORMATS.find((f) => MediaRecorder.isTypeSupported(f)) ?? null
}

/** File extension for a recorded clip's type. */
export function clipExtension(type: string): string {
  if (type.startsWith('audio/mp4')) return 'm4a'
  return type.startsWith('audio/ogg') ? 'ogg' : 'webm'
}

interface Props {
  disabled: boolean
  onChange: (clip: Blob | null) => void
}

/** Records up to five seconds from the microphone and lets the speaker hear it back. */
export function VoiceRecorder({ disabled, onChange }: Props) {
  const [state, setState] = useState<'idle' | 'recording' | 'done'>('idle')
  const [left, setLeft] = useState(MAX_SECONDS)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      window.clearInterval(timer.current)
      if (recorder.current?.state === 'recording') recorder.current.stop()
    },
    [],
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  const stop = () => {
    window.clearInterval(timer.current)
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  const start = async () => {
    setError(null)
    const format = pickFormat()
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot record audio. Post a photo instead.')
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setError('The microphone is blocked. Allow it in your browser settings and try again.')
      return
    }
    const chunks: Blob[] = []
    const rec = new MediaRecorder(stream, { mimeType: format, audioBitsPerSecond: 64_000 })
    recorder.current = rec
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    rec.onstop = () => {
      for (const track of stream.getTracks()) track.stop()
      const clip = new Blob(chunks, { type: rec.mimeType || format })
      setUrl(URL.createObjectURL(clip))
      setState('done')
      onChange(clip)
    }
    rec.start()
    setState('recording')
    setLeft(MAX_SECONDS)
    const startedAt = Date.now()
    timer.current = window.setInterval(() => {
      const remaining = MAX_SECONDS - (Date.now() - startedAt) / 1000
      setLeft(Math.max(0, Math.ceil(remaining)))
      if (remaining <= 0) stop()
    }, 200)
  }

  const reset = () => {
    setUrl(null)
    setState('idle')
    onChange(null)
  }

  return (
    <div className="mt-4 flex h-44 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-ink px-4 text-center text-sm">
      {state === 'idle' && (
        <>
          <button
            onClick={start}
            disabled={disabled}
            aria-label="Start recording"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-saffron text-onaccent disabled:opacity-40"
          >
            <Mic size={24} />
          </button>
          <p className="text-muted">
            Say a greeting or a proverb in your language. Up to {MAX_SECONDS} seconds.
          </p>
        </>
      )}
      {state === 'recording' && (
        <>
          <button
            onClick={stop}
            aria-label="Stop recording"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white"
          >
            <Square size={20} fill="currentColor" />
          </button>
          <p aria-live="polite">Recording… {left}s left</p>
        </>
      )}
      {state === 'done' && url && (
        <>
          <audio src={url} controls className="w-full max-w-xs" />
          <button
            onClick={reset}
            disabled={disabled}
            className="flex items-center gap-1.5 text-xs text-muted hover:text-fg disabled:opacity-40"
          >
            <RotateCcw size={13} /> Record again
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  )
}
