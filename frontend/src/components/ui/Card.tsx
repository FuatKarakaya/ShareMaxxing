import type { HTMLAttributes } from 'react'
import { cardClasses, type CardOptions } from './cardStyles'

type CardProps = HTMLAttributes<HTMLDivElement> & CardOptions

export function Card({ className = '', interactive = false, flush = false, ...props }: CardProps) {
  return <div {...props} className={cardClasses({ interactive, flush }, className)} />
}
