import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'

/**
 * 3D 점 위에 붙는 작은 DOM 이름표.
 * drei <Html>은 이름표마다 React 루트를 따로 만들어서, 화면을 떠날 때 캔버스와 함께 지워지며
 * "removeChild" 예외가 난다. 여기서는 React 루트 없이 div 하나를 직접 만들고 매 프레임 위치만 옮긴다.
 */
export function ScreenLabel({
  position,
  title,
  sub,
  variant = 'room',
}: {
  position: [number, number, number]
  title: string
  sub?: string
  variant?: 'room' | 'spot'
}) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const el = useMemo(() => document.createElement('div'), [])
  const titleEl = useMemo(() => document.createElement('div'), [])
  const subEl = useMemo(() => document.createElement('div'), [])
  const pos = useRef(position)
  pos.current = position
  const v = useMemo(() => new Vector3(), [])

  useLayoutEffect(() => {
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform'
    el.append(titleEl, subEl)
    const parent = gl.domElement.parentElement
    parent?.appendChild(el)
    return () => el.remove()
  }, [el, titleEl, subEl, gl])

  useLayoutEffect(() => {
    el.className =
      variant === 'room'
        ? 'rounded-md bg-surface/85 px-1.5 py-0.5 text-center text-[11px] leading-tight whitespace-nowrap text-ink shadow-card backdrop-blur-sm'
        : 'rounded-lg bg-ink px-2 py-1 text-[11.5px] leading-tight whitespace-nowrap text-paper shadow-pop'
    el.style.zIndex = variant === 'room' ? '10' : '12'
    titleEl.className = 'font-semibold'
    titleEl.textContent = title
    subEl.className = variant === 'room' ? 'text-[10px] text-ink-3' : 'text-[10.5px] opacity-75'
    subEl.textContent = sub ?? ''
    subEl.style.display = sub ? '' : 'none'
  }, [el, titleEl, subEl, title, sub, variant])

  useFrame(() => {
    const [x, y, z] = pos.current
    v.set(x, y, z).project(camera)
    const behind = v.z > 1 || v.z < -1
    el.style.visibility = behind ? 'hidden' : 'visible'
    if (behind) return
    const sx = ((v.x + 1) / 2) * size.width
    const sy = ((1 - v.y) / 2) * size.height
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`
  })

  return null
}
