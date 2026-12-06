export interface Country {
  code: string
  name: string
  /** Centre and size of the main landmass, for aiming the camera. */
  lat: number
  lng: number
  span: number
  /** The GeoJSON feature, drawn as the border. */
  feature: object
}

type Ring = [number, number][]
interface RawFeature {
  properties: { ISO_A2: string; ADM0_A3: string; ADMIN: string }
  geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] }
}

// The source file leaves these two without a two-letter code.
const CODE_FIX: Record<string, string> = { FRA: 'FR', NOR: 'NO' }
const NAME_FIX: Record<string, string> = {
  'United States of America': 'United States',
  'United Republic of Tanzania': 'Tanzania',
  'Republic of Serbia': 'Serbia',
  'The Bahamas': 'Bahamas',
}

function toCountry(f: RawFeature): Country | null {
  const p = f.properties
  const code = p.ISO_A2 !== '-99' ? p.ISO_A2 : CODE_FIX[p.ADM0_A3]
  if (!code || code === 'AQ') return null
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  // Aim at the largest piece, so overseas territories don't drag the centre away.
  const main = polygons.reduce((a, b) => (b[0].length > a[0].length ? b : a))[0]
  let minLng = 180
  let maxLng = -180
  let minLat = 90
  let maxLat = -90
  for (const [lng, lat] of main) {
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  return {
    code,
    name: NAME_FIX[p.ADMIN] ?? p.ADMIN,
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
    span: Math.max(maxLat - minLat, maxLng - minLng),
    feature: f,
  }
}

let cache: Promise<Country[]> | null = null

/** Every country with a border, sorted by name. Loaded once. */
export function loadCountries(): Promise<Country[]> {
  cache ??= fetch('/countries.geojson')
    .then((r) => r.json())
    .then((d: { features: RawFeature[] }) =>
      d.features
        .map(toCountry)
        .filter((c): c is Country => c !== null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    )
    .catch(() => [])
  return cache
}

const ZONE_COUNTRY: Record<string, string> = {
  'Asia/Karachi': 'PK',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Dhaka': 'BD',
  'Asia/Kabul': 'AF',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Tehran': 'IR',
  'Asia/Kathmandu': 'NP',
  'Asia/Shanghai': 'CN',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Asia/Jakarta': 'ID',
  'Asia/Manila': 'PH',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Bangkok': 'TH',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Istanbul': 'TR',
  'Europe/Moscow': 'RU',
  'Africa/Cairo': 'EG',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
  'Africa/Johannesburg': 'ZA',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/Toronto': 'CA',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'Australia/Sydney': 'AU',
  'Pacific/Auckland': 'NZ',
}

/** A first guess at the visitor's country, from the clock setting and then the browser language. */
export function guessCountry(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone]
  } catch {
    // fall through
  }
  const region = /-([A-Z]{2})$/.exec(navigator.language ?? '')?.[1]
  return region ?? null
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

/** A readable name for a country code, including places too small to have a border here. */
export function regionName(code: string | null, countries: Country[]): string | null {
  if (!code) return null
  const known = countries.find((c) => c.code === code)
  if (known) return known.name
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}
