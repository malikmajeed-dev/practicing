import { useEffect, useMemo, useRef, useState } from 'react'
import Globe, { type GlobeMethods } from 'react-globe.gl'
import { MeshBasicMaterial } from 'three'
import type { Language, Post } from '../types'

/** How one design draws the globe. */
export interface GlobeStyle {
  /** A photo texture, or flat land drawn as hexagons on a plain sphere. */
  surface:
    | { kind: 'photo'; image: string; bump?: string }
    | { kind: 'hex'; sphere: string; land: string }
  /** Atmosphere glow colour, or null for none. */
  atmosphere: string | null
  /** One colour for every dot and arc, or null to use each language's colour. */
  mono: string | null
  labelColor: string
  /** How many of the leading languages get a text label. */
  labels: number
}

interface Props {
  style: GlobeStyle
  languages: Language[]
  posts: Post[]
  points: Record<number, number>
  freshIds: Set<string>
  selectedId: number | null
  myLanguageId: number | null
  onSelect: (id: number) => void
}

interface Arc {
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

interface Feature {
  properties: { ISO_A2: string }
}

const MAX_ARCS = 60

function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('hsl(')) return color.replace('hsl(', 'hsla(').replace(')', `, ${alpha})`)
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const n = parseInt(color.slice(1), 16)
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
  }
  return color
}

let countriesCache: Promise<Feature[]> | null = null
function loadCountries(): Promise<Feature[]> {
  countriesCache ??= fetch('/countries.geojson')
    .then((r) => r.json())
    .then((d: { features: Feature[] }) => d.features.filter((f) => f.properties.ISO_A2 !== 'AQ'))
    .catch(() => [])
  return countriesCache
}

export function GlobeView({
  style,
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
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [countries, setCountries] = useState<Feature[]>([])
  const isHex = style.surface.kind === 'hex'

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

  useEffect(() => {
    if (!isHex) return
    let alive = true
    void loadCountries().then((f) => {
      if (alive) setCountries(f)
    })
    return () => {
      alive = false
    }
  }, [isHex])

  const sphereColor = style.surface.kind === 'hex' ? style.surface.sphere : null
  const material = useMemo(
    () => (sphereColor ? new MeshBasicMaterial({ color: sphereColor }) : undefined),
    [sphereColor],
  )
  useEffect(() => () => material?.dispose(), [material])

  const byId = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages])
  const colorOf = (l: Language) => style.mono ?? l.color

  const arcs = useMemo<Arc[]>(() => {
    const out: Arc[] = []
    for (const p of posts.slice(0, MAX_ARCS)) {
      const lang = byId.get(p.language_id)
      if (!lang) continue
      const fresh = freshIds.has(p.id)
      const base = style.mono ?? lang.color
      out.push({
        startLat: p.lat,
        startLng: p.lng,
        endLat: lang.hq_lat,
        endLng: lang.hq_lng,
        color: fresh ? base : withAlpha(base, 0.3),
        fresh,
      })
    }
    return out
  }, [posts, byId, freshIds, style.mono])

  const rings = useMemo<Ring[]>(() => {
    const out: Ring[] = []
    for (const p of posts) {
      if (!freshIds.has(p.id)) continue
      const lang = byId.get(p.language_id)
      if (lang) out.push({ lat: lang.hq_lat, lng: lang.hq_lng, color: style.mono ?? lang.color })
    }
    return out
  }, [posts, byId, freshIds, style.mono])

  // Label only the leaders, plus the visitor's language and the selected one.
  const labelled = useMemo(() => {
    const leaders = [...languages]
      .filter((l) => (points[l.id] ?? 0) > 0)
      .sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0))
      .slice(0, size.w < 520 ? Math.min(5, style.labels) : style.labels)
    const ids = new Set(leaders.map((l) => l.id))
    for (const id of [myLanguageId, selectedId]) {
      const extra = id != null ? byId.get(id) : undefined
      if (extra && !ids.has(extra.id)) leaders.push(extra)
    }
    return leaders
  }, [languages, points, myLanguageId, selectedId, byId, style.labels, size.w])

  const altitude = (l: Language) => 0.008 + Math.min(0.3, Math.log2(1 + (points[l.id] ?? 0)) * 0.028)

  const onReady = () => {
    const g = globeRef.current
    if (!g) return
    const controls = g.controls()
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.35
    controls.addEventListener('start', () => {
      controls.autoRotate = false
    })
    g.pointOfView({ lat: 25, lng: 60, altitude: 2.2 }, 0)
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
          globeImageUrl={style.surface.kind === 'photo' ? style.surface.image : null}
          bumpImageUrl={style.surface.kind === 'photo' ? (style.surface.bump ?? null) : null}
          globeMaterial={material}
          showAtmosphere={style.atmosphere !== null}
          atmosphereColor={style.atmosphere ?? '#ffffff'}
          atmosphereAltitude={0.14}
          hexPolygonsData={isHex ? countries : []}
          hexPolygonResolution={3}
          hexPolygonMargin={0.45}
          hexPolygonUseDots
          hexPolygonColor={() => (style.surface.kind === 'hex' ? style.surface.land : '#000')}
          pointsData={languages}
          pointLat={(d) => (d as Language).hq_lat}
          pointLng={(d) => (d as Language).hq_lng}
          pointColor={(d) => colorOf(d as Language)}
          pointAltitude={(d) => altitude(d as Language)}
          pointRadius={(d) => ((d as Language).id === selectedId ? 0.7 : 0.38)}
          pointLabel={(d) => {
            const l = d as Language
            const pts = points[l.id] ?? 0
            return `<div style="background:#111;border-radius:4px;padding:5px 9px;font:12px system-ui;color:#fff"><b>${l.name}</b> · ${l.hq_name} · ${pts} ${pts === 1 ? 'point' : 'points'}</div>`
          }}
          onPointClick={(d) => onSelect((d as Language).id)}
          pointsTransitionDuration={600}
          labelsData={labelled}
          labelLat={(d) => (d as Language).hq_lat}
          labelLng={(d) => (d as Language).hq_lng}
          labelText={(d) => (d as Language).name}
          labelColor={() => style.labelColor}
          labelSize={0.85}
          labelDotRadius={0}
          labelAltitude={(d) => altitude(d as Language) + 0.02}
          labelResolution={2}
          onLabelClick={(d) => onSelect((d as Language).id)}
          arcsData={arcs}
          arcColor={(d: object) => (d as Arc).color}
          arcStroke={(d: object) => ((d as Arc).fresh ? 1 : 0.2)}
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
