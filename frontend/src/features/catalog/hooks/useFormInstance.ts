import { useRef, useState } from 'react'

/**
 * State for one of a page's dialogs. Every opening is a new instance with its own `key`, so a
 * write that finishes late can only close the dialog that started it.
 */
export function useFormInstance<T extends object>() {
  const [current, setCurrent] = useState<{ key: number; value: T }>()
  const latest = useRef(0)
  return {
    current,
    open(value: T) {
      latest.current += 1
      setCurrent({ key: latest.current, value })
    },
    /** For openings the user did not ask for just now: never replaces a dialog that is held. */
    openIfIdle(value: T) {
      latest.current += 1
      const key = latest.current
      setCurrent((open) => open ?? { key, value })
    },
    close(key: number) {
      setCurrent((open) => open?.key === key ? undefined : open)
    },
    /** False once another dialog has been opened since `key`. */
    isLatest: (key: number) => latest.current === key,
  }
}
