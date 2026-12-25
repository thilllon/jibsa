# 아키텍처

집사는 서버 없는 단일 페이지 앱(SPA)이에요. 빌드 결과는 정적 파일뿐이고, 모든 상태는 브라우저 안에서 만들어지고 저장됩니다.

## 한눈에

```
                ┌────────────── 브라우저 ──────────────┐
  사진 파일 ──▶ │ lib/photos (EXIF 제거, Blob 저장)     │
                │        │                              │
                │        ▼                              │
                │  store.ts (zustand + immer)  ◀──┐     │
                │   └ Home (types.ts)             │     │
                │        │  selector 구독          │ 액션 │
                │        ▼                        │     │
                │  screens/* ── components/* ─────┘     │
                │        │                              │
                │        ▼                              │
                │  engine/* (순수 함수: 견적, 공정,      │
                │   IoT 점검, 자동화 시뮬레이션, HA YAML)│
                │                                       │
                │  IndexedDB  ◀── 300ms 디바운스 저장    │
                └───────────────────┬───────────────────┘
                                    │ (선택) 분석 버튼을 누른 사진 1장
                                    ▼
                          Anthropic API (사용자 키, 직접 호출)
```

## 모듈 지도

| 경로 | 역할 |
| --- | --- |
| `src/types.ts` | 데이터 계약. 모든 모듈이 공유하는 유일한 타입 정의 |
| `src/store.ts` | 전역 상태(`useStore`), 액션, 제품 조회(`productById`, `allProducts`, `chosenProduct`), 저장·불러오기(`hydrate`), `migrate` |
| `src/engine/` | 순수 계산 로직과 테스트. React·DOM에 의존하지 않음. `simStore.ts`는 시뮬레이터의 런타임 상태(별도 zustand 스토어) |
| `src/screens/` | 라우트 하나당 화면 하나. `App.tsx`에서 `lazy()`로 나눠 불러와요 |
| `src/components/` | 화면 사이 공용 조각. `ui.tsx`(버튼·카드·입력 등), 자리 상세(`SpotInspector`), 제품 선택(`ProductPicker`), `landing/`(소개·문서 페이지) |
| `src/data/` | 기본 카탈로그(`catalog.ts`, `source: 'seed'`), 데모 집(`demo.ts`) |
| `src/lib/` | 해시 라우터(`router.ts`), 한국어 라벨(`labels.ts`), 사진 저장(`photos.ts`), 포맷·기하 유틸(`util.ts`), AI 분석(`ai.ts` — BYOK Claude 비전 호출, 응답 zod 검증. 앱에서 외부 API로 요청을 보내는 유일한 코드) |
| `src/styles.css` | Tailwind 4 `@theme` 디자인 토큰 |

## 라우팅

`lib/router.ts`의 해시 라우터를 써요(`#/app/plan`). 정적 호스팅에서 새로고침해도 깨지지 않고 서버 설정이 필요 없어요.

- `#/` 소개 페이지, `#/docs` 사용 안내 — 앱 셸 밖에서 단독으로 그려짐
- `#/app/*` — 사이드바가 있는 앱 셸 안의 화면들 (`App.tsx`의 `APP_NAV`)
- 쿼리는 해시 뒤에 붙여요: `#/docs?s=iot`. 페이지 안 이동에 `<a href="#id">`를 쓰면 라우트가 바뀌므로 쓰지 않아요.

## 상태와 저장

- 상태는 **집(Home) 한 채를 통째로** 들고 있는 zustand 스토어 하나예요. immer 미들웨어라 액션 안에서 draft를 직접 고쳐도 돼요.
- 화면은 selector로 필요한 조각만 구독해요(`useStore((s) => s.home.spots)`). 불필요한 다시 그리기를 줄이려고요.
- 변경이 생기면 300ms 디바운스로 IndexedDB(`jibsa:home`)에 저장해요. 앱 시작 때 `hydrate()`가 불러오고 `migrate()`로 스키마를 맞춰요.
- 저장된 스키마 버전을 모르면 덮어쓰기 전에 원본을 `jibsa:home:backup-<버전>` 키로 한 번 남겨요(`backupKey`). API 키는 사본에서 빼고 새 집으로 옮겨요.
- 사진 Blob은 집 JSON과 따로 IndexedDB에 저장하고, `Photo.blobKey`로 참조해요. 집 JSON이 가벼워야 저장이 빨라서예요.
- 평면도 레이어 표시 설정만 localStorage(`jibsa:plan-layers`)에 둬요.
- 기본 카탈로그(seed)는 코드에 들어 있고 저장하지 않아요. 사용자가 추가한 제품만 `home.products`에 저장되고, 조회할 때 둘을 합쳐요.
- 삭제 시 참조 정리: 방을 지우면 그 방의 자리·문/창이, 자리를 지우면 그 자리를 가리키는 자동화 트리거·조건·동작과 장면 상태가 함께 정리돼요(`pruneSpotRefs`).

## 엔진은 순수 함수

견적(BOM) 합산, 공정표 생성, IoT 구성 점검, 자동화 실행(시뮬레이터), Home Assistant YAML 생성처럼 "입력 → 결과"가 분명한 로직은 `src/engine/`에 순수 함수로 둬요.

- 입력은 `Home`(또는 그 일부)과 제품 조회 함수, 출력은 평범한 객체.
- 시간·난수·DOM에 의존하지 않아 Vitest로 바로 테스트할 수 있어요(`vite.config.ts`의 `test.environment = 'node'`).
- 화면은 엔진 결과를 그리기만 해요. 같은 계산을 화면 여러 곳에서 다시 구현하지 않아요.

## 평면도와 3D

- **평면도**는 SVG로 그려요. 좌표가 cm 그대로라 카메라(이동·배율) 하나를 `<g transform>`으로 걸어 확대·이동하고, 클릭 판정은 DOM이 아니라 순수 함수(`components/plan/geometry.ts`의 `hitTest`)로 해요. 편집은 되돌리기 기록(`components/plan/history.ts`)을 거치고, 방은 다각형(`Room.points`, 시계 방향), 문·창은 방의 변 번호와 오프셋(`Opening.edgeIndex`, `offset`)으로 위치가 정해져요.
- **3D**는 three.js + react-three-fiber + drei로 같은 데이터를 그려요. 좌표 변환은 평면 x → 3D x, 평면 y → 3D z, 높이(elevation) → 3D y. 벽은 방의 변을 합쳐 두께를 준 뒤 문·창 자리를 잘라 낸 조각(`components/three/walls.ts`), 자리는 카테고리와 제품 이름 키워드로 고른 간단한 모델을 제품 치수(`dims`)와 색(`color`)에 맞춰 그린 거예요(`components/three/models/`).
- 3D 번들(three)은 무거워서 별도 청크로 나누고 3D 화면에서만 불러와요.
- 시뮬레이터 상태(`engine/simStore.ts`)는 IoT 화면이 굴리고 3D 화면이 읽어서 조명을 켜고 꺼요. simStore는 스토어를 구독해 자리·제품이 바뀌면 기기 목록을 스스로 맞추므로, IoT 화면을 열지 않아도 3D가 동작해요.

## AI 연동 (BYOK)

- 사용자가 설정에 넣은 Anthropic API 키는 `home.settings.anthropicApiKey`로 IndexedDB에만 저장돼요.
- 호출 코드는 `src/lib/ai.ts`에 모여 있어요. 사진 화면에서 분석 버튼을 누르면 그 사진 한 장을 `@anthropic-ai/sdk`로 브라우저에서 Anthropic API에 직접 보내요. 중간 서버가 없어요.
- 응답은 zod 스키마로 검증해 `PhotoAnalysis` 형태로 사진에 붙여요. 형식이 맞지 않으면 저장하지 않고 오류를 보여 줘요.
- 제안된 자리(`suggestedSpots`)는 자동으로 추가하지 않고, 사용자가 골라서 자리로 만들어요.
- 백업 내보내기에서는 API 키를 빼요.

## 소개·문서 페이지

`src/screens/Landing.tsx`, `src/screens/Docs.tsx`와 `src/components/landing/`. 이미지 없이 SVG·CSS만 써서 가볍고, 히어로 그림의 애니메이션은 `prefers-reduced-motion`을 따르며 애니메이션이 없어도 완성된 그림으로 보여요.
