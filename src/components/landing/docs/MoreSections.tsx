import { CLONE_COMMANDS, GITHUB_URL, blobUrl } from '../scroll.ts'
import { AppLink, Callout, Code, DocSection, ExtLink, H3, Pre, Ul } from './prose.tsx'

/** 문서 3부: 견적·공정표 · 데이터 · AI · 기여 */

export function BudgetSection({ no }: { no: number }) {
  return (
    <DocSection id="budget" no={no} title="견적·공정표 읽는 법">
      <Callout tone="warn" title="모든 금액과 일정은 추정치예요">
        <p>집사의 견적과 공정표는 계획을 세우고 업체 견적을 비교하기 위한 출발점이에요. 실제 금액과 기간은 현장 실측, 자재 수급, 업체 단가, 관리 규약(공사 가능 시간·소음 규정)에 따라 달라져요.</p>
      </Callout>
      <H3>견적 (자재 명세)</H3>
      <Ul>
        <li>
          <b className="text-ink">자리 제품</b>: 자리에서 고른 제품 가격 × 수량. 후보만 있고 고르지 않은 자리는 합계에 들어가지 않아요.
        </li>
        <li>
          <b className="text-ink">마감재</b>: 방의 바닥·천장 면적이나 벽 면적(대략 둘레 × 천장 높이)에 단가(원/㎡)를 곱해요. 실제 발주량은 자투리(로스)만큼 더 필요하다는 점을 감안하세요.
        </li>
        <li>
          <b className="text-ink">시공비</b>: 공정표의 공정마다 추정 시공비가 붙어요. 지역과 시기에 따라 차이가 크니 업체 견적과 나란히 놓고 보세요.
        </li>
        <li>설정한 예산과 합계를 비교하고, 카테고리별로 어디에 돈이 몰리는지 확인하세요.</li>
      </Ul>
      <H3>공정표</H3>
      <p>
        공정은 보통 <Code>철거 → 설비(배관) → 전기·통신 → 목공 → 타일 → 도장 → 도배 → 바닥 → 주방·욕실 설치 → 가구 반입 → IoT 세팅 → 입주 청소</Code> 순서로 진행돼요. 공정마다 먼저 끝나야 하는 공정(선후 관계)이 있고, 앞 공정이 밀리면 뒤 공정도
        함께 밀려요. 현장과 업체에 따라 도배와 바닥 순서처럼 바뀌는 부분도 있어요.
      </p>
      <Ul>
        <li>전기·통신 공정 전에 스위치 박스 중성선, 랜선 경로, 매립 박스 위치, 천장 센서 위치를 확정해야 해요. 이 단계를 놓치면 벽을 다시 뜯어야 해요.</li>
        <li>각 공정의 체크리스트는 현장에 들를 때 확인할 항목이에요.</li>
        <li>
          시작일은 <AppLink to="/app/settings">설정</AppLink>에서 정해요. 공휴일과 아파트 공사 불가일은 따로 반영되지 않으니 업체 일정과 맞춰 보세요.
        </li>
      </Ul>
    </DocSection>
  )
}

export function DataSection({ no }: { no: number }) {
  return (
    <DocSection id="data" no={no} title="데이터·백업">
      <p>
        집사에는 서버가 없어요. 집 데이터는 이 브라우저의 IndexedDB에 저장되고(키 <Code>jibsa:home</Code>), 사진은 같은 저장소에 Blob으로 따로 들어가요. 고칠 때마다 자동 저장돼요.
      </p>
      <Ul>
        <li>
          <b className="text-ink">브라우저마다 따로예요.</b> 노트북 크롬과 휴대폰 사파리의 데이터는 서로 보이지 않아요. 기기를 옮길 때는 백업 파일로 옮겨요.
        </li>
        <li>
          <b className="text-ink">브라우저 데이터를 지우면 함께 사라져요.</b> 사이트 데이터 삭제, 시크릿 창 닫기, 저장 공간 부족 시 브라우저의 정리로 지워질 수 있어요. 큰 결정을 한 날에는 백업을 내려받아 두세요.
        </li>
        <li>
          <b className="text-ink">백업과 복원</b>은 <AppLink to="/app/settings">설정</AppLink>에서 해요. 백업 파일에는 API 키가 들어가지 않아요.
        </li>
        <li>
          <b className="text-ink">처음부터 다시</b>: 설정에서 데모 집을 다시 불러오거나 빈 집으로 시작할 수 있어요. 지금 데이터를 덮어쓰니 먼저 백업하세요.
        </li>
      </Ul>
    </DocSection>
  )
}

export function AiSection({ no }: { no: number }) {
  return (
    <DocSection id="ai" no={no} title="AI 분석과 비용">
      <p>
        AI 사진 분석은 선택 기능이에요. <AppLink to="/app/settings">설정</AppLink>에 본인의 Anthropic API 키를 넣으면, 사진 화면에서 분석 버튼을 누른 사진만 브라우저에서 Anthropic API로 직접 보내요. 집사를 거쳐 가는 서버는 없어요.
      </p>
      <H3>무엇을 알려 주나요</H3>
      <Ul>
        <li>방 종류와 대략적인 크기(가로·깊이·천장 높이) 추정</li>
        <li>바닥·벽·천장 마감 재질과 상태(양호·낡음·손상), 손볼 거리</li>
        <li>사진 속 기존 물건과 그대로 둘지 여부</li>
        <li>들어갈 만한 자리 제안(사진 위 위치와 이유 포함). 받아들일지는 직접 정해요.</li>
      </Ul>
      <Callout title="추정은 추정일 뿐이에요">
        <p>사진 한 장으로 잰 크기는 오차가 커요. 평면도에는 줄자나 레이저 거리계로 잰 값을 넣으세요.</p>
      </Callout>
      <H3>비용</H3>
      <Ul>
        <li>요금은 Anthropic이 API 키 계정에 직접 청구해요. 집사는 요금을 받지 않아요.</li>
        <li>
          사진은 크기에 따라 입력 토큰으로 계산돼요. 대략 <Code>가로 px × 세로 px ÷ 750</Code> 토큰이고, 아주 큰 사진은 보내기 전에 줄어들어요. 분석 결과 텍스트도 출력 토큰으로 계산돼요.
        </li>
        <li>
          모델별 단가는 <ExtLink to="https://www.anthropic.com/pricing">Anthropic 가격 페이지</ExtLink>에서 확인하세요. 설정에서 모델을 바꿀 수 있어요.
        </li>
        <li>같은 사진을 다시 분석하면 다시 청구돼요. 결과는 사진에 저장되니 필요할 때만 다시 돌리세요.</li>
      </Ul>
      <H3>키 다루기</H3>
      <Ul>
        <li>키는 이 브라우저의 IndexedDB에만 저장되고 백업 파일에서는 빠져요.</li>
        <li>브라우저에서 API를 직접 부르는 구조라, 같은 브라우저의 확장 프로그램 등이 키에 접근할 수 있다는 점을 알아 두세요. Anthropic 콘솔에서 집사 전용 키를 만들고 사용 한도를 정해 두면 안전해요.</li>
        <li>공용 컴퓨터에서는 쓰고 나서 설정에서 키를 지우세요.</li>
      </Ul>
    </DocSection>
  )
}

export function ContributeSection({ no }: { no: number }) {
  return (
    <DocSection id="contribute" no={no} title="기여하기">
      <p>
        집사는 MIT 라이선스 오픈소스예요. 버그 제보, 문서 수정, 제품 데이터 추가, 기능 구현 모두 환영해요. 저장소는 <ExtLink to={GITHUB_URL}>GitHub</ExtLink>에 있어요.
      </p>
      <Pre>{`${CLONE_COMMANDS.join('\n')}
pnpm i
pnpm dev          # http://127.0.0.1:5400
pnpm typecheck    # 타입 검사
pnpm test         # 단위 테스트 (vitest)`}</Pre>
      <Ul>
        <li>
          데이터 모델은 <Code>src/types.ts</Code> 한 곳에 있어요. 모든 화면이 이 타입만 공유하니 여기부터 읽으면 구조가 보여요.
        </li>
        <li>
          계산(견적, 공정, IoT 점검, 자동화 실행)은 <Code>src/engine/</Code>의 순수 함수예요. 고칠 때는 테스트를 같이 고쳐 주세요.
        </li>
        <li>
          카탈로그에 제품을 더할 때는 통신 방식, Matter 지원, 중성선 필요 여부, 로컬 제어 여부를 제조사 사양서 기준으로 정확히 적어 주세요. 가격은 참고값이라 출처와 날짜를 PR에 남겨 주세요.
        </li>
        <li>화면 문구는 짧고 자연스러운 한국어로, 코드 주석은 "왜"를 설명할 때만 짧게 써요.</li>
      </Ul>
      <p>
        자세한 규칙은 <ExtLink to={blobUrl('CONTRIBUTING.md')}>CONTRIBUTING.md</ExtLink>, 앞으로의 계획은 <ExtLink to={blobUrl('docs/ROADMAP.md')}>ROADMAP.md</ExtLink>에 있어요.
      </p>
    </DocSection>
  )
}
