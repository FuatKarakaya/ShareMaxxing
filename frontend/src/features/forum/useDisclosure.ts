import { useId, useState } from 'react'

/** Disclosure state for a post's overflow ("…") tray. */
export function useDisclosure() {
  const [open, setOpen] = useState(false)
  const id = useId()
  return { open, id, toggle: () => setOpen(value => !value), close: () => setOpen(false) }
}
