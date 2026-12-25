import { useCallback, useEffect, useRef, useState } from 'react'
import { lerpCamera, type Camera } from './geometry.ts'

/** 카메라 상태 + 부드러운 이동. 끌기·휠은 set으로 즉시, 버튼·맞춤은 animateTo로 */
export function useCamera(initial: Camera) {
  const [cam, setCamState] = useState<Camera>(initial)
  const ref = useRef(cam)
  const raf = useRef<number | undefined>(undefined)

  const set = useCallback((next: Camera | ((c: Camera) => Camera)) => {
    if (raf.current !== undefined) cancelAnimationFrame(raf.current)
    raf.current = undefined
    const v = typeof next === 'function' ? next(ref.current) : next
    ref.current = v
    setCamState(v)
  }, [])

  const animateTo = useCallback((target: Camera, ms = 220) => {
    if (raf.current !== undefined) cancelAnimationFrame(raf.current)
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      ref.current = target
      setCamState(target)
      return
    }
    const from = ref.current
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = 1 - Math.pow(1 - t, 3)
      const v = lerpCamera(from, target, e)
      ref.current = v
      setCamState(v)
      raf.current = t < 1 ? requestAnimationFrame(step) : undefined
    }
    raf.current = requestAnimationFrame(step)
  }, [])

  useEffect(
    () => () => {
      if (raf.current !== undefined) cancelAnimationFrame(raf.current)
    },
    [],
  )

  return { cam, camRef: ref, setCam: set, animateTo }
}

/** 요소 크기 추적 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect
      setSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, size }
}
