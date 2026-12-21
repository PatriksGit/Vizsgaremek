import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { IdleAnimation, SkinViewer } from 'skinview3d'

type SkinViewer3DProps = {
  url: string
  width: number
  height: number
  /** The viewer could not start (no WebGL) or the skin did not load. */
  onError: () => void
}

/**
 * The player's skin as a 3D figure (skinview3d on three.js), slowly turning
 * round and breathing idly; dragging turns it by hand (it carries on turning
 * when let go). Under reduced motion it stands still, turned a little
 * towards the greeting.
 * Loaded on its own, so three.js only downloads with the overview's hero.
 * Hidden until the skin is on it, then faded in, so no blank or default
 * figure shows first.
 */
export default function SkinViewer3D({ url, width, height, onError }: SkinViewer3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The latest callback, without rebuilding the viewer when the parent passes a new one.
  const fail = useEffectEvent(onError)
  // Which skin is on the figure, so a new name hides it again until its skin arrives.
  // Keyed by the viewer too: a new size builds a new, skinless viewer that must fade in again.
  const viewerKey = `${url} ${width}x${height}`
  const [shownKey, setShownKey] = useState<string | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let viewer: SkinViewer
    try {
      viewer = new SkinViewer({ canvas, width, height, fov: 40, zoom: 0.9, pixelRatio: 'match-device' })
    } catch {
      fail()
      return
    }

    viewer.controls.enableZoom = false
    viewer.controls.enablePan = false
    // The controls take every touch for themselves: a finger moving up or down on the figure must still scroll the page.
    canvas.style.touchAction = 'pan-y'
    viewer.playerWrapper.rotation.y = -0.45
    if (!prefersReducedMotion()) {
      viewer.animation = new IdleAnimation()
      viewer.autoRotate = true
      viewer.autoRotateSpeed = 0.6
    }

    // A replaced viewer (a new size or name) may still get its skin answer: it must not touch the new one.
    let current = true
    viewer
      .loadSkin(url, { model: 'auto-detect' })
      .then(() => current && setShownKey(viewerKey))
      .catch(() => current && fail())

    // StrictMode mounts twice in development: every viewer frees its WebGL context.
    return () => {
      current = false
      viewer.dispose()
    }
  }, [url, width, height, viewerKey])

  return (
    <canvas
      ref={canvasRef}
      className={cn(
        // Fades in and rises a little into place once the skin is on it, instead of popping up.
        'cursor-grab transition-[opacity,translate,scale] duration-700 in-data-again:duration-250 ease-out active:cursor-grabbing motion-reduce:transition-none',
        shownKey === viewerKey ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-95 opacity-0',
      )}
    />
  )
}
