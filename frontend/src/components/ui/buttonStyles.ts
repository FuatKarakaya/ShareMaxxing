import { cx } from './cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'mint'
export type ButtonSize = 'md' | 'lg' | 'icon'

const base =
  'relative inline-flex items-center justify-center gap-2 rounded-control text-center font-semibold leading-5 transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none aria-busy:cursor-progress aria-busy:opacity-80 [&>svg]:size-[1.125rem] [&>svg]:shrink-0'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg shadow-button hover:bg-primary-hover hover:shadow-button-hover',
  secondary: 'border border-line bg-card text-ink shadow-elev-1 hover:border-line-strong hover:bg-subtle',
  ghost: 'text-ink hover:bg-subtle',
  danger: 'bg-danger-600 text-white shadow-button hover:bg-danger-700 hover:shadow-button-hover',
  soft: 'bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line hover:bg-brand-line/50',
  mint: 'bg-mint text-brand-900 shadow-button hover:bg-mint-300 hover:shadow-button-hover',
}

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-11 px-5 py-2.5 text-sm',
  lg: 'min-h-[3.25rem] px-7 py-3 text-base',
  icon: 'size-11 shrink-0 p-0 text-sm',
}

/** Existing two-argument calls keep working; `size` is optional and defaults to `md` (44 px). */
export function buttonClasses(variant: ButtonVariant = 'primary', className = '', size: ButtonSize = 'md') {
  return cx(base, variants[variant], sizes[size], className)
}
