import type { Automation, Home, Mount, Opening, Photo, PhotoAnchor, ProductCategory, Room, Scene, Spot, Vec2 } from '../types.ts'

/**
 * 데모 집: 전용 84㎡ 판상형 3베이 아파트 (가상의 집).
 * 남쪽(아래)에 아이방 · 거실 · 안방, 북쪽(위)에 작은방 · 공용욕실 · 현관 · 주방 · 안방욕실 · 드레스룸, 그 사이 복도.
 * 콘셉트: "따뜻한 미니멀 + 원목". 모든 값은 고정이라 데모가 늘 똑같이 열린다.
 *
 * 값 규칙(시뮬레이터·내보내기와 공유): onoff·lock·motion·leak·contact·vacuum·fan은 boolean
 * (contact true = 열림, lock true = 잠김), brightness·cover는 0~100, colorTemp는 K, thermostat은 °C, co2는 ppm.
 */

function rect(x0: number, y0: number, x1: number, y1: number): Vec2[] {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
}

export const DEMO_ROOMS: Room[] = [
  { id: 'r_bed3', name: '작은방', kind: 'study', points: rect(0, 0, 300, 380), ceilingHeight: 230, finishes: {} },
  { id: 'r_bath', name: '공용 욕실', kind: 'bathroom', points: rect(300, 0, 500, 220), ceilingHeight: 220, finishes: {} },
  { id: 'r_entry', name: '현관', kind: 'entrance', points: rect(500, 0, 660, 220), ceilingHeight: 230, finishes: {} },
  { id: 'r_kitchen', name: '주방·식당', kind: 'kitchen', points: rect(660, 0, 940, 380), ceilingHeight: 230, finishes: {} },
  { id: 'r_mbath', name: '안방 욕실', kind: 'bathroom', points: rect(940, 0, 1200, 200), ceilingHeight: 220, finishes: {} },
  { id: 'r_dress', name: '드레스룸', kind: 'dressroom', points: rect(940, 200, 1200, 380), ceilingHeight: 230, finishes: {} },
  { id: 'r_hall', name: '복도', kind: 'hallway', points: rect(300, 220, 660, 380), ceilingHeight: 230, finishes: {} },
  { id: 'r_bed2', name: '아이방', kind: 'bedroom', points: rect(0, 380, 330, 760), ceilingHeight: 230, finishes: {} },
  { id: 'r_living', name: '거실', kind: 'living', points: rect(330, 380, 830, 760), ceilingHeight: 230, finishes: {} },
  { id: 'r_master', name: '안방', kind: 'bedroom', points: rect(830, 380, 1200, 760), ceilingHeight: 230, finishes: {} },
  { id: 'r_balcony', name: '발코니', kind: 'balcony', points: rect(0, 760, 1200, 880), ceilingHeight: 230, finishes: {} },
]

const CREATED_AT = '2026-12-01T09:00:00.000Z'
const UPDATED_AT = '2026-12-14T21:30:00.000Z'
const PHOTO_AT = '2026-11-28T14:00:00.000Z'

// ───── 마감 ─────

const OAK_FLOOR = 'p-flooring-oak-kangmaru'
const CEILING_PAINT = 'p-paint-ceiling-white'

const FINISHES: Record<string, Room['finishes']> = {
  r_bed3: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-white', ceiling: CEILING_PAINT },
  r_bath: { floor: 'p-tile-porcelain-floor-300-antislip', walls: 'p-tile-porcelain-wall-600x1200', ceiling: 'p-ceiling-bath-flat-pvc' },
  r_entry: { floor: 'p-tile-porcelain-600-terrazzo', walls: 'p-wallpaper-silk-white', ceiling: CEILING_PAINT },
  r_kitchen: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-white', ceiling: CEILING_PAINT },
  r_mbath: { floor: 'p-tile-porcelain-floor-300-antislip', walls: 'p-tile-ceramic-wall-300x600', ceiling: 'p-ceiling-bath-aluminum-span' },
  r_dress: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-greige', ceiling: CEILING_PAINT },
  r_hall: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-white', ceiling: CEILING_PAINT },
  r_bed2: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-greige', ceiling: CEILING_PAINT },
  r_living: { floor: OAK_FLOOR, walls: 'p-paint-full-putty-warm-white', ceiling: CEILING_PAINT },
  r_master: { floor: OAK_FLOOR, walls: 'p-wallpaper-silk-greige', ceiling: CEILING_PAINT },
  r_balcony: { floor: 'p-tile-porcelain-300x600-balcony', walls: 'p-paint-waterproof-bath', ceiling: 'p-paint-waterproof-bath' },
}

const ROOM_NOTES: Record<string, string> = {
  r_living: '남향. TV 벽은 올퍼티 도장, 커튼박스에 간접조명 + 전동 커튼',
  r_kitchen: '일자 주방 유지, 상판·도어 교체. 창 아래 싱크',
  r_bath: '건식 사용 위주. 대형 타일로 줄눈 최소화',
  r_entry: '중문(3연동 슬라이딩) 신설. 테라조 타일',
  r_bed2: '기존 벽걸이 에어컨 재사용(IR 허브로 제어)',
}

// ───── 문·창 (변 번호와 offset은 방 다각형 기준, 이웃 방과 같은 위치) ─────

function door(id: string, roomId: string, edgeIndex: number, offset: number, width: number, kind: Opening['kind'] = 'door'): Opening {
  return { id, kind, roomId, edgeIndex, offset, width, height: 210, sill: 0 }
}
function win(id: string, roomId: string, edgeIndex: number, offset: number, width: number, height: number, sill: number): Opening {
  return { id, kind: 'window', roomId, edgeIndex, offset, width, height, sill }
}

const OPENINGS: Opening[] = [
  door('o_entry_door', 'r_entry', 0, 80, 100),
  door('o_entry_middoor', 'r_entry', 2, 80, 120, 'sliding-door'),
  door('o_bath_door', 'r_bath', 2, 60, 80),
  door('o_bed3_door', 'r_bed3', 1, 300, 90),
  { ...door('o_hall_living', 'r_hall', 2, 170, 240, 'opening'), height: 230 },
  door('o_hall_kitchen', 'r_hall', 1, 80, 120, 'opening'),
  door('o_kitchen_living', 'r_kitchen', 2, 195, 150, 'opening'),
  door('o_bed2_door', 'r_bed2', 1, 50, 90),
  door('o_master_door', 'r_master', 3, 330, 90),
  door('o_dress_door', 'r_master', 0, 200, 80),
  door('o_mbath_door', 'r_mbath', 2, 80, 80),
  win('o_bed3_window', 'r_bed3', 0, 150, 180, 120, 90),
  win('o_kitchen_window', 'r_kitchen', 0, 160, 140, 110, 100),
  win('o_mbath_window', 'r_mbath', 0, 130, 60, 60, 150),
  door('o_bed2_slide', 'r_bed2', 2, 165, 240, 'sliding-door'),
  door('o_living_slide', 'r_living', 2, 250, 400, 'sliding-door'),
  door('o_master_slide', 'r_master', 2, 185, 280, 'sliding-door'),
  win('o_balcony_win_w', 'r_balcony', 2, 1035, 300, 180, 40),
  win('o_balcony_win_c', 'r_balcony', 2, 620, 440, 180, 40),
  win('o_balcony_win_e', 'r_balcony', 2, 185, 340, 180, 40),
]

// ───── 사진 (public/demo 일러스트) + 핫스폿 ─────

const PHOTO_FILES: { id: string; file: string; name: string; roomId: string }[] = [
  { id: 'ph_living', file: 'living', name: '거실 (데모 일러스트)', roomId: 'r_living' },
  { id: 'ph_kitchen', file: 'kitchen', name: '주방 (데모 일러스트)', roomId: 'r_kitchen' },
  { id: 'ph_master', file: 'master', name: '안방 (데모 일러스트)', roomId: 'r_master' },
  { id: 'ph_bed2', file: 'bed2', name: '아이방 (데모 일러스트)', roomId: 'r_bed2' },
  { id: 'ph_bath', file: 'bath', name: '공용 욕실 (데모 일러스트)', roomId: 'r_bath' },
  { id: 'ph_entry', file: 'entry', name: '현관 (데모 일러스트)', roomId: 'r_entry' },
]

/**
 * 사진별 자리 핫스폿 u,v. 일러스트를 그린 것과 같은 투시 카메라로 계산한 값이라
 * 그림 속 물건 위에 정확히 놓인다.
 */
export const DEMO_PHOTO_ANCHORS: Record<string, Record<string, [number, number]>> = {
  ph_living: {
    s_living_sofa: [0.148, 0.688],
    s_living_tvset: [0.933, 0.488],
    s_living_tvstand: [0.901, 0.746],
    s_living_coffee: [0.465, 0.728],
    s_living_rug: [0.528, 0.751],
    s_living_curtain: [0.267, 0.493],
    s_living_curtain_motor: [0.5, 0.374],
    s_living_downlight: [0.5, 0.259],
    s_living_ac: [0.759, 0.523],
    s_living_plant: [0.248, 0.569],
  },
  ph_kitchen: {
    s_kitchen_cabinet: [0.399, 0.608],
    s_kitchen_sink: [0.519, 0.563],
    s_kitchen_faucet: [0.518, 0.534],
    s_kitchen_hood: [0.403, 0.497],
    s_kitchen_cooktop: [0.405, 0.563],
    s_kitchen_fridge: [0.673, 0.599],
    s_kitchen_table: [0.414, 0.625],
    s_kitchen_chairs: [0.512, 0.692],
    s_kitchen_pendant: [0.414, 0.481],
  },
  ph_master: {
    s_master_bed: [0.516, 0.695],
    s_master_nightstand: [0.374, 0.651],
    s_master_dresser: [0.265, 0.651],
    s_master_blind: [0.92, 0.323],
    s_master_light: [0.5, 0.235],
    s_master_ap: [0.265, 0.61],
  },
  ph_bed2: {
    s_bed2_bed: [0.519, 0.724],
    s_bed2_desk: [0.813, 0.664],
    s_bed2_ac: [0.953, 0.256],
    s_bed2_blind: [0.037, 0.289],
    s_bed2_light: [0.5, 0.191],
  },
  ph_bath: {
    s_bath_basin: [0.374, 0.657],
    s_bath_faucet: [0.382, 0.61],
    s_bath_cabinet: [0.381, 0.474],
    s_bath_toilet: [0.639, 0.809],
    s_bath_light: [0.5, 0.138],
  },
  ph_entry: {
    s_entry_lock: [0.572, 0.593],
    s_entry_contact: [0.581, 0.336],
    s_entry_shoe: [0.361, 0.636],
    s_entry_mirror: [0.768, 0.636],
    s_entry_light: [0.5, 0.093],
    s_entry_motion: [0.5, 0.183],
  },
}

function anchorsFor(spotId: string): PhotoAnchor[] {
  const out: PhotoAnchor[] = []
  for (const [photoId, table] of Object.entries(DEMO_PHOTO_ANCHORS)) {
    const uv = table[spotId]
    if (uv) out.push({ photoId, u: uv[0], v: uv[1] })
  }
  return out
}

const PHOTOS: Photo[] = PHOTO_FILES.map((p) => ({
  id: p.id,
  blobKey: `/demo/${p.file}.svg`,
  name: p.name,
  roomId: p.roomId,
  width: 1600,
  height: 1200,
  addedAt: PHOTO_AT,
}))

const LIVING_ANALYSIS: Photo['analysis'] = {
  model: 'demo',
  analyzedAt: '2026-11-28T14:05:00.000Z',
  roomKind: 'living',
  summary:
    '남향 거실이에요. 발코니 창이 넓어 낮에는 밝지만, 조명이 가운데 방등 하나뿐이라 저녁에는 구석이 어두워요. 바닥은 밝은 강마루, 벽은 실크 벽지예요.',
  estimatedSize: { widthCm: 500, depthCm: 380, ceilingCm: 230 },
  surfaces: [
    { surface: 'floor', material: '강마루 (밝은 오크톤)', condition: 'worn', recommendation: '찍힘이 많아 오크 강마루로 전체 교체를 권해요' },
    { surface: 'walls', material: '실크 벽지', condition: 'worn', recommendation: 'TV 벽은 올퍼티 도장으로 바꾸면 미니멀한 느낌이 살아요' },
    { surface: 'ceiling', material: '도배 + 방등', condition: 'good', recommendation: '방등을 떼고 다운라이트·커튼박스 간접조명으로 나눠요' },
  ],
  existingItems: [
    { label: '3인 소파', u: 0.148, v: 0.688, keep: false },
    { label: 'TV', u: 0.933, v: 0.488, keep: true },
    { label: '거실장', u: 0.901, v: 0.746, keep: false },
    { label: '커피테이블', u: 0.465, v: 0.728, keep: false },
    { label: '스탠드 에어컨', u: 0.759, v: 0.523, keep: false },
    { label: '화분', u: 0.248, v: 0.569, keep: true },
    { label: '방등', u: 0.5, v: 0.259, keep: false },
    { label: '커튼', u: 0.267, v: 0.493, keep: false },
  ],
  suggestedSpots: [
    { name: '커튼박스 간접조명', category: 'lighting', mount: 'ceiling', u: 0.5, v: 0.36, rationale: '창 쪽 천장을 밝혀 저녁에 공간이 넓어 보여요' },
    { name: '전동 커튼', category: 'blind', mount: 'ceiling', u: 0.62, v: 0.374, rationale: '남향이라 한낮 눈부심 조절이 잦아요. 외출·취침 장면과 묶기 좋아요' },
    { name: '공기질 측정기', category: 'sensor', mount: 'wall', u: 0.86, v: 0.45, rationale: '창을 닫고 지내는 겨울철 CO₂ 확인용' },
    { name: '거실 러그', category: 'rug', mount: 'floor', u: 0.528, v: 0.751, rationale: '소파와 TV 사이 영역을 묶어 주고 층간 소음을 줄여요' },
  ],
  issues: ['TV 벽 콘센트가 한 곳뿐이라 전선이 보여요 (일러스트 기준 예시)', '발코니 창 하부 결로 여부를 실제로 확인하세요'],
}

const KITCHEN_ANALYSIS: Photo['analysis'] = {
  model: 'demo',
  analyzedAt: '2026-11-28T14:06:00.000Z',
  roomKind: 'kitchen',
  summary:
    '일자형 주방과 4인 식탁 자리예요. 창 아래 싱크, 왼쪽에 쿡탑과 상부장이 있어요. 상판과 도어가 낡아 주방가구 교체가 필요해 보여요. 냉장고 자리는 깊이가 넉넉해요.',
  estimatedSize: { widthCm: 280, depthCm: 380, ceilingCm: 230 },
  surfaces: [
    { surface: 'floor', material: '강마루', condition: 'worn', recommendation: '거실과 같은 오크 강마루로 이어 붙여요' },
    { surface: 'walls', material: '도기 타일 + 벽지', condition: 'worn', recommendation: '싱크 뒤만 타일, 나머지는 도장으로 깔끔하게' },
    { surface: 'ceiling', material: '도배', condition: 'good', recommendation: '식탁 위 펜던트 자리에 전선을 미리 빼 두세요' },
  ],
  existingItems: [
    { label: '상부장', u: 0.38, v: 0.43, keep: false },
    { label: '후드', u: 0.403, v: 0.497, keep: false },
    { label: '싱크', u: 0.519, v: 0.563, keep: false },
    { label: '냉장고', u: 0.673, v: 0.599, keep: true },
    { label: '식탁', u: 0.414, v: 0.625, keep: false },
    { label: '펜던트 조명', u: 0.414, v: 0.481, keep: false },
  ],
  suggestedSpots: [
    { name: '인덕션', category: 'appliance', mount: 'counter', u: 0.405, v: 0.563, rationale: '가스 대신 인덕션이면 후드 부담과 실내 공기 오염이 줄어요' },
    { name: '식기세척기', category: 'appliance', mount: 'floor', u: 0.58, v: 0.62, rationale: '싱크 옆 하부장 한 칸(60cm)을 빌트인으로' },
    { name: '싱크 하부 누수 센서', category: 'sensor', mount: 'floor', u: 0.52, v: 0.63, rationale: '식세기 배수 호스 누수를 바로 알 수 있어요' },
    { name: '싱크 뒤 벽 타일', category: 'tile', mount: 'wall', u: 0.6, v: 0.52, rationale: '물튐이 많은 곳만 타일로 포인트' },
  ],
  issues: ['쿡탑 바로 위에 상부장이 있어 열·기름이 닿아요', '콘센트가 상판 높이에 부족해 보여요'],
}

PHOTOS[0].analysis = LIVING_ANALYSIS
PHOTOS[1].analysis = KITCHEN_ANALYSIS

// ───── 자리(spot) ─────

const P = (category: ProductCategory, slug: string) => `p-${category}-${slug}`

interface SpotInput {
  name: string
  category: ProductCategory
  at: [number, number]
  rot?: number
  elev?: number
  mount?: Mount
  qty?: number
  cands: string[]
  /** 후보 중 고른 slug */
  pick?: string
  status?: Spot['status']
  notes?: string
}

function spot(id: string, roomId: string, s: SpotInput): Spot {
  const candidates = s.cands.map((slug) => P(s.category, slug))
  const chosenProductId = s.pick ? P(s.category, s.pick) : undefined
  return {
    id,
    roomId,
    name: s.name,
    category: s.category,
    position: { x: s.at[0], y: s.at[1] },
    rotation: s.rot ?? 0,
    elevation: s.elev ?? 0,
    mount: s.mount ?? 'floor',
    candidates,
    chosenProductId,
    quantity: s.qty ?? 1,
    anchors: anchorsFor(id),
    status: s.status ?? (chosenProductId ? 'decided' : 'deciding'),
    notes: s.notes,
  }
}

const SWITCH_NN = ['wall-2g-zigbee-no-neutral', 'wall-3g-zigbee-neutral', 'wall-2g-matter-wifi']
const DL_Z = 'downlight-3in-zigbee'
const DL_T = 'downlight-3in-thread'

const SPOTS: Spot[] = [
  // ── 거실
  spot('s_living_sofa', 'r_living', { name: '소파', category: 'sofa', at: [780, 590], rot: 90, cands: ['fabric-3p-ivory', 'leather-3p-camel', 'boucle-modular-4p'], pick: 'fabric-3p-ivory', notes: '커버 분리형이라 아이가 있어도 관리가 쉬워요' }),
  spot('s_living_coffee', 'r_living', { name: '커피테이블', category: 'table', at: [600, 590], rot: 90, cands: ['oak-coffee-1000', 'travertine-coffee-round'] }),
  spot('s_living_rug', 'r_living', { name: '거실 러그', category: 'rug', at: [600, 590], rot: 90, cands: ['wool-ivory-240', 'cotton-beige-200', 'wool-greige-300'], status: 'idea' }),
  spot('s_living_tvstand', 'r_living', { name: '낮은 거실장', category: 'storage', at: [352, 590], rot: 270, cands: ['oak-tv-2000', 'white-tv-1800'], pick: 'oak-tv-2000', status: 'ordered' }),
  spot('s_living_tvset', 'r_living', { name: 'TV (벽걸이)', category: 'appliance', at: [336, 590], rot: 270, elev: 100, mount: 'wall', cands: ['tv-oled-65', 'tv-led-65'], status: 'idea', notes: '지금 TV를 그대로 걸 예정. 바꾸게 되면 후보에서 고르기. 전선은 벽 안으로 매립' }),
  spot('s_living_downlight', 'r_living', { name: '거실 다운라이트', category: 'lighting', at: [580, 570], elev: 228, mount: 'ceiling', qty: 8, cands: [DL_T, DL_Z], pick: DL_T, notes: '방등 대신 8개 분산. Thread 메시를 넓혀 줘요' }),
  spot('s_living_strip', 'r_living', { name: '커튼박스 간접조명', category: 'lighting', at: [580, 752], elev: 226, mount: 'ceiling', cands: ['led-strip-5m-zigbee', 'magnetic-track-2m-zigbee'], pick: 'led-strip-5m-zigbee' }),
  spot('s_living_curtain', 'r_living', { name: '거실 커튼', category: 'curtain', at: [580, 752], elev: 2, mount: 'ceiling', cands: ['linen-natural', 'sheer-white'], pick: 'linen-natural' }),
  spot('s_living_curtain_motor', 'r_living', { name: '전동 커튼 레일', category: 'blind', at: [580, 754], elev: 226, mount: 'ceiling', cands: ['aqara-curtain-e1', 'roller-motor-thread'], pick: 'aqara-curtain-e1', status: 'ordered' }),
  spot('s_living_plant', 'r_living', { name: '창가 화분', category: 'decor', at: [790, 735], cands: ['olive-tree-large', 'monstera'], pick: 'olive-tree-large' }),
  spot('s_living_ac', 'r_living', { name: '거실 에어컨', category: 'climate', at: [355, 733], cands: ['stand-ac-2in1'], pick: 'stand-ac-2in1', status: 'ordered', notes: '2in1의 벽걸이는 안방 대신 시스템에어컨으로 대체 검토' }),
  spot('s_living_co2', 'r_living', { name: '공기질 측정기', category: 'sensor', at: [334, 520], rot: 90, elev: 150, mount: 'wall', cands: ['air-quality-co2-pm-thread', 'air-quality-co2-wifi'], pick: 'air-quality-co2-pm-thread' }),
  spot('s_living_erv', 'r_living', { name: '환기 컨트롤러', category: 'climate', at: [650, 383], elev: 140, mount: 'wall', cands: ['erv-controller-wifi'], pick: 'erv-controller-wifi' }),
  spot('s_living_switch', 'r_living', { name: '거실 스위치', category: 'switch', at: [625, 383], elev: 120, mount: 'wall', cands: SWITCH_NN, pick: 'wall-2g-zigbee-no-neutral', notes: '구축이라 스위치 박스에 중성선이 없어요' }),
  spot('s_living_speaker', 'r_living', { name: '스피커 (Thread 보더 라우터)', category: 'speaker', at: [352, 520], elev: 45, mount: 'counter', cands: ['homepod-mini', 'nest-hub-2', 'sonos-era-100'], pick: 'homepod-mini', status: 'installed' }),
  spot('s_living_ap', 'r_living', { name: 'Wi-Fi AP (거실)', category: 'network', at: [352, 660], elev: 45, mount: 'counter', cands: ['mesh-wifi7', 'mesh-wifi6', 'ceiling-ap-poe'], pick: 'mesh-wifi7' }),
  spot('s_living_outlet', 'r_living', { name: 'TV 벽 콘센트', category: 'outlet', at: [334, 650], rot: 90, elev: 30, mount: 'wall', qty: 2, cands: ['wall-2g-zigbee', 'eve-energy-eu'], pick: 'wall-2g-zigbee' }),

  // ── 주방
  spot('s_kitchen_cabinet', 'r_kitchen', { name: '주방가구', category: 'kitchen-cabinet', at: [800, 31], cands: ['pet-stone-2700', 'gloss-marble-2700', 'oak-veneer-ceramic-2700'], pick: 'pet-stone-2700', status: 'ordered' }),
  spot('s_kitchen_sink', 'r_kitchen', { name: '싱크볼', category: 'sink', at: [820, 30], elev: 85, mount: 'counter', cands: ['kitchen-under-850', 'kitchen-emboss-900'], pick: 'kitchen-under-850' }),
  spot('s_kitchen_faucet', 'r_kitchen', { name: '주방 수전', category: 'faucet', at: [820, 10], elev: 90, mount: 'counter', cands: ['kitchen-pullout-nickel', 'kitchen-touchless'] }),
  spot('s_kitchen_cooktop', 'r_kitchen', { name: '쿡탑', category: 'appliance', at: [700, 30], elev: 88, mount: 'counter', cands: ['induction-3', 'hybrid-cooktop-3'], pick: 'induction-3', notes: '전용 회로(20A 이상) 필요' }),
  spot('s_kitchen_hood', 'r_kitchen', { name: '후드', category: 'appliance', at: [700, 18], elev: 150, mount: 'wall', cands: ['hood-slim-600'], pick: 'hood-slim-600' }),
  spot('s_kitchen_dishwasher', 'r_kitchen', { name: '식기세척기', category: 'appliance', at: [895, 31], cands: ['dishwasher-12'], pick: 'dishwasher-12', status: 'ordered' }),
  spot('s_kitchen_fridge', 'r_kitchen', { name: '냉장고', category: 'appliance', at: [893, 320], rot: 90, cands: ['fridge-4door-fullsize', 'fridge-4door-kitchenfit'], status: 'idea', notes: '지금 냉장고를 쓰다가 키친핏으로 바꿀지 고민 중. 자리 깊이는 93cm까지 돼요' }),
  spot('s_kitchen_table', 'r_kitchen', { name: '식탁', category: 'table', at: [740, 200], rot: 90, cands: ['oak-dining-1400', 'oak-dining-1800', 'ceramic-dining-1400'], pick: 'oak-dining-1400' }),
  spot('s_kitchen_chairs', 'r_kitchen', { name: '식탁 의자', category: 'chair', at: [808, 200], rot: 270, qty: 4, cands: ['oak-dining-fabric', 'papercord-oak', 'pp-dining'] }),
  spot('s_kitchen_pendant', 'r_kitchen', { name: '식탁 펜던트', category: 'lighting', at: [740, 200], elev: 150, mount: 'ceiling', qty: 2, cands: ['pendant-oak-zigbee', 'hue-white-ambiance-e26'] }),
  spot('s_kitchen_downlight', 'r_kitchen', { name: '주방 다운라이트', category: 'lighting', at: [800, 150], elev: 228, mount: 'ceiling', qty: 4, cands: [DL_Z, DL_T], pick: DL_Z }),
  spot('s_kitchen_leak', 'r_kitchen', { name: '싱크 하부 누수 센서', category: 'sensor', at: [820, 45], cands: ['aqara-water-leak'], pick: 'aqara-water-leak', status: 'ordered' }),
  spot('s_kitchen_smoke', 'r_kitchen', { name: '연기 감지기', category: 'sensor', at: [800, 300], elev: 226, mount: 'ceiling', cands: ['aqara-smoke'], pick: 'aqara-smoke' }),
  spot('s_kitchen_switch', 'r_kitchen', { name: '주방 스위치', category: 'switch', at: [664, 372], rot: 90, elev: 120, mount: 'wall', cands: SWITCH_NN, pick: 'wall-2g-zigbee-no-neutral' }),
  spot('s_kitchen_outlet', 'r_kitchen', { name: '상판 콘센트', category: 'outlet', at: [937, 130], rot: 270, elev: 105, mount: 'wall', qty: 2, cands: ['wall-2g-zigbee', 'plug-matter-wifi-energy'], status: 'idea' }),

  // ── 공용 욕실
  spot('s_bath_basin', 'r_bath', { name: '세면대', category: 'sink', at: [340, 24], elev: 80, mount: 'wall', cands: ['bath-wall-hung-cabinet-600', 'bath-half-pedestal-600', 'bath-top-bowl-oak-800'], pick: 'bath-wall-hung-cabinet-600' }),
  spot('s_bath_faucet', 'r_bath', { name: '세면 수전', category: 'faucet', at: [340, 8], elev: 95, mount: 'wall', cands: ['basin-onehole-chrome'], pick: 'basin-onehole-chrome' }),
  spot('s_bath_cabinet', 'r_bath', { name: '거울 수납장', category: 'storage', at: [340, 9], elev: 110, mount: 'wall', cands: ['bath-mirror-cabinet-600', 'bath-mirror-cabinet-led-800'] }),
  spot('s_bath_toilet', 'r_bath', { name: '양변기', category: 'toilet', at: [460, 36], cands: ['onepiece-watersaving', 'integrated-bidet', 'wall-hung-concealed'], pick: 'onepiece-watersaving' }),
  spot('s_bath_shower', 'r_bath', { name: '샤워 공간', category: 'shower', at: [348, 168], cands: ['partition-fixed-900', 'booth-corner-900'], pick: 'partition-fixed-900' }),
  spot('s_bath_showerfaucet', 'r_bath', { name: '샤워 수전', category: 'faucet', at: [304, 168], rot: 90, elev: 100, mount: 'wall', cands: ['shower-rain-black', 'shower-thermo-chrome'] }),
  spot('s_bath_light', 'r_bath', { name: '욕실 다운라이트', category: 'lighting', at: [400, 110], elev: 218, mount: 'ceiling', qty: 2, cands: [DL_Z], pick: DL_Z, notes: '욕실용 방습형(IP44 이상)으로 주문' }),

  // ── 안방 욕실
  spot('s_mbath_basin', 'r_mbath', { name: '세면대', category: 'sink', at: [1050, 26], elev: 80, mount: 'wall', cands: ['bath-top-bowl-oak-800', 'bath-wall-hung-cabinet-600'], pick: 'bath-top-bowl-oak-800' }),
  spot('s_mbath_toilet', 'r_mbath', { name: '양변기', category: 'toilet', at: [1160, 36], cands: ['wall-hung-concealed', 'onepiece-watersaving'] }),
  spot('s_mbath_tub', 'r_mbath', { name: '욕조 / 샤워', category: 'shower', at: [978, 122], rot: 90, cands: ['bathtub-acrylic-1500', 'bathtub-solid-surface-1500', 'booth-corner-900'], notes: '아이 목욕 때문에 욕조 유지 쪽으로 기울어요' }),
  spot('s_mbath_light', 'r_mbath', { name: '욕실 다운라이트', category: 'lighting', at: [1070, 100], elev: 218, mount: 'ceiling', qty: 2, cands: [DL_Z], pick: DL_Z }),
  spot('s_mbath_leak', 'r_mbath', { name: '세면대 하부 누수 센서', category: 'sensor', at: [1050, 60], cands: ['aqara-water-leak'], pick: 'aqara-water-leak', status: 'ordered' }),

  // ── 현관
  spot('s_entry_lock', 'r_entry', { name: '현관 도어록', category: 'lock', at: [616, 4], elev: 100, mount: 'wall', cands: ['kr-pushpull-wifi', 'kr-pushpull-zigbee', 'aqara-u200'], pick: 'kr-pushpull-wifi', status: 'ordered' }),
  spot('s_entry_contact', 'r_entry', { name: '현관문 열림 센서', category: 'sensor', at: [621, 4], elev: 205, mount: 'wall', cands: ['aqara-door-window', 'eve-door-window'], pick: 'aqara-door-window', status: 'ordered' }),
  spot('s_entry_motion', 'r_entry', { name: '현관 모션 센서', category: 'sensor', at: [580, 180], elev: 229, mount: 'ceiling', cands: ['motion-thread', 'aqara-motion-p1'], pick: 'motion-thread' }),
  spot('s_entry_light', 'r_entry', { name: '현관 다운라이트', category: 'lighting', at: [580, 100], elev: 228, mount: 'ceiling', qty: 2, cands: [DL_Z], pick: DL_Z }),
  spot('s_entry_camera', 'r_entry', { name: '현관 카메라', category: 'camera', at: [650, 185], elev: 225, mount: 'ceiling', cands: ['entry-cam-poe', 'tapo-c200', 'aqara-g3'], notes: '문 쪽을 향하게. 녹화는 집 안 서버에만' }),
  spot('s_entry_shoe', 'r_entry', { name: '신발장', category: 'built-in', at: [520, 100], rot: 90, cands: ['shoe-tall-1200', 'shoe-mirror-1200'], pick: 'shoe-tall-1200', status: 'ordered' }),
  spot('s_entry_mirror', 'r_entry', { name: '전신 거울', category: 'decor', at: [658, 100], rot: 270, elev: 20, mount: 'wall', cands: ['oak-mirror-full'], status: 'idea' }),
  spot('s_entry_switch', 'r_entry', { name: '현관 스위치', category: 'switch', at: [657, 30], rot: 270, elev: 120, mount: 'wall', cands: ['wall-2g-zigbee-no-neutral', 'aqara-h1-wireless-double'], pick: 'wall-2g-zigbee-no-neutral' }),

  // ── 복도
  spot('s_hall_motion', 'r_hall', { name: '복도 모션 센서', category: 'sensor', at: [480, 300], elev: 229, mount: 'ceiling', cands: ['aqara-motion-p1', 'motion-thread', 'aqara-fp2'], pick: 'aqara-motion-p1' }),
  spot('s_hall_light', 'r_hall', { name: '복도 다운라이트', category: 'lighting', at: [480, 300], elev: 228, mount: 'ceiling', qty: 3, cands: [DL_Z, DL_T], pick: DL_Z }),
  spot('s_hall_hub', 'r_hall', { name: '스마트홈 허브', category: 'hub', at: [600, 227], elev: 180, mount: 'wall', cands: ['local-ha-box', 'aqara-hub-m3', 'smartthings-station', 'ikea-dirigera'], pick: 'local-ha-box', status: 'ordered', notes: '통신단자함 옆. Zigbee 코디네이터 + Thread 보더 라우터 + Matter 컨트롤러' }),
  spot('s_hall_poe', 'r_hall', { name: '통신단자함 스위치', category: 'network', at: [560, 227], elev: 180, mount: 'wall', cands: ['poe-switch-8'], pick: 'poe-switch-8', status: 'ordered' }),
  spot('s_hall_robot', 'r_hall', { name: '로봇청소기 스테이션', category: 'robot', at: [355, 247], cands: ['allinone-station', 'auto-empty', 'basic-lidar'], pick: 'allinone-station', notes: '급수·배수 연결은 욕실 벽 쪽에서' }),
  spot('s_hall_switch', 'r_hall', { name: '복도 스위치', category: 'switch', at: [645, 224], elev: 120, mount: 'wall', cands: ['wall-2g-zigbee-no-neutral'], pick: 'wall-2g-zigbee-no-neutral' }),

  // ── 작은방 (서재)
  spot('s_bed3_desk', 'r_bed3', { name: '책상', category: 'desk', at: [150, 36], cands: ['motion-1400', 'oak-1400'], pick: 'motion-1400' }),
  spot('s_bed3_chair', 'r_bed3', { name: '업무 의자', category: 'chair', at: [150, 105], rot: 180, cands: ['mesh-office'], pick: 'mesh-office', status: 'installed' }),
  spot('s_bed3_shelf', 'r_bed3', { name: '책장', category: 'shelf', at: [16, 220], rot: 90, qty: 2, cands: ['oak-bookcase-800', 'steel-modular-900'] }),
  spot('s_bed3_light', 'r_bed3', { name: '방등', category: 'lighting', at: [150, 190], elev: 224, mount: 'ceiling', cands: ['panel-50w-matter-wifi'], pick: 'panel-50w-matter-wifi' }),
  spot('s_bed3_temp', 'r_bed3', { name: '온습도 센서', category: 'sensor', at: [4, 330], rot: 90, elev: 150, mount: 'wall', cands: ['aqara-temp-humidity', 'temp-humidity-thread-lcd'], pick: 'aqara-temp-humidity', status: 'ordered' }),
  spot('s_bed3_switch', 'r_bed3', { name: '작은방 스위치', category: 'switch', at: [296, 235], rot: 270, elev: 120, mount: 'wall', cands: ['wall-2g-matter-wifi', 'wall-2g-zigbee-no-neutral'], notes: 'Wi-Fi 방등이라 스위치는 항상 켜 두는 무선 버튼도 고민 중' }),
  spot('s_bed3_curtain', 'r_bed3', { name: '창문 커튼', category: 'curtain', at: [150, 5], elev: 80, mount: 'ceiling', cands: ['cotton-short-window'], status: 'idea' }),
  spot('s_bed3_ap', 'r_bed3', { name: 'Wi-Fi AP (작은방)', category: 'network', at: [200, 30], elev: 73, mount: 'counter', cands: ['mesh-wifi7', 'mesh-wifi6'], pick: 'mesh-wifi7' }),

  // ── 아이방
  spot('s_bed2_bed', 'r_bed2', { name: '아이 침대', category: 'bed', at: [106, 560], rot: 90, cands: ['oak-ss', 'fabric-ss'], pick: 'oak-ss' }),
  spot('s_bed2_desk', 'r_bed2', { name: '아이 책상', category: 'desk', at: [120, 412], cands: ['kids-1200-adjustable'], pick: 'kids-1200-adjustable' }),
  spot('s_bed2_wardrobe', 'r_bed2', { name: '붙박이장', category: 'built-in', at: [299, 620], rot: 270, cands: ['wardrobe-white-sliding-2400', 'wardrobe-oak-hinged-2400'], pick: 'wardrobe-white-sliding-2400', status: 'ordered' }),
  spot('s_bed2_light', 'r_bed2', { name: '방등', category: 'lighting', at: [165, 570], elev: 224, mount: 'ceiling', cands: ['panel-50w-matter-wifi', 'hue-white-ambiance-e26'], pick: 'panel-50w-matter-wifi' }),
  spot('s_bed2_temp', 'r_bed2', { name: '온습도 센서', category: 'sensor', at: [4, 700], rot: 90, elev: 150, mount: 'wall', cands: ['aqara-temp-humidity'], pick: 'aqara-temp-humidity', status: 'ordered' }),
  spot('s_bed2_blind', 'r_bed2', { name: '전동 롤스크린', category: 'blind', at: [165, 755], elev: 226, mount: 'ceiling', cands: ['aqara-roller-e1', 'honeycomb-wifi'], pick: 'aqara-roller-e1' }),
  spot('s_bed2_switch', 'r_bed2', { name: '아이방 스위치', category: 'switch', at: [326, 490], rot: 270, elev: 120, mount: 'wall', cands: ['wall-2g-zigbee-no-neutral'], pick: 'wall-2g-zigbee-no-neutral' }),
  spot('s_bed2_ac', 'r_bed2', { name: '벽걸이 에어컨 (기존)', category: 'climate', at: [165, 393], elev: 195, mount: 'wall', cands: ['wall-ac-ir'], pick: 'wall-ac-ir', status: 'installed' }),
  spot('s_bed2_ir', 'r_bed2', { name: 'IR 리모컨 허브', category: 'hub', at: [4, 500], rot: 90, elev: 150, mount: 'wall', cands: ['broadlink-rm4-mini', 'aqara-hub-m3'], pick: 'broadlink-rm4-mini', notes: '에어컨 수신부가 보이는 자리' }),
  spot('s_bed2_rug', 'r_bed2', { name: '놀이 러그', category: 'rug', at: [180, 690], cands: ['cotton-beige-200'], status: 'idea' }),

  // ── 안방
  spot('s_master_bed', 'r_master', { name: '침대', category: 'bed', at: [1092, 580], rot: 270, cands: ['oak-queen', 'oak-king-low', 'family-ss-q'], pick: 'oak-queen' }),
  spot('s_master_nightstand', 'r_master', { name: '협탁', category: 'storage', at: [1178, 470], rot: 270, qty: 2, cands: ['oak-nightstand'] }),
  spot('s_master_dresser', 'r_master', { name: '서랍장', category: 'storage', at: [1135, 404], cands: ['oak-dresser-1000'] }),
  spot('s_master_light', 'r_master', { name: '안방 다운라이트', category: 'lighting', at: [1015, 570], elev: 228, mount: 'ceiling', qty: 6, cands: [DL_Z, 'magnetic-track-2m-zigbee', 'panel-50w-matter-wifi'], pick: DL_Z }),
  spot('s_master_blind', 'r_master', { name: '전동 롤스크린', category: 'blind', at: [1015, 755], elev: 226, mount: 'ceiling', cands: ['roller-motor-thread', 'aqara-roller-e1', 'honeycomb-wifi'], pick: 'roller-motor-thread', notes: '커튼박스에 전원선 미리' }),
  spot('s_master_temp', 'r_master', { name: '온습도계', category: 'sensor', at: [834, 650], rot: 90, elev: 150, mount: 'wall', cands: ['temp-humidity-thread-lcd', 'aqara-temp-humidity'], pick: 'temp-humidity-thread-lcd', status: 'ordered' }),
  spot('s_master_switch', 'r_master', { name: '안방 디머 스위치', category: 'switch', at: [834, 490], rot: 90, elev: 120, mount: 'wall', cands: ['dimmer-thread-neutral', 'wall-2g-zigbee-no-neutral'], pick: 'dimmer-thread-neutral', notes: '전기 공사 때 이 스위치 박스에만 중성선 추가' }),
  spot('s_master_ac', 'r_master', { name: '시스템 에어컨', category: 'climate', at: [1015, 640], elev: 210, mount: 'ceiling', cands: ['system-ac-1way', 'stand-ac-2in1'], pick: 'system-ac-1way', status: 'ordered' }),
  spot('s_master_ap', 'r_master', { name: 'Wi-Fi AP (안방)', category: 'network', at: [1135, 404], elev: 75, mount: 'counter', cands: ['mesh-wifi7', 'mesh-wifi6'], pick: 'mesh-wifi7' }),
  spot('s_master_chair', 'r_master', { name: '창가 라운지 체어', category: 'chair', at: [880, 700], cands: ['boucle-lounge'], status: 'idea' }),

  // ── 드레스룸
  spot('s_dress_system', 'r_dress', { name: '시스템 선반', category: 'built-in', at: [966, 290], rot: 90, cands: ['dress-alu-system-1600', 'dress-oak-closet-1600'], pick: 'dress-alu-system-1600', status: 'ordered' }),
  spot('s_dress_light', 'r_dress', { name: '드레스룸 다운라이트', category: 'lighting', at: [1070, 290], elev: 228, mount: 'ceiling', qty: 2, cands: [DL_Z], pick: DL_Z }),
  spot('s_dress_motion', 'r_dress', { name: '드레스룸 모션 센서', category: 'sensor', at: [1100, 300], elev: 229, mount: 'ceiling', cands: ['aqara-motion-p1'], pick: 'aqara-motion-p1' }),

  // ── 발코니
  spot('s_balcony_washer', 'r_balcony', { name: '세탁기·건조기', category: 'appliance', at: [1150, 820], cands: ['washer-drum-21', 'washer-dryer-stack'], pick: 'washer-drum-21', notes: '건조기는 기존 것을 위에 올려 쓰기' }),
  spot('s_balcony_leak', 'r_balcony', { name: '세탁기 누수 센서', category: 'sensor', at: [1100, 860], cands: ['aqara-water-leak'], pick: 'aqara-water-leak', status: 'ordered' }),
  spot('s_balcony_light', 'r_balcony', { name: '발코니 조명', category: 'lighting', at: [600, 820], elev: 228, mount: 'ceiling', cands: ['hue-white-ambiance-e26', 'panel-50w-matter-wifi'], status: 'idea' }),
]

// ───── 장면 ─────

const LIGHTS_ALL = ['s_living_downlight', 's_living_strip', 's_kitchen_downlight', 's_hall_light', 's_entry_light', 's_master_light', 's_bed2_light', 's_bed3_light']

const off = (ids: string[]) => ids.map((spotId) => ({ spotId, capability: 'onoff' as const, value: false }))

const SCENES: Scene[] = [
  {
    id: 'sc_home',
    name: '귀가',
    icon: '🏠',
    states: [
      { spotId: 's_entry_light', capability: 'onoff', value: true },
      { spotId: 's_hall_light', capability: 'onoff', value: true },
      { spotId: 's_hall_light', capability: 'brightness', value: 60 },
      { spotId: 's_living_downlight', capability: 'onoff', value: true },
      { spotId: 's_living_downlight', capability: 'brightness', value: 70 },
      { spotId: 's_living_downlight', capability: 'colorTemp', value: 3000 },
      { spotId: 's_living_strip', capability: 'onoff', value: true },
      { spotId: 's_living_strip', capability: 'brightness', value: 40 },
    ],
  },
  {
    id: 'sc_away',
    name: '외출',
    icon: '🚪',
    states: [
      ...off(LIGHTS_ALL),
      { spotId: 's_living_ac', capability: 'onoff', value: false },
      { spotId: 's_bed2_ac', capability: 'onoff', value: false },
      { spotId: 's_master_ac', capability: 'onoff', value: false },
      { spotId: 's_entry_lock', capability: 'lock', value: true },
      { spotId: 's_hall_robot', capability: 'vacuum', value: true },
    ],
  },
  {
    id: 'sc_movie',
    name: '영화',
    icon: '🎬',
    states: [
      { spotId: 's_living_downlight', capability: 'onoff', value: true },
      { spotId: 's_living_downlight', capability: 'brightness', value: 10 },
      { spotId: 's_living_downlight', capability: 'colorTemp', value: 2700 },
      { spotId: 's_living_strip', capability: 'onoff', value: true },
      { spotId: 's_living_strip', capability: 'brightness', value: 25 },
      { spotId: 's_living_strip', capability: 'colorTemp', value: 2700 },
      { spotId: 's_living_curtain_motor', capability: 'cover', value: 0 },
      { spotId: 's_kitchen_downlight', capability: 'onoff', value: false },
    ],
  },
  {
    id: 'sc_sleep',
    name: '취침',
    icon: '🌙',
    states: [
      ...off(LIGHTS_ALL),
      { spotId: 's_living_curtain_motor', capability: 'cover', value: 0 },
      { spotId: 's_master_blind', capability: 'cover', value: 0 },
      { spotId: 's_bed2_blind', capability: 'cover', value: 0 },
      { spotId: 's_entry_lock', capability: 'lock', value: true },
    ],
  },
  {
    id: 'sc_morning',
    name: '아침',
    icon: '☀️',
    states: [
      { spotId: 's_master_blind', capability: 'cover', value: 100 },
      { spotId: 's_bed2_blind', capability: 'cover', value: 100 },
      { spotId: 's_living_curtain_motor', capability: 'cover', value: 100 },
      { spotId: 's_master_light', capability: 'onoff', value: true },
      { spotId: 's_master_light', capability: 'brightness', value: 40 },
      { spotId: 's_master_light', capability: 'colorTemp', value: 4000 },
      { spotId: 's_kitchen_downlight', capability: 'onoff', value: true },
      { spotId: 's_kitchen_downlight', capability: 'brightness', value: 80 },
      { spotId: 's_kitchen_downlight', capability: 'colorTemp', value: 4000 },
    ],
  },
]

// ───── 자동화 (트리거 종류를 모두 한 번 이상 쓴다) ─────

const AUTOMATIONS: Automation[] = [
  {
    id: 'a_hall_night',
    name: '밤에 복도 지나가면 은은하게',
    enabled: true,
    trigger: { type: 'device', spotId: 's_hall_motion', capability: 'motion', op: 'eq', value: true },
    conditions: [{ type: 'time-range', from: '22:00', to: '06:00' }],
    actions: [
      { type: 'set', spotId: 's_hall_light', capability: 'onoff', value: true },
      { type: 'set', spotId: 's_hall_light', capability: 'brightness', value: 15 },
      { type: 'set', spotId: 's_hall_light', capability: 'colorTemp', value: 2700 },
      { type: 'delay', seconds: 90 },
      { type: 'set', spotId: 's_hall_light', capability: 'onoff', value: false },
    ],
  },
  {
    id: 'a_arrive',
    name: '저녁에 현관문 열리면 귀가 장면',
    enabled: true,
    trigger: { type: 'device', spotId: 's_entry_contact', capability: 'contact', op: 'eq', value: true },
    conditions: [
      { type: 'presence', home: true },
      { type: 'time-range', from: '17:00', to: '23:00' },
    ],
    actions: [{ type: 'scene', sceneId: 'sc_home' }],
  },
  {
    id: 'a_sunset',
    name: '해 지기 20분 전 거실 조명',
    enabled: true,
    trigger: { type: 'sun', event: 'sunset', offsetMin: -20 },
    conditions: [{ type: 'presence', home: true }],
    actions: [
      { type: 'set', spotId: 's_living_downlight', capability: 'onoff', value: true },
      { type: 'set', spotId: 's_living_downlight', capability: 'brightness', value: 60 },
      { type: 'set', spotId: 's_living_downlight', capability: 'colorTemp', value: 2700 },
    ],
  },
  {
    id: 'a_bedtime',
    name: '23:30 취침 장면',
    enabled: true,
    trigger: { type: 'time', at: '23:30' },
    conditions: [{ type: 'presence', home: true }],
    actions: [{ type: 'scene', sceneId: 'sc_sleep' }],
  },
  {
    id: 'a_morning',
    name: '평일 아침 7시 커튼 열기',
    enabled: true,
    trigger: { type: 'time', at: '07:00' },
    conditions: [{ type: 'presence', home: true }],
    actions: [{ type: 'scene', sceneId: 'sc_morning' }],
  },
  {
    id: 'a_away',
    name: '모두 나가면 외출 장면',
    enabled: true,
    trigger: { type: 'presence', home: false },
    conditions: [],
    actions: [
      { type: 'scene', sceneId: 'sc_away' },
      { type: 'notify', message: '외출 모드: 문을 잠그고 로봇청소기를 돌렸어요' },
    ],
  },
  {
    id: 'a_leak_kitchen',
    name: '싱크대 아래 누수 알림',
    enabled: true,
    trigger: { type: 'device', spotId: 's_kitchen_leak', capability: 'leak', op: 'eq', value: true },
    conditions: [],
    actions: [{ type: 'notify', message: '주방 싱크대 아래에서 누수가 감지됐어요. 앵글밸브를 잠가 주세요' }],
  },
  {
    id: 'a_leak_washer',
    name: '세탁기 누수 알림',
    enabled: true,
    trigger: { type: 'device', spotId: 's_balcony_leak', capability: 'leak', op: 'eq', value: true },
    conditions: [],
    actions: [{ type: 'notify', message: '발코니 세탁기 쪽 누수가 감지됐어요' }],
  },
  {
    id: 'a_co2',
    name: 'CO₂ 1000ppm 넘으면 환기',
    enabled: true,
    trigger: { type: 'device', spotId: 's_living_co2', capability: 'co2', op: 'gt', value: 1000 },
    conditions: [],
    actions: [
      { type: 'set', spotId: 's_living_erv', capability: 'onoff', value: true },
      { type: 'set', spotId: 's_living_erv', capability: 'fan', value: true },
      { type: 'notify', message: '거실 CO₂가 1000ppm을 넘었어요. 환기를 켰어요' },
    ],
  },
  {
    id: 'a_movie',
    name: '영화 모드 (버튼으로 실행)',
    enabled: true,
    trigger: { type: 'manual' },
    conditions: [],
    actions: [{ type: 'scene', sceneId: 'sc_movie' }],
  },
]

export function createDemoHome(): Home {
  const rooms = structuredClone(DEMO_ROOMS).map((r) => ({ ...r, finishes: { ...FINISHES[r.id] }, notes: ROOM_NOTES[r.id] }))
  return {
    id: 'home_demo',
    name: '데모: 84㎡ 판상형 아파트',
    areaM2: 84,
    rooms,
    openings: structuredClone(OPENINGS),
    spots: structuredClone(SPOTS),
    products: [],
    photos: structuredClone(PHOTOS),
    automations: structuredClone(AUTOMATIONS),
    scenes: structuredClone(SCENES),
    settings: { aiModel: 'claude-opus-5-5', budget: 80_000_000, lat: 37.5665, lng: 126.978, startDate: '2027-03-02' },
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    version: 1,
  }
}
