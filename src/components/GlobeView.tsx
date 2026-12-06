import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import Globe, { type GlobeMethods } from 'react-globe.gl'
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three'
import type { Country } from '../lib/geo'
import type { Language, Post } from '../types'

interface Props {
  languages: Language[]
  posts: Post[]
  points: Record<number, number>
  freshIds: Set<string>
  selectedId: number | null
  myLanguageId: number | null
  /** The country being filtered to, with its languages. */
  country: Country | null
  countryLangIds: Set<number> | null
  /** Places the selected language was posted from. */
  spots: Spot[]
  onSelect: (id: number) => void
}

export interface Spot {
  lat: number
  lng: number
  count: number
  color: string
  /** Set on one spot per country: the country's name and its total, shown as a callout. */
  name?: string
  total?: number
}

/** Something on the map that gets a name on a leader line. */
interface Mark {
  key: string
  name: string
  color: string
  value: number
  lat: number
  lng: number
  /** Opens this language when the name is clicked. */
  languageId?: number
}

interface Ring {
  lat: number
  lng: number
  color: string
}

interface Flight {
  mesh: Mesh
  from: Vector3
  to: Vector3
  angle: number
  peak: number
  start: number
}

const FLIGHT_MS = 3400
const LABEL_COLOR = 'rgba(242,244,248,0.92)'
const BRIGHT = '#ffffff'
const BORDER = '#f5b041'
/** How many languages get a name at once. */
const NAMES = 10
const FOCUS_NAMES = 14

function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('hsl(')) return color.replace('hsl(', 'hsla(').replace(')', `, ${alpha})`)
  return color
}

/** A folded paper dart, nose along +Z so `lookAt` points it where it is going. */
function paperPlaneGeometry(): BufferGeometry {
  const nose = [0, 0, 1.2]
  const left = [-0.75, 0.12, -1]
  const right = [0.75, 0.12, -1]
  const spine = [0, 0, -0.7]
  const keel = [0, -0.4, -1]
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [...nose, ...left, ...spine, ...nose, ...spine, ...right, ...nose, ...spine, ...keel],
      3,
    ),
  )
  return g
}

export function GlobeView({
  languages,
  posts,
  points,
  freshIds,
  selectedId,
  myLanguageId,
  country,
  countryLangIds,
  spots,
  onSelect,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const flights = useRef<Flight[]>([])
  const flown = useRef(new Set<string>())
  const focused = useRef(false)
  const [ready, setReady] = useState(false)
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

  // The languages in focus: the selected one, else the filtered country's. Null means all.
  const focus = useMemo(() => {
    if (selectedId != null) return new Set([selectedId])
    return countryLangIds
  }, [selectedId, countryLangIds])

  // Which languages get their name written beside the dot.
  const named = useMemo(() => {
    const byPoints = (a: Language, b: Language) => (points[b.id] ?? 0) - (points[a.id] ?? 0)
    if (focus) {
      return new Set(
        languages
          .filter((l) => focus.has(l.id))
          .sort(byPoints)
          .slice(0, FOCUS_NAMES)
          .map((l) => l.id),
      )
    }
    const ids = new Set(
      languages
        .filter((l) => (points[l.id] ?? 0) > 0)
        .sort(byPoints)
        .slice(0, size.w < 520 ? 5 : NAMES)
        .map((l) => l.id),
    )
    if (myLanguageId != null) ids.add(myLanguageId)
    return ids
  }, [languages, points, myLanguageId, focus, size.w])

  // Paper planes: one per new post, flying from the poster to the language's origin.
  useEffect(() => {
    if (!ready) return
    const globe = globeRef.current
    if (!globe) return
    const layer = new Group()
    globe.scene().add(layer)
    const geometry = paperPlaneGeometry()
    const radius = globe.getGlobeRadius()
    const ahead = new Vector3()
    let raf = 0
    const el = wrapRef.current

    const at = (f: Flight, t: number, out: Vector3) => {
      const s = Math.sin(f.angle)
      const a = Math.sin((1 - t) * f.angle) / s
      const c = Math.sin(t * f.angle) / s
      out
        .set(f.from.x * a + f.to.x * c, f.from.y * a + f.to.y * c, f.from.z * a + f.to.z * c)
        .normalize()
        .multiplyScalar(radius * (1.02 + f.peak * Math.sin(Math.PI * t)))
    }

    const tick = (now: number) => {
      for (let i = flights.current.length - 1; i >= 0; i--) {
        const f = flights.current[i]
        const t = (now - f.start) / FLIGHT_MS
        if (t >= 1) {
          layer.remove(f.mesh)
          ;(f.mesh.material as MeshBasicMaterial).dispose()
          flights.current.splice(i, 1)
          if (el) el.dataset.flights = String(flights.current.length)
          continue
        }
        // Ease in and out so the plane lifts off and lands gently.
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
        at(f, e, f.mesh.position)
        at(f, Math.min(1, e + 0.02), ahead)
        f.mesh.up.copy(f.mesh.position).normalize()
        f.mesh.lookAt(ahead)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    const launch = (e: Event) => {
      const { from, to, color } = (e as CustomEvent<{ from: Vector3; to: Vector3; color: string }>).detail
      const angle = from.angleTo(to)
      if (angle < 0.01) return
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide }))
      mesh.scale.setScalar(5)
      layer.add(mesh)
      flights.current.push({ mesh, from, to, angle, peak: 0.08 + angle * 0.1, start: performance.now() })
      if (el) el.dataset.flights = String(flights.current.length)
    }
    el?.addEventListener('boli-launch', launch)

    return () => {
      cancelAnimationFrame(raf)
      el?.removeEventListener('boli-launch', launch)
      for (const f of flights.current) (f.mesh.material as MeshBasicMaterial).dispose()
      flights.current = []
      globe.scene().remove(layer)
      geometry.dispose()
    }
  }, [ready])

  useEffect(() => {
    const globe = globeRef.current
    if (!ready || !globe || freshIds.size === 0) return
    for (const p of posts) {
      if (!freshIds.has(p.id) || flown.current.has(p.id)) continue
      const lang = byId.get(p.language_id)
      if (!lang) continue
      flown.current.add(p.id)
      const a = globe.getCoords(p.lat, p.lng, 0)
      const c = globe.getCoords(lang.hq_lat, lang.hq_lng, 0)
      wrapRef.current?.dispatchEvent(
        new CustomEvent('boli-launch', {
          detail: {
            from: new Vector3(a.x, a.y, a.z).normalize(),
            to: new Vector3(c.x, c.y, c.z).normalize(),
            color: lang.color,
          },
        }),
      )
    }
  }, [posts, freshIds, byId, ready])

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
    g.pointOfView({ lat: 25, lng: 60, altitude: 2.2 }, 0)
    setReady(true)
  }

  // Turn to the selected language, else to the filtered country.
  useEffect(() => {
    const g = globeRef.current
    if (!g || !ready) return
    const lang = selectedId != null ? byId.get(selectedId) : null
    if (lang) {
      g.controls().autoRotate = false
      // Stay wide enough to see where around the world it was posted from.
      g.pointOfView({ lat: lang.hq_lat, lng: lang.hq_lng, altitude: 2 }, 900)
      focused.current = true
    } else if (country) {
      g.controls().autoRotate = false
      const altitude = Math.min(2, Math.max(0.7, country.span / 24))
      g.pointOfView({ lat: country.lat, lng: country.lng, altitude }, 900)
      focused.current = true
    } else if (focused.current) {
      // The view was cleared: pull back to the whole world and turn again.
      focused.current = false
      const { lat, lng } = g.pointOfView()
      g.pointOfView({ lat, lng, altitude: 2.2 }, 900)
      g.controls().autoRotate = true
    }
  }, [selectedId, country, byId, ready])

  const borders = useMemo(() => (country ? [country.feature] : []), [country])
  // In a country view the names move off the map into callouts with leader lines.
  const callouts = country != null && selectedId == null
  const marks = useMemo<Mark[]>(() => {
    if (callouts && countryLangIds) {
      return languages
        .filter((l) => countryLangIds.has(l.id))
        .map((l) => ({
          key: `l${l.id}`,
          name: l.name,
          color: l.color,
          value: points[l.id] ?? 0,
          lat: l.hq_lat,
          lng: l.hq_lng,
          languageId: l.id,
        }))
    }
    // A selected language: name each country it was posted from.
    if (selectedId != null) {
      return spots
        .filter((s) => s.name)
        .map((s) => ({
          key: `s${s.lat},${s.lng}`,
          name: s.name as string,
          color: s.color,
          value: s.total ?? s.count,
          lat: s.lat,
          lng: s.lng,
        }))
    }
    return []
  }, [callouts, countryLangIds, languages, points, selectedId, spots])
  const countryAltitude = country ? Math.min(2, Math.max(0.7, country.span / 24)) : null
  // Marks are sized in map units, so shrink them when the camera moves in close.
  const zoom = selectedId != null ? 0.9 : countryAltitude ? Math.max(0.3, countryAltitude / 2.2) : 1

  return (
    <div ref={wrapRef} className="relative h-full w-full">
      {size.w > 0 && size.h > 0 && (
        <Globe
          ref={globeRef}
          width={size.w}
          height={size.h}
          onGlobeReady={onReady}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="/earth-night.jpg"
          bumpImageUrl="/earth-topology.png"
          atmosphereColor="#7aa2ff"
          atmosphereAltitude={0.14}
          polygonsData={borders}
          polygonCapColor={() => 'rgba(245,176,65,0.18)'}
          polygonSideColor={() => 'rgba(0,0,0,0)'}
          polygonStrokeColor={() => BORDER}
          polygonAltitude={0.006}
          polygonsTransitionDuration={0}
          labelsData={languages}
          labelLat={(d) => (d as Language).hq_lat}
          labelLng={(d) => (d as Language).hq_lng}
          labelText={(d) => (!callouts && named.has((d as Language).id) ? (d as Language).name : '')}
          labelColor={(d) => {
            const l = d as Language
            if (focus) return focus.has(l.id) ? (callouts ? l.color : BRIGHT) : withAlpha(l.color, 0.16)
            if (named.has(l.id)) return LABEL_COLOR
            return (points[l.id] ?? 0) > 0 ? l.color : withAlpha(l.color, 0.45)
          }}
          labelSize={(d) => {
            const id = (d as Language).id
            if (id === selectedId) return 2.1 * zoom
            return (focus?.has(id) ? 1.6 : 1.35) * zoom
          }}
          labelDotRadius={(d) => {
            const id = (d as Language).id
            const pts = points[id] ?? 0
            const base = pts > 0 ? 0.5 + Math.min(0.7, Math.log2(1 + pts) * 0.13) : 0.2
            if (!focus) return base
            if (callouts) return (focus.has(id) ? 0.9 : 0.4) * zoom
            return (focus.has(id) ? Math.max(0.6, base) * 1.25 : base * 0.6) * zoom
          }}
          labelAltitude={0.012}
          labelResolution={2}
          labelIncludeDot
          labelLabel={(d) => {
            const l = d as Language
            const pts = points[l.id] ?? 0
            return `<div style="background:#111;border-radius:4px;padding:5px 9px;font:12px system-ui;color:#fff"><b>${l.name}</b> · ${l.hq_name} · ${pts} ${pts === 1 ? 'point' : 'points'}</div>`
          }}
          onLabelClick={(d) => onSelect((d as Language).id)}
          labelsTransitionDuration={300}
          pointsData={spots}
          pointLat={(d) => (d as Spot).lat}
          pointLng={(d) => (d as Spot).lng}
          pointColor={(d) => (d as Spot).color}
          pointAltitude={0.004}
          pointRadius={(d) => 0.45 + Math.min(0.5, (d as Spot).count * 0.08)}
          pointsMerge={false}
          pointLabel={(d) => {
            const n = (d as Spot).count
            return `<div style="background:#111;border-radius:4px;padding:5px 9px;font:12px system-ui;color:#fff">${n} ${n === 1 ? 'post' : 'posts'} from here</div>`
          }}
          ringsData={rings}
          ringColor={(d: object) => () => (d as Ring).color}
          ringMaxRadius={5}
          ringPropagationSpeed={2.5}
          ringRepeatPeriod={900}
        />
      )}
      {ready && marks.length > 0 && (
        <Callouts
          globe={globeRef}
          marks={marks}
          width={size.w}
          height={size.h}
          onSelect={onSelect}
        />
      )}
    </div>
  )
}

interface Callout {
  key: string
  name: string
  color: string
  value: number
  languageId?: number
  side: 'left' | 'right'
  /** The dot on the map. */
  x: number
  y: number
  /** Where the name sits. */
  lx: number
  ly: number
}

const GAP = 26

/** Names set out in two tidy columns beside the map marks, each joined to its mark by a line. */
function Callouts({
  globe,
  marks,
  width,
  height,
  onSelect,
}: {
  globe: RefObject<GlobeMethods | undefined>
  marks: Mark[]
  width: number
  height: number
  onSelect: (id: number) => void
}) {
  const [list, setList] = useState<Callout[]>([])
  const last = useRef('')

  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const g = globe.current
      if (!g) return
      const cam = g.camera().position
      const r = g.getGlobeRadius()
      const seen: { m: Mark; x: number; y: number }[] = []
      for (const m of marks) {
        // Skip dots on the far side of the globe or outside the view.
        const p = g.getCoords(m.lat, m.lng, 0)
        if (p.x * cam.x + p.y * cam.y + p.z * cam.z < r * r * 1.05) continue
        const s = g.getScreenCoords(m.lat, m.lng, 0.012)
        if (s.x < 0 || s.x > width || s.y < 70 || s.y > height) continue
        seen.push({ m, x: s.x, y: s.y })
      }
      // On wide screens the contributors list sits on the left, so keep names clear of it.
      const leftMin = width >= 680 ? 410 : 120
      const next: Callout[] = []
      if (seen.length > 0) {
        const cx = seen.reduce((a, b) => a + b.x, 0) / seen.length
        for (const side of ['left', 'right'] as const) {
          const col = seen.filter((s) => (side === 'left' ? s.x < cx : s.x >= cx)).sort((a, b) => a.y - b.y)
          if (col.length === 0) continue
          const edge =
            side === 'left'
              ? Math.max(leftMin, Math.min(...col.map((c) => c.x)) - 70)
              : Math.min(width - 120, Math.max(...col.map((c) => c.x)) + 70)
          const mid = col.reduce((a, b) => a + b.y, 0) / col.length
          const span = (col.length - 1) * GAP
          const top = Math.max(96, Math.min(height - 40 - span, mid - span / 2))
          col.forEach((c, i) => {
            next.push({
              key: c.m.key,
              name: c.m.name,
              color: c.m.color,
              value: c.m.value,
              languageId: c.m.languageId,
              side,
              x: Math.round(c.x),
              y: Math.round(c.y),
              lx: Math.round(edge),
              ly: Math.round(top + i * GAP),
            })
          })
        }
      }
      const key = next.map((c) => `${c.key}:${c.x}:${c.y}:${c.lx}:${c.ly}`).join('|')
      if (key !== last.current) {
        last.current = key
        setList(next)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [globe, marks, width, height])

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg width={width} height={height} className="absolute inset-0">
        {list.map((c) => {
          const elbow = c.side === 'left' ? c.lx + 22 : c.lx - 22
          const end = c.side === 'left' ? c.lx + 6 : c.lx - 6
          return (
            <g key={c.key}>
              <polyline
                points={`${c.x},${c.y} ${elbow},${c.ly} ${end},${c.ly}`}
                fill="none"
                stroke="rgba(242,244,248,0.45)"
                strokeWidth={1}
              />
              <circle cx={c.x} cy={c.y} r={2} fill="#fff" />
            </g>
          )
        })}
      </svg>
      {list.map((c) => (
        <button
          key={c.key}
          disabled={c.languageId == null}
          onClick={() => c.languageId != null && onSelect(c.languageId)}
          style={
            c.side === 'left'
              ? { right: width - c.lx, top: c.ly - 11 }
              : { left: c.lx, top: c.ly - 11 }
          }
          className="pointer-events-auto absolute flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded bg-ink/75 px-2 text-xs font-medium enabled:hover:bg-panel disabled:cursor-default"
        >
          <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
          {c.name}
          <span className="tabular-nums text-muted">{c.value}</span>
        </button>
      ))}
    </div>
  )
}
