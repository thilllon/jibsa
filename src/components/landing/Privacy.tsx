import { href } from '../../lib/router.ts'
import { sectionHref } from './scroll.ts'
import { Section, SectionHead } from './Section.tsx'

const POINTS: { title: string; body: string }[] = [
  {
    title: '사진과 데이터는 브라우저 밖으로 나가지 않아요',
    body: '집 구조, 사진, 고른 제품, 예산은 이 브라우저의 IndexedDB에만 저장됩니다. 집사에는 계정도, 데이터를 받는 서버도 없어요.',
  },
  {
    title: 'AI 분석은 내 키로, 버튼을 누를 때만',
    body: '분석 버튼을 누른 사진 한 장만 내 API 키로 Anthropic API에 직접 보냅니다. 중간 서버를 거치지 않고, 키를 넣지 않으면 아무것도 전송되지 않아요.',
  },
  {
    title: '내보내기 파일에 키는 들어가지 않아요',
    body: '백업 파일을 만들 때 API 키는 빼고 저장합니다. 파일을 업체나 가족에게 건네도 키가 함께 넘어가지 않아요.',
  },
  {
    title: '사진의 위치 정보는 지워요',
    body: '사진을 가져올 때 EXIF 메타데이터(GPS 좌표, 촬영 기기 정보)를 제거하고 저장합니다. 우리 집 주소가 사진에 묻어 다니지 않게요.',
  },
]

export function Privacy() {
  return (
    <Section id="privacy" className="bg-ink text-paper">
      <SectionHead id="privacy" no="03" kicker="프라이버시" title="우리 집 도면은 우리 집에만" invert>
        집 구조와 사진은 꽤 민감한 정보예요. 그래서 처음부터 서버 없이 동작하도록 만들었습니다.
      </SectionHead>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr]">
        <DataFlow />
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {POINTS.map((p) => (
            <li key={p.title} className="border-t border-paper/20 pt-4">
              <h3 className="text-[16px] font-bold">{p.title}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-paper/75">{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-10 text-[14px] text-paper/75">
        자세한 내용은{' '}
        <a className="text-oak underline underline-offset-4" href={sectionHref('/docs', 'data')}>
          데이터·백업
        </a>
        과{' '}
        <a className="text-oak underline underline-offset-4" href={sectionHref('/docs', 'ai')}>
          AI 분석과 비용
        </a>{' '}
        문서에 있어요. 키는{' '}
        <a className="text-oak underline underline-offset-4" href={href('/app/settings')}>
          설정
        </a>
        에서 언제든 지울 수 있어요.
      </p>
    </Section>
  )
}

/** 데이터 흐름도: 브라우저 안에 모두 있고, 밖으로는 Anthropic 한 갈래뿐 */
function DataFlow() {
  const paper = 'var(--color-paper)'
  return (
    <figure>
      <svg viewBox="0 0 520 360" className="h-auto w-full" role="img" aria-labelledby="flow-title" fontFamily="inherit">
        <title id="flow-title">데이터 흐름: 사진·집 데이터·API 키는 브라우저 안 IndexedDB에 있고, 분석 버튼을 눌렀을 때만 사진 한 장이 Anthropic API로 직접 전송된다. 집사 서버는 없다.</title>
        <rect x={10} y={20} width={300} height={320} rx={14} fill="none" stroke={paper} strokeWidth={2} />
        <rect x={10} y={20} width={300} height={34} rx={14} fill={paper} opacity={0.08} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={30 + i * 14} cy={37} r={4} fill={paper} opacity={0.5} />
        ))}
        <text x={160} y={42} textAnchor="middle" fontSize={13} fill={paper} opacity={0.8} fontFamily="var(--font-mono)">
          내 브라우저
        </text>
        <rect x={34} y={78} width={252} height={236} rx={10} fill="none" stroke="var(--color-oak)" strokeWidth={1.5} strokeDasharray="5 4" />
        <text x={48} y={102} fontSize={12} fill="var(--color-oak)" fontFamily="var(--font-mono)">
          IndexedDB
        </text>
        {[
          ['사진 (EXIF 제거)', 124],
          ['방 · 자리 · 제품', 176],
          ['자동화 · 예산 · 공정', 228],
          ['API 키 (선택)', 280],
        ].map(([label, y]) => (
          <g key={label}>
            <rect x={52} y={Number(y) - 8} width={216} height={38} rx={7} fill={paper} opacity={0.1} />
            <text x={68} y={Number(y) + 16} fontSize={15} fill={paper}>
              {label}
            </text>
          </g>
        ))}
        {/* Anthropic으로 가는 유일한 길 */}
        <path d="M268 135 C 330 135, 340 90, 392 90" fill="none" stroke="var(--color-volt)" strokeWidth={2.5} />
        <path d="M384 83 L394 90 L384 97" fill="none" stroke="var(--color-volt)" strokeWidth={2.5} strokeLinecap="round" />
        <rect x={396} y={62} width={116} height={56} rx={10} fill="none" stroke="var(--color-volt)" strokeWidth={2} />
        <text x={454} y={87} textAnchor="middle" fontSize={14} fontWeight={700} fill={paper}>
          Anthropic API
        </text>
        <text x={454} y={106} textAnchor="middle" fontSize={11} fill={paper} opacity={0.7}>
          내 키 · 직접 호출
        </text>
        <text x={330} y={150} fontSize={11} fill="var(--color-volt)" fontFamily="var(--font-mono)">
          분석 버튼 누를 때
        </text>
        <text x={330} y={166} fontSize={11} fill="var(--color-volt)" fontFamily="var(--font-mono)">
          사진 1장만
        </text>
        {/* 서버는 없다 */}
        <path d="M310 250 H392" stroke={paper} strokeWidth={2} strokeDasharray="4 5" opacity={0.4} />
        <rect x={396} y={222} width={116} height={56} rx={10} fill="none" stroke={paper} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.5} />
        <text x={454} y={247} textAnchor="middle" fontSize={14} fill={paper} opacity={0.6}>
          집사 서버
        </text>
        <text x={454} y={266} textAnchor="middle" fontSize={11} fill={paper} opacity={0.6}>
          없음
        </text>
        <path d="M343 238 l22 24 M365 238 l-22 24" stroke="var(--color-brick)" strokeWidth={3} strokeLinecap="round" />
      </svg>
    </figure>
  )
}
