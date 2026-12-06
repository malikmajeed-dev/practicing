import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

/** A round play button for one short voice clip. */
export function PlayButton({ src, label, size = 48 }: { src: string; label: string; size?: number }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => () => audio.current?.pause(), [])

  const toggle = () => {
    if (!audio.current) {
      const a = new Audio(src)
      a.onended = () => setPlaying(false)
      a.onpause = () => setPlaying(false)
      a.onerror = () => setFailed(true)
      audio.current = a
    }
    if (playing) {
      audio.current.pause()
      return
    }
    audio.current.currentTime = 0
    void audio.current.play().then(
      () => setPlaying(true),
      () => setFailed(true),
    )
  }

  if (failed) return <span className="px-2 text-center text-xs text-muted">This clip can't play in this browser.</span>
  return (
    <button
      onClick={toggle}
      aria-label={playing ? `Pause ${label}` : `Play ${label}`}
      style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-full bg-saffron text-onaccent hover:brightness-110"
    >
      {playing ? <Pause size={size * 0.4} fill="currentColor" /> : <Play size={size * 0.4} fill="currentColor" />}
    </button>
  )
}
