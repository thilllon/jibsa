import type { ReactNode } from 'react'
import { Section, SectionHead } from './Section.tsx'

/** 기능 목록. 실제로 있는 기능만 적는다. */
const FEATURES: { code: string; title: string; body: ReactNode; glyph: ReactNode }[] = [
  {
    code: 'F-01',
    title: '자리마다 후보 비교',
    body: '한 자리에 후보 제품을 여러 개 담아 가격·크기·사양을 나란히 보고 하나를 고릅니다. 비교 중 → 결정 → 주문 → 설치까지 상태도 기록해요.',
    glyph: (
      <g>
        <rect x={4} y={6} width={10} height={20} rx={2} />
        <rect x={18} y={6} width={10} height={20} rx={2} fill="var(--color-oak)" stroke="var(--color-oak-ink)" />
      </g>
    ),
  },
  {
    code: 'F-02',
    title: '평면도와 3D',
    body: '방·문·창·자리를 도면에서 편집하고, 같은 데이터를 3D로 둘러봐요. 치수는 모두 cm라 실측값을 그대로 넣으면 됩니다.',
    glyph: (
      <g>
        <path d="M4 12 L16 6 L28 12 L16 18 Z" />
        <path d="M4 12 V22 L16 28 L28 22 V12 M16 18 V28" />
      </g>
    ),
  },
  {
    code: 'F-03',
    title: 'Matter·Thread·Zigbee 점검',
    body: '고른 기기가 어떤 방식으로 통신하는지, 허브나 보더 라우터가 빠지지 않았는지, 스위치 박스에 중성선이 필요한지 짚어 줘요.',
    glyph: (
      <g>
        <circle cx={16} cy={16} r={3} fill="var(--color-volt)" stroke="none" />
        <circle cx={16} cy={16} r={8} />
        <circle cx={16} cy={16} r={13} strokeDasharray="3 3" />
      </g>
    ),
  },
  {
    code: 'F-04',
    title: 'Home Assistant YAML 내보내기',
    body: '집사에서 만든 자동화와 장면을 Home Assistant 설정 형식으로 내보내요. 입주한 뒤 실제 기기에 옮겨 쓰는 출발점이 됩니다.',
    glyph: (
      <g>
        <path d="M8 6 H20 L26 12 V26 H8 Z" />
        <path d="M12 16 H22 M12 20 H19" />
      </g>
    ),
  },
  {
    code: 'F-05',
    title: 'AI 사진 분석 (내 키 사용)',
    body: '내 Anthropic API 키를 넣으면, 분석 버튼을 누른 사진만 보내 방 종류·크기 추정·마감 상태·제안 자리를 받아 와요. 키가 없어도 다른 기능은 모두 쓸 수 있어요.',
    glyph: (
      <g>
        <rect x={4} y={7} width={24} height={18} rx={3} />
        <path d="M9 21 L14 15 L18 19 L21 16 L25 21" />
        <path d="M24 3 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1 Z" fill="var(--color-oak)" stroke="none" />
      </g>
    ),
  },
  {
    code: 'F-06',
    title: '로컬 우선 · 개인정보',
    body: '가입도 서버도 없어요. 집 구조, 사진, 예산은 브라우저 IndexedDB에만 저장되고, 백업 파일로 직접 옮길 수 있어요.',
    glyph: (
      <g>
        <rect x={7} y={14} width={18} height={13} rx={2} />
        <path d="M11 14 V10 a5 5 0 0 1 10 0 V14" />
      </g>
    ),
  },
]

export function Features() {
  return (
    <Section id="features" className="jb-hatch border-y border-line">
      <SectionHead id="features" no="02" kicker="기능" title="못 하나, 스위치 하나까지 내가 정해요">
        견적서 한 줄로 뭉뚱그려지던 결정들을 자리 단위로 풀어 둡니다. 무엇이 어디에 들어가는지 한눈에 보이니, 업체와 대화할 때도 기준이 생겨요.
      </SectionHead>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.code} className="relative rounded-xl bg-surface p-5 shadow-card">
            <div className="mb-4 flex items-start justify-between">
              <svg viewBox="0 0 32 32" aria-hidden className="size-9" fill="none" stroke="var(--color-ink)" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
                {f.glyph}
              </svg>
              <span className="font-mono text-[11px] text-ink-3">{f.code}</span>
            </div>
            <h3 className="text-[16.5px] font-bold tracking-tight">{f.title}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{f.body}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}
