import { shade } from '../colors.ts'
import { Box, Cyl, type ModelProps } from './Mat.tsx'

/** 가구 모델. 원점 = 바닥면 가운데, 너비 x, 깊이 z(뒤 = -z), 높이 y. 단위 m */

const LEG = '#3b3632'

export function Sofa({ w, d, h, color }: ModelProps) {
  const seatH = Math.min(0.45, h * 0.55)
  const arm = Math.min(0.18, w * 0.1)
  const back = Math.min(0.22, d * 0.25)
  const cushion = shade(color, 0.08)
  const n = w > 1.6 ? 3 : w > 1.1 ? 2 : 1
  const cw = (w - arm * 2) / n
  return (
    <group>
      <Box p={[0, 0.06, 0]} s={[w - 0.04, 0.06, d - 0.04]} c={LEG} />
      <Box p={[0, (0.09 + seatH * 0.7) / 2 + 0.045, 0]} s={[w, seatH * 0.7 - 0.09, d]} c={color} />
      {Array.from({ length: n }, (_, i) => (
        <Box key={i} p={[-w / 2 + arm + cw * (i + 0.5), seatH * 0.85, back / 2 + 0.01]} s={[cw - 0.02, seatH * 0.3, d - back - 0.04]} c={cushion} rough={0.95} />
      ))}
      <Box p={[0, (seatH * 0.7 + h) / 2, -d / 2 + back / 2]} s={[w, h - seatH * 0.7, back]} c={color} rough={0.9} />
      <Box p={[-w / 2 + arm / 2, (seatH * 0.7 + h * 0.78) / 2, 0]} s={[arm, h * 0.78 - seatH * 0.7, d]} c={color} rough={0.9} />
      <Box p={[w / 2 - arm / 2, (seatH * 0.7 + h * 0.78) / 2, 0]} s={[arm, h * 0.78 - seatH * 0.7, d]} c={color} rough={0.9} />
    </group>
  )
}

export function Bed({ w, d, h, color }: ModelProps) {
  const frameH = Math.min(0.3, h * 0.32)
  const mattH = 0.22
  const head = Math.max(h, frameH + mattH + 0.25)
  return (
    <group>
      <Box p={[0, frameH / 2, 0.03]} s={[w, frameH, d - 0.06]} c={color} />
      <Box p={[0, frameH + mattH / 2, 0.04]} s={[w - 0.06, mattH, d - 0.12]} c="#f4f1ea" rough={0.95} />
      {/* 이불 */}
      <Box p={[0, frameH + mattH + 0.02, d * 0.16]} s={[w - 0.02, 0.05, d * 0.62]} c={shade(color, 0.35)} rough={1} />
      {/* 베개 */}
      {(w > 1.2 ? [-w / 4, w / 4] : [0]).map((x) => (
        <Box key={x} p={[x, frameH + mattH + 0.06, -d / 2 + 0.3]} s={[Math.min(0.6, w / 2 - 0.12), 0.1, 0.35]} c="#ffffff" rough={1} />
      ))}
      <Box p={[0, head / 2, -d / 2 + 0.04]} s={[w + 0.04, head, 0.08]} c={shade(color, -0.1)} />
    </group>
  )
}

/** 테이블·책상: 상판 + 다리 4개 */
export function Table({ w, d, h, color, hint }: ModelProps) {
  const top = 0.035
  const round = /원형|round/i.test(hint)
  const leg = 0.045
  const inset = 0.06
  if (round) {
    return (
      <group>
        <Cyl p={[0, h - top / 2, 0]} r={Math.min(w, d) / 2} h={top} c={color} seg={40} />
        <Cyl p={[0, (h - top) / 2, 0]} r={0.04} h={h - top} c={LEG} />
        <Cyl p={[0, 0.015, 0]} r={Math.min(w, d) / 4} h={0.03} c={LEG} seg={32} />
      </group>
    )
  }
  const legs: [number, number][] = [
    [-w / 2 + inset, -d / 2 + inset],
    [w / 2 - inset, -d / 2 + inset],
    [-w / 2 + inset, d / 2 - inset],
    [w / 2 - inset, d / 2 - inset],
  ]
  return (
    <group>
      <Box p={[0, h - top / 2, 0]} s={[w, top, d]} c={color} rough={0.55} />
      {legs.map(([x, z]) => (
        <Box key={`${x},${z}`} p={[x, (h - top) / 2, z]} s={[leg, h - top, leg]} c={LEG} />
      ))}
    </group>
  )
}

export function Desk(props: ModelProps) {
  const { w, d, h, color } = props
  return (
    <group>
      <Table {...props} />
      {/* 서랍 */}
      <Box p={[w / 2 - 0.25, h - 0.15, 0]} s={[0.4, 0.2, d - 0.12]} c={shade(color, -0.08)} />
    </group>
  )
}

export function Chair({ w, d, h, color }: ModelProps) {
  const seat = Math.min(0.46, h * 0.55)
  const leg = 0.03
  const legs: [number, number][] = [
    [-w / 2 + 0.04, -d / 2 + 0.04],
    [w / 2 - 0.04, -d / 2 + 0.04],
    [-w / 2 + 0.04, d / 2 - 0.04],
    [w / 2 - 0.04, d / 2 - 0.04],
  ]
  return (
    <group>
      <Box p={[0, seat - 0.025, 0]} s={[w, 0.05, d]} c={color} />
      <Box p={[0, (seat + h) / 2, -d / 2 + 0.025]} s={[w, h - seat, 0.04]} c={color} />
      {legs.map(([x, z]) => (
        <Box key={`${x},${z}`} p={[x, (seat - 0.05) / 2, z]} s={[leg, seat - 0.05, leg]} c={LEG} />
      ))}
    </group>
  )
}

/** 수납장·붙박이장: 몸통 + 문 틈 + 손잡이 */
export function Storage({ w, d, h, color }: ModelProps) {
  const doors = Math.max(1, Math.round(w / 0.5))
  const dw = w / doors
  const gap = shade(color, -0.25)
  return (
    <group>
      <Box p={[0, 0.04, 0.01]} s={[w - 0.02, 0.08, d - 0.04]} c={shade(color, -0.3)} />
      <Box p={[0, (h + 0.08) / 2, 0]} s={[w, h - 0.08, d]} c={color} rough={0.5} />
      {Array.from({ length: doors - 1 }, (_, i) => (
        <Box key={i} p={[-w / 2 + dw * (i + 1), (h + 0.08) / 2, d / 2 + 0.002]} s={[0.006, h - 0.12, 0.004]} c={gap} />
      ))}
      {Array.from({ length: doors }, (_, i) => (
        <Box key={`h${i}`} p={[-w / 2 + dw * (i + 0.5) + (i % 2 ? -dw * 0.35 : dw * 0.35), Math.min(h * 0.55, 1.05), d / 2 + 0.012]} s={[0.015, 0.12, 0.02]} c="#8b8f93" metal={0.6} rough={0.3} />
      ))}
    </group>
  )
}

/** 책장: 옆판 2 + 선반 여러 장 + 책 몇 권 */
export function Shelf({ w, d, h, color }: ModelProps) {
  const t = 0.02
  const boards = Math.max(2, Math.round(h / 0.35))
  const gap = (h - t) / (boards - 1)
  const books = ['#7d4e3a', '#2f5d8a', '#c9a24c', '#4f8a3c', '#8c3f5a']
  return (
    <group>
      <Box p={[-w / 2 + t / 2, h / 2, 0]} s={[t, h, d]} c={color} />
      <Box p={[w / 2 - t / 2, h / 2, 0]} s={[t, h, d]} c={color} />
      <Box p={[0, h / 2, -d / 2 + 0.005]} s={[w, h, 0.01]} c={shade(color, -0.12)} />
      {Array.from({ length: boards }, (_, i) => (
        <Box key={i} p={[0, t / 2 + gap * i, 0]} s={[w - t * 2, t, d]} c={color} />
      ))}
      {h > 0.5 &&
        Array.from({ length: boards - 1 }, (_, i) =>
          Array.from({ length: 3 }, (_, k) => {
            const bh = Math.min(gap - 0.04, 0.22 + ((i + k) % 3) * 0.03)
            return <Box key={`${i}-${k}`} p={[-w / 2 + 0.08 + k * 0.05 + (i % 2) * w * 0.3, t + gap * i + bh / 2, 0]} s={[0.035, bh, d * 0.8]} c={books[(i + k) % books.length]} />
          }),
        )}
    </group>
  )
}

export function Rug({ w, d, h, color, hint }: ModelProps) {
  const t = Math.max(0.008, h)
  if (/원형|round/i.test(hint)) return <Cyl p={[0, t / 2, 0]} r={Math.min(w, d) / 2} h={t} c={color} seg={48} rough={1} />
  return (
    <group>
      <Box p={[0, t / 2, 0]} s={[w, t, d]} c={color} rough={1} />
      <Box p={[0, t + 0.001, 0]} s={[w * 0.8, 0.001, d * 0.75]} c={shade(color, -0.1)} rough={1} />
    </group>
  )
}

/** 커튼: 레일 + 주름진 패널 두 장 */
export function Curtain({ w, d, h, color }: ModelProps) {
  const folds = Math.max(4, Math.round(w / 0.12))
  const panelW = w * 0.32
  return (
    <group>
      <Box p={[0, h - 0.02, 0]} s={[w + 0.1, 0.03, 0.05]} c="#bdb8ae" metal={0.3} />
      {[-1, 1].map((side) =>
        Array.from({ length: Math.ceil(folds / 2) }, (_, i) => (
          <Box key={`${side}-${i}`} p={[side * (w / 2 - panelW / 2) + (i - folds / 4) * (panelW / (folds / 2)), (h - 0.04) / 2, (i % 2) * Math.min(0.04, d)]} s={[panelW / (folds / 2) + 0.01, h - 0.06, 0.015]} c={i % 2 ? shade(color, -0.06) : color} rough={1} />
        )),
      )}
    </group>
  )
}

/** 전동 블라인드: 상단 박스 + 내려온 천 */
export function Blind({ w, h, color, state }: ModelProps) {
  // 시뮬레이터 cover = 열림 %. 상태가 없으면 반쯤 내린 모습
  const open = typeof state?.cover === 'number' ? Math.max(0, Math.min(100, state.cover)) : 45
  const drop = Math.max(0.02, (h - 0.12) * (1 - open / 100))
  return (
    <group>
      <Box p={[0, h - 0.05, 0]} s={[w + 0.04, 0.09, 0.09]} c="#e8e6e1" />
      <Box p={[0, h - 0.1 - drop / 2, 0.02]} s={[w, drop, 0.01]} c={color} rough={1} />
      <Box p={[0, h - 0.1 - drop, 0.02]} s={[w, 0.025, 0.025]} c="#c8c4bc" />
    </group>
  )
}
