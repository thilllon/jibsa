import type { CSSProperties } from 'react'

/**
 * 히어로 도면 그림: 벽이 한 줄씩 그려지고 → 자리가 톡톡 생기고 → 허브에서 신호가 퍼진다.
 * 데모 집(84㎡)과 같은 배치지만 data/demo.ts에 의존하지 않는다(랜딩 번들을 가볍게 유지).
 * 좌표 단위는 cm.
 */

type R = { name: string; x0: number; y0: number; x1: number; y1: number }

const ROOMS: R[] = [
  { name: '작은방', x0: 0, y0: 0, x1: 300, y1: 380 },
  { name: '욕실', x0: 300, y0: 0, x1: 500, y1: 220 },
  { name: '현관', x0: 500, y0: 0, x1: 660, y1: 220 },
  { name: '주방·식당', x0: 660, y0: 0, x1: 940, y1: 380 },
  { name: '욕실', x0: 940, y0: 0, x1: 1200, y1: 200 },
  { name: '드레스룸', x0: 940, y0: 200, x1: 1200, y1: 380 },
  { name: '복도', x0: 300, y0: 220, x1: 660, y1: 380 },
  { name: '아이방', x0: 0, y0: 380, x1: 330, y1: 760 },
  { name: '거실', x0: 330, y0: 380, x1: 830, y1: 760 },
  { name: '안방', x0: 830, y0: 380, x1: 1200, y1: 760 },
  { name: '발코니', x0: 0, y0: 760, x1: 1200, y1: 880 },
]

type S = { x: number; y: number; iot?: boolean }

/** 가구·마감 자리(oak)와 IoT 자리(volt) */
const SPOTS: S[] = [
  { x: 580, y: 690 }, // 소파
  { x: 580, y: 420 }, // TV장
  { x: 1015, y: 490 }, // 안방 침대
  { x: 165, y: 680 }, // 아이방 침대
  { x: 800, y: 110 }, // 식탁
  { x: 150, y: 90 }, // 책상
  { x: 985, y: 335 }, // 붙박이장
  { x: 580, y: 40, iot: true }, // 도어록
  { x: 500, y: 560, iot: true }, // 거실 조명
  { x: 1015, y: 730, iot: true }, // 블라인드
  { x: 400, y: 170, iot: true }, // 누수 센서
  { x: 260, y: 430, iot: true }, // 재실 센서
  { x: 800, y: 330, iot: true }, // 주방 조명
  { x: 1150, y: 430, iot: true }, // 온습도
]

const HUB = { x: 480, y: 300 }

const v = (o: Record<string, string | number>) => o as CSSProperties

export function HeroPlan({ className }: { className?: string }) {
  const iot = SPOTS.filter((s) => s.iot)
  return (
    <svg
      viewBox="-80 -90 1360 1110"
      className={className}
      role="img"
      aria-labelledby="hero-plan-title hero-plan-desc"
      fontFamily="inherit"
    >
      <title id="hero-plan-title">84㎡ 아파트 평면도 예시</title>
      <desc id="hero-plan-desc">방 11개로 나뉜 평면도 위에 가구 자리와 IoT 기기 자리가 표시되고, 복도의 허브에서 신호가 퍼져 나가는 그림</desc>

      {/* 치수선 */}
      <g className="jb-fade" style={v({ '--d': '1500ms' })} stroke="var(--color-blueprint)" strokeWidth={2} fill="var(--color-blueprint)">
        <line x1={0} y1={-46} x2={1200} y2={-46} />
        <line x1={0} y1={-62} x2={0} y2={-30} />
        <line x1={1200} y1={-62} x2={1200} y2={-30} />
        <line x1={660} y1={-56} x2={660} y2={-36} />
        <text x={330} y={-58} textAnchor="middle" fontSize={24} stroke="none" fontFamily="var(--font-mono)">
          6,600
        </text>
        <text x={930} y={-58} textAnchor="middle" fontSize={24} stroke="none" fontFamily="var(--font-mono)">
          5,400
        </text>
        <line x1={-46} y1={0} x2={-46} y2={880} />
        <line x1={-62} y1={0} x2={-30} y2={0} />
        <line x1={-62} y1={880} x2={-30} y2={880} />
        <text x={-58} y={440} textAnchor="middle" fontSize={24} stroke="none" fontFamily="var(--font-mono)" transform="rotate(-90 -58 440)">
          8,800
        </text>
      </g>

      {/* 바닥 톤 */}
      <g className="jb-fade" style={v({ '--d': '1300ms' })}>
        <rect x={330} y={380} width={500} height={380} fill="var(--color-oak-soft)" opacity={0.55} />
        <rect x={830} y={380} width={370} height={380} fill="var(--color-oak-soft)" opacity={0.35} />
        <rect x={0} y={760} width={1200} height={120} fill="var(--color-sunken)" opacity={0.7} />
      </g>

      {/* 벽 */}
      <g fill="none" stroke="var(--color-ink)" strokeLinejoin="round">
        <path className="jb-draw" style={v({ '--i': 0 })} pathLength={1} strokeWidth={12} d="M0 0H1200V880H0Z" />
        {ROOMS.map((r, i) => (
          <path
            key={i}
            className="jb-draw"
            style={v({ '--i': i + 1 })}
            pathLength={1}
            strokeWidth={5}
            d={`M${r.x0} ${r.y0}H${r.x1}V${r.y1}H${r.x0}Z`}
          />
        ))}
      </g>

      {/* 창(남쪽)과 현관문 */}
      <g className="jb-fade" style={v({ '--d': '1600ms' })}>
        {[
          [60, 270],
          [400, 760],
          [900, 1130],
        ].map(([a, b]) => (
          <g key={a}>
            <rect x={a} y={754} width={b - a} height={12} fill="var(--color-surface)" />
            <line x1={a} y1={756} x2={b} y2={756} stroke="var(--color-blueprint)" strokeWidth={2.5} />
            <line x1={a} y1={764} x2={b} y2={764} stroke="var(--color-blueprint)" strokeWidth={2.5} />
          </g>
        ))}
        <rect x={540} y={-6} width={80} height={12} fill="var(--color-surface)" />
        <path d="M540 0 V80 M540 80 A80 80 0 0 0 620 0" fill="none" stroke="var(--color-ink-3)" strokeWidth={2.5} />
      </g>

      {/* 방 이름 */}
      <g className="jb-fade" style={v({ '--d': '1800ms' })} fill="var(--color-ink-3)" fontSize={26} fontWeight={600} textAnchor="middle">
        {ROOMS.map((r, i) => (
          <text key={i} x={(r.x0 + r.x1) / 2} y={(r.y0 + r.y1) / 2 + (r.name === '거실' ? -40 : 8)}>
            {r.name}
          </text>
        ))}
      </g>

      {/* 허브 → IoT 기기 연결 */}
      <g stroke="var(--color-volt)" strokeWidth={2.5} opacity={0.55} fill="none">
        {iot.map((s, i) => (
          <path key={i} className="jb-link" style={v({ '--i': i })} pathLength={1} d={`M${HUB.x} ${HUB.y}L${s.x} ${s.y}`} />
        ))}
      </g>

      {/* 신호 고리 */}
      <g fill="none" stroke="var(--color-volt)" strokeWidth={2}>
        {[0, 1, 2].map((i) => (
          <circle key={i} className="jb-ring" style={v({ '--i': i })} cx={HUB.x} cy={HUB.y} r={300} vectorEffect="non-scaling-stroke" />
        ))}
      </g>

      {/* 자리 */}
      {SPOTS.map((s, i) =>
        s.iot ? (
          <g key={i} className="jb-pop" style={v({ '--i': i })}>
            <circle cx={s.x} cy={s.y} r={17} fill="var(--color-volt)" stroke="var(--color-surface)" strokeWidth={5} />
            <circle cx={s.x} cy={s.y} r={5} fill="var(--color-surface)" />
          </g>
        ) : (
          <g key={i} className="jb-pop" style={v({ '--i': i })}>
            <circle cx={s.x} cy={s.y} r={19} fill="var(--color-surface)" stroke="var(--color-oak)" strokeWidth={6} />
            <circle cx={s.x} cy={s.y} r={6} fill="var(--color-oak-ink)" />
          </g>
        ),
      )}

      {/* 허브 */}
      <g className="jb-pop" style={v({ '--i': 15 })}>
        <rect x={HUB.x - 26} y={HUB.y - 26} width={52} height={52} rx={12} fill="var(--color-ink)" />
        <circle cx={HUB.x} cy={HUB.y} r={9} fill="var(--color-volt)" />
      </g>

      {/* 말풍선: 자리 하나를 짚어 준다 */}
      <g className="jb-fade" style={v({ '--d': '3300ms' })}>
        <path d="M598 676 L660 610" stroke="var(--color-ink)" strokeWidth={2.5} />
        <rect x={650} y={540} width={210} height={74} rx={10} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={2.5} />
        <text x={668} y={571} fontSize={22} fontWeight={700} fill="var(--color-ink)">
          거실 · 소파 자리
        </text>
        <text x={668} y={600} fontSize={19} fill="var(--color-ink-3)" fontFamily="var(--font-mono)">
          후보 3 · 선택 1
        </text>
      </g>

      {/* 표제란 */}
      <g className="jb-fade" style={v({ '--d': '900ms' })} fontFamily="var(--font-mono)">
        <rect x={760} y={918} width={440} height={86} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={3} />
        <line x1={1000} y1={918} x2={1000} y2={1004} stroke="var(--color-ink)" strokeWidth={2} />
        <line x1={760} y1={960} x2={1200} y2={960} stroke="var(--color-ink)" strokeWidth={2} />
        <text x={776} y={948} fontSize={21} fontWeight={700} fill="var(--color-ink)">
          집사 / A-101
        </text>
        <text x={776} y={990} fontSize={19} fill="var(--color-ink-3)">
          평면도 · 1:100
        </text>
        <text x={1016} y={948} fontSize={19} fill="var(--color-ink-3)">
          전용 84㎡
        </text>
        <text x={1016} y={990} fontSize={19} fill="var(--color-ink-3)">
          자리 14 · IoT 7
        </text>
      </g>

      {/* 방위 */}
      <g className="jb-fade" style={v({ '--d': '1100ms' })} transform="translate(-20 960)">
        <circle r={30} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} />
        <path d="M0 -26 L10 8 L0 2 L-10 8Z" fill="var(--color-ink)" />
        <text y={-38} textAnchor="middle" fontSize={20} fontWeight={700} fill="var(--color-ink)" fontFamily="var(--font-mono)">
          N
        </text>
      </g>
    </svg>
  )
}
