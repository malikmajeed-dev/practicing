import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

const CATEGORIES = ['food', 'dress', 'book', 'instrument'] as const
type Category = (typeof CATEGORIES)[number]

const CATEGORY_HINT: Record<Category, string> = {
  food: 'food or drink',
  dress: 'clothing, fabric, jewellery or footwear (worn or laid out)',
  book: 'a book, page, newspaper or other written or printed text',
  instrument: 'a musical instrument',
}

const VISION_TIMEOUT_MS = 6000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

interface Verdict {
  safe: boolean
  matches_category: boolean
  label: string
}

/** One attempt against one model. Returns null when it can't be checked. */
async function askModel(
  model: string,
  apiKey: string,
  imageBase64: string,
  prompt: string,
): Promise<Verdict | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
                { text: prompt },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                safe: { type: 'BOOLEAN' },
                matches_category: { type: 'BOOLEAN' },
                label: { type: 'STRING' },
              },
              required: ['safe', 'matches_category', 'label'],
            },
          },
        }),
      },
    )
    if (!res.ok) {
      console.error('vision http error', model, res.status, (await res.text()).slice(0, 200))
      return null
    }
    const data = await res.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof text !== 'string') return null
    const parsed = JSON.parse(text)
    if (typeof parsed.safe !== 'boolean' || typeof parsed.matches_category !== 'boolean') {
      return null
    }
    const label = typeof parsed.label === 'string' ? parsed.label.trim().slice(0, 60) : ''
    return { safe: parsed.safe, matches_category: parsed.matches_category, label }
  } catch (err) {
    console.error('vision failed', model, err)
    return null
  }
}

/**
 * Ask the vision model what the photo shows. Free-tier models are often
 * overloaded, so try a second model before giving up. The lite model goes
 * first because it answered when the full one timed out in testing. Returns
 * null when neither could check the photo.
 */
async function inspect(image: Uint8Array, category: Category): Promise<Verdict | null> {
  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) return null
  const models = [
    Deno.env.get('VISION_MODEL') ?? 'gemini-flash-lite-latest',
    Deno.env.get('VISION_FALLBACK_MODEL') ?? 'gemini-flash-latest',
  ]
  const prompt =
    `A user submitted this photo to the "${category}" category of a public game about languages. ` +
    `The category accepts: ${CATEGORY_HINT[category]}. ` +
    'Reply with JSON only. ' +
    '"safe": false if the image contains nudity, sexual content, graphic violence, hate symbols or anything unsuitable for a public all-ages page; otherwise true. ' +
    '"matches_category": true if the main subject plausibly fits the category. Be generous. ' +
    '"label": at most 6 words naming the object shown, for example "Plate of chapli kabab". ' +
    'Name the object only. Do not describe, identify or judge any person, and do not judge whether the item is authentic to any culture.'
  const imageBase64 = encodeBase64(image)
  for (const model of models) {
    const verdict = await askModel(model, apiKey, imageBase64, prompt)
    if (verdict) return verdict
  }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  // Identity comes from the JWT only, never from the request body.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth, error: authError } = await admin.auth.getUser(token)
  if (authError || !auth.user) return json({ error: 'Please reload and try again.' }, 401)
  const userId = auth.user.id

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid request.' }, 400)
  }

  const category = body.category as Category
  const lat = Number(body.lat)
  const lng = Number(body.lng)
  const photoPath = typeof body.photo_path === 'string' ? body.photo_path : null

  if (!CATEGORIES.includes(category)) return json({ error: 'Unknown category.' }, 400)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ error: 'Invalid location.' }, 400)
  }
  if (photoPath && !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(photoPath)) {
    return json({ error: 'Invalid photo.' }, 400)
  }
  if (photoPath && !photoPath.startsWith(`${userId}/`)) {
    return json({ error: 'Invalid photo.' }, 403)
  }

  const removePhoto = async () => {
    if (photoPath) await admin.storage.from('photos').remove([photoPath])
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('language_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (profileError) {
    console.error('profile lookup failed', profileError)
    return json({ error: 'Could not save your post. Try again.' }, 500)
  }
  if (!profile) {
    await removePhoto()
    return json({ error: 'Pick your language first.' }, 400)
  }

  const { data: existing } = await admin
    .from('posts')
    .select('id')
    .eq('user_id', userId)
    .eq('category', category)
    .maybeSingle()
  if (existing) {
    await removePhoto()
    return json({ error: 'You have already posted in this category.' }, 409)
  }

  let verdict: Verdict | null = null
  if (photoPath) {
    const { data: file, error: downloadError } = await admin.storage
      .from('photos')
      .download(photoPath)
    if (downloadError || !file) return json({ error: 'Photo not found. Try again.' }, 400)
    verdict = await inspect(new Uint8Array(await file.arrayBuffer()), category)

    if (verdict && !verdict.safe) {
      await removePhoto()
      return json({ error: "That photo can't be shown here. Try a different one." }, 422)
    }
    if (verdict && !verdict.matches_category) {
      await removePhoto()
      return json(
        { error: `That doesn't look like ${CATEGORY_HINT[category]}. Try another photo.` },
        422,
      )
    }
  }

  const { data: post, error: insertError } = await admin
    .from('posts')
    .insert({
      user_id: userId,
      language_id: profile.language_id,
      category,
      lat: Math.round(lat * 10) / 10,
      lng: Math.round(lng * 10) / 10,
      photo_path: photoPath,
      label: verdict?.label || null,
      photo_visible: !!verdict,
    })
    .select('id,user_id,language_id,category,lat,lng,photo_path,label,photo_visible,created_at')
    .single()

  if (insertError) {
    await removePhoto()
    if (insertError.code === '23505') {
      return json({ error: 'You have already posted in this category.' }, 409)
    }
    console.error('insert failed', insertError)
    return json({ error: 'Could not save your post. Try again.' }, 500)
  }

  return json({ post, verified: !!verdict })
})
