import React, { useEffect, useRef, useState } from 'react'
import { rupee } from '../utils/format'

/**
 * Tabular animated currency readout respecting prefers-reduced-motion.
 */
export function CountUp({ value: target }) {
  const [shown, setShown] = useState(target)
  const before = useRef(target)

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      before.current = target
      setShown(target)
      return
    }

    let start
    let frame
    const from = before.current
    const diff = target - from
    if (Math.abs(diff) < 0.01) {
      before.current = target
      setShown(target)
      return
    }

    const run = (t) => {
      start ??= t
      const p = Math.min((t - start) / 650, 1)
      setShown(from + diff * (1 - Math.pow(1 - p, 3)))
      if (p < 1) {
        frame = requestAnimationFrame(run)
      } else {
        before.current = target
      }
    }

    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return <>{rupee(shown)}</>
}
