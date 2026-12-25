import { createContext, useContext, type ReactNode } from 'react'
import type { Capability, StateValue } from '../../../types.ts'

/**
 * 모델 재질 공통. 자리 하나를 감싸는 LookContext가 "고르지 않음(유령)", "마우스 올림", "선택" 상태를 알려 주면
 * 모델 안의 모든 <M/>이 같은 방식으로 반투명·강조된다.
 */

export interface Look {
  ghost: boolean
  /** 0 없음, 1 마우스 올림, 2 선택 */
  highlight: 0 | 1 | 2
  /** 그림자 (데스크톱에서만) */
  shadows: boolean
}

const LookContext = createContext<Look>({ ghost: false, highlight: 0, shadows: false })

export function LookProvider({ look, children }: { look: Look; children: ReactNode }) {
  return <LookContext.Provider value={look}>{children}</LookContext.Provider>
}

export function useLook(): Look {
  return useContext(LookContext)
}

const HIGHLIGHT = '#e0a458'

/** 표준 재질. glow를 주면 그 색으로 스스로 빛난다(켜진 조명) */
export function M({
  c,
  rough = 0.7,
  metal = 0,
  glass = false,
  glow,
  glowLevel = 1,
}: {
  c: string
  rough?: number
  metal?: number
  glass?: boolean
  glow?: string
  glowLevel?: number
}) {
  const look = useLook()
  const opacity = look.ghost ? 0.32 : glass ? 0.28 : 1
  const emissive = glow ?? (look.highlight ? HIGHLIGHT : '#000000')
  const emissiveIntensity = glow ? 1.6 * glowLevel : look.highlight === 2 ? 0.55 : look.highlight === 1 ? 0.3 : 0
  return (
    <meshStandardMaterial
      color={c}
      roughness={glass ? 0.05 : rough}
      metalness={metal}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity >= 1}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  )
}

/** 상자 하나. 위치는 상자 중심, 크기는 m */
export function Box({ p, s, c, rough, metal, glass, glow, glowLevel }: { p: [number, number, number]; s: [number, number, number]; c: string } & Partial<{ rough: number; metal: number; glass: boolean; glow: string; glowLevel: number }>) {
  const { shadows, ghost } = useLook()
  return (
    <mesh position={p} castShadow={shadows && !ghost && !glass} receiveShadow={shadows && !ghost}>
      <boxGeometry args={s} />
      <M c={c} rough={rough} metal={metal} glass={glass} glow={glow} glowLevel={glowLevel} />
    </mesh>
  )
}

/** 원기둥 (세로). 위치는 중심 */
export function Cyl({ p, r, h, c, rTop, seg = 20, rough, metal, glow, glowLevel }: { p: [number, number, number]; r: number; h: number; c: string; rTop?: number; seg?: number } & Partial<{ rough: number; metal: number; glow: string; glowLevel: number }>) {
  const { shadows, ghost } = useLook()
  return (
    <mesh position={p} castShadow={shadows && !ghost} receiveShadow={shadows && !ghost}>
      <cylinderGeometry args={[rTop ?? r, r, h, seg]} />
      <M c={c} rough={rough} metal={metal} glow={glow} glowLevel={glowLevel} />
    </mesh>
  )
}

export function Ball({ p, r, c, scale, rough, glow, glowLevel }: { p: [number, number, number]; r: number; c: string; scale?: [number, number, number] } & Partial<{ rough: number; glow: string; glowLevel: number }>) {
  const { shadows, ghost } = useLook()
  return (
    <mesh position={p} scale={scale} castShadow={shadows && !ghost}>
      <sphereGeometry args={[r, 18, 12]} />
      <M c={c} rough={rough} glow={glow} glowLevel={glowLevel} />
    </mesh>
  )
}

/** 모델 공통 props: 치수는 m, 원점은 바닥면 가운데, 뒷면은 -z (벽 쪽) */
export interface ModelProps {
  w: number
  d: number
  h: number
  color: string
  /** 켜진 조명이면 빛 색·세기 0~1 */
  glow?: { color: string; level: number }
  /** 제품 이름·태그로 모양을 고를 때 */
  hint: string
  roomKind?: string
  /** 시뮬레이터 기기 상태 (블라인드 열림 등) */
  state?: Partial<Record<Capability, StateValue>>
}
