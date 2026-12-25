# 데이터 모델

모든 타입은 [`src/types.ts`](../src/types.ts) 한 파일에 있어요. 이 문서는 그 파일을 읽기 위한 안내이고, 정의가 다르면 코드가 맞아요.

## 단위와 좌표

- 길이: **cm**. 금액: **원(KRW, 부가세 포함)**. 각도: **도(degree), 시계 방향**.
- 평면 좌표: 원점은 평면도 왼쪽 위, **x는 오른쪽, y는 아래** (SVG와 같음).
- 3D로 옮길 때: 평면 x → 3D x, 평면 y → 3D z, 높이(elevation) → 3D y.
- 사진 위 좌표: `u`, `v`는 0~1 (이미지 왼쪽 위 기준 비율).

## 엔터티

```
Home
├── rooms[]        Room ── finishes { floor, walls, ceiling } → Product.id
├── openings[]     Opening ── roomId → Room, edgeIndex → Room.points의 변
├── spots[]        Spot ── roomId → Room
│                   ├── candidates[] → Product.id
│                   ├── chosenProductId → Product.id
│                   └── anchors[] { photoId → Photo, u, v }
├── products[]     Product (사용자·AI가 추가한 것. 기본 카탈로그는 코드에)
├── photos[]       Photo ── roomId → Room, analysis?: PhotoAnalysis
├── automations[]  Automation { trigger, conditions[], actions[] } → Spot.id, Scene.id
├── scenes[]       Scene { states[] → Spot.id }
└── settings       HomeSettings (API 키, AI 모델, 시작일, 예산, 위도·경도)
```

### Home

집 한 채. 앱 상태의 뿌리이고 IndexedDB에 통째로 저장돼요. `areaM2`는 전용면적(㎡), `version`은 스키마 버전(현재 `1`)이에요.

### Room (방)

- `points`: 바닥 다각형, **시계 방향**. 변 `i`는 `points[i] → points[(i + 1) % n]`.
- `ceilingHeight`: 천장 높이 cm. 한국 아파트는 보통 230~240.
- `finishes`: 바닥·벽·천장 마감재 제품 id. 카테고리가 `flooring`, `wallpaper`, `paint`, `tile`, `ceiling`인 제품을 가리켜요.

### Opening (문·창)

방의 한 변 위에 놓여요. `edgeIndex`(변 번호), `offset`(변 시작점에서 개구부 중심까지 cm), `width`, `height`, `sill`(창턱 높이, 문은 0). 종류는 `door`, `sliding-door`, `window`, `opening`.

### Spot (자리)

"이 구석에 무엇이 들어간다"의 단위예요.

- `category`: 이 자리에 들어갈 제품 종류 (예: `sofa`, `lighting`, `switch`).
- `position`(평면 중심 cm), `rotation`(도), `elevation`(바닥에서 아랫면까지 cm), `mount`(`floor` / `wall` / `ceiling` / `counter`).
- `candidates`: 비교 중인 제품 id들. `chosenProductId`: 고른 제품.
- `quantity`: 수량. 견적에서 가격 × 수량.
- `anchors`: 사진 위 위치. 한 자리를 여러 사진에 찍어 둘 수 있어요.
- `status`: `idea` → `deciding` → `decided` → `ordered` → `installed`.

고른 제품에 `iot` 사양이 있으면 그 자리는 IoT 기기로 취급돼요.

### Product (제품)

- `price`와 `priceUnit`(`each` / `m2` / `m`). 마감재는 단위당 가격.
- `dims`: 가로(w) × 깊이(d) × 높이(h) cm. 마감재는 0.
- `color`: 3D·평면도 표시색.
- `source`: `seed`(기본 카탈로그), `user`(사용자가 추가), `ai`(사진 분석이 제안).
- `iot?: IotSpec`:
  - `transports`: `thread`, `zigbee`, `zwave`, `wifi`, `ble`, `ir`, `ethernet`, `rf433`
  - `matter`: Matter 지원 여부 (Matter는 전송 방식이 아니라 그 위의 표준이라 따로 표시)
  - `role`: `endpoint`, `hub`, `border-router`, `bridge`, `coordinator`, `router`, `controller`
  - `provides`: 허브·브리지가 제공하는 전송 방식 (예: Thread 보더 라우터 → `['thread']`)
  - `power`: `mains`, `hardwired`, `battery`, `usb`, `poe`
  - `needsNeutral`: 스위치 박스 중성선 필요 여부
  - `capabilities`: `onoff`, `brightness`, `motion`, `temperature`, `lock`, `cover` 등
  - `haDomain`: Home Assistant 엔터티 도메인 (`light`, `switch`, `binary_sensor`, …)
  - `localControl`: 클라우드 없이 로컬 제어 가능 여부

제품 조회는 항상 `productById(home, id)`로 해요. 사용자 제품을 먼저 찾고, 없으면 기본 카탈로그에서 찾아요.

### Photo / PhotoAnalysis

- `blobKey`: IndexedDB 안 Blob 키. 데모 사진은 `/`로 시작하는 public 경로.
- `analysis`: AI 분석 결과. 방 종류, 요약, 크기 추정, 표면 상태(`surfaces`), 기존 물건(`existingItems`), 제안 자리(`suggestedSpots`), 문제점(`issues`).

### Automation / Scene

- `Trigger`: `device`(자리·기능·비교), `time`(`HH:MM`), `sun`(일출·일몰 ± 분), `presence`(재실), `manual`.
- `Condition`: `time-range`, `device`, `presence`.
- `Action`: `set`(자리의 기능 값을 바꿈), `scene`, `notify`, `delay`.
- `Scene`: 자리별 기능 값 묶음.

### ScheduleTask (공정)

공종(`trade`), 시작 일차(`startDay`, 0부터), 기간(`days`), 선행 공정(`dependsOn`), 관련 방·자리, 비용, 체크리스트. 공정표 엔진이 집 데이터로부터 만들어요.

### 시뮬레이터

`SimWorld`는 하루 중 분(`minute`, 0~1439), 재실 여부, 기기 상태(`DeviceState`: 자리 id → 기능 → 값). `SimLogEntry`는 실행 기록이에요. 시뮬레이터 상태는 저장하지 않아요.

## 작은 예시

```json
{
  "id": "home_demo",
  "name": "우리집",
  "areaM2": 84,
  "rooms": [
    {
      "id": "r_living",
      "name": "거실",
      "kind": "living",
      "points": [
        { "x": 330, "y": 380 },
        { "x": 830, "y": 380 },
        { "x": 830, "y": 760 },
        { "x": 330, "y": 760 }
      ],
      "ceilingHeight": 230,
      "finishes": { "floor": "prod_oak_floor" }
    }
  ],
  "openings": [
    { "id": "open_1", "kind": "window", "roomId": "r_living", "edgeIndex": 2, "offset": 250, "width": 360, "height": 210, "sill": 0 }
  ],
  "spots": [
    {
      "id": "spot_sofa",
      "roomId": "r_living",
      "name": "소파 자리",
      "category": "sofa",
      "position": { "x": 580, "y": 690 },
      "rotation": 0,
      "elevation": 0,
      "mount": "floor",
      "candidates": ["prod_sofa_a", "prod_sofa_b"],
      "chosenProductId": "prod_sofa_b",
      "quantity": 1,
      "anchors": [{ "photoId": "photo_1", "u": 0.42, "v": 0.71 }],
      "status": "decided"
    }
  ],
  "products": [
    {
      "id": "prod_sofa_b",
      "name": "3인 패브릭 소파",
      "category": "sofa",
      "price": 1290000,
      "priceUnit": "each",
      "dims": { "w": 220, "d": 95, "h": 80 },
      "color": "#b9a993",
      "tags": ["패브릭"],
      "source": "user"
    }
  ],
  "photos": [],
  "automations": [],
  "scenes": [],
  "settings": { "aiModel": "claude-opus-5-5", "budget": 50000000, "lat": 37.5665, "lng": 126.978 },
  "createdAt": "2026-12-19T00:00:00.000Z",
  "updatedAt": "2026-12-19T00:00:00.000Z",
  "version": 1
}
```

거실 아래쪽 변(`edgeIndex: 2`, 오른쪽 아래 → 왼쪽 아래)에서 250cm 지점에 폭 360cm 창이 있고, 소파 자리에는 후보 둘 중 `prod_sofa_b`를 골랐다는 뜻이에요. 예시의 제품 id는 설명용이에요.

## 스키마를 바꿀 때

- 가능하면 선택 필드 추가처럼 하위 호환되게.
- 저장된 데이터가 깨지는 변경이면 `Home.version`을 올리고 `store.ts`의 `migrate()`에 변환을 추가해요.
- 이 문서도 같이 고쳐요.
