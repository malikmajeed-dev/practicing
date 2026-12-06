import { BookOpen, Guitar, Mic, Shirt, Utensils, type LucideIcon } from 'lucide-react'
import type { Category } from '../types'

const ICON: Record<Category, LucideIcon> = {
  food: Utensils,
  dress: Shirt,
  book: BookOpen,
  instrument: Guitar,
  voice: Mic,
}

export function CategoryIcon({ category, size = 20 }: { category: Category; size?: number }) {
  const Icon = ICON[category]
  return <Icon size={size} strokeWidth={1.75} aria-hidden />
}
