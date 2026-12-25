import type { ReactNode } from 'react'

/** "어떻게 동작하나요" 단계별 작은 도면 그림. 모두 장식이라 스크린리더에서는 숨긴다. */

const stroke = { fill: 'none', stroke: 'var(--color-ink)', strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 160 110" aria-hidden className="h-auto w-full" fontFamily="inherit">
      {children}
    </svg>
  )
}

/** 1. 방 모서리에서 대각선으로 찍기 */
export function PhotoArt() {
  return (
    <Frame>
      <rect x={20} y={14} width={120} height={82} {...stroke} />
      <path d="M28 88 L108 30" stroke="var(--color-oak)" strokeWidth={2} strokeDasharray="4 4" fill="none" />
      <path d="M100 26 L112 28 L106 38" stroke="var(--color-oak)" strokeWidth={2} fill="none" strokeLinecap="round" />
      <g transform="translate(20 80) rotate(-36)">
        <rect x={0} y={-8} width={20} height={14} rx={3} fill="var(--color-ink)" />
        <circle cx={10} cy={-1} r={4} fill="var(--color-paper)" />
      </g>
      <path d="M132 22 h-8 M132 22 v8" {...stroke} stroke="var(--color-volt)" />
      <path d="M28 22 h8 M28 22 v8" {...stroke} stroke="var(--color-volt)" />
      <text x={80} y={108} textAnchor="middle" fontSize={9} fill="var(--color-ink-3)" fontFamily="var(--font-mono)">
        모서리 → 대각선
      </text>
    </Frame>
  )
}

/** 2. 방 나누기와 치수 */
export function PlanArt() {
  return (
    <Frame>
      <rect x={22} y={22} width={116} height={72} {...stroke} strokeWidth={3} />
      <path d="M70 22 V94 M70 60 H138 M104 22 V60" {...stroke} />
      <path d="M22 12 H138 M22 8 V16 M138 8 V16" stroke="var(--color-blueprint)" strokeWidth={1.5} />
      <text x={80} y={10} textAnchor="middle" fontSize={8} fill="var(--color-blueprint)" fontFamily="var(--font-mono)">
        5,800
      </text>
      <rect x={28} y={66} width={36} height={22} fill="var(--color-oak-soft)" />
      <path d="M86 94 a14 14 0 0 1 14 -14 M86 94 v-14" {...stroke} strokeWidth={1.5} stroke="var(--color-ink-3)" />
    </Frame>
  )
}

/** 3. 한 자리에 후보 셋, 하나 선택 */
export function SpotArt() {
  return (
    <Frame>
      <circle cx={30} cy={55} r={10} fill="var(--color-surface)" stroke="var(--color-oak)" strokeWidth={4} />
      <circle cx={30} cy={55} r={3} fill="var(--color-oak-ink)" />
      <path d="M42 55 H58 M58 30 V80 M58 30 H66 M58 55 H66 M58 80 H66" {...stroke} strokeWidth={1.5} />
      {[18, 43, 68].map((y, i) => (
        <g key={y}>
          <rect
            x={68}
            y={y}
            width={76}
            height={22}
            rx={4}
            fill={i === 1 ? 'var(--color-ink)' : 'var(--color-surface)'}
            stroke="var(--color-ink)"
            strokeWidth={1.5}
          />
          <rect x={73} y={y + 5} width={12} height={12} rx={2} fill={i === 1 ? 'var(--color-oak)' : 'var(--color-sunken)'} />
          <rect x={90} y={y + 7} width={i === 1 ? 32 : 40} height={3} rx={1.5} fill={i === 1 ? 'var(--color-paper)' : 'var(--color-line)'} />
          <rect x={90} y={y + 13} width={22} height={3} rx={1.5} fill={i === 1 ? 'var(--color-oak)' : 'var(--color-line)'} />
          {i === 1 && <path d="M128 54 l4 4 l7 -8" stroke="var(--color-oak)" strokeWidth={2.2} fill="none" strokeLinecap="round" />}
        </g>
      ))}
    </Frame>
  )
}

/** 4. 허브 중심 메시와 신호 */
export function IotArt() {
  const nodes = [
    [34, 28],
    [128, 24],
    [140, 78],
    [30, 84],
    [84, 96],
  ]
  return (
    <Frame>
      {nodes.map(([x, y]) => (
        <path key={`${x}`} d={`M80 55 L${x} ${y}`} stroke="var(--color-volt)" strokeWidth={1.5} opacity={0.6} />
      ))}
      <path d="M34 28 L128 24 M128 24 L140 78 M30 84 L84 96" stroke="var(--color-volt)" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
      <circle cx={80} cy={55} r={26} fill="none" stroke="var(--color-volt)" strokeWidth={1.2} opacity={0.35} />
      <circle cx={80} cy={55} r={40} fill="none" stroke="var(--color-volt)" strokeWidth={1.2} opacity={0.2} />
      {nodes.map(([x, y]) => (
        <circle key={`n${x}`} cx={x} cy={y} r={6} fill="var(--color-volt)" stroke="var(--color-paper)" strokeWidth={2} />
      ))}
      <rect x={70} y={45} width={20} height={20} rx={5} fill="var(--color-ink)" />
      <circle cx={80} cy={55} r={4} fill="var(--color-volt)" />
    </Frame>
  )
}

/** 5. 공정표 막대와 합계 */
export function BudgetArt() {
  const bars: [number, number, string][] = [
    [0, 22, 'var(--color-ink-3)'],
    [16, 30, 'var(--color-blueprint)'],
    [40, 26, 'var(--color-oak)'],
    [60, 34, 'var(--color-oak)'],
    [88, 20, 'var(--color-volt)'],
  ]
  return (
    <Frame>
      <path d="M20 14 V92 H146" {...stroke} strokeWidth={1.5} />
      {[40, 70, 100, 130].map((x) => (
        <path key={x} d={`M${x} 14 V92`} stroke="var(--color-line)" strokeWidth={1} />
      ))}
      {bars.map(([x, w, c], i) => (
        <rect key={i} x={24 + x} y={20 + i * 14} width={w} height={8} rx={2} fill={c} />
      ))}
      <text x={146} y={106} textAnchor="end" fontSize={10} fontWeight={700} fill="var(--color-ink)" fontFamily="var(--font-mono)">
        ₩ 합계
      </text>
    </Frame>
  )
}
