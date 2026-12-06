export const CATEGORIES = ['food', 'dress', 'book', 'instrument', 'voice'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABEL: Record<Category, string> = {
  food: 'Food',
  dress: 'Dress',
  book: 'Book',
  instrument: 'Instrument',
  voice: 'Voice',
}

export interface Language {
  id: number
  name: string
  native_name: string
  hq_name: string
  hq_lat: number
  hq_lng: number
  speakers_millions: number
  color: string
  /** ISO country codes where the language is spoken. */
  countries: string[]
}

export interface Post {
  id: string
  user_id: string | null
  language_id: number
  category: Category
  lat: number
  lng: number
  photo_path: string | null
  /** An outside photo, used by test rows. */
  photo_url: string | null
  photo_source: string | null
  /** A recorded clip, for the voice category. */
  audio_path: string | null
  /** Numbers the invented players behind test rows. */
  demo_player: number | null
  label: string | null
  photo_visible: boolean
  country: string | null
  created_at: string
}

export interface SubmitResult {
  post?: Post
  error?: string
  verified?: boolean
}

/** Someone with the site open right now. */
export interface Person {
  userId: string
  languageId: number
  country: string | null
}

export interface Connection {
  id: string
  requester: string
  addressee: string
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
}

export interface Message {
  id: number
  connection_id: string
  sender: string
  body: string
  created_at: string
}
