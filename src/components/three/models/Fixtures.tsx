import { shade } from '../colors.ts'
import { Ball, Box, Cyl, M, type ModelProps } from './Mat.tsx'

/** 욕실·주방 설비 모델. 원점 = 바닥면 가운데, 뒤 = -z (벽 쪽). 단위 m */

const CHROME = '#c9ccd0'
const PORCELAIN = '#f7f7f5'

export function Toilet({ w, d, h, color }: ModelProps) {
  const seatH = Math.min(0.42, h * 0.56)
  const tankD = Math.min(0.2, d * 0.3)
  const bowlR = Math.min(w / 2, (d - tankD) / 2)
  return (
    <group>
      <Cyl p={[0, seatH * 0.4, tankD / 2]} r={bowlR * 0.65} rTop={bowlR * 0.9} h={seatH * 0.8} c={color} rough={0.2} />
      <mesh position={[0, seatH * 0.85, tankD / 2 + 0.02]} scale={[1, 1, 1.25]}>
        <cylinderGeometry args={[bowlR, bowlR * 0.95, seatH * 0.12, 28]} />
        <M c={shade(color, -0.02)} rough={0.25} />
      </mesh>
      <Box p={[0, (seatH * 0.7 + h) / 2, -d / 2 + tankD / 2]} s={[w * 0.95, h - seatH * 0.7, tankD]} c={color} rough={0.2} />
      <Box p={[w * 0.25, h + 0.005, -d / 2 + tankD / 2]} s={[0.05, 0.01, 0.03]} c={CHROME} metal={0.8} rough={0.2} />
    </group>
  )
}

/** 세면대: 욕실이면 하부장 + 세면볼, 아니면 개수대 박스 */
export function Sink({ w, d, h, color, roomKind }: ModelProps) {
  const basin = Math.min(w, d) * 0.38
  if (roomKind === 'kitchen') {
    return (
      <group>
        <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#efebe3" />
        <Box p={[0, h - 0.06, 0.02]} s={[w * 0.7, 0.12, d * 0.6]} c={CHROME} metal={0.7} rough={0.25} />
        <Faucet w={0.05} d={0.2} h={0.3} color={CHROME} hint="" pos={[0, h, -d / 2 + 0.06]} />
      </group>
    )
  }
  const cabinetH = h - 0.15
  return (
    <group>
      <Box p={[0, cabinetH / 2 + 0.12, 0]} s={[w, cabinetH - 0.08, d]} c={shade(color === PORCELAIN ? '#cdb79a' : color, -0.05)} />
      <Box p={[0, h - 0.07, 0]} s={[w, 0.06, d]} c={PORCELAIN} rough={0.2} />
      <Cyl p={[0, h + 0.05, 0.02]} r={basin * 0.8} rTop={basin} h={0.12} c={PORCELAIN} rough={0.15} seg={28} />
      <Faucet w={0.05} d={0.15} h={0.25} color={CHROME} hint="" pos={[0, h - 0.04, -d / 2 + 0.06]} />
      {/* 거울 */}
      <Box p={[0, h + 0.65, -d / 2 + 0.01]} s={[w * 0.85, 0.75, 0.02]} c="#dfe8ec" metal={0.9} rough={0.05} />
    </group>
  )
}

export function Faucet({ h, color, pos = [0, 0, 0] }: ModelProps & { pos?: [number, number, number] }) {
  const hh = Math.max(0.12, h)
  return (
    <group position={pos}>
      <Cyl p={[0, hh / 2, 0]} r={0.018} h={hh} c={color || CHROME} metal={0.85} rough={0.2} />
      <Box p={[0, hh, 0.06]} s={[0.025, 0.025, 0.14]} c={color || CHROME} metal={0.85} rough={0.2} />
    </group>
  )
}

/** 샤워부스·욕조: 이름에 욕조가 있으면 욕조 */
export function Shower({ w, d, h, color, hint }: ModelProps) {
  if (/욕조|bath ?tub|tub/i.test(hint) || h < 1) {
    const th = Math.min(0.6, h)
    return (
      <group>
        <Box p={[0, th / 2, 0]} s={[w, th, d]} c={PORCELAIN} rough={0.2} />
        <Box p={[0, th - 0.05, 0]} s={[w - 0.12, 0.1, d - 0.12]} c="#cfe1e8" rough={0.05} />
        <Faucet w={0.05} d={0.2} h={0.2} color={CHROME} hint="" pos={[0, th, -d / 2 + 0.05]} />
      </group>
    )
  }
  return (
    <group>
      <Box p={[0, 0.03, 0]} s={[w, 0.06, d]} c={shade(color, -0.05)} rough={0.4} />
      {/* 유리 칸막이 두 면 */}
      <Box p={[0, h / 2, d / 2 - 0.005]} s={[w, h, 0.01]} c="#d8ecf2" glass />
      <Box p={[w / 2 - 0.005, h / 2, 0]} s={[0.01, h, d]} c="#d8ecf2" glass />
      <Box p={[0, h / 2, d / 2 - 0.005]} s={[0.02, h, 0.02]} c={CHROME} metal={0.8} />
      {/* 레인 샤워 */}
      <Cyl p={[0, h - 0.15, -d / 2 + 0.2]} r={0.12} h={0.015} c={CHROME} metal={0.85} rough={0.2} seg={24} />
      <Box p={[0, h - 0.1, -d / 2 + 0.1]} s={[0.02, 0.02, 0.2]} c={CHROME} metal={0.85} />
    </group>
  )
}

/** 주방 하부장 런 + 상판 + (깊이가 충분하면) 상부장 */
export function KitchenRun({ w, d, h, color }: ModelProps) {
  const counterT = 0.03
  const base = h - counterT
  const doors = Math.max(1, Math.round(w / 0.6))
  const dw = w / doors
  const upperH = 0.7
  const upperY = 1.45
  return (
    <group>
      <Box p={[0, 0.05, 0.03]} s={[w, 0.1, d - 0.08]} c="#3c3a37" />
      <Box p={[0, (base + 0.1) / 2, 0]} s={[w, base - 0.1, d]} c={color} rough={0.45} />
      {Array.from({ length: doors - 1 }, (_, i) => (
        <Box key={i} p={[-w / 2 + dw * (i + 1), (base + 0.1) / 2, d / 2 + 0.002]} s={[0.005, base - 0.14, 0.004]} c={shade(color, -0.25)} />
      ))}
      <Box p={[0, h - counterT / 2, 0.01]} s={[w + 0.02, counterT, d + 0.02]} c="#e9e7e2" rough={0.25} />
      {/* 쿡탑 */}
      {w > 1.2 && <Box p={[w / 2 - 0.4, h + 0.003, 0]} s={[0.58, 0.006, 0.5]} c="#16181a" rough={0.1} />}
      {/* 개수대 */}
      {w > 1.8 && <Box p={[-w / 2 + 0.6, h - 0.04, 0.02]} s={[0.75, 0.08, 0.42]} c={CHROME} metal={0.7} rough={0.25} />}
      {w > 1.8 && <Faucet w={0.05} d={0.2} h={0.3} color={CHROME} hint="" pos={[-w / 2 + 0.6, h, -d / 2 + 0.07]} />}
      {/* 상부장 */}
      {w > 0.8 && <Box p={[0, upperY + upperH / 2, -d / 2 + 0.17]} s={[w, upperH, 0.34]} c={color} rough={0.45} />}
      {/* 후드 */}
      {w > 1.2 && <Box p={[w / 2 - 0.4, upperY - 0.05, -d / 2 + 0.22]} s={[0.6, 0.1, 0.44]} c={CHROME} metal={0.6} rough={0.3} />}
    </group>
  )
}

/** 가전: 키가 크면 냉장고, 낮고 넓으면 세탁기, 아니면 일반 상자 */
export function Appliance({ w, d, h, color, hint }: ModelProps) {
  if (/세탁|건조|washer|dryer/i.test(hint) || (h < 1.1 && h > 0.6 && Math.abs(w - d) < 0.2)) {
    return (
      <group>
        <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color} rough={0.3} />
        <Cyl p={[0, h * 0.48, d / 2 + 0.01]} r={Math.min(w, h) * 0.3} h={0.02} c="#5b6a73" metal={0.4} rough={0.1} seg={32} />
        <Box p={[0, h - 0.06, d / 2 + 0.005]} s={[w * 0.9, 0.08, 0.01]} c={shade(color, -0.15)} />
      </group>
    )
  }
  if (/tv|티비|텔레비전/i.test(hint) || (d < 0.12 && w > h)) {
    return (
      <group>
        <Box p={[0, h / 2, 0]} s={[w, h, Math.max(0.03, d)]} c="#141618" rough={0.15} />
        <Box p={[0, h / 2, Math.max(0.03, d) / 2 + 0.001]} s={[w * 0.97, h * 0.94, 0.002]} c="#22303a" rough={0.05} metal={0.3} />
      </group>
    )
  }
  const tall = h > 1.4
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={color} rough={0.3} metal={0.2} />
      {tall && <Box p={[0, h * 0.62, d / 2 + 0.002]} s={[w, 0.006, 0.004]} c={shade(color, -0.3)} />}
      {tall && w > 0.75 && <Box p={[0, h * 0.55, d / 2 + 0.002]} s={[0.006, h * 0.9, 0.004]} c={shade(color, -0.3)} />}
      <Box p={[w > 0.75 && tall ? -0.04 : w / 2 - 0.06, tall ? h * 0.7 : h * 0.8, d / 2 + 0.02]} s={[0.02, tall ? 0.35 : 0.05, 0.03]} c="#9aa0a5" metal={0.7} />
    </group>
  )
}

/** 식물·소품: 화분 + 잎 덩어리 */
export function Plant({ w, d, h, color }: ModelProps) {
  const potH = Math.min(0.35, h * 0.3)
  const potR = Math.min(w, d) * 0.32
  const leaf = color && color !== '#000000' ? color : '#5f8b4c'
  const r = Math.max(0.08, Math.min(w, d) * 0.45)
  return (
    <group>
      <Cyl p={[0, potH / 2, 0]} r={potR * 0.8} rTop={potR} h={potH} c="#d9cbb5" rough={0.9} />
      <Cyl p={[0, potH + (h - potH) * 0.25, 0]} r={0.012} h={(h - potH) * 0.5} c="#6b5a3e" />
      <Ball p={[0, potH + (h - potH) * 0.6, 0]} r={r} c={leaf} rough={0.9} scale={[1, Math.max(1, (h - potH) / (r * 2.4)), 1]} />
      <Ball p={[r * 0.5, potH + (h - potH) * 0.45, r * 0.3]} r={r * 0.6} c={shade(leaf, -0.12)} rough={0.9} />
      <Ball p={[-r * 0.45, potH + (h - potH) * 0.5, -r * 0.3]} r={r * 0.55} c={shade(leaf, 0.1)} rough={0.9} />
    </group>
  )
}

/** 그 밖의 물건: 둥근 모서리 느낌의 상자 */
export function Generic({ w, d, h, color }: ModelProps) {
  return <Box p={[0, h / 2, 0]} s={[Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d)]} c={color} />
}
