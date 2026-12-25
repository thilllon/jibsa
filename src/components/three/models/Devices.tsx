import { shade } from '../colors.ts'
import { Ball, Box, Cyl, type ModelProps } from './Mat.tsx'

/** 조명·IoT 기기 모델. 원점 = 아랫면 가운데(천장형은 윗면이 천장에 닿게 놓인다), 뒤 = -z. 단위 m */

const OFF_BULB = '#f3efe6'

export type LightShape = 'pendant' | 'downlight' | 'ceiling' | 'linear' | 'floor' | 'table' | 'wall'

/** 이름·치수·설치 방식으로 조명 모양 고르기 */
export function lightShape(hint: string, mount: string, w: number, d: number, h: number): LightShape {
  if (/펜던트|pendant/i.test(hint)) return 'pendant'
  if (/스탠드|플로어|floor lamp/i.test(hint) || (mount === 'floor' && h > 0.6)) return 'floor'
  if (mount === 'counter' || /테이블 ?램프|무드등|table lamp/i.test(hint)) return 'table'
  if (mount === 'wall') return 'wall'
  if (/라인|리니어|linear|strip|간접/i.test(hint) || w > d * 3) return 'linear'
  if (/다운|매입|downlight/i.test(hint) || w <= 0.16) return 'downlight'
  if (mount === 'ceiling' && h > 0.25) return 'pendant'
  return mount === 'floor' ? 'floor' : 'ceiling'
}

export function Light({ w, d, h, color, glow, hint, mount }: ModelProps & { mount: string }) {
  const shape = lightShape(hint, mount, w, d, h)
  const g = glow ? { glow: glow.color, glowLevel: 0.4 + glow.level * 0.8 } : {}
  const bulb = glow ? glow.color : OFF_BULB
  switch (shape) {
    case 'pendant': {
      const shadeH = Math.min(0.3, Math.max(0.12, w * 0.6))
      const cord = Math.max(0.05, h - shadeH)
      return (
        <group>
          <Cyl p={[0, h - 0.01, 0]} r={0.05} h={0.02} c={color} />
          <Cyl p={[0, h - cord / 2, 0]} r={0.004} h={cord} c="#2a2a2a" seg={6} />
          <Cyl p={[0, shadeH / 2, 0]} r={w / 2} rTop={w * 0.12} h={shadeH} c={color} rough={0.5} seg={28} />
          <Ball p={[0, 0.03, 0]} r={Math.min(0.05, w * 0.2)} c={bulb} {...g} />
        </group>
      )
    }
    case 'downlight':
      return (
        <group>
          <Cyl p={[0, h - 0.004, 0]} r={w / 2} h={0.008} c={shade(color, -0.05)} seg={24} />
          <Cyl p={[0, h - 0.01, 0]} r={w * 0.38} h={0.006} c={bulb} seg={24} {...g} />
        </group>
      )
    case 'linear':
      return <Box p={[0, h - 0.015, 0]} s={[w, 0.03, Math.max(0.03, d)]} c={bulb} {...g} />
    case 'floor':
      return (
        <group>
          <Cyl p={[0, 0.015, 0]} r={Math.min(0.15, w / 2)} h={0.03} c="#2d2d2d" seg={24} />
          <Cyl p={[0, h / 2, 0]} r={0.012} h={h - 0.2} c="#2d2d2d" seg={8} />
          <Cyl p={[0, h - 0.13, 0]} r={Math.min(0.22, w / 2)} rTop={Math.min(0.16, w / 2.6)} h={0.26} c={glow ? glow.color : color} rough={0.9} {...(glow ? { glow: glow.color, glowLevel: 0.25 + glow.level * 0.5 } : {})} />
        </group>
      )
    case 'table':
      return (
        <group>
          <Cyl p={[0, h * 0.3, 0]} r={Math.min(0.07, w / 3)} rTop={0.03} h={h * 0.6} c={color} />
          <Cyl p={[0, h * 0.78, 0]} r={Math.min(0.15, w / 2)} rTop={Math.min(0.11, w / 2.8)} h={h * 0.4} c={glow ? glow.color : '#f2ebdc'} rough={0.9} {...(glow ? { glow: glow.color, glowLevel: 0.25 + glow.level * 0.5 } : {})} />
        </group>
      )
    case 'wall':
      return (
        <group>
          <Box p={[0, h / 2, -d / 2 + 0.01]} s={[Math.min(0.12, w), Math.max(0.08, h * 0.6), 0.02]} c={color} />
          <Cyl p={[0, h * 0.6, 0]} r={Math.min(0.08, w / 2)} rTop={Math.min(0.06, w / 2.5)} h={h * 0.5} c={bulb} seg={20} {...g} />
        </group>
      )
    default:
      return (
        <group>
          <Cyl p={[0, h - Math.max(0.03, h) / 2, 0]} r={w / 2} rTop={w / 2 - 0.01} h={Math.max(0.03, h)} c={color} seg={36} />
          <Cyl p={[0, h - Math.max(0.03, h) - 0.002, 0]} r={w / 2 - 0.02} h={0.004} c={bulb} seg={36} {...g} />
        </group>
      )
  }
}

/** 벽 스위치·콘센트 판 */
export function Plate({ w, h, d, color, hint, outlet }: ModelProps & { outlet?: boolean }) {
  const pw = Math.max(0.07, w)
  const ph = Math.max(0.07, h)
  const depth = Math.max(0.012, Math.min(0.03, d))
  const gangs = outlet ? 1 : /3구|3 ?gang/i.test(hint) ? 3 : /2구|2 ?gang/i.test(hint) ? 2 : 1
  return (
    <group>
      <Box p={[0, ph / 2, 0]} s={[pw, ph, depth]} c={color || '#f6f5f2'} rough={0.4} />
      {outlet
        ? [-1, 1].map((s) => <Box key={s} p={[s * pw * 0.18, ph / 2, depth / 2 + 0.001]} s={[0.008, 0.008, 0.003]} c="#555" />)
        : Array.from({ length: gangs }, (_, i) => (
            <Box key={i} p={[-pw / 2 + (pw / gangs) * (i + 0.5), ph / 2, depth / 2 + 0.003]} s={[pw / gangs - 0.012, ph * 0.7, 0.006]} c={shade(color || '#f6f5f2', -0.06)} />
          ))}
    </group>
  )
}

/** 작은 센서 퍽 */
export function Sensor({ w, d, h, color }: ModelProps) {
  const r = Math.max(0.025, Math.min(w, d) / 2)
  return (
    <group>
      <Cyl p={[0, Math.max(0.015, h) / 2, 0]} r={r} h={Math.max(0.015, h)} c={color || '#fafafa'} rough={0.4} seg={24} />
      <Ball p={[0, Math.max(0.015, h), 0]} r={r * 0.35} c="#e8e8e8" rough={0.2} scale={[1, 0.5, 1]} />
    </group>
  )
}

export function Hub({ w, d, h, color }: ModelProps) {
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color || '#f1f1f1'} rough={0.35} />
      <Cyl p={[0, h + 0.001, d * 0.3]} r={0.006} h={0.002} c="#1fa39a" seg={10} glow="#1fa39a" glowLevel={0.8} />
    </group>
  )
}

/** 공유기: 납작한 상자 + 안테나 */
export function Router({ w, d, h, color }: ModelProps) {
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color || '#2b2f33'} rough={0.4} />
      {[-0.35, 0, 0.35].map((x) => (
        <Box key={x} p={[x * w, h + 0.07, -d / 2 + 0.01]} s={[0.012, 0.14, 0.008]} c={color || '#2b2f33'} />
      ))}
    </group>
  )
}

export function Speaker({ w, d, h, color }: ModelProps) {
  const r = Math.max(0.04, Math.min(w, d) / 2)
  if (h < r) {
    // 납작한 원형 스피커 (허브형)
    return <Ball p={[0, h / 2, 0]} r={r} c={color} rough={0.9} scale={[1, Math.max(0.3, h / (r * 2)), 1]} />
  }
  return (
    <group>
      <Cyl p={[0, h / 2, 0]} r={r} h={h} c={color} rough={0.95} seg={28} />
      <Cyl p={[0, h + 0.002, 0]} r={r * 0.9} h={0.004} c={shade(color, -0.2)} seg={28} />
    </group>
  )
}

export function Camera({ w, d, h, color }: ModelProps & { mount: string }) {
  const r = Math.max(0.035, Math.min(w, d) / 2)
  return (
    <group>
      <Cyl p={[0, h * 0.35, 0]} r={r * 0.8} h={h * 0.7} c={color || '#f2f2f2'} rough={0.3} seg={20} />
      <Ball p={[0, h * 0.75, r * 0.2]} r={r * 0.75} c={color || '#f2f2f2'} rough={0.3} />
      <Cyl p={[0, h * 0.75, r * 0.85]} r={r * 0.35} h={0.01} c="#111" rough={0.05} seg={16} />
    </group>
  )
}

/** 도어록: 문 옆 벽면에 붙은 세로 판 + 키패드 */
export function Lock({ w, d, h, color }: ModelProps) {
  const lw = Math.max(0.06, w)
  const lh = Math.max(0.18, h)
  const ld = Math.max(0.03, Math.min(0.06, d))
  return (
    <group>
      <Box p={[0, lh / 2, 0]} s={[lw, lh, ld]} c={color || '#2b2f33'} rough={0.3} metal={0.4} />
      <Box p={[0, lh * 0.62, ld / 2 + 0.002]} s={[lw * 0.7, lh * 0.3, 0.004]} c="#0f1418" rough={0.05} />
      <Box p={[0, lh * 0.25, ld / 2 + 0.01]} s={[lw * 0.3, 0.12, 0.02]} c="#8b8f93" metal={0.8} rough={0.25} />
    </group>
  )
}

export function Robot({ w, d, h, color }: ModelProps) {
  const r = Math.max(0.15, Math.min(w, d) / 2)
  return (
    <group>
      <Cyl p={[0, h / 2, 0]} r={r} h={h} c={color} rough={0.35} seg={36} />
      <Cyl p={[0, h + 0.012, -r * 0.2]} r={r * 0.22} h={0.025} c={shade(color, 0.2)} seg={20} />
      <Box p={[0, h * 0.55, r * 0.92]} s={[r * 1.1, h * 0.35, 0.04]} c="#1b1d1f" rough={0.2} />
    </group>
  )
}

/** 에어컨·공조: 높으면 스탠드형, 아니면 벽걸이 */
export function Climate({ w, d, h, color }: ModelProps) {
  if (h > 1.2) {
    return (
      <group>
        <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color} rough={0.35} />
        <Box p={[0, h * 0.8, d / 2 + 0.003]} s={[w * 0.75, h * 0.14, 0.006]} c={shade(color, -0.2)} />
      </group>
    )
  }
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color} rough={0.35} />
      <Box p={[0, h * 0.15, d / 2 + 0.003]} s={[w * 0.9, h * 0.12, 0.006]} c={shade(color, -0.25)} />
    </group>
  )
}
