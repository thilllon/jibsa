import type { ReactNode } from 'react'
import { APP_VERSION, blobUrl, sectionHref } from './scroll.ts'
import { Section, SectionHead } from './Section.tsx'

const A = ({ to, children }: { to: string; children: ReactNode }) => (
  <a className="font-medium text-oak-ink underline underline-offset-4" href={sectionHref('/docs', to)}>
    {children}
  </a>
)

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: '우리 집 스위치에 중성선이 없대요. 스마트 스위치를 못 쓰나요?',
    a: (
      <>
        <p>
          한국 아파트, 특히 오래된 단지는 스위치 박스에 중성선(N) 없이 활선(L)과 조명으로 가는 선만 들어오는 경우가 많아요. 이때는 중성선이 필요한 스마트 스위치를 그대로 달 수 없습니다.
        </p>
        <p>
          방법은 네 가지예요. 전면 공사라면 전기 공사 때 스위치 박스까지 중성선을 추가 배선하는 게 가장 깔끔하고, 그 밖에 무중성선(1선식) 스위치, 천장 조명 쪽 릴레이 + 무선 스위치, 스마트 전구 + 스위치 고정이 있어요. 집사는 중성선이
          필요한 제품을 고르면 알려 줍니다. 자세한 비교는 <A to="iot">IoT 설계 가이드</A>에 있어요.
        </p>
        <p>배선을 바꾸는 공사는 직접 하지 말고, 자격을 갖춘 전기공사업 등록 업체에 맡겨 주세요.</p>
      </>
    ),
  },
  {
    q: 'Matter와 Zigbee, 뭘 골라야 하나요?',
    a: (
      <>
        <p>
          둘은 층위가 달라요. Matter는 여러 회사 기기가 같이 동작하게 하는 표준이고, 실제 통신은 Thread·Wi-Fi·이더넷 위에서 해요. Zigbee는 오래 쓰여 온 저전력 메시 통신 방식으로, 코디네이터(허브)가 필요합니다.
        </p>
        <p>
          새로 사는 기기라면 Matter over Thread를 우선 보고, 값싸고 검증된 센서가 필요하면 Zigbee를 섞는 구성이 흔해요. 어느 쪽이든 로컬 제어가 되는지 꼭 확인하세요.
        </p>
      </>
    ),
  },
  {
    q: '무료인가요?',
    a: (
      <p>
        네. MIT 라이선스 오픈소스이고 가입이나 결제가 없어요. AI 사진 분석은 선택 기능이라, 쓰려면 본인 Anthropic API 키가 필요하고 사용한 만큼 Anthropic에 요금이 청구됩니다. 분석을 쓰지 않으면 비용은 들지 않아요.
      </p>
    ),
  },
  {
    q: '시공업체와는 어떻게 같이 쓰나요?',
    a: (
      <p>
        집사의 견적과 공정표는 업체 견적을 대신하지 않고, 상담을 준비하는 자료예요. 자리마다 고른 제품, 마감 면적, IoT 배선 요구(중성선, 매립 박스, 랜선 위치)를 정리해 두면 실측과 견적 비교가 훨씬 빨라져요. 화면을 보여 주거나 백업 파일을
        넘길 수 있고, 업체 전달용 공유 링크는{' '}
        <a className="font-medium text-oak-ink underline underline-offset-4" href={blobUrl('docs/ROADMAP.md')} target="_blank" rel="noreferrer">
          로드맵
        </a>
        에 올라 있어요.
      </p>
    ),
  },
  {
    q: '견적과 공정표, IoT 점검 결과를 그대로 믿어도 되나요?',
    a: (
      <p>
        참고용 추정치로 봐 주세요. 집사는 아직 {APP_VERSION} 실험 단계라 계산 방식과 데이터 형식이 바뀔 수 있고, 실제 시공 결과나 안전을 보증하지 않아요. 금액과 일정은 실측과 업체 견적으로 확인하고, 전기 배선 공사는 자격을 갖춘
        전기공사업 등록 업체에 맡겨 주세요.
      </p>
    ),
  },
  {
    q: '휴대폰에서도 되나요?',
    a: (
      <p>
        네, 모바일 브라우저에서 열려요. 현장에서 사진 찍고 자리·후보를 확인하는 일은 휴대폰이 편하고, 평면도 편집과 3D는 화면이 큰 노트북이 편해요. 데이터는 브라우저마다 따로 저장되니, 기기를 바꿀 때는 백업 파일로 옮겨 주세요.
      </p>
    ),
  },
]

export function Faq() {
  return (
    <Section id="faq" className="border-t border-line">
      <SectionHead id="faq" no="05" kicker="FAQ" title="자주 묻는 질문" />
      <div className="md:pl-[212px]">
        <ul className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <li key={f.q}>
              <details className="group py-1">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-md py-4 text-[16px] font-semibold [&::-webkit-details-marker]:hidden">
                  <span>{f.q}</span>
                  <span aria-hidden className="mt-0.5 font-mono text-[18px] leading-none text-oak-ink transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <div className="flex max-w-3xl flex-col gap-3 pb-5 text-[14.5px] leading-relaxed text-ink-2">{f.a}</div>
              </details>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}
