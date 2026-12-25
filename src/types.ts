/**
 * 집사(jibsa) 데이터 계약.
 *
 * 모든 모듈은 이 파일의 타입만 공유한다. 단위는 cm, 금액은 원(KRW, 부가세 포함).
 * 평면 좌표계: 원점은 평면도 왼쪽 위, x는 오른쪽, y는 아래(SVG와 같음).
 * 3D로 옮길 때는 x → x, y → z, 높이(elevation) → y.
 */

export type Id = string

export interface Vec2 {
  x: number
  y: number
}

// ───────────────────────── 공간 ─────────────────────────

export type RoomKind =
  | 'living'
  | 'kitchen'
  | 'dining'
  | 'bedroom'
  | 'bathroom'
  | 'entrance'
  | 'balcony'
  | 'dressroom'
  | 'study'
  | 'utility'
  | 'hallway'
  | 'other'

export interface Room {
  id: Id
  name: string
  kind: RoomKind
  /** 바닥 다각형, 시계 방향. 변 i는 points[i] → points[(i+1) % n] */
  points: Vec2[]
  /** 천장 높이 cm (한국 아파트 보통 230~240) */
  ceilingHeight: number
  /** 마감재: 카탈로그 제품 id (category가 flooring / wallpaper / paint / tile / ceiling 인 것) */
  finishes: {
    floor?: Id
    walls?: Id
    ceiling?: Id
  }
  notes?: string
}

export type OpeningKind = 'door' | 'sliding-door' | 'window' | 'opening'

/** 문·창. 방의 한 변 위에 놓인다. */
export interface Opening {
  id: Id
  kind: OpeningKind
  roomId: Id
  /** room.points의 변 번호 */
  edgeIndex: number
  /** 변 시작점에서 개구부 중심까지 거리 cm */
  offset: number
  width: number
  height: number
  /** 창턱 높이 cm (문은 0) */
  sill: number
}

// ───────────────────────── 카탈로그 ─────────────────────────

export type ProductCategory =
  // 마감
  | 'flooring'
  | 'wallpaper'
  | 'paint'
  | 'tile'
  | 'ceiling'
  | 'molding'
  // 가구
  | 'sofa'
  | 'table'
  | 'chair'
  | 'bed'
  | 'storage'
  | 'desk'
  | 'shelf'
  | 'rug'
  | 'curtain'
  | 'decor'
  // 붙박이·설비
  | 'kitchen-cabinet'
  | 'built-in'
  | 'sink'
  | 'faucet'
  | 'toilet'
  | 'shower'
  | 'appliance'
  // 조명·IoT
  | 'lighting'
  | 'switch'
  | 'outlet'
  | 'sensor'
  | 'hub'
  | 'lock'
  | 'blind'
  | 'climate'
  | 'speaker'
  | 'camera'
  | 'network'
  | 'robot'

/** 무선/유선 전송 방식. Matter는 전송 방식이 아니라 그 위의 표준이라 따로 표시한다. */
export type Transport = 'thread' | 'zigbee' | 'zwave' | 'wifi' | 'ble' | 'ir' | 'ethernet' | 'rf433'

export type Capability =
  | 'onoff'
  | 'brightness'
  | 'colorTemp'
  | 'color'
  | 'motion'
  | 'occupancy'
  | 'contact'
  | 'temperature'
  | 'humidity'
  | 'illuminance'
  | 'co2'
  | 'pm25'
  | 'leak'
  | 'smoke'
  | 'lock'
  | 'cover' // 0~100 열림 %
  | 'thermostat' // 목표 온도
  | 'power' // 소비 전력 W
  | 'button' // 누름 이벤트
  | 'camera'
  | 'media'
  | 'vacuum'
  | 'fan'

/** Home Assistant 엔터티 도메인. YAML 내보내기에 쓴다. */
export type HaDomain =
  | 'light'
  | 'switch'
  | 'sensor'
  | 'binary_sensor'
  | 'climate'
  | 'cover'
  | 'lock'
  | 'media_player'
  | 'fan'
  | 'camera'
  | 'vacuum'
  | 'button'

export type DeviceRole = 'endpoint' | 'hub' | 'border-router' | 'bridge' | 'coordinator' | 'router' | 'controller'

export type PowerSource = 'mains' | 'hardwired' | 'battery' | 'usb' | 'poe'

export interface IotSpec {
  transports: Transport[]
  matter: boolean
  role: DeviceRole
  /** 허브·브리지가 제공하는 전송 방식 (예: Thread 보더 라우터 → ['thread']) */
  provides?: Transport[]
  power: PowerSource
  /** 벽 스위치처럼 스위치 박스 안 중성선(N)이 필요한가. 한국 구축 아파트는 대개 없다. */
  needsNeutral?: boolean
  capabilities: Capability[]
  haDomain?: HaDomain
  /** 로컬 제어 가능 여부 (클라우드 없이) */
  localControl: boolean
}

export interface Product {
  id: Id
  name: string
  brand?: string
  category: ProductCategory
  /** 원. 마감재는 단위당 가격 (priceUnit 참고) */
  price: number
  priceUnit?: 'each' | 'm2' | 'm'
  url?: string
  imageUrl?: string
  /** 가로(w) × 깊이(d) × 높이(h) cm. 마감재는 0으로 둔다 */
  dims: { w: number; d: number; h: number }
  /** 3D·평면도 표시색 */
  color: string
  material?: string
  tags: string[]
  iot?: IotSpec
  /** seed: 기본 예시 데이터, user: 사용자가 추가, ai: 사진 분석이 제안 */
  source: 'seed' | 'user' | 'ai'
  notes?: string
}

// ───────────────────────── 자리(spot) ─────────────────────────

export type Mount = 'floor' | 'wall' | 'ceiling' | 'counter'

/** 사진 위 한 점. u, v는 0~1 (이미지 왼쪽 위 기준) */
export interface PhotoAnchor {
  photoId: Id
  u: number
  v: number
}

/**
 * 자리 = "이 구석에 무엇이 들어간다"의 단위.
 * 후보 제품 여러 개를 비교하다가 하나를 고른다(chosenProductId).
 * 고른 제품에 iot 스펙이 있으면 그 자리는 IoT 기기가 된다.
 */
export interface Spot {
  id: Id
  roomId: Id
  name: string
  category: ProductCategory
  /** 평면 위 중심 cm */
  position: Vec2
  /** 회전 도(degree), 시계 방향 */
  rotation: number
  /** 바닥에서 아랫면까지 높이 cm */
  elevation: number
  mount: Mount
  candidates: Id[]
  chosenProductId?: Id
  quantity: number
  anchors: PhotoAnchor[]
  status: 'idea' | 'deciding' | 'decided' | 'ordered' | 'installed'
  notes?: string
}

// ───────────────────────── 사진 ─────────────────────────

export interface Photo {
  id: Id
  /** IndexedDB 안 Blob 키 (photo-blob:<id>). 데모 사진은 public/ 경로 */
  blobKey: string
  name: string
  roomId?: Id
  width: number
  height: number
  addedAt: string
  analysis?: PhotoAnalysis
}

export interface PhotoAnalysis {
  model: string
  analyzedAt: string
  roomKind: RoomKind
  summary: string
  estimatedSize?: { widthCm: number; depthCm: number; ceilingCm: number }
  surfaces: { surface: 'floor' | 'walls' | 'ceiling'; material: string; condition: 'good' | 'worn' | 'damaged'; recommendation: string }[]
  existingItems: { label: string; u: number; v: number; keep: boolean }[]
  suggestedSpots: {
    name: string
    category: ProductCategory
    mount: Mount
    u: number
    v: number
    rationale: string
  }[]
  issues: string[]
}

// ───────────────────────── IoT 자동화 ─────────────────────────

export type CompareOp = 'eq' | 'neq' | 'gt' | 'lt' | 'changed'
export type StateValue = number | boolean | string

export type Trigger =
  | { type: 'device'; spotId: Id; capability: Capability; op: CompareOp; value?: StateValue }
  | { type: 'time'; at: string } // 'HH:MM'
  | { type: 'sun'; event: 'sunrise' | 'sunset'; offsetMin: number }
  | { type: 'presence'; home: boolean }
  | { type: 'manual' }

export type Condition =
  | { type: 'time-range'; from: string; to: string }
  | { type: 'device'; spotId: Id; capability: Capability; op: Exclude<CompareOp, 'changed'>; value: StateValue }
  | { type: 'presence'; home: boolean }

export type Action =
  | { type: 'set'; spotId: Id; capability: Capability; value: StateValue }
  | { type: 'scene'; sceneId: Id }
  | { type: 'notify'; message: string }
  | { type: 'delay'; seconds: number }

export interface Automation {
  id: Id
  name: string
  enabled: boolean
  trigger: Trigger
  conditions: Condition[]
  actions: Action[]
}

export interface Scene {
  id: Id
  name: string
  icon?: string
  states: { spotId: Id; capability: Capability; value: StateValue }[]
}

// ───────────────────────── 공정 ─────────────────────────

export type Trade =
  | 'demolition'
  | 'plumbing'
  | 'electrical'
  | 'carpentry'
  | 'tile'
  | 'paint'
  | 'wallpaper'
  | 'flooring'
  | 'kitchen'
  | 'furniture'
  | 'iot'
  | 'cleaning'

export interface ScheduleTask {
  id: Id
  trade: Trade
  name: string
  /** 시작 일차 (0부터) */
  startDay: number
  days: number
  dependsOn: Id[]
  roomIds: Id[]
  spotIds: Id[]
  cost: number
  checklist: string[]
}

// ───────────────────────── 집 ─────────────────────────

export interface HomeSettings {
  /** 사용자 본인 Anthropic API 키. 이 브라우저 IndexedDB에만 저장 */
  anthropicApiKey?: string
  aiModel: string
  /** 시공 시작일 YYYY-MM-DD */
  startDate?: string
  budget: number
  /** 위도·경도: 일출·일몰 계산용. 기본 서울 */
  lat: number
  lng: number
}

export interface Home {
  id: Id
  name: string
  /** 전용면적 ㎡ */
  areaM2: number
  rooms: Room[]
  openings: Opening[]
  spots: Spot[]
  /** 사용자·AI가 추가한 제품. 기본 카탈로그(seed)와 합쳐서 쓴다 */
  products: Product[]
  photos: Photo[]
  automations: Automation[]
  scenes: Scene[]
  settings: HomeSettings
  /** 공정표 체크리스트 상태. 키: `${taskId}:${항목 문구}` */
  scheduleChecks?: Record<string, boolean>
  createdAt: string
  updatedAt: string
  /** 스키마 버전. 바뀌면 migrate */
  version: 1
}

// ───────────────────────── 시뮬레이터 ─────────────────────────

/** spotId → capability → 값 */
export type DeviceState = Record<Id, Partial<Record<Capability, StateValue>>>

export interface SimWorld {
  /** 하루 중 분 (0~1439) */
  minute: number
  home: boolean
  devices: DeviceState
  /** 지연(delay) 뒤 이어서 실행할 동작·모션 자동 해제 대기열 */
  pending?: SimPending[]
}

/** 시뮬레이터 대기 작업. remainingSec이 0 이하가 되는 tick에서 actions를 실행한다 */
export interface SimPending {
  kind: 'delay' | 'auto-clear'
  remainingSec: number
  actions: Action[]
  automationId?: Id
  /** 연쇄 깊이 (무한 루프 방지) */
  depth: number
}

export interface SimLogEntry {
  minute: number
  kind: 'trigger' | 'action' | 'notify' | 'skip' | 'event'
  text: string
  automationId?: Id
}
