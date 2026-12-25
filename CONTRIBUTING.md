# 기여 안내

집사에 관심 가져 주셔서 고마워요. 버그 제보, 문서 수정, 제품 데이터 추가, 기능 구현 모두 환영합니다.

## 개발 환경

- Node.js 22 이상(`.nvmrc`), pnpm 10

```bash
git clone https://github.com/thilllon/jibsa && cd jibsa
pnpm i
pnpm dev          # http://127.0.0.1:5400
pnpm typecheck    # tsc 타입 검사
pnpm test         # Vitest 단위 테스트
pnpm build        # 타입 검사 + 프로덕션 빌드
```

개발 서버는 `127.0.0.1`에만 열려요. 다른 기기(휴대폰)에서 확인하려면 `pnpm dev --host`로 잠깐 열고, 끝나면 닫아 주세요.

## 코드 구조 먼저 보기

1. [`src/types.ts`](src/types.ts) — 데이터 계약. 모든 모듈이 이 타입만 공유해요.
2. [`src/store.ts`](src/store.ts) — 전역 상태와 액션, IndexedDB 저장.
3. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — 모듈 지도와 데이터 흐름.

## 코드 스타일

- **TypeScript strict.** `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`가 켜져 있어요. 타입만 가져올 때는 `import type`을 쓰고, 로컬 import에는 `.ts`/`.tsx` 확장자를 붙여요.
  ```ts
  import type { Spot } from '../types.ts'
  import { formatWon } from '../lib/util.ts'
  ```
- **단위**: 길이는 cm, 금액은 원(부가세 포함), 각도는 도(degree, 시계 방향). 평면 좌표는 왼쪽 위 원점, x 오른쪽, y 아래.
- **상태 변경**은 store 액션(`addSpot`, `updateSpot`, …)이나 `mutate(draft => …)`로만 해요. 화면은 selector로 필요한 조각만 구독해요: `useStore((s) => s.home.rooms)`.
- **계산 로직은 `src/engine/`의 순수 함수**로 두고 Vitest 테스트를 같이 써요. React나 브라우저 API에 의존하지 않게 해 주세요.
- **스타일**은 Tailwind 4 유틸리티와 [`src/styles.css`](src/styles.css)의 토큰(`paper`, `ink`, `oak`, `volt`, `brick`, `leaf`, …)만 써요. 새 색을 하드코딩하지 말아 주세요.
- **공용 UI**는 [`src/components/ui.tsx`](src/components/ui.tsx)의 `Button`, `Card`, `Badge`, `Field` 등을 먼저 찾아 써요.
- **한국어 라벨**은 [`src/lib/labels.ts`](src/lib/labels.ts)에서 한 곳으로 관리해요.
- **화면 문구**: 짧고 자연스러운 한국어. 안내 문장은 해요체, 라벨은 짧게. 없는 기능을 있는 것처럼 쓰지 않아요.
- **주석**: 한국어로, "왜"를 설명해야 할 때만 짧게.
- **접근성**: 아이콘 버튼에는 `aria-label`, 키보드로 모든 동작이 가능하게, 360px 폭에서도 깨지지 않게.
- **빈 상태**: 방·자리·사진이 하나도 없어도 어떤 화면도 죽으면 안 돼요.
- **의존성 추가**는 PR 설명에 이유를 적어 주세요. 번들 크기와 개인정보(외부 전송)에 민감한 프로젝트예요.

## 테스트

```bash
pnpm test                         # 전체
pnpm exec vitest run src/engine   # 일부만
```

- 엔진(견적, 공정, IoT 점검, 시뮬레이터 등)을 고치면 테스트를 같이 고치거나 추가해요.
- 경계 사례를 넣어 주세요: 빈 집, 자리 없는 방, 고른 제품이 없는 자리, 지워진 제품을 가리키는 id.

## 카탈로그에 제품 더하기

기본 카탈로그는 [`src/data/catalog.ts`](src/data/catalog.ts)에 있어요. 정확성이 가장 중요해요.

- **사양은 제조사 공식 사양서 기준**으로 적어요. 블로그·리뷰만으로 채우지 말아 주세요.
- IoT 제품은 특히 다음을 확인해요:
  - `transports` — 실제 무선 방식 (Thread / Zigbee / Wi-Fi / BLE …)
  - `matter` — Matter 인증 여부 (Matter 브리지를 거쳐서만 되는 건 `false`)
  - `role` — 일반 기기인지, 허브·브리지·Thread 보더 라우터·Zigbee 코디네이터인지
  - `needsNeutral` — 스위치 박스 중성선 필요 여부 (한국 아파트에서 아주 중요해요)
  - `power` — 상시 전원 / 배터리 / USB / PoE
  - `localControl` — 인터넷·제조사 클라우드 없이 동작하는지
- `dims`는 cm(가로 w × 깊이 d × 높이 h). 마감재는 0으로 두고 `priceUnit`을 `m2`나 `m`로.
- 가격은 참고값이에요. PR 설명에 **출처 링크와 확인 날짜**를 남겨 주세요. 특정 판매처 홍보 목적의 추가는 받지 않아요.
- `id`는 안정적인 slug로 (예: `light-brand-model`). 한 번 정한 id는 바꾸지 않아요(사용자 데이터가 참조해요).
- `source: 'seed'`로 둬요.

## PR 흐름

1. [이슈](https://github.com/thilllon/jibsa/issues/new/choose)로 먼저 이야기해 주세요 (작은 수정이나 오타는 바로 PR도 괜찮아요). 버그 제보, 기능 제안, 제품 데이터 양식이 있어요.
2. 브랜치를 만들어 작업하고, `pnpm typecheck`와 `pnpm test`가 통과하는지 확인해요. PR을 열면 GitHub Actions CI가 타입 검사, 테스트, 빌드를 자동으로 돌려요.
3. 커밋 메시지는 [Conventional Commits](https://www.conventionalcommits.org/) 형식을 권해요. 예: `feat(iot): 보더 라우터 누락 경고`, `fix(plan): 다각형 꼭짓점 스냅 오류`.
4. PR 템플릿의 체크리스트를 채워 주세요. **무엇을, 왜** 바꿨는지와 확인 방법을 적어요. 화면이 바뀌면 전후 스크린샷을 붙여 주세요(실제 개인 집 사진은 넣지 말고 데모 집으로).
5. 리뷰를 거쳐 병합돼요. 사용자에게 보이는 변경은 [CHANGELOG.md](CHANGELOG.md)의 `Unreleased`에 한 줄 적어 주세요.

## 데이터 모델을 바꿔야 할 때

`src/types.ts`는 모든 화면이 공유하는 계약이에요. 바꿀 때는:

- 가능하면 **선택(optional) 필드 추가**처럼 하위 호환되는 방식으로.
- 기존 저장 데이터가 깨지면 `store.ts`의 `migrate()`와 `version`을 함께 올려요.
- [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md)도 같이 고쳐요.

## 보안 문제

API 키 노출이나 개인정보 유출 같은 보안 문제는 공개 이슈로 올리지 말고 [SECURITY.md](SECURITY.md)의 방법으로 알려 주세요.

## 행동 규칙

서로 존중해 주세요. 다른 사람의 집 사진이나 주소 같은 개인정보를 이슈·PR에 올리지 말아 주세요. 자세한 내용은 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)에 있어요.
