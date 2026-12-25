# 집사 (jibsa)

> 사진으로 읽고, 구석구석 고르고, 집을 똑똑하게.

집사는 아파트 인테리어를 **방 → 자리 → 후보 제품 → 고른 제품** 단위로 설계하는 로컬 우선 오픈소스 웹앱이에요. 집 전체를 사진과 평면도로 옮기고, 소파 자리·현관 조명 자리·욕실 수전 자리처럼 "무엇이 들어갈 구석"마다 원하는 제품을 하나씩 고릅니다. 조명·센서·허브 같은 IoT 구성을 설계하고 시뮬레이션한 뒤, 견적(자재 명세)과 공정표로 정리해요.

모든 데이터는 브라우저(IndexedDB)에만 저장됩니다. 계정도, 데이터를 받는 서버도 없어요.

**바로 써보기:** https://jibsa-home.vercel.app (데모 집이 열려 있어요)

> **v0.1 실험 단계예요.** 화면과 저장 데이터 형식이 바뀔 수 있으니 중요한 집 데이터는 백업 파일로 자주 내려받아 두세요. 견적·공정표·IoT 점검 결과는 참고용 추정치이고 실제 시공 결과나 안전을 보증하지 않아요. 전기 배선 공사는 자격을 갖춘 전기공사업 등록 업체에 맡겨 주세요.
>
> v0.1을 만들며 배운 점과 다음 버전 계획은 [회고 문서(README.v1.md)](README.v1.md)에 정리했어요.

| 3D 보기 | 평면도 편집기 |
| --- | --- |
| ![데모 집을 3D로 둘러보는 화면. 방 11개와 가구·조명이 보인다](docs/screenshots/app-3d.png) | ![평면도 편집기. 방·문·창·자리를 cm 단위로 편집한다](docs/screenshots/app-plan.png) |
| **IoT 설계** | **소개 페이지** |
| ![IoT 설계 화면. 기기별 통신 방식·Matter·전원·로컬 제어를 점검한다](docs/screenshots/app-iot.png) | ![집사 소개 페이지](docs/screenshots/landing.png) |

자리별 제품, 카탈로그, 견적, 공정표 화면은 [docs/screenshots](docs/screenshots)에 더 있어요.

## 왜 만들었나

- 인테리어 견적서는 "전기 공사 일식", "조명 일식"처럼 뭉뚱그려져서, 내가 원하는 제품이 어디에 무엇으로 들어가는지 알기 어려워요.
- 스마트홈은 공사 전에 정해야 할 것(스위치 박스 중성선, 랜선, 매립 위치)이 많은데, 입주 후에야 알게 되는 경우가 많아요.
- 집 구조와 사진은 민감한 정보라, 클라우드에 올리지 않고 내 기기에서만 다루고 싶었어요.

## 기능

- **사진**: 방마다 사진을 모으고, 사진 위에 자리를 점으로 표시. 가져올 때 EXIF(GPS 등) 메타데이터 제거.
- **AI 사진 분석 (선택, BYOK)**: 내 Anthropic API 키로, 버튼을 누른 사진만 분석해 방 종류·크기 추정·마감 상태·제안 자리를 받아요.
- **평면도 편집기**: 방(사각형·다각형), 문·창, 자리를 cm 단위로 편집. 단축키 지원.
- **3D 보기**: 같은 데이터를 three.js로 둘러보기.
- **자리별 제품**: 자리마다 후보를 모아 비교하고 하나를 선택. 아이디어 → 비교 중 → 결정 → 주문 → 설치 완료 상태 관리.
- **카탈로그**: 기본 예시 카탈로그 + 직접 추가한 제품.
- **IoT 설계**: Matter·Thread·Zigbee·Wi-Fi 구성 점검(허브·보더 라우터 누락, 중성선 필요 여부, 로컬 제어), 자동화·장면 편집, 시뮬레이터, Home Assistant YAML 내보내기.
- **견적·공정표**: 고른 제품과 마감 면적으로 예산을 합산하고 공종 순서에 맞춘 공정표 초안 생성(모두 추정치).
- **로컬 우선**: IndexedDB 자동 저장, 백업 파일 내보내기/가져오기(API 키 제외).

## 빠른 시작

Node.js 22 이상과 pnpm이 필요해요.

```bash
git clone https://github.com/thilllon/jibsa && cd jibsa
pnpm i
pnpm dev
# → http://127.0.0.1:5400
```

처음 열면 데모 집(가상의 84㎡ 판상형 아파트)이 들어 있어요. `#/`는 소개 페이지, `#/app`이 앱, `#/docs`가 사용 안내예요.

### 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm dev` | 개발 서버 (127.0.0.1:5400) |
| `pnpm build` | 타입 검사 후 프로덕션 빌드 (`dist/`) |
| `pnpm preview` | 빌드 결과 미리보기 (127.0.0.1:5401) |
| `pnpm typecheck` | `tsc` 타입 검사 |
| `pnpm test` | 단위 테스트 (Vitest) |

빌드 결과는 정적 파일이라 어떤 정적 호스팅에도 올릴 수 있어요. 해시 라우터(`#/app/plan`)를 써서 서버 쪽 라우팅 설정이 필요 없습니다.

## 프로젝트 구조

```
jibsa/
├── index.html
├── public/              # favicon, og.svg 등 정적 파일
├── docs/                # 설계 문서 (아키텍처, 데이터 모델, 개인정보, 로드맵)
│   └── screenshots/     # README용 화면 캡처
└── src/
    ├── types.ts         # 데이터 계약: 모든 모듈이 공유하는 타입 (cm, 원 단위)
    ├── store.ts         # zustand + immer 전역 상태, IndexedDB 자동 저장
    ├── engine/          # 순수 계산 로직 (견적, 공정, IoT 점검, 자동화 시뮬레이션 등) + 테스트
    ├── screens/         # 라우트 단위 화면 (Landing, Docs, Overview, Photos, Plan, ThreeD, Spots, Catalog, Iot, Budget, Schedule, Settings)
    ├── components/      # 화면 사이에서 쓰는 UI 조각 (ui.tsx 공용 컴포넌트, landing/ 등)
    ├── data/            # 기본 카탈로그(catalog.ts), 데모 집(demo.ts)
    ├── lib/             # 라우터, 라벨(한국어 이름), 사진 저장, 유틸
    │   └── ai.ts        # BYOK AI 사진 분석: Anthropic API 호출과 응답 zod 검증 (외부로 요청을 보내는 유일한 코드)
    ├── App.tsx          # 라우트와 앱 셸
    └── styles.css       # Tailwind 4 디자인 토큰
```

자세한 설명은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있어요.

## 데이터 모델 요약

- **Home**: 집 하나. 방·문/창·자리·사용자 제품·사진·자동화·장면·설정을 모두 담아요.
- **Room**: 바닥 다각형(cm), 천장 높이, 바닥·벽·천장 마감(제품 id).
- **Opening**: 문·창. 방의 한 변 위에 놓여요.
- **Spot (자리)**: "이 구석에 무엇이 들어간다". 위치·회전·높이·부착면, 후보 제품 목록과 고른 제품, 수량, 상태, 사진 위 앵커.
- **Product**: 가격(원, 단위별), 치수, 색, 그리고 IoT 기기라면 `iot` 사양(통신 방식, Matter, 역할, 전원, 중성선, 기능, 로컬 제어).
- **Automation / Scene**: 트리거·조건·동작으로 된 자동화와 장면.

단위는 cm, 금액은 원(부가세 포함). 평면 좌표는 왼쪽 위가 원점이고 x는 오른쪽, y는 아래쪽이에요. 자세히는 [docs/DATA-MODEL.md](docs/DATA-MODEL.md).

## 개인정보

- 집 데이터와 사진은 이 브라우저의 IndexedDB에만 저장돼요.
- AI 분석은 사용자가 버튼을 누른 사진만, 사용자 본인의 API 키로 Anthropic API에 직접 보내요.
- 백업 파일에는 API 키가 들어가지 않아요.
- 사진의 EXIF/GPS 메타데이터는 저장 전에 제거해요.
- 제품에 이미지 주소(`imageUrl`)를 넣으면 화면에 그릴 때 그 서버에서 이미지를 불러와요.

자세히는 [docs/PRIVACY.md](docs/PRIVACY.md). 보안 문제는 공개 이슈 대신 [SECURITY.md](SECURITY.md)의 방법으로 알려 주세요.

## 로드맵

여러 장의 사진으로 평면도 자동 복원, 제품별 glTF 3D 모델, 시공업체용 공유·내보내기, 여러 집 관리, 영어 지원 등. [docs/ROADMAP.md](docs/ROADMAP.md)를 보세요.

## 기여하기

버그 제보, 문서 수정, 정확한 사양의 제품 데이터 추가, 기능 구현 모두 환영해요. [CONTRIBUTING.md](CONTRIBUTING.md)를 먼저 읽어 주세요. 버그와 제안은 [이슈](https://github.com/thilllon/jibsa/issues)로 남겨 주세요. 변경 기록은 [CHANGELOG.md](CHANGELOG.md)에 있어요.

## 라이선스

[MIT](LICENSE) © 2026 jibsa contributors

---

## English

**jibsa** ("집사", *house steward*) is a local-first, open-source web app for planning a full home renovation, starting with Korean apartments. You bring photos of your home; jibsa helps you turn it into rooms → **spots** (every corner where something goes) → candidate products → the chosen product. It also designs the smart-home layer (Matter / Thread / Zigbee / Wi-Fi checks, hubs and border routers, neutral-wire warnings, automations with a simulator, Home Assistant YAML export) and produces an estimated bill of materials and construction schedule.

- **Local-first**: everything is stored in your browser's IndexedDB. No accounts, no backend.
- **Optional AI photo analysis (BYOK)**: with your own Anthropic API key, only the photo you click "analyze" on is sent, directly from your browser to the Anthropic API.
- **Stack**: Vite, React 19, TypeScript, Tailwind CSS 4, zustand + immer, three.js / react-three-fiber, zod, Vitest.
- **Status**: v0.1, experimental. Estimates, schedules and IoT checks are for reference only and do not guarantee construction results or safety. Have electrical wiring work done by a licensed electrical contractor.

```bash
git clone https://github.com/thilllon/jibsa && cd jibsa
pnpm i && pnpm dev   # http://127.0.0.1:5400
```

The UI is Korean for now; English UI is on the [roadmap](docs/ROADMAP.md). Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).
