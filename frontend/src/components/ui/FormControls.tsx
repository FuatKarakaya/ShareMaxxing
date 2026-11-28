import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { ChevronDown, CircleAlert } from 'lucide-react'
import { cx } from './cx'

type FieldProps = {
  label: string
  hint?: string
  error?: string
}

type FieldShellProps = FieldProps & {
  id: string
  required?: boolean
  children: ReactNode
}

function FieldShell({ id, label, hint, error, required, children }: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold leading-5 text-ink">
        {label}{required && <span aria-hidden="true" className="text-danger-solid"> *</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-sm leading-5 text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-1.5 text-sm font-medium leading-5 text-danger-fg motion-safe:animate-fade-in">
          <CircleAlert aria-hidden="true" strokeWidth={2.25} className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}

function descriptionIds(id: string, hint?: string, error?: string, describedBy?: string) {
  return [describedBy, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}

function controlClasses(error?: string, className = '') {
  return cx(
    'block min-h-11 w-full min-w-0 rounded-control border bg-card px-3.5 py-2 text-base leading-6 text-ink shadow-control transition-[border-color,box-shadow,background-color] duration-150 ease-out placeholder:text-muted/80 focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted disabled:shadow-none',
    error
      ? 'border-danger-solid focus:border-danger-solid focus:ring-danger-solid/20'
      : 'border-line-strong hover:border-ink-500 focus:border-ring focus:ring-ring/20 disabled:hover:border-line-strong',
    className,
  )
}

type InputProps = FieldProps & Omit<ComponentPropsWithoutRef<'input'>, 'children'>

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ id, label, hint, error, className, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }, ref) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={props.required}>
      <input ref={ref} {...props} id={fieldId} aria-invalid={error ? true : invalid} aria-describedby={descriptionIds(fieldId, hint, error, describedBy)} className={controlClasses(error, className)} />
    </FieldShell>
  )
})

type SelectProps = FieldProps & ComponentPropsWithoutRef<'select'>

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ id, label, hint, error, className, children, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }, ref) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const showChevron = !props.multiple && !(props.size && props.size > 1)
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={props.required}>
      <div className="relative">
        <select ref={ref} {...props} id={fieldId} aria-invalid={error ? true : invalid} aria-describedby={descriptionIds(fieldId, hint, error, describedBy)} className={controlClasses(error, cx(showChevron && 'appearance-none pr-11', className))}>{children}</select>
        {showChevron && <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />}
      </div>
    </FieldShell>
  )
})

type TextareaProps = FieldProps & ComponentPropsWithoutRef<'textarea'>

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ id, label, hint, error, className, 'aria-describedby': describedBy, 'aria-invalid': invalid, rows = 4, ...props }, ref) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={props.required}>
      <textarea ref={ref} {...props} id={fieldId} rows={rows} aria-invalid={error ? true : invalid} aria-describedby={descriptionIds(fieldId, hint, error, describedBy)} className={controlClasses(error, cx('resize-y leading-relaxed', className))} />
    </FieldShell>
  )
})
