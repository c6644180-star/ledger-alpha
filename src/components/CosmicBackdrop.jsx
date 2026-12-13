import React from 'react'
import { BlackHoleScene } from './BlackHoleScene'

/**
 * Obsidian & Orange 3D Black Hole cosmic backdrop with subtle readability scrim.
 */
export function CosmicBackdrop({ variant = 'dashboard' }) {
  return (
    <div className={`cosmicBackdrop cosmicBackdrop--${variant}`} aria-hidden="true">
      <BlackHoleScene variant={variant} />
      <div className="cosmicScrim" />
    </div>
  )
}
