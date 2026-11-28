import { BedDouble, CircleUserRound, Compass, HeartHandshake, House, MessagesSquare, Route, type LucideIcon } from 'lucide-react'

/** Presentational icon per route. Unknown paths fall back to Compass, so new sections need no change here. */
const icons: Record<string, LucideIcon> = {
  '/': House,
  '/yolculuklar': Route,
  '/askida-bilet': HeartHandshake,
  '/barinma': BedDouble,
  '/forum': MessagesSquare,
  '/profil': CircleUserRound,
}

export function iconFor(path: string): LucideIcon {
  return icons[path] ?? Compass
}
