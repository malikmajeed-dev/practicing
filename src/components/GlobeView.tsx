import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import type { Language, Post } from '../types'

/** How one design draws the globe. */
export interface GlobeStyle {
  /** A photo texture, or flat land drawn as hexagons on a plain sphere. */
  surface:
    | { kind: 'photo'; image: string; bump?: string }
    | { kind: 'hex'; sphere: string; land: string }
  /** Atmosphere glow colour, or null for none. */
  atmosphere: string | null
  /** One colour for every pin and plane, or null to use each language's colour. */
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

interface Ring {
  lat: number
  lng: number
  color: string
}

interface Feature {
  properties: { ISO_A2: string }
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
const STAR_PATH =
  'M12 0C12.8 7.5 16.500 11.200 24 12c-7.500.800-11.200 4.500-12 12-.800-7.500-4.500-11.200-12-12 7.500-.800 11.200-4.500 12-12z'

let countriesCache: Promise<Feature[]> | null = null
function loadCountries(): Promise<Feature[]> {
  countriesCache ??= fetch('/countries.geojson')
    .then((r) => r.json())
    .then((d: { features: Feature[] }) => d.features.filter((f) => f.properties.ISO_A2 !== 'AQ'))
    .catch(() => [])
  return countriesCache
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

/**
 * Languages with points are a small twinkling star that grows a little with
 * their score; the rest stay as a faint dot so the globe is not buried.
 */
function paintStar(
  root: HTMLElement,
  color: string,
  pts: number,
  selected: boolean,
  mine: boolean,
  seed: number,
  name: string | null,
  nameColor: string,
) {
  const inner = root.firstElementChild as HTMLElement
  const tag = root.lastElementChild as HTMLElement
  const darkText = /^#[01]/.test(nameColor)
  tag.textContent = name ?? ''
  tag.style.display = name ? 'block' : 'none'
  tag.style.color = nameColor
  tag.style.fontWeight = selected || mine ? '700' : '500'
  tag.style.textShadow = darkText
    ? '0 0 3px rgba(255,255,255,.95), 0 0 6px rgba(255,255,255,.8)'
    : '0 0 3px rgba(0,0,0,.95), 0 0 6px rgba(0,0,0,.8)'
  const active = pts > 0 || selected || mine
  if (active) {
    const size = Math.round(Math.min(22, 11 + Math.log2(1 + pts) * 2.2) * (selected ? 1.5 : 1))
    inner.style.width = `${size}px`
    inner.style.height = `${size}px`
    inner.style.animation = `boli-twinkle ${2.4 + (seed % 5) * 0.5}s ease-in-out ${(seed % 7) * -0.4}s infinite`
    inner.innerHTML =
      `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block;overflow:visible;filter:drop-shadow(0 0 ${selected || mine ? 5 : 3}px ${color})">` +
      `<path d="${STAR_PATH}" fill="${color}"/>` +
      (selected || mine ? `<circle cx="12" cy="12" r="2.6" fill="#ffffff"/>` : '') +
      `</svg>`
  } else {
    inner.style.width = '4px'
    inner.style.height = '4px'
    inner.style.animation = 'none'
    inner.innerHTML = `<span style="display:block;width:4px;height:4px;border-radius:50%;background:${color};opacity:.55"></span>`
  }
  root.style.zIndex = selected ? '3' : active ? '2' : '1'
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
  const pins = useRef(new Map<number, HTMLElement>())
  const onSelectRef = useRef(onSelect)
  // The globe creates stars after React has rendered, so keep the latest values to paint new ones.
  const latest = useRef({
    points,
    selectedId,
    myLanguageId,
    mono: style.mono,
    named: new Set<number>(),
    labelColor: style.labelColor,
  })
  const flights = useRef<Flight[]>([])
  const flown = useRef(new Set<string>())
  const planeLayer = useRef<Group | null>(null)
  const [ready, setReady] = useState(false)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [countries, setCountries] = useState<Feature[]>([])
  const isHex = style.surface.kind === 'hex'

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

  const pinFor = useCallback((d: object) => {
    const lang = d as Language
    const existing = pins.current.get(lang.id)
    if (existing) return existing
    const root = document.createElement('div')
    root.style.cursor = 'pointer'
    root.style.pointerEvents = 'auto'
    root.style.transition = 'opacity 200ms'
    root.setAttribute('role', 'button')
    root.setAttribute('aria-label', `${lang.name}, headquarters ${lang.hq_name}`)
    const tag = document.createElement('span')
    tag.style.position = 'absolute'
    tag.style.left = '100%'
    tag.style.top = '50%'
    tag.style.transform = 'translateY(-50%)'
    tag.style.marginLeft = '3px'
    tag.style.whiteSpace = 'nowrap'
    tag.style.font = '11px/1 Inter, system-ui, sans-serif'
    root.style.position = 'relative'
    root.append(document.createElement('div'), tag)
    root.addEventListener('click', () => onSelectRef.current(lang.id))
    const now = latest.current
    paintStar(
      root,
      now.mono ?? lang.color,
      now.points[lang.id] ?? 0,
      lang.id === now.selectedId,
      lang.id === now.myLanguageId,
      lang.id,
      now.named.has(lang.id) ? lang.name : null,
      now.labelColor,
    )
    pins.current.set(lang.id, root)
    return root
  }, [])

  // Name only the leaders, plus the visitor's language and the selected one.
  const named = useMemo(() => {
    const limit = size.w < 520 ? 5 : style.labels
    const ids = new Set(
      [...languages]
        .filter((l) => (points[l.id] ?? 0) > 0)
        .sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0))
        .slice(0, limit)
        .map((l) => l.id),
    )
    if (myLanguageId != null) ids.add(myLanguageId)
    if (selectedId != null) ids.add(selectedId)
    return ids
  }, [languages, points, myLanguageId, selectedId, style.labels, size.w])

  // Stars are plain DOM nodes owned by the globe, so repaint them by hand.
  useEffect(() => {
    latest.current = {
      points,
      selectedId,
      myLanguageId,
      mono: style.mono,
      named,
      labelColor: style.labelColor,
    }
    for (const lang of languages) {
      const el = pins.current.get(lang.id)
      if (!el) continue
      const pts = points[lang.id] ?? 0
      paintStar(
        el,
        style.mono ?? lang.color,
        pts,
        lang.id === selectedId,
        lang.id === myLanguageId,
        lang.id,
        named.has(lang.id) ? lang.name : null,
        style.labelColor,
      )
      el.title = `${lang.name} · ${lang.hq_name} · ${pts} ${pts === 1 ? 'point' : 'points'}`
    }
  }, [languages, points, selectedId, myLanguageId, style.mono, style.labelColor, named, size])

  // Paper planes: one per new post, flying from the poster to the headquarters.
  useEffect(() => {
    if (!ready) return
    const globe = globeRef.current
    if (!globe) return
    const layer = new Group()
    planeLayer.current = layer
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
      planeLayer.current = null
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
            color: style.mono ?? lang.color,
          },
        }),
      )
    }
  }, [posts, freshIds, byId, ready, style.mono])

  const rings = useMemo<Ring[]>(() => {
    const out: Ring[] = []
    for (const p of posts) {
      if (!freshIds.has(p.id)) continue
      const lang = byId.get(p.language_id)
      if (lang) out.push({ lat: lang.hq_lat, lng: lang.hq_lng, color: style.mono ?? lang.color })
    }
    return out
  }, [posts, byId, freshIds, style.mono])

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
          htmlElementsData={languages}
          htmlLat={(d) => (d as Language).hq_lat}
          htmlLng={(d) => (d as Language).hq_lng}
          htmlAltitude={0.005}
          htmlElement={pinFor}
          htmlElementVisibilityModifier={(el, visible) => {
            el.style.opacity = visible ? '1' : '0'
            el.style.pointerEvents = visible ? 'auto' : 'none'
          }}
          ringsData={rings}
          ringColor={(d: object) => () => (d as Ring).color}
          ringMaxRadius={5}
          ringPropagationSpeed={2.5}
          ringRepeatPeriod={900}
        />
      )}
    </div>
  )
}
