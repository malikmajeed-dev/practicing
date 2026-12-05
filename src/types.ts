export const CATEGORIES = ['food', 'dress', 'book', 'instrument'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABEL: Record<Category, string> = {
  food: 'Food',
  dress: 'Dress',
  book: 'Book',
  instrument: 'Instrument',
}

export const CATEGORY_EMOJI: Record<Category, string> = {
  food: '🍲',
  dress: '🧣',
  book: '📖',
  instrument: '🪕',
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
}

export interface Post {
  id: string
  user_id: string
  language_id: number
  category: Category
  lat: number
  lng: number
  photo_path: string | null
  label: string | null
  photo_visible: boolean
  created_at: string
}

export interface SubmitResult {
  post?: Post
  error?: string
  verified?: boolean
}
