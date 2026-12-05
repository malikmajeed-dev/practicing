import { useEffect, useMemo, useRef, useState } from 'react'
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

const MAX_ARCS = 250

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
  const [size, setSize] = useState({ w: 0, h: 0 })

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
        color: lang.color,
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

  const labelled = useMemo(
    () =>
      languages.filter(
        (l) => (points[l.id] ?? 0) > 0 || l.id === myLanguageId || l.id === selectedId,
      ),
    [languages, points, myLanguageId, selectedId],
  )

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
          pointsData={languages}
          pointLat={(d) => (d as Language).hq_lat}
          pointLng={(d) => (d as Language).hq_lng}
          pointColor={(d) => (d as Language).color}
          pointAltitude={(d) => 0.01 + Math.min(0.5, Math.log2(1 + (points[(d as Language).id] ?? 0)) * 0.06)}
          pointRadius={(d) => ((d as Language).id === selectedId ? 0.75 : 0.42)}
          pointLabel={(d) => {
            const l = d as Language
            return `<div style="background:#12151f;border:1px solid #232838;border-radius:8px;padding:6px 10px;font-size:12px;color:#f2f4f8"><b>${l.name}</b> · ${l.hq_name}<br/><span style="color:#8b93a7">${points[l.id] ?? 0} points</span></div>`
          }}
          onPointClick={(d) => onSelect((d as Language).id)}
          pointsTransitionDuration={600}
          labelsData={labelled}
          labelLat={(d) => (d as Language).hq_lat}
          labelLng={(d) => (d as Language).hq_lng}
          labelText={(d) => (d as Language).name}
          labelColor={() => 'rgba(242,244,248,0.9)'}
          labelSize={0.9}
          labelDotRadius={0}
          labelAltitude={(d) => 0.03 + Math.min(0.5, Math.log2(1 + (points[(d as Language).id] ?? 0)) * 0.06)}
          labelResolution={2}
          onLabelClick={(d) => onSelect((d as Language).id)}
          arcsData={arcs}
          arcColor={(d: object) => (d as Arc).color}
          arcStroke={(d: object) => ((d as Arc).fresh ? 0.9 : 0.25)}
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
