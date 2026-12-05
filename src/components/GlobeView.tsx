import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Globe, { type GlobeMethods } from 'react-globe.gl'
import type { Language, Post } from '../types'

interface Props {
  languages: Language[]
  posts: Post[]
  points: Record<number, number>
  freshIds: Set<string>
  selectedId: number | null
  myLanguageId: number | null
  onSelect: (id: number) => void
}

interface Arc {
  id: string
  startLat: number
  startLng: number
  endLat: number
  endLng: number
  color: string
  fresh: boolean
}

interface Ring {
  lat: number
  lng: number
  color: string
}

const MAX_ARCS = 80

/** Older arcs fade back so the newest ones and the globe stay readable. */
function faded(color: string): string {
  return color.startsWith('hsl(') ? color.replace('hsl(', 'hsla(').replace(')', ', 0.35)') : color
}

/**
 * Each language is drawn at its headquarters as its own name in its own
 * script. Idle languages are small and dim; scoring languages become a
 * pill that grows with their points.
 */
function paintMarker(
  root: HTMLElement,
  lang: Language,
  pts: number,
  selected: boolean,
  mine: boolean,
  compact: boolean,
) {
  const inner = root.firstElementChild as HTMLElement
  const name = inner.children[0] as HTMLElement
  const count = inner.children[1] as HTMLElement
  const active = pts > 0
  const scale = compact ? 0.72 : 1
  const size = (active ? Math.min(20, 12 + Math.log2(1 + pts) * 1.6) : 10) * scale

  name.style.fontSize = `${size}px`
  name.style.color = active || selected || mine ? '#ffffff' : lang.color
  count.textContent = active ? String(pts) : ''
  count.style.display = active ? 'inline-block' : 'none'
  count.style.fontSize = `${11 * scale}px`
  // On small screens idle languages would bury the globe, so hide them.
  root.style.display = compact && !active && !selected && !mine ? 'none' : ''
  count.style.background = lang.color

  inner.style.opacity = active || selected || mine ? '1' : '0.6'
  inner.style.padding = active || selected || mine ? (compact ? '1px 6px' : '3px 8px') : '0'
  inner.style.background = active || selected || mine ? 'rgba(11,13,20,0.82)' : 'transparent'
  inner.style.border =
    active || selected || mine
      ? `${selected ? 2 : 1}px solid ${selected ? '#ffffff' : lang.color}`
      : '0'
  inner.style.boxShadow = mine ? `0 0 14px ${lang.color}` : 'none'
  root.style.zIndex = selected ? '3' : active ? '2' : '1'
  root.title = `${lang.name} · ${lang.hq_name} · ${pts} ${pts === 1 ? 'point' : 'points'}`
}

export function GlobeView({
  languages,
  posts,
  points,
  freshIds,
  selectedId,
  myLanguageId,
  onSelect,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const markers = useRef(new Map<number, HTMLElement>())
  const onSelectRef = useRef(onSelect)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ w: Math.round(width), h: Math.round(height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const byId = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages])

  const markerFor = useCallback((d: object) => {
    const lang = d as Language
    const existing = markers.current.get(lang.id)
    if (existing) return existing

    const root = document.createElement('div')
    root.style.pointerEvents = 'auto'
    root.style.cursor = 'pointer'
    root.style.transition = 'opacity 200ms'
    root.setAttribute('role', 'button')
    root.setAttribute('aria-label', `${lang.name}, headquarters ${lang.hq_name}`)

    const inner = document.createElement('div')
    inner.style.display = 'flex'
    inner.style.alignItems = 'center'
    inner.style.gap = '6px'
    inner.style.borderRadius = '999px'
    inner.style.whiteSpace = 'nowrap'
    inner.style.lineHeight = '1.5'
    inner.style.textShadow = '0 1px 3px rgba(0,0,0,0.9)'
    inner.style.transition = 'all 300ms'

    const name = document.createElement('span')
    name.textContent = lang.native_name
    name.style.fontWeight = '600'

    const count = document.createElement('span')
    count.style.borderRadius = '999px'
    count.style.padding = '0 6px'
    count.style.fontSize = '11px'
    count.style.fontWeight = '700'
    count.style.color = '#0b0d14'
    count.style.textShadow = 'none'

    inner.append(name, count)
    root.append(inner)
    root.addEventListener('click', () => onSelectRef.current(lang.id))
    paintMarker(root, lang, 0, false, false, false)
    markers.current.set(lang.id, root)
    return root
  }, [])

  // Markers are plain DOM nodes owned by the globe, so repaint them by hand.
  useEffect(() => {
    for (const lang of languages) {
      const el = markers.current.get(lang.id)
      if (el) {
        paintMarker(
          el,
          lang,
          points[lang.id] ?? 0,
          lang.id === selectedId,
          lang.id === myLanguageId,
          size.w < 520,
        )
      }
    }
  }, [languages, points, selectedId, myLanguageId, size])

  const arcs = useMemo<Arc[]>(() => {
    const out: Arc[] = []
    for (const p of posts.slice(0, MAX_ARCS)) {
      const lang = byId.get(p.language_id)
      if (!lang) continue
      out.push({
        id: p.id,
        startLat: p.lat,
        startLng: p.lng,
        endLat: lang.hq_lat,
        endLng: lang.hq_lng,
        color: freshIds.has(p.id) ? lang.color : faded(lang.color),
        fresh: freshIds.has(p.id),
      })
    }
    return out
  }, [posts, byId, freshIds])

  const rings = useMemo<Ring[]>(() => {
    const out: Ring[] = []
    for (const p of posts) {
      if (!freshIds.has(p.id)) continue
      const lang = byId.get(p.language_id)
      if (lang) out.push({ lat: lang.hq_lat, lng: lang.hq_lng, color: lang.color })
    }
    return out
  }, [posts, byId, freshIds])

  const onReady = () => {
    const g = globeRef.current
    if (!g) return
    const controls = g.controls()
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.35
    controls.addEventListener('start', () => {
      controls.autoRotate = false
    })
    g.pointOfView({ lat: 25, lng: 60, altitude: 2.3 }, 0)
  }

  useEffect(() => {
    if (selectedId == null) return
    const lang = byId.get(selectedId)
    const g = globeRef.current
    if (!lang || !g) return
    g.controls().autoRotate = false
    g.pointOfView({ lat: lang.hq_lat, lng: lang.hq_lng, altitude: 1.6 }, 900)
  }, [selectedId, byId])

  return (
    <div ref={wrapRef} className="h-full w-full">
      {size.w > 0 && size.h > 0 && (
        <Globe
          ref={globeRef}
          width={size.w}
          height={size.h}
          onGlobeReady={onReady}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="/earth-night.jpg"
          bumpImageUrl="/earth-topology.png"
          atmosphereColor="#f5b041"
          atmosphereAltitude={0.16}
          htmlElementsData={languages}
          htmlLat={(d) => (d as Language).hq_lat}
          htmlLng={(d) => (d as Language).hq_lng}
          htmlAltitude={0.012}
          htmlElement={markerFor}
          htmlElementVisibilityModifier={(el, visible) => {
            el.style.opacity = visible ? '1' : '0'
            el.style.pointerEvents = visible ? 'auto' : 'none'
          }}
          arcsData={arcs}
          arcColor={(d: object) => (d as Arc).color}
          arcStroke={(d: object) => ((d as Arc).fresh ? 1 : 0.18)}
          arcAltitudeAutoScale={0.4}
          arcDashLength={0.5}
          arcDashGap={0.25}
          arcDashAnimateTime={(d: object) => ((d as Arc).fresh ? 1200 : 5000)}
          arcsTransitionDuration={0}
          ringsData={rings}
          ringColor={(d: object) => () => (d as Ring).color}
          ringMaxRadius={6}
          ringPropagationSpeed={3}
          ringRepeatPeriod={700}
        />
      )}
    </div>
  )
}
