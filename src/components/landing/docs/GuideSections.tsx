import { AppLink, Callout, Code, DocLink, DocSection, H3, Kbd, Table, Ul } from './prose.tsx'

/** 문서 1부: 시작하기 ~ 자리와 후보 */

export function StartSection({ no }: { no: number }) {
  return (
    <DocSection id="start" no={no} title="시작하기">
      <p>
        집사는 집 한 채를 <b className="text-ink">방 → 자리 → 후보 제품 → 고른 제품</b> 순서로 쪼개서 다루는 인테리어·IoT 플래너예요. 가입 없이 브라우저에서 바로 열리고, 데이터는 이 브라우저에만 저장됩니다.
      </p>
      <Ul ordered>
        <li>
          <AppLink to="/app">한눈에</AppLink> 화면에서 데모 집(84㎡ 판상형 아파트)을 둘러보며 흐름을 익혀요. 데모를 고쳐도 괜찮아요.
        </li>
        <li>
          준비가 되면 <AppLink to="/app/settings">설정</AppLink>에서 빈 집으로 새로 시작하고 집 이름과 예산을 정해요.
        </li>
        <li>
          <AppLink to="/app/photos">사진</AppLink>을 방마다 올리고, <AppLink to="/app/plan">평면도</AppLink>에서 방과 문·창을 그려요.
        </li>
        <li>
          <AppLink to="/app/spots">자리별 제품</AppLink>에서 자리를 만들고 후보를 모아 하나씩 골라요.
        </li>
        <li>
          <AppLink to="/app/iot">IoT</AppLink>에서 기기 구성을 점검하고 자동화를 만들어 시뮬레이터로 돌려 봐요.
        </li>
        <li>
          <AppLink to="/app/budget">견적</AppLink>과 <AppLink to="/app/schedule">공정표</AppLink>로 돈과 일정을 정리해요.
        </li>
      </Ul>
      <Callout title="용어 세 가지">
        <p>
          <b>방</b>: 평면도 위 다각형 하나. 천장 높이와 바닥·벽·천장 마감을 가져요.
          <br />
          <b>자리</b>: "이 구석에 무엇이 들어간다"의 단위. 거실 소파 자리, 현관 센서등 자리, 욕실 수전 자리처럼요.
          <br />
          <b>후보</b>: 한 자리에 놓고 비교하는 제품들. 그중 하나를 고르면 견적·3D·IoT에 반영돼요.
        </p>
      </Callout>
    </DocSection>
  )
}

export function PhotoSection({ no }: { no: number }) {
  return (
    <DocSection id="photos" no={no} title="사진 찍는 법">
      <p>사진은 평면도를 그릴 때 기준이 되고, AI 분석을 쓴다면 분석 품질을 좌우해요. 아래만 지키면 휴대폰 기본 카메라로 충분합니다.</p>
      <Ul>
        <li>
          <b className="text-ink">방 모서리에서 대각선으로.</b> 모서리에 등을 붙이고 반대편 모서리를 향해 찍으면 벽 두 면과 바닥·천장이 한 장에 들어와 크기를 가늠하기 좋아요.
        </li>
        <li>
          <b className="text-ink">방마다 2~4장.</b> 마주 보는 두 모서리에서 한 장씩이 기본이고, 주방·욕실처럼 설비가 많은 곳은 설비 쪽을 한두 장 더 찍어요.
        </li>
        <li>
          <b className="text-ink">창을 등지고 찍지 말고, 창을 정면으로 두지도 말기.</b> 역광이면 실내가 검게 나오고 마감 상태가 안 보여요. 창이 옆에 오도록 서는 게 가장 좋아요.
        </li>
        <li>
          <b className="text-ink">바닥과 천장이 나오게.</b> 걸레받이, 몰딩, 천장 조명 위치까지 보여야 자리 잡기가 쉬워요. 광각(0.5×)이 있으면 써요.
        </li>
        <li>
          <b className="text-ink">수평 맞추기.</b> 카메라 격자를 켜고 문틀·벽 모서리가 세로로 곧게 서도록 찍어요. 기울어진 사진은 치수 감이 흐려져요.
        </li>
        <li>
          <b className="text-ink">스위치·콘센트·분전반은 따로 가까이.</b> IoT 설계 때 스위치 박스 구성(몇 구인지, 중성선이 있는지)을 다시 보게 돼요.
        </li>
      </Ul>
      <Callout title="위치 정보는 지워져요">
        <p>사진을 가져올 때 EXIF 메타데이터(GPS 좌표, 기기 정보)를 제거하고 이 브라우저에만 저장해요. 원본 파일은 바뀌지 않아요.</p>
      </Callout>
    </DocSection>
  )
}

const SHORTCUTS: [string, string][] = [
  ['V', '선택·이동. 눌러서 고르고 끌어서 옮겨요. 빈 곳을 끌면 화면이 움직여요'],
  ['R', '사각형 방 그리기 (끌어서). 선택 도구로 자리를 골랐을 때는 자리를 15° 돌려요 (Shift는 반대로)'],
  ['P', '다각형 방 그리기. 점을 차례로 찍고 첫 점·Enter·더블클릭으로 닫아요'],
  ['D', '문 달기 (방 벽을 클릭)'],
  ['W', '창 달기 (방 벽을 클릭)'],
  ['S', '자리 만들기 (방 안을 클릭하고 종류 고르기)'],
  ['M', '거리 재기 (두 점 클릭, 꼭짓점·벽에 붙어요)'],
  ['Delete / Backspace', '선택한 자리·문·창·방 지우기'],
  ['⌘Z / Ctrl+Z', '되돌리기'],
  ['⇧⌘Z / Ctrl+Y', '다시 하기'],
  ['Space', '누른 채 끌어서 화면 이동'],
  ['Esc', '그리던 것 취소, 선택 도구로 돌아가기'],
]

export function PlanSection({ no }: { no: number }) {
  return (
    <DocSection id="plan" no={no} title="평면도 편집">
      <p>
        평면도는 cm 단위 좌표를 써요. 원점은 왼쪽 위, 오른쪽이 x, 아래쪽이 y예요. 실측한 값을 그대로 넣으면 3D·견적의 면적 계산이 맞아떨어집니다. 관리사무소나 분양 자료의 평면도가 있다면 옆에 띄워 두고 그대로 따라 그리는 게 가장 빨라요.
      </p>
      <H3>단축키</H3>
      <Table
        head={['키', '하는 일']}
        rows={SHORTCUTS.map(([k, d]) => [
          <span className="flex flex-wrap gap-1">
            {k.split(' / ').map((x) => (
              <Kbd key={x}>{x}</Kbd>
            ))}
          </span>,
          d,
        ])}
      />
      <p className="text-[13.5px] text-ink-3">입력칸에 글자를 쓰는 중에는 단축키가 동작하지 않아요. 그릴 때 Shift는 수평·수직으로 맞추고, Alt는 스냅을 꺼요.</p>
      <H3>그리는 순서</H3>
      <Ul ordered>
        <li>바깥 큰 방(거실, 안방)부터 사각형으로 잡고, 욕실·드레스룸처럼 작은 방을 붙여요.</li>
        <li>벽 두께는 따로 그리지 않아요. 방끼리 변을 맞붙이면 돼요.</li>
        <li>문과 창은 방의 한 변 위에 놓여요. 변 시작점에서의 거리와 폭·높이를 속성에서 고쳐요. 창은 창턱 높이도 넣어요.</li>
        <li>방마다 천장 높이를 확인해요. 한국 아파트는 보통 230~240cm, 욕실은 우물천장 때문에 더 낮은 경우가 많아요.</li>
      </Ul>
    </DocSection>
  )
}

export function SpotSection({ no }: { no: number }) {
  return (
    <DocSection id="spots" no={no} title="자리와 후보">
      <p>
        자리는 위치(평면 좌표, 회전, 바닥에서의 높이)와 붙는 곳(바닥·벽·천장·상판), 종류(카테고리), 수량을 가져요. 같은 자리를 사진 위에도 점으로 찍어 둘 수 있어서, 사진을 보면서 "여기에 뭐가 들어가지"를 확인할 수 있어요.
      </p>
      <H3>후보를 모으고 고르기</H3>
      <Ul>
        <li>자리에 후보를 여러 개 담아 가격, 크기(가로×깊이×높이 cm), 재질, IoT 사양을 나란히 비교해요.</li>
        <li>하나를 고르면 그 제품이 3D와 견적에 들어가요. 후보는 지우지 않아도 돼요. 나중에 마음이 바뀌면 다시 고르면 됩니다.</li>
        <li>
          상태는 <Code>아이디어 → 비교 중 → 결정 → 주문 → 설치 완료</Code> 순서로 바꿔 가며 진행 상황을 기록해요.
        </li>
        <li>
          원하는 제품이 카탈로그에 없으면 <AppLink to="/app/catalog">카탈로그</AppLink>에서 직접 추가해요. 쇼핑몰 링크, 가격, 치수를 적어 두면 돼요.
        </li>
      </Ul>
      <H3>마감재는 방에, 물건은 자리에</H3>
      <p>
        바닥재·벽지·도장·천장재처럼 면 전체에 들어가는 마감은 방의 마감으로 고르고, 단가(원/㎡)에 면적을 곱해 견적에 들어가요. 소파, 조명, 스위치처럼 개수로 세는 것은 자리로 다뤄요.
      </p>
      <Callout tone="iot" title="고른 제품에 IoT 사양이 있으면">
        <p>
          그 자리는 자동으로 IoT 기기가 돼요. 통신 방식, Matter 지원, 전원, 중성선 필요 여부를 바탕으로 <DocLink to="iot">IoT 점검</DocLink>과 시뮬레이터에 들어갑니다.
        </p>
      </Callout>
    </DocSection>
  )
}
