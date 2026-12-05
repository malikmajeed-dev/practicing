import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** The address phones should open. Set VITE_PUBLIC_URL once the site is deployed. */
export function joinUrl(): string {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined
  return configured && configured.length > 0 ? configured : window.location.origin
}

export function QrCard() {
  const url = joinUrl()
  const [src, setSrc] = useState<string | null>(null)
  const isLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])/.test(url)

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, {
      margin: 1,
      width: 264,
      color: { dark: '#0b0d14', light: '#ffffff' },
    })
      .then((data) => {
        if (alive) setSrc(data)
      })
      .catch(() => {
        if (alive) setSrc(null)
      })
    return () => {
      alive = false
    }
  }, [url])

  if (!src) return null

  return (
    <div className="rounded-xl border border-line bg-panel/90 p-2.5 backdrop-blur">
      <img
        src={src}
        alt={`QR code that opens ${url}`}
        width={132}
        height={132}
        className="rounded-md"
      />
      <p className="mt-2 text-center text-xs font-semibold">Scan to join</p>
      <p className="mt-0.5 max-w-[132px] text-center text-[10px] leading-tight text-muted">
        {isLocal ? 'Local address: works on phones only after deploy' : url.replace(/^https?:\/\//, '')}
      </p>
    </div>
  )
}
