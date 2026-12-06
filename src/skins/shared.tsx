import { useEffect, useState } from 'react'
import { shareLink } from '../lib/share'

/** A clock that ticks every 20 seconds, for "3m ago" labels. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 20_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

export function useShare(): { share: () => void; copied: boolean } {
  const [copied, setCopied] = useState(false)
  const share = () => {
    void shareLink().then((didCopy) => {
      if (!didCopy) return
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }
  return { share, copied }
}
