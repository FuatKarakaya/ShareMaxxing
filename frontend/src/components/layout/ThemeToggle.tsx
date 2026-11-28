import { Moon, Sun } from 'lucide-react'
import { setTheme, useTheme } from '../../lib/theme'
import { Button } from '../ui/Button'

/** Switches between the light and dark theme. The label names the action, the icon shows what you get. */
export function ThemeToggle() {
  const { resolved } = useTheme()
  const dark = resolved === 'dark'
  const label = dark ? 'Açık temaya geç' : 'Koyu temaya geç'

  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="group overflow-hidden"
    >
      <span aria-hidden="true" className="relative grid size-[1.125rem] place-items-center">
        <Sun
          className={`absolute size-[1.125rem] transition-[transform,opacity] duration-300 ease-out-expo ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`}
        />
        <Moon
          className={`absolute size-[1.125rem] transition-[transform,opacity] duration-300 ease-out-expo ${dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`}
        />
      </span>
    </Button>
  )
}
