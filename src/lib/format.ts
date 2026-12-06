const compactFormat = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** 950 -> "950", 10000 -> "10K", 1250000 -> "1.3M". */
export function compact(n: number): string {
  return compactFormat.format(n)
}

export function timeAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return 'now'
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

/** Shown instead of a name: everyone stays anonymous. */
export function aliasOf(userId: string): string {
  return `Anonymous #${userId.slice(0, 4).toUpperCase()}`
}
