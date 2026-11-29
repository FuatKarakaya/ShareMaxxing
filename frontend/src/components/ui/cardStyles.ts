import { cx } from './cx'

export type CardOptions = {
  /** Hover lift + brand-tinted border. Use when the card is clickable or contains its primary link. */
  interactive?: boolean
  /** Removes the default padding (full-bleed lists, media, dividers). */
  flush?: boolean
}

/** Card styling for non-div elements, e.g. `<Link className={cardClasses({ interactive: true })}>`. */
export function cardClasses({ interactive = false, flush = false }: CardOptions = {}, className = '') {
  return cx(
    'rounded-card border border-line bg-card text-ink shadow-elev-1',
    !flush && 'p-6 sm:p-7',
    interactive &&
      'transition-[transform,box-shadow,border-color] duration-300 ease-out-expo hover:border-brand-line hover:shadow-elev-2 focus-within:border-brand-line motion-safe:hover:-translate-y-0.5',
    className,
  )
}
