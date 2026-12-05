/** The address phones should open. Set VITE_PUBLIC_URL once the site is deployed. */
export function joinUrl(): string {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined
  return configured && configured.length > 0 ? configured : window.location.origin
}

export function isLocalUrl(url: string): boolean {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])/.test(url)
}

/** Opens the system share sheet, or copies the link. Returns true when copied. */
export async function shareLink(): Promise<boolean> {
  const url = joinUrl()
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Boli', text: 'Put your mother tongue on the map.', url })
      return false
    }
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    // The visitor dismissed the share sheet, or the clipboard is blocked.
    return false
  }
}
