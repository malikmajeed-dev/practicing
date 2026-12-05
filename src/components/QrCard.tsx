import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { isLocalUrl, joinUrl } from '../lib/share'

interface Props {
  size?: number
  className?: string
}

/** A scannable join code. Always dark on white so phone cameras can read it. */
export function QrCode({ size = 120, className = '' }: Props) {
  const url = joinUrl()
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: size * 2, color: { dark: '#000000', light: '#ffffff' } })
      .then((data) => {
        if (alive) setSrc(data)
      })
      .catch(() => {
        if (alive) setSrc(null)
      })
    return () => {
      alive = false
    }
  }, [url, size])

  if (!src) return <div style={{ width: size, height: size }} className={className} />
  return (
    <img
      src={src}
      alt={`QR code that opens ${url}`}
      width={size}
      height={size}
      className={className}
    />
  )
}

/** Short caption for under the code. */
export function QrCaption() {
  const url = joinUrl()
  return <>{isLocalUrl(url) ? 'Local address: phones need the deployed link' : url.replace(/^https?:\/\//, '')}</>
}
