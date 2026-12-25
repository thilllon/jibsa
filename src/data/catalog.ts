import type { Capability, HaDomain, IotSpec, PowerSource, Product, ProductCategory } from '../types.ts'

/**
 * 기본 카탈로그 (예시 데이터).
 *
 * - 가격은 2026년 한국 시장 기준 대략적인 추정치(부가세 포함)예요. 실제 견적과 다를 수 있어요.
 * - 마감재(바닥·벽지·도장·타일·천장)는 ㎡당 "시공비 포함 추정", 몰딩·걸레받이는 m당 가격이에요.
 * - 브랜드는 널리 알려진 실제 제품군이고 스펙을 확실히 아는 경우에만 적었어요. 나머지는 일반 이름이에요.
 * - id는 "p-<category>-<slug>" 형식으로 고정. 저장된 집 데이터가 이 id를 참조하니 바꾸지 마세요.
 */

type Dims = Product['dims']
type Extra = Partial<Omit<Product, 'id' | 'category' | 'name' | 'price' | 'dims' | 'color' | 'tags' | 'source'>>

const FLAT: Dims = { w: 0, d: 0, h: 0 }
const INSTALLED = '시공비 포함 추정'

function item(
  category: ProductCategory,
  slug: string,
  name: string,
  price: number,
  dims: Dims,
  color: string,
  tags: string[],
  extra: Extra = {},
): Product {
  return { id: `p-${category}-${slug}`, name, category, price, priceUnit: 'each', dims, color, tags, source: 'seed', ...extra }
}

/** ㎡당 마감재 */
function perM2(category: ProductCategory, slug: string, name: string, price: number, color: string, tags: string[], extra: Extra = {}): Product {
  const notes = extra.notes ? `${INSTALLED}. ${extra.notes}` : `${INSTALLED}.`
  return item(category, slug, name, price, FLAT, color, tags, { priceUnit: 'm2', ...extra, notes })
}

// ───── IoT 스펙 도우미 ─────

interface IotOpts {
  power?: PowerSource
  role?: IotSpec['role']
  provides?: IotSpec['provides']
  needsNeutral?: boolean
  local?: boolean
  matter?: boolean
  transports?: IotSpec['transports']
}

/** Zigbee 기기: Zigbee 코디네이터(허브)가 있어야 한다. 상시전원 기기는 메시 라우터 역할도 한다 */
function zigbee(capabilities: Capability[], haDomain: HaDomain | undefined, o: IotOpts = {}): IotSpec {
  const power = o.power ?? 'battery'
  return {
    transports: o.transports ?? ['zigbee'],
    matter: o.matter ?? false,
    role: o.role ?? (power === 'battery' ? 'endpoint' : 'router'),
    power,
    needsNeutral: o.needsNeutral,
    capabilities,
    haDomain,
    localControl: o.local ?? true,
  }
}

/** Matter over Thread: Thread 보더 라우터 + Matter 컨트롤러가 있어야 한다 */
function thread(capabilities: Capability[], haDomain: HaDomain | undefined, o: IotOpts = {}): IotSpec {
  const power = o.power ?? 'battery'
  return {
    transports: o.transports ?? ['thread'],
    matter: true,
    role: o.role ?? (power === 'battery' ? 'endpoint' : 'router'),
    power,
    needsNeutral: o.needsNeutral,
    capabilities,
    haDomain,
    localControl: o.local ?? true,
  }
}

/** Wi-Fi 기기. matter: true면 Matter over Wi-Fi (허브 없이 Matter 컨트롤러만 있으면 된다) */
function wifi(capabilities: Capability[], haDomain: HaDomain | undefined, o: IotOpts = {}): IotSpec {
  return {
    transports: o.transports ?? ['wifi'],
    matter: o.matter ?? false,
    role: o.role ?? 'endpoint',
    provides: o.provides,
    power: o.power ?? 'mains',
    needsNeutral: o.needsNeutral,
    capabilities,
    haDomain,
    localControl: o.local ?? false,
  }
}

const LIGHT_CCT: Capability[] = ['onoff', 'brightness', 'colorTemp']
const LIGHT_RGB: Capability[] = ['onoff', 'brightness', 'colorTemp', 'color']
const AC: Capability[] = ['onoff', 'thermostat', 'temperature', 'fan']

// ───────────────────────── 마감 ─────────────────────────

const FINISHES: Product[] = [
  // 바닥재
  perM2('flooring', 'oak-kangmaru', '오크 강마루 · 내추럴', 58_000, '#c8a27a', ['강마루', '오크', '내추럴', '반려동물'], {
    material: '합판 + 고압 라미네이트 표면',
    notes: '찍힘·긁힘에 강해 아파트에서 가장 많이 써요',
  }),
  perM2('flooring', 'oak-wide-kangmaru', '광폭 오크 강마루 · 라이트', 72_000, '#d2b08a', ['강마루', '오크', '광폭', '라이트톤'], {
    material: '합판 + 라미네이트, 폭 약 19cm',
  }),
  perM2('flooring', 'oak-engineered', '오크 원목마루 · 3mm 탑층', 98_000, '#b88c5f', ['원목', '오크', '천연', '프리미엄'], {
    material: '천연 오크 3mm + 합판',
    notes: '촉감·향이 좋지만 강마루보다 찍힘에 약해요',
  }),
  perM2('flooring', 'walnut-engineered', '월넛 원목마루 · 2mm 탑층', 112_000, '#6f4e37', ['원목', '월넛', '다크톤', '프리미엄'], {
    material: '천연 월넛 2mm + 합판',
  }),
  perM2('flooring', 'spc-click', 'SPC 클릭마루 · 방수 · 그레이지', 42_000, '#c9bba6', ['SPC', '방수', '셀프시공', '가성비'], {
    material: '석재 분말 + PVC 코어',
    notes: '접착 없이 끼워 맞추는 방식이라 공사 기간이 짧아요',
  }),
  perM2('flooring', 'pvc-sheet', '장판 · 2.2T 우드패턴', 22_000, '#cdb491', ['장판', 'PVC', '가성비', '저소음'], {
    material: 'PVC 시트',
  }),

  // 벽지
  perM2('wallpaper', 'silk-white', '실크 벽지 · 무지 화이트', 13_000, '#f4f2ed', ['실크', '화이트', '오염에강함'], {
    material: 'PVC 코팅 종이',
  }),
  perM2('wallpaper', 'silk-greige', '실크 벽지 · 웜그레이지', 13_500, '#e7e0d4', ['실크', '그레이지', '따뜻한톤'], {
    material: 'PVC 코팅 종이',
  }),
  perM2('wallpaper', 'paper-white', '합지 벽지 · 화이트', 8_000, '#f6f4ef', ['합지', '친환경', '가성비'], {
    material: '종이',
    notes: '통기성이 좋지만 오염에 약하고 이음매가 보여요',
  }),
  perM2('wallpaper', 'fabric-linen', '패브릭 벽지 · 린넨 텍스처', 24_000, '#e3dacb', ['패브릭', '텍스처', '프리미엄'], {
    material: '부직포 + 린넨 질감',
  }),

  // 페인트
  perM2('paint', 'water-white-matte', '친환경 수성 페인트 · 무광 화이트', 18_000, '#f5f3ee', ['수성', '무광', '친환경', '도장'], {
    notes: '기존 벽 상태가 좋을 때. 퍼티 보수 최소 기준',
  }),
  perM2('paint', 'full-putty-warm-white', '올퍼티 + 도장 · 웜화이트 무광', 48_000, '#f1ece2', ['올퍼티', '도장', '무광', '미니멀'], {
    notes: '벽 전체를 퍼티로 평활하게 만든 뒤 도장. 벽지보다 깔끔한 대신 비싸요',
  }),
  perM2('paint', 'ceiling-white', '천장 도장 · 수성 무광 화이트', 15_000, '#f7f6f2', ['천장', '수성', '무광'], {}),
  perM2('paint', 'lime-plaster', '석회 미장 · 텍스처 (샌드)', 85_000, '#e4d8c4', ['석회', '미장', '텍스처', '포인트벽'], {
    notes: '숙련 작업자가 필요해 일정이 늘어날 수 있어요',
  }),
  perM2('paint', 'waterproof-bath', '욕실·발코니 탄성 방수 도장 · 화이트', 32_000, '#f2f1ec', ['방수', '탄성', '발코니', '곰팡이방지'], {}),

  // 타일
  perM2('tile', 'porcelain-floor-300-antislip', '포세린 바닥타일 300×300 · 논슬립 그레이', 95_000, '#b9b4ab', ['포세린', '논슬립', '욕실바닥', '방수'], {
    material: '포세린',
  }),
  perM2('tile', 'porcelain-wall-600x1200', '포세린 벽타일 600×1200 · 무광 웜화이트', 128_000, '#ece8e0', ['포세린', '대형', '무광', '욕실벽'], {
    material: '포세린',
    notes: '대형 타일이라 줄눈이 적고 깔끔하지만 시공비가 올라가요',
  }),
  perM2('tile', 'ceramic-wall-300x600', '세라믹 벽타일 300×600 · 유광 화이트', 72_000, '#f3f2ef', ['세라믹', '유광', '욕실벽', '가성비'], {
    material: '세라믹(도기질)',
  }),
  perM2('tile', 'porcelain-600-terrazzo', '포세린 타일 600×600 · 테라조 패턴', 112_000, '#d9d3c8', ['포세린', '테라조', '현관', '포인트'], {
    material: '포세린',
  }),
  perM2('tile', 'subway-75x150', '서브웨이 타일 75×150 · 유광 아이보리', 96_000, '#efe8da', ['세라믹', '주방벽', '서브웨이', '포인트'], {
    material: '세라믹',
    notes: '작은 타일이라 줄눈 작업량이 많아요',
  }),
  perM2('tile', 'porcelain-300x600-balcony', '포세린 바닥타일 300×600 · 논슬립 샌드', 82_000, '#cbbfae', ['포세린', '논슬립', '발코니', '방수'], {
    material: '포세린',
  }),

  // 천장재
  perM2('ceiling', 'bath-smc-dome', '욕실 천장 · SMC 돔', 35_000, '#f4f4f1', ['욕실천장', 'SMC', '가성비'], {
    notes: '구축 아파트에 흔한 방식. 점검구가 보이고 조명 매입이 제한적이에요',
  }),
  perM2('ceiling', 'bath-flat-pvc', '욕실 평천장 · PVC 리빙보드', 58_000, '#f6f6f3', ['욕실천장', '평천장', '방수', '다운라이트매입'], {}),
  perM2('ceiling', 'bath-aluminum-span', '욕실 평천장 · 알루미늄 스판', 74_000, '#eeeeec', ['욕실천장', '알루미늄', '방수', '곰팡이방지'], {}),

  // 몰딩·걸레받이 (m당)
  item('molding', 'pvc-baseboard-60', 'PVC 걸레받이 60mm · 화이트', 6_000, FLAT, '#f2f0eb', ['걸레받이', 'PVC', '가성비'], {
    priceUnit: 'm',
    notes: `${INSTALLED}.`,
  }),
  item('molding', 'oak-baseboard-80', '원목 걸레받이 80mm · 오크', 12_000, FLAT, '#c8a27a', ['걸레받이', '원목', '오크'], {
    priceUnit: 'm',
    notes: `${INSTALLED}.`,
  }),
  item('molding', 'minus-baseboard', '마이너스 걸레받이 (매립형)', 26_000, FLAT, '#3b3a36', ['걸레받이', '무몰딩', '미니멀', '목공'], {
    priceUnit: 'm',
    notes: `${INSTALLED}. 벽면보다 안쪽으로 들어가 그림자 선처럼 보여요`,
  }),
  item('molding', 'minus-ceiling', '천장 마이너스 몰딩 (무몰딩)', 28_000, FLAT, '#f5f3ee', ['천장몰딩', '무몰딩', '미니멀', '목공'], {
    priceUnit: 'm',
    notes: `${INSTALLED}. 목공 일정이 늘어나요`,
  }),
]

// ───────────────────────── 가구·패브릭 ─────────────────────────

const FURNITURE: Product[] = [
  // 소파
  item('sofa', 'fabric-3p-ivory', '3인 패브릭 소파 · 아이보리', 1_290_000, { w: 220, d: 95, h: 80 }, '#ddd5c6', ['패브릭', '3인', '아이보리', '커버분리']),
  item('sofa', 'boucle-modular-4p', '4인 모듈 소파 · 부클레 그레이지', 2_890_000, { w: 300, d: 100, h: 72 }, '#d6cfc3', ['부클레', '모듈', '4인', '로우']),
  item('sofa', 'leather-3p-camel', '3인 가죽 소파 · 카멜 (천연 소가죽)', 3_490_000, { w: 230, d: 95, h: 82 }, '#a8714a', ['가죽', '3인', '카멜', '프리미엄']),
  item('sofa', 'compact-2p', '2인 소파 · 컴팩트 오트밀', 590_000, { w: 160, d: 85, h: 80 }, '#d9cfbf', ['패브릭', '2인', '소형', '가성비']),

  // 테이블
  item('table', 'oak-coffee-1000', '원목 커피테이블 · 오크 1000', 390_000, { w: 100, d: 60, h: 38 }, '#c8a27a', ['원목', '오크', '거실']),
  item('table', 'travertine-coffee-round', '원형 커피테이블 · 트래버틴 Ø80', 890_000, { w: 80, d: 80, h: 35 }, '#e2d6c1', ['트래버틴', '석재', '원형', '거실']),
  item('table', 'oak-side-45', '사이드 테이블 · 오크 Ø45', 129_000, { w: 45, d: 45, h: 50 }, '#c8a27a', ['원목', '오크', '보조']),
  item('table', 'oak-dining-1400', '4인 원목 식탁 · 오크 1400', 790_000, { w: 140, d: 80, h: 74 }, '#c39b70', ['원목', '오크', '4인', '식탁']),
  item('table', 'oak-dining-1800', '6인 원목 식탁 · 오크 1800', 1_490_000, { w: 180, d: 90, h: 74 }, '#c39b70', ['원목', '오크', '6인', '식탁']),
  item('table', 'ceramic-dining-1400', '4인 세라믹 식탁 · 웜그레이 1400', 1_190_000, { w: 140, d: 80, h: 74 }, '#cfc8bd', ['세라믹', '4인', '식탁', '오염에강함']),

  // 의자
  item('chair', 'oak-dining-fabric', '원목 식탁 의자 · 오크 + 패브릭 시트', 189_000, { w: 45, d: 52, h: 80 }, '#cdb89b', ['원목', '오크', '식탁의자']),
  item('chair', 'papercord-oak', '페이퍼코드 시트 원목 의자', 290_000, { w: 55, d: 51, h: 76 }, '#c9a77c', ['원목', '페이퍼코드', '식탁의자']),
  item('chair', 'pp-dining', '식탁 의자 · PP 화이트', 69_000, { w: 47, d: 50, h: 80 }, '#efede8', ['플라스틱', '가성비', '식탁의자']),
  item('chair', 'mesh-office', '사무용 의자 · 메시 등판', 359_000, { w: 65, d: 65, h: 110 }, '#3d3c3a', ['메시', '사무용', '요추지지']),
  item('chair', 'boucle-lounge', '라운지 체어 · 부클레 아이보리', 690_000, { w: 75, d: 80, h: 75 }, '#e7e1d6', ['부클레', '라운지', '포인트']),

  // 침대 (프레임 + 매트리스, dims는 프레임 외곽)
  item('bed', 'oak-queen', '원목 침대 퀸 + 매트리스 · 오크', 1_690_000, { w: 165, d: 215, h: 90 }, '#c8a27a', ['원목', '오크', '퀸', '매트리스포함']),
  item('bed', 'oak-king-low', '저상형 원목 침대 킹 + 매트리스 · 오크', 2_490_000, { w: 175, d: 215, h: 85 }, '#c39b70', ['원목', '오크', '킹', '저상형', '매트리스포함']),
  item('bed', 'oak-ss', '원목 침대 슈퍼싱글 + 매트리스 · 오크', 890_000, { w: 120, d: 210, h: 85 }, '#c8a27a', ['원목', '오크', '슈퍼싱글', '아이방', '매트리스포함']),
  item('bed', 'fabric-ss', '패브릭 침대 슈퍼싱글 + 매트리스 · 베이지', 690_000, { w: 120, d: 210, h: 95 }, '#d8ccb8', ['패브릭', '슈퍼싱글', '매트리스포함']),
  item('bed', 'family-ss-q', '패밀리 침대 (SS+Q) + 매트리스 2개', 2_990_000, { w: 275, d: 215, h: 85 }, '#c8a27a', ['원목', '패밀리', '저상형', '매트리스포함']),

  // 수납장
  item('storage', 'oak-tv-2000', '낮은 거실장 · 오크 2000', 590_000, { w: 200, d: 40, h: 45 }, '#c8a27a', ['원목', '오크', '거실장', 'TV']),
  item('storage', 'white-tv-1800', '거실장 · 무광 화이트 1800', 290_000, { w: 180, d: 40, h: 40 }, '#eeebe5', ['화이트', '거실장', 'TV', '가성비']),
  item('storage', 'oak-nightstand', '원목 협탁 · 2단 서랍', 159_000, { w: 45, d: 40, h: 50 }, '#c8a27a', ['원목', '오크', '협탁']),
  item('storage', 'oak-dresser-1000', '6칸 서랍장 · 오크 1000', 590_000, { w: 100, d: 45, h: 75 }, '#d6c3a5', ['원목', '오크', '서랍장']),
  item('storage', 'bath-mirror-cabinet-600', '욕실 거울 수납장 · 슬라이딩 600', 179_000, { w: 60, d: 15, h: 80 }, '#dcd6cc', ['욕실', '거울', '수납']),
  item('storage', 'bath-mirror-cabinet-led-800', '욕실 거울 수납장 · LED 간접조명 800', 329_000, { w: 80, d: 15, h: 80 }, '#d9d4cb', ['욕실', '거울', '수납', '간접조명']),

  // 책상
  item('desk', 'oak-1400', '원목 책상 · 오크 1400', 490_000, { w: 140, d: 70, h: 73 }, '#c8a27a', ['원목', '오크', '서재']),
  item('desk', 'motion-1400', '모션 데스크 1400 · 높이 조절', 690_000, { w: 140, d: 70, h: 72 }, '#e9e5de', ['높이조절', '전동', '서재', '재택']),
  item('desk', 'kids-1200-adjustable', '아이 책상 1200 · 높이 조절', 390_000, { w: 120, d: 60, h: 72 }, '#efe6d6', ['아이방', '높이조절', '원목무늬']),

  // 선반·책장
  item('shelf', 'oak-bookcase-800', '원목 책장 5단 · 오크 800', 290_000, { w: 80, d: 30, h: 190 }, '#c8a27a', ['원목', '오크', '책장']),
  item('shelf', 'steel-modular-900', '철제 모듈 선반 5단 · 화이트', 159_000, { w: 90, d: 40, h: 180 }, '#efeeea', ['철제', '모듈', '가성비']),
  item('shelf', 'oak-wall-900', '벽 선반 · 오크 900 (3개 세트)', 99_000, { w: 90, d: 20, h: 3 }, '#c8a27a', ['원목', '벽선반', '오크']),

  // 러그
  item('rug', 'wool-ivory-240', '핸드메이드 울 러그 · 아이보리 240×170', 590_000, { w: 240, d: 170, h: 1 }, '#e6dccb', ['울', '핸드메이드', '아이보리']),
  item('rug', 'cotton-beige-200', '면 러그 · 베이지 200×140 (세탁 가능)', 159_000, { w: 200, d: 140, h: 1 }, '#ddd0ba', ['면', '세탁가능', '가성비']),
  item('rug', 'wool-greige-300', '울 러그 · 그레이지 300×200', 990_000, { w: 300, d: 200, h: 1 }, '#d4ccbf', ['울', '대형', '그레이지']),

  // 커튼 (맞춤 제작 1세트)
  item('curtain', 'linen-natural', '린넨 커튼 · 내추럴 (맞춤, 폭 4m 이하)', 390_000, { w: 400, d: 10, h: 230 }, '#efe6d6', ['린넨', '내추럴', '맞춤']),
  item('curtain', 'blackout-greige', '암막 커튼 · 그레이지 (맞춤, 폭 3m 이하)', 290_000, { w: 300, d: 10, h: 230 }, '#cfc6b8', ['암막', '침실', '맞춤']),
  item('curtain', 'sheer-white', '쉬어 커튼 · 화이트 속커튼 (맞춤)', 159_000, { w: 300, d: 8, h: 230 }, '#f6f4ef', ['쉬어', '속커튼', '채광']),
  item('curtain', 'cotton-short-window', '창문 커튼 · 면 아이보리 (폭 2m 이하)', 89_000, { w: 200, d: 8, h: 150 }, '#ece5d8', ['면', '작은창', '가성비']),

  // 소품·식물
  item('decor', 'olive-tree-large', '올리브나무 화분 · 대형', 189_000, { w: 50, d: 50, h: 150 }, '#8fae7e', ['식물', '올리브', '대형']),
  item('decor', 'monstera', '몬스테라 화분 · 중형', 89_000, { w: 45, d: 45, h: 100 }, '#6f9a5f', ['식물', '몬스테라']),
  item('decor', 'oak-mirror-full', '전신 거울 · 오크 프레임', 159_000, { w: 60, d: 3, h: 170 }, '#dfe7ea', ['거울', '오크', '현관']),
  item('decor', 'art-frame-a1', '아트 포스터 + 원목 액자 (A1)', 89_000, { w: 60, d: 3, h: 85 }, '#e8e1d4', ['액자', '포인트']),
]

// ───────────────────────── 붙박이·설비 ─────────────────────────

const FIXTURES: Product[] = [
  // 주방가구
  item('kitchen-cabinet', 'pet-stone-2700', '주방가구 일자 2.7m · 무광 PET 도어 + 엔지니어드 스톤 상판', 5_900_000, { w: 270, d: 60, h: 90 }, '#e6ddcf', ['PET', '무광', '엔지니어드스톤', '상하부장'], {
    notes: '상·하부장, 상판, 설치 포함 추정. 가전 제외',
  }),
  item('kitchen-cabinet', 'gloss-marble-2700', '주방가구 일자 2.7m · 하이그로시 + 인조대리석 상판', 3_900_000, { w: 270, d: 60, h: 90 }, '#f1efea', ['하이그로시', '인조대리석', '가성비', '상하부장'], {
    notes: '상·하부장, 상판, 설치 포함 추정. 가전 제외',
  }),
  item('kitchen-cabinet', 'oak-veneer-ceramic-2700', '주방가구 일자 2.7m · 오크 무늬목 도어 + 세라믹 상판', 8_900_000, { w: 270, d: 60, h: 90 }, '#c9a882', ['무늬목', '오크', '세라믹상판', '프리미엄'], {
    notes: '상·하부장, 상판, 설치 포함 추정. 가전 제외',
  }),

  // 붙박이장
  item('built-in', 'wardrobe-white-sliding-2400', '붙박이장 2400 · 무광 화이트 슬라이딩', 2_390_000, { w: 240, d: 60, h: 230 }, '#efede8', ['붙박이장', '슬라이딩', '화이트']),
  item('built-in', 'wardrobe-oak-hinged-2400', '붙박이장 2400 · 오크 여닫이', 2_890_000, { w: 240, d: 60, h: 230 }, '#c9a882', ['붙박이장', '여닫이', '오크']),
  item('built-in', 'shoe-tall-1200', '현관 신발장 1200 · 키큰장 + 하부 간접조명', 990_000, { w: 120, d: 38, h: 230 }, '#e6dccb', ['신발장', '현관', '간접조명', '플로팅']),
  item('built-in', 'shoe-mirror-1200', '현관 신발장 1200 · 거울 도어', 790_000, { w: 120, d: 38, h: 230 }, '#dfe3e3', ['신발장', '현관', '거울']),
  item('built-in', 'dress-alu-system-1600', '드레스룸 시스템 선반 1600 · 알루미늄 프레임', 890_000, { w: 160, d: 50, h: 220 }, '#d9d6cf', ['드레스룸', '시스템', '알루미늄']),
  item('built-in', 'dress-oak-closet-1600', '드레스룸 시스템장 1600 · 오크 도어', 1_690_000, { w: 160, d: 55, h: 230 }, '#c9a882', ['드레스룸', '도어형', '오크']),

  // 세면대·싱크
  item('sink', 'bath-half-pedestal-600', '욕실 세면대 · 반다리 600', 159_000, { w: 60, d: 45, h: 20 }, '#fbfaf7', ['세면대', '반다리', '도기']),
  item('sink', 'bath-top-bowl-oak-800', '탑볼 세면대 + 원목 하부장 800', 590_000, { w: 80, d: 50, h: 60 }, '#d6c3a5', ['세면대', '탑볼', '하부장', '원목']),
  item('sink', 'bath-wall-hung-cabinet-600', '벽걸이 세면대 + 하부장 600 · 화이트', 349_000, { w: 60, d: 46, h: 50 }, '#f3f1ec', ['세면대', '하부장', '벽걸이']),
  item('sink', 'kitchen-under-850', '주방 사각 싱크볼 · 언더 850 (스테인리스)', 290_000, { w: 85, d: 50, h: 22 }, '#b8bcbf', ['싱크볼', '언더', '스테인리스']),
  item('sink', 'kitchen-emboss-900', '주방 싱크볼 · 엠보 스테인리스 900', 390_000, { w: 90, d: 50, h: 23 }, '#aeb2b5', ['싱크볼', '엠보', '스크래치에강함']),

  // 수전
  item('faucet', 'kitchen-pullout-nickel', '주방 수전 · 풀아웃 무광 니켈', 189_000, { w: 25, d: 25, h: 40 }, '#a7a59f', ['주방수전', '풀아웃']),
  item('faucet', 'kitchen-touchless', '주방 수전 · 센서 터치리스', 390_000, { w: 25, d: 25, h: 42 }, '#9a9ea1', ['주방수전', '센서', '위생']),
  item('faucet', 'basin-onehole-chrome', '세면 수전 · 원홀 크롬', 89_000, { w: 6, d: 15, h: 18 }, '#c4c8cb', ['세면수전', '크롬', '가성비']),
  item('faucet', 'shower-rain-black', '해바라기 샤워 수전 · 무광 블랙', 290_000, { w: 30, d: 50, h: 110 }, '#2f2e2c', ['샤워수전', '해바라기', '블랙']),
  item('faucet', 'shower-thermo-chrome', '해바라기 샤워 수전 · 온도조절 크롬', 459_000, { w: 30, d: 50, h: 110 }, '#c4c8cb', ['샤워수전', '해바라기', '온도조절', '안전']),

  // 양변기
  item('toilet', 'onepiece-watersaving', '원피스 양변기 · 절수형', 290_000, { w: 38, d: 70, h: 75 }, '#fbfaf7', ['양변기', '원피스', '절수']),
  item('toilet', 'integrated-bidet', '비데 일체형 양변기', 1_290_000, { w: 40, d: 70, h: 55 }, '#f8f7f4', ['양변기', '비데일체형', '저수조없음']),
  item('toilet', 'wall-hung-concealed', '벽걸이 양변기 + 매립 시스템', 990_000, { w: 36, d: 54, h: 40 }, '#fbfaf7', ['양변기', '벽걸이', '청소쉬움'], {
    notes: '매립 프레임용 벽 두께가 필요해요. 설비 공사와 함께 결정하세요',
  }),

  // 샤워·욕조
  item('shower', 'partition-fixed-900', '샤워 파티션 · 고정형 강화유리 900', 390_000, { w: 90, d: 90, h: 200 }, '#dfeef2', ['샤워파티션', '강화유리', '건식']),
  item('shower', 'booth-corner-900', '코너 샤워부스 900×900 · 슬라이딩', 690_000, { w: 90, d: 90, h: 200 }, '#d8eaef', ['샤워부스', '슬라이딩', '물튐방지']),
  item('shower', 'bathtub-acrylic-1500', '반신욕조 1500 · 아크릴', 590_000, { w: 150, d: 75, h: 55 }, '#f8f7f4', ['욕조', '아크릴', '1500']),
  item('shower', 'bathtub-solid-surface-1500', '매립 욕조 1500 · 인조대리석', 1_190_000, { w: 150, d: 75, h: 55 }, '#f1eee8', ['욕조', '인조대리석', '프리미엄']),

  // 가전
  item('appliance', 'fridge-4door-fullsize', '4도어 냉장고 870L급', 3_290_000, { w: 91, d: 93, h: 185 }, '#e8e6e1', ['냉장고', '4도어', '대용량']),
  item('appliance', 'fridge-4door-kitchenfit', '4도어 냉장고 · 키친핏 (얕은 깊이)', 2_690_000, { w: 91, d: 70, h: 185 }, '#e5e2dc', ['냉장고', '키친핏', '빌트인룩']),
  item('appliance', 'dishwasher-12', '식기세척기 12인용 · 빌트인', 1_190_000, { w: 60, d: 57, h: 82 }, '#d9dadb', ['식기세척기', '빌트인', '12인용']),
  item('appliance', 'induction-3', '인덕션 3구 · 빌트인', 990_000, { w: 59, d: 52, h: 6 }, '#2b2b2b', ['인덕션', '빌트인', '3구']),
  item('appliance', 'hybrid-cooktop-3', '하이브리드 쿡탑 (인덕션 2 + 하이라이트 1)', 590_000, { w: 59, d: 52, h: 6 }, '#2f2f2f', ['하이브리드', '빌트인', '가성비']),
  item('appliance', 'hood-slim-600', '슬림 후드 600 · 저소음', 290_000, { w: 60, d: 35, h: 15 }, '#cfcac2', ['후드', '슬림', '저소음']),
  item('appliance', 'washer-dryer-stack', '세탁기 + 건조기 · 상하 일체형', 3_490_000, { w: 70, d: 75, h: 195 }, '#dcdad6', ['세탁기', '건조기', '일체형']),
  item('appliance', 'washer-drum-21', '드럼세탁기 21kg', 1_290_000, { w: 70, d: 78, h: 99 }, '#e3e1dd', ['세탁기', '드럼', '대용량']),
  item('appliance', 'tv-oled-65', '65형 OLED TV', 2_490_000, { w: 145, d: 5, h: 83 }, '#2b2a28', ['TV', 'OLED', '65형', '벽걸이']),
  item('appliance', 'tv-led-65', '65형 4K LED TV', 990_000, { w: 145, d: 7, h: 84 }, '#2d2d2d', ['TV', 'LED', '65형', '가성비']),
]

// ───────────────────────── 조명·IoT ─────────────────────────

const IOT: Product[] = [
  // 조명
  item('lighting', 'downlight-3in-zigbee', '3인치 매입 다운라이트 · Zigbee 색온도', 39_000, { w: 9, d: 9, h: 6 }, '#fffaf0', ['다운라이트', 'Zigbee', '색온도', '로컬제어'], {
    iot: zigbee(LIGHT_CCT, 'light', { power: 'hardwired' }),
  }),
  item('lighting', 'downlight-3in-thread', '3인치 매입 다운라이트 · Matter over Thread', 59_000, { w: 9, d: 9, h: 6 }, '#fffaf0', ['다운라이트', 'Thread', 'Matter', '색온도', '로컬제어'], {
    iot: thread(LIGHT_CCT, 'light', { power: 'hardwired' }),
  }),
  item('lighting', 'panel-50w-matter-wifi', 'LED 평판 방등 50W · Matter over Wi-Fi 색온도', 129_000, { w: 60, d: 60, h: 6 }, '#fffdf6', ['방등', 'Wi-Fi', 'Matter', '색온도', '허브불필요'], {
    iot: wifi(LIGHT_CCT, 'light', { power: 'hardwired', matter: true, local: true }),
  }),
  item('lighting', 'hue-white-ambiance-e26', 'Hue White Ambiance 전구 E26', 39_000, { w: 6, d: 6, h: 11 }, '#fff5df', ['전구', 'Zigbee', 'Bluetooth', '색온도', '로컬제어'], {
    brand: 'Philips Hue',
    notes: 'Zigbee로 Hue Bridge나 다른 Zigbee 허브에 붙여요. Bluetooth 단독 제어도 가능',
    iot: zigbee(LIGHT_CCT, 'light', { power: 'mains', transports: ['zigbee', 'ble'] }),
  }),
  item('lighting', 'hue-color-ambiance-e26', 'Hue White and Color Ambiance 전구 E26', 79_000, { w: 6, d: 6, h: 11 }, '#ffe9d2', ['전구', 'Zigbee', 'Bluetooth', '컬러', '로컬제어'], {
    brand: 'Philips Hue',
    iot: zigbee(LIGHT_CCT.concat('color'), 'light', { power: 'mains', transports: ['zigbee', 'ble'] }),
  }),
  item('lighting', 'led-strip-5m-zigbee', '간접조명 LED 스트립 5m · Zigbee 컨트롤러', 89_000, { w: 500, d: 1, h: 1 }, '#ffe7c2', ['간접조명', '스트립', 'Zigbee', 'RGBCCT', '로컬제어'], {
    notes: '커튼박스·우물천장 매입용. SMPS(전원장치) 별도 설치 필요',
    iot: zigbee(LIGHT_RGB, 'light', { power: 'hardwired' }),
  }),
  item('lighting', 'pendant-oak-zigbee', '식탁 펜던트 · 오크 갓 + Zigbee 전구', 159_000, { w: 40, d: 40, h: 30 }, '#efe8dc', ['펜던트', '오크', 'Zigbee', '식탁'], {
    iot: zigbee(LIGHT_CCT, 'light', { power: 'hardwired' }),
  }),
  item('lighting', 'floor-lamp-matter-wifi', '플로어 스탠드 · 패브릭 갓 + Matter Wi-Fi 전구', 189_000, { w: 40, d: 40, h: 160 }, '#f1e9da', ['스탠드', 'Wi-Fi', 'Matter', '허브불필요'], {
    iot: wifi(LIGHT_CCT, 'light', { matter: true, local: true }),
  }),
  item('lighting', 'magnetic-track-2m-zigbee', '마그네틱 레일 조명 2m 세트 · Zigbee', 690_000, { w: 200, d: 3, h: 5 }, '#2f2e2c', ['레일조명', '마그네틱', 'Zigbee', '무몰딩'], {
    notes: '천장 매립 레일이라 목공 단계에서 결정해야 해요',
    iot: zigbee(LIGHT_CCT, 'light', { power: 'hardwired' }),
  }),

  // 스위치
  item('switch', 'wall-2g-zigbee-no-neutral', '스마트 벽 스위치 2구 · 무중성선 (Zigbee)', 39_000, { w: 8.6, d: 3, h: 12 }, '#f4f3ef', ['벽스위치', 'Zigbee', '무중성선', '구축아파트'], {
    notes: '중성선 없이 설치돼요. 저전력 LED 조명은 미세하게 깜빡일 수 있어 바이패스(보정기)가 필요할 수 있어요',
    iot: zigbee(['onoff'], 'switch', { power: 'hardwired', needsNeutral: false, role: 'endpoint' }),
  }),
  item('switch', 'wall-3g-zigbee-neutral', '스마트 벽 스위치 3구 · 중성선 (Zigbee 라우터)', 49_000, { w: 8.6, d: 3, h: 12 }, '#f4f3ef', ['벽스위치', 'Zigbee', '중성선필요', '메시확장'], {
    notes: '스위치 박스에 중성선(N)이 있어야 해요. 상시전원이라 Zigbee 메시를 넓혀 줘요',
    iot: zigbee(['onoff'], 'switch', { power: 'hardwired', needsNeutral: true }),
  }),
  item('switch', 'wall-2g-matter-wifi', '스마트 벽 스위치 2구 · Matter over Wi-Fi (중성선 필요)', 45_000, { w: 8.6, d: 3, h: 12 }, '#f4f3ef', ['벽스위치', 'Wi-Fi', 'Matter', '중성선필요', '허브불필요'], {
    iot: wifi(['onoff'], 'switch', { power: 'hardwired', needsNeutral: true, matter: true, local: true }),
  }),
  item('switch', 'dimmer-thread-neutral', '스마트 디머 스위치 · Matter over Thread (중성선 필요)', 69_000, { w: 8.6, d: 3, h: 12 }, '#f4f3ef', ['디머', 'Thread', 'Matter', '중성선필요'], {
    iot: thread(['onoff', 'brightness'], 'light', { power: 'hardwired', needsNeutral: true }),
  }),
  item('switch', 'aqara-h1-wireless-double', 'Wireless Remote Switch H1 (2버튼, 배터리)', 39_000, { w: 8.6, d: 1.3, h: 8.6 }, '#f6f6f4', ['무선스위치', 'Zigbee', '배터리', '배선불필요'], {
    brand: 'Aqara',
    notes: '배선 없이 붙이는 무선 버튼. 장면·자동화 실행용',
    iot: zigbee(['button'], undefined, { power: 'battery' }),
  }),

  // 콘센트·플러그
  item('outlet', 'eve-energy-eu', 'Eve Energy 스마트 플러그 (EU형)', 59_000, { w: 6, d: 6, h: 8 }, '#f5f5f3', ['스마트플러그', 'Thread', 'Matter', '전력측정', '로컬제어'], {
    brand: 'Eve',
    notes: 'EU(Schuko)형이라 한국 220V 콘센트에 그대로 꽂혀요',
    iot: thread(['onoff', 'power'], 'switch', { power: 'mains' }),
  }),
  item('outlet', 'plug-matter-wifi-energy', 'Matter Wi-Fi 스마트 플러그 · 전력량 측정', 19_000, { w: 5.5, d: 5.5, h: 7.5 }, '#f5f5f3', ['스마트플러그', 'Wi-Fi', 'Matter', '전력측정', '가성비'], {
    iot: wifi(['onoff', 'power'], 'switch', { matter: true, local: true }),
  }),
  item('outlet', 'wall-2g-zigbee', '매립형 스마트 콘센트 2구 · Zigbee', 49_000, { w: 8.6, d: 4, h: 12 }, '#f4f3ef', ['매립콘센트', 'Zigbee', '전력측정', '메시확장'], {
    iot: zigbee(['onoff', 'power'], 'switch', { power: 'hardwired' }),
  }),
  item('outlet', 'power-strip-wifi-4', '스마트 멀티탭 4구 · Wi-Fi (개별 제어)', 39_000, { w: 30, d: 6, h: 4 }, '#f2f2f0', ['멀티탭', 'Wi-Fi', '개별제어', '클라우드'], {
    iot: wifi(['onoff', 'power'], 'switch'),
  }),

  // 센서
  item('sensor', 'aqara-motion-p1', 'Motion Sensor P1 (움직임 + 조도)', 29_000, { w: 3.3, d: 3.3, h: 4.6 }, '#f6f6f4', ['모션', '조도', 'Zigbee', '배터리', '로컬제어'], {
    brand: 'Aqara',
    iot: zigbee(['motion', 'illuminance'], 'binary_sensor'),
  }),
  item('sensor', 'motion-thread', 'Thread 모션 센서 · Matter (움직임 + 조도)', 45_000, { w: 4, d: 4, h: 5 }, '#f6f6f4', ['모션', '조도', 'Thread', 'Matter', '배터리'], {
    iot: thread(['motion', 'illuminance'], 'binary_sensor'),
  }),
  item('sensor', 'aqara-fp2', 'Presence Sensor FP2 (mmWave 재실)', 109_000, { w: 6.4, d: 6.4, h: 2.6 }, '#f6f6f4', ['재실', 'mmWave', 'Wi-Fi', '정지감지', 'USB전원'], {
    brand: 'Aqara',
    notes: '가만히 있는 사람도 감지해요. Wi-Fi 2.4GHz, USB-C 전원',
    iot: wifi(['occupancy', 'illuminance'], 'binary_sensor', { power: 'usb', local: true }),
  }),
  item('sensor', 'aqara-door-window', 'Door and Window Sensor (열림 감지)', 19_000, { w: 4.1, d: 2.2, h: 1.1 }, '#f6f6f4', ['열림감지', '문', 'Zigbee', '배터리', '로컬제어'], {
    brand: 'Aqara',
    iot: zigbee(['contact'], 'binary_sensor'),
  }),
  item('sensor', 'eve-door-window', 'Eve Door & Window (열림 감지)', 49_000, { w: 5, d: 2, h: 2 }, '#f6f6f4', ['열림감지', 'Thread', 'Matter', '배터리'], {
    brand: 'Eve',
    iot: thread(['contact'], 'binary_sensor'),
  }),
  item('sensor', 'aqara-temp-humidity', 'Temperature and Humidity Sensor (온습도)', 19_000, { w: 3.6, d: 3.6, h: 0.9 }, '#f6f6f4', ['온도', '습도', 'Zigbee', '배터리', '로컬제어'], {
    brand: 'Aqara',
    iot: zigbee(['temperature', 'humidity'], 'sensor'),
  }),
  item('sensor', 'temp-humidity-thread-lcd', '온습도계 · LCD 화면 (Matter over Thread)', 35_000, { w: 6, d: 2, h: 6 }, '#f6f6f4', ['온도', '습도', 'Thread', 'Matter', '화면'], {
    iot: thread(['temperature', 'humidity'], 'sensor'),
  }),
  item('sensor', 'aqara-water-leak', 'Water Leak Sensor (누수)', 25_000, { w: 5, d: 5, h: 1.8 }, '#f6f6f4', ['누수', 'Zigbee', '배터리', '로컬제어'], {
    brand: 'Aqara',
    iot: zigbee(['leak'], 'binary_sensor'),
  }),
  item('sensor', 'air-quality-co2-pm-thread', '실내 공기질 측정기 · CO₂ + PM2.5 (Matter over Thread)', 129_000, { w: 10, d: 4, h: 10 }, '#f3f2ee', ['CO2', '미세먼지', '온습도', 'Thread', 'Matter', 'NDIR'], {
    notes: 'CO₂는 NDIR 방식이라 실제 이산화탄소를 재요. USB 상시전원',
    iot: thread(['co2', 'pm25', 'temperature', 'humidity'], 'sensor', { power: 'usb' }),
  }),
  item('sensor', 'air-quality-co2-wifi', '실내 공기질 측정기 · CO₂ (Wi-Fi)', 89_000, { w: 8, d: 3, h: 8 }, '#f3f2ee', ['CO2', '온습도', 'Wi-Fi', '클라우드'], {
    iot: wifi(['co2', 'temperature', 'humidity'], 'sensor', { power: 'usb' }),
  }),
  item('sensor', 'aqara-smoke', 'Smart Smoke Detector (연기 감지)', 59_000, { w: 8, d: 8, h: 4 }, '#f6f6f4', ['연기', '화재', 'Zigbee', '배터리'], {
    brand: 'Aqara',
    notes: '소방 법정 감지기를 대체하지 않아요. 알림용 보조 장치',
    iot: zigbee(['smoke'], 'binary_sensor'),
  }),

  // 허브·브리지
  item('hub', 'local-ha-box', '로컬 스마트홈 허브 · Home Assistant 미니 PC + Zigbee·Thread 동글', 290_000, { w: 12, d: 12, h: 5 }, '#2f2f2f', ['Home Assistant', '로컬제어', 'Zigbee', 'Thread', 'Matter', '오픈소스'], {
    notes: 'Zigbee용·Thread용 USB 동글을 하나씩 꽂는 구성. 동글 하나로 둘을 동시에 쓰는 멀티프로토콜은 권장되지 않아요',
    iot: {
      transports: ['ethernet', 'zigbee', 'thread'],
      matter: true,
      role: 'controller',
      provides: ['zigbee', 'thread'],
      power: 'mains',
      capabilities: [],
      localControl: true,
    },
  }),
  item('hub', 'aqara-hub-m3', 'Hub M3 (Thread 보더 라우터 + Zigbee + IR)', 189_000, { w: 10.5, d: 10.5, h: 3 }, '#f4f4f2', ['허브', 'Thread', 'Zigbee', 'Matter', 'IR', 'PoE'], {
    brand: 'Aqara',
    iot: {
      transports: ['ethernet', 'wifi', 'zigbee', 'thread', 'ble', 'ir'],
      matter: true,
      role: 'controller',
      provides: ['zigbee', 'thread', 'ir'],
      power: 'usb',
      capabilities: [],
      localControl: true,
    },
  }),
  item('hub', 'smartthings-station', 'SmartThings Station (Matter·Thread·Zigbee 허브)', 99_000, { w: 14, d: 14, h: 2 }, '#f2f2f0', ['허브', 'Thread', 'Zigbee', 'Matter', '무선충전'], {
    brand: 'Samsung SmartThings',
    iot: {
      transports: ['wifi', 'zigbee', 'thread', 'ble'],
      matter: true,
      role: 'controller',
      provides: ['zigbee', 'thread'],
      power: 'usb',
      capabilities: ['button'],
      localControl: true,
    },
  }),
  item('hub', 'ikea-dirigera', 'DIRIGERA 허브 (Zigbee + Thread 보더 라우터)', 89_000, { w: 10, d: 10, h: 3 }, '#f1f1ef', ['허브', 'Zigbee', 'Thread', 'Matter'], {
    brand: 'IKEA',
    iot: {
      transports: ['ethernet', 'wifi', 'zigbee', 'thread'],
      matter: true,
      role: 'controller',
      provides: ['zigbee', 'thread'],
      power: 'usb',
      capabilities: [],
      localControl: true,
    },
  }),
  item('hub', 'hue-bridge', 'Hue Bridge (Zigbee 브리지, Matter 연동)', 79_000, { w: 9, d: 9, h: 2.6 }, '#f6f6f4', ['브리지', 'Zigbee', 'Matter', '유선LAN'], {
    brand: 'Philips Hue',
    notes: 'Hue 조명을 Matter 기기로 내보내요. 유선 LAN 필요',
    iot: {
      transports: ['ethernet', 'zigbee'],
      matter: true,
      role: 'bridge',
      provides: ['zigbee'],
      power: 'mains',
      capabilities: [],
      localControl: true,
    },
  }),
  item('hub', 'broadlink-rm4-mini', 'RM4 mini (Wi-Fi IR 리모컨 허브)', 29_000, { w: 6.5, d: 6.5, h: 3.5 }, '#2f2f2f', ['IR', '리모컨', 'Wi-Fi', '에어컨', '로컬제어'], {
    brand: 'Broadlink',
    notes: '적외선 리모컨으로 켜는 에어컨·TV를 스마트하게. 기기와 시야가 트여 있어야 해요',
    iot: wifi([], undefined, { transports: ['wifi', 'ir'], power: 'usb', role: 'bridge', provides: ['ir'], local: true }),
  }),
  item('hub', 'zigbee-usb-coordinator', 'Zigbee USB 동글 (코디네이터)', 39_000, { w: 2.5, d: 1, h: 9 }, '#2f2f2f', ['Zigbee', '코디네이터', 'USB', 'Home Assistant'], {
    notes: 'Home Assistant 같은 로컬 서버에 꽂아 Zigbee 네트워크를 만들어요',
    iot: {
      transports: ['zigbee'],
      matter: false,
      role: 'coordinator',
      provides: ['zigbee'],
      power: 'usb',
      capabilities: [],
      localControl: true,
    },
  }),

  // 도어록
  item('lock', 'kr-pushpull-wifi', '디지털 도어록 · 푸시풀 + Wi-Fi 모듈', 459_000, { w: 8, d: 7, h: 40 }, '#2f2e2c', ['도어록', '푸시풀', 'Wi-Fi', '지문', '한국형'], {
    notes: '한국 현관문 규격 그대로. Wi-Fi 모듈로 앱 원격 제어(제조사 클라우드)',
    iot: wifi(['lock'], 'lock', { power: 'battery' }),
  }),
  item('lock', 'kr-pushpull-zigbee', '디지털 도어록 · 푸시풀 + Zigbee 모듈', 429_000, { w: 8, d: 7, h: 40 }, '#3a3936', ['도어록', '푸시풀', 'Zigbee', '한국형', '로컬제어'], {
    notes: 'Zigbee 모듈을 꽂아 허브로 로컬 제어. 모듈 호환 여부는 모델별로 확인하세요',
    iot: zigbee(['lock'], 'lock'),
  }),
  item('lock', 'aqara-u200', 'Smart Lock U200 (Matter over Thread)', 390_000, { w: 7, d: 6, h: 17 }, '#2f2f2f', ['도어록', 'Thread', 'Matter', '데드볼트'], {
    brand: 'Aqara',
    notes: '해외 데드볼트 문 기준 제품이라 한국 현관문에는 호환 확인이 필요해요',
    iot: thread(['lock'], 'lock', { transports: ['thread', 'ble'] }),
  }),

  // 전동 블라인드
  item('blind', 'aqara-roller-e1', 'Roller Shade Driver E1 + 롤스크린 (맞춤)', 249_000, { w: 240, d: 8, h: 230 }, '#f1ede4', ['롤스크린', 'Zigbee', '충전식', '배선불필요'], {
    brand: 'Aqara',
    notes: '기존 체인식 롤스크린에 끼우는 구동기. 가격은 롤스크린 원단 포함 추정',
    iot: zigbee(['cover'], 'cover'),
  }),
  item('blind', 'aqara-curtain-e1', 'Curtain Driver E1 (레일형) + 레일', 229_000, { w: 400, d: 10, h: 10 }, '#f2f2f0', ['커튼모터', 'Zigbee', '충전식', '기존커튼'], {
    brand: 'Aqara',
    notes: '커튼 원단은 별도(커튼 카테고리)',
    iot: zigbee(['cover'], 'cover'),
  }),
  item('blind', 'roller-motor-thread', '매립 모터 롤스크린 · Matter over Thread (맞춤)', 490_000, { w: 280, d: 10, h: 230 }, '#ece7de', ['롤스크린', 'Thread', 'Matter', '커튼박스매립', '유선전원'], {
    notes: '커튼박스에 전원선이 있어야 해요. 목공 단계에서 배선',
    iot: thread(['cover'], 'cover', { power: 'hardwired' }),
  }),
  item('blind', 'honeycomb-wifi', '전동 허니콤 블라인드 · Wi-Fi (맞춤)', 590_000, { w: 240, d: 6, h: 230 }, '#efe9dd', ['허니콤', '단열', 'Wi-Fi', '충전식'], {
    iot: wifi(['cover'], 'cover', { power: 'battery' }),
  }),

  // 냉난방·공조
  item('climate', 'system-ac-1way', '시스템 에어컨 1way 천장형 (실내기 1대 추가)', 1_490_000, { w: 100, d: 40, h: 20 }, '#f7f6f2', ['시스템에어컨', '천장매립', 'Wi-Fi', '목공전'], {
    notes: '천장 매립이라 목공 전에 배관·배수 공사가 필요해요',
    iot: wifi(AC, 'climate', { power: 'hardwired' }),
  }),
  item('climate', 'stand-ac-2in1', '스탠드 + 벽걸이 에어컨 2in1 · Wi-Fi', 2_590_000, { w: 40, d: 40, h: 180 }, '#f7f6f2', ['에어컨', '2in1', 'Wi-Fi', '클라우드'], {
    iot: wifi(AC, 'climate'),
  }),
  item('climate', 'wall-ac-ir', '벽걸이 에어컨 · 기존 리모컨(IR) 제어', 690_000, { w: 90, d: 25, h: 30 }, '#f7f6f2', ['에어컨', '벽걸이', 'IR', 'IR허브필요'], {
    notes: '스마트 기능이 없는 에어컨. IR 허브로 켜고 끄며, 상태는 추정값이에요',
    iot: { transports: ['ir'], matter: false, role: 'endpoint', power: 'mains', capabilities: ['onoff', 'thermostat', 'fan'], haDomain: 'climate', localControl: true },
  }),
  item('climate', 'boiler-room-thermostat', '각방 난방 온도조절기 · Wi-Fi', 189_000, { w: 9, d: 2, h: 12 }, '#f4f3ef', ['난방', '보일러', '각방제어', 'Wi-Fi'], {
    notes: '보일러·분배기 밸브 구동기와 함께 설치. 기존 보일러 호환 확인 필요',
    iot: wifi(['onoff', 'thermostat', 'temperature'], 'climate', { power: 'hardwired' }),
  }),
  item('climate', 'erv-controller-wifi', '전열교환기 환기 컨트롤러 · Wi-Fi', 249_000, { w: 9, d: 2, h: 12 }, '#f4f3ef', ['환기', '전열교환기', 'Wi-Fi', 'CO2연동'], {
    notes: '기존 전열교환기 본체에 붙이는 벽 컨트롤러. 본체 호환 확인 필요',
    iot: wifi(['onoff', 'fan'], 'fan', { power: 'hardwired' }),
  }),
  item('climate', 'air-purifier-wifi', '공기청정기 25평형 · Wi-Fi', 590_000, { w: 33, d: 33, h: 70 }, '#f2f2f0', ['공기청정기', 'Wi-Fi', 'PM2.5', '클라우드'], {
    iot: wifi(['onoff', 'fan', 'pm25'], 'fan'),
  }),

  // 스피커
  item('speaker', 'homepod-mini', 'HomePod mini (Thread 보더 라우터)', 149_000, { w: 9.8, d: 9.8, h: 8.4 }, '#e9e8e4', ['스피커', 'Thread', '보더라우터', 'Matter', 'Apple 홈'], {
    brand: 'Apple',
    notes: 'Apple 홈의 Thread 보더 라우터이자 Matter 컨트롤러 역할을 해요',
    iot: {
      transports: ['wifi', 'thread', 'ble'],
      matter: true,
      role: 'border-router',
      provides: ['thread'],
      power: 'usb',
      capabilities: ['media'],
      haDomain: 'media_player',
      localControl: true,
    },
  }),
  item('speaker', 'nest-hub-2', 'Nest Hub 2세대 (Thread 보더 라우터)', 129_000, { w: 17.8, d: 7, h: 12 }, '#e7e3dc', ['스마트디스플레이', 'Thread', '보더라우터', 'Matter', 'Google Home'], {
    brand: 'Google',
    iot: {
      transports: ['wifi', 'thread', 'ble'],
      matter: true,
      role: 'border-router',
      provides: ['thread'],
      power: 'mains',
      capabilities: ['media'],
      haDomain: 'media_player',
      localControl: false,
    },
  }),
  item('speaker', 'sonos-era-100', 'Era 100 (Wi-Fi 스피커)', 389_000, { w: 12, d: 13, h: 18.3 }, '#2f2f2f', ['스피커', 'Wi-Fi', '고음질', '로컬제어'], {
    brand: 'Sonos',
    iot: wifi(['media'], 'media_player', { local: true }),
  }),

  // 카메라·인터폰
  item('camera', 'tapo-c200', 'Tapo C200 (실내 팬·틸트 카메라)', 39_000, { w: 8.6, d: 8.6, h: 11.7 }, '#f4f4f2', ['카메라', 'Wi-Fi', 'RTSP', '로컬제어', '가성비'], {
    brand: 'TP-Link',
    iot: wifi(['camera', 'motion'], 'camera', { power: 'usb', local: true }),
  }),
  item('camera', 'aqara-g3', 'Camera Hub G3 (카메라 + Zigbee 허브 + IR)', 159_000, { w: 7.5, d: 7.5, h: 11.5 }, '#f4f4f2', ['카메라', 'Wi-Fi', 'Zigbee허브', 'IR'], {
    brand: 'Aqara',
    iot: {
      transports: ['wifi', 'zigbee', 'ir'],
      matter: false,
      role: 'hub',
      provides: ['zigbee', 'ir'],
      power: 'usb',
      capabilities: ['camera', 'motion'],
      haDomain: 'camera',
      localControl: true,
    },
  }),
  item('camera', 'entry-cam-poe', '현관 천장 카메라 · PoE 유선 (NVR 녹화)', 129_000, { w: 10, d: 10, h: 8 }, '#f2f2f0', ['카메라', 'PoE', '유선', 'RTSP', '로컬녹화'], {
    notes: '천장 공사 때 LAN 선을 미리 빼 두세요',
    iot: { transports: ['ethernet'], matter: false, role: 'endpoint', power: 'poe', capabilities: ['camera', 'motion'], haDomain: 'camera', localControl: true },
  }),

  // 네트워크
  item('network', 'mesh-wifi7', 'Wi-Fi 7 메시 AP (1대)', 249_000, { w: 12, d: 12, h: 18 }, '#f4f4f2', ['Wi-Fi 7', '메시', '유선백홀', '2.5GbE'], {
    notes: '각 방에 LAN 선이 있으면 유선 백홀로 쓰세요. 84㎡ 기준 보통 2~3대',
    iot: { transports: ['wifi', 'ethernet'], matter: false, role: 'router', provides: ['wifi'], power: 'mains', capabilities: [], localControl: true },
  }),
  item('network', 'mesh-wifi6', 'Wi-Fi 6 메시 AP (1대)', 109_000, { w: 11, d: 11, h: 11 }, '#f4f4f2', ['Wi-Fi 6', '메시', '가성비'], {
    iot: { transports: ['wifi', 'ethernet'], matter: false, role: 'router', provides: ['wifi'], power: 'mains', capabilities: [], localControl: true },
  }),
  item('network', 'ceiling-ap-poe', '천장형 Wi-Fi 7 AP · PoE', 290_000, { w: 20, d: 20, h: 4 }, '#f7f7f5', ['Wi-Fi 7', '천장형', 'PoE', '깔끔'], {
    notes: 'PoE 스위치에서 LAN 한 가닥으로 전원·데이터를 받아요',
    iot: { transports: ['wifi', 'ethernet'], matter: false, role: 'router', provides: ['wifi'], power: 'poe', capabilities: [], localControl: true },
  }),
  item('network', 'poe-switch-8', '8포트 PoE 기가비트 스위치 (통신단자함)', 129_000, { w: 25, d: 10, h: 3 }, '#2f2f2f', ['스위칭허브', 'PoE', '통신단자함', '유선LAN'], {
    iot: { transports: ['ethernet'], matter: false, role: 'router', provides: ['ethernet'], power: 'mains', capabilities: [], localControl: true },
  }),

  // 로봇청소기
  item('robot', 'allinone-station', '로봇청소기 · 올인원 스테이션 (먼지 비움 + 물걸레 세척·건조)', 1_490_000, { w: 45, d: 47, h: 60 }, '#f2f2f0', ['로봇청소기', '올인원', '물걸레', 'Wi-Fi'], {
    notes: '스테이션 앞 50cm, 양옆 10cm 이상 비워 두세요',
    iot: wifi(['vacuum'], 'vacuum'),
  }),
  item('robot', 'auto-empty', '로봇청소기 · 자동 먼지 비움', 690_000, { w: 35, d: 40, h: 45 }, '#2f2f2f', ['로봇청소기', '먼지비움', 'Wi-Fi', 'LiDAR'], {
    iot: wifi(['vacuum'], 'vacuum'),
  }),
  item('robot', 'basic-lidar', '로봇청소기 · 기본형 (LiDAR)', 290_000, { w: 35, d: 35, h: 10 }, '#3a3a3a', ['로봇청소기', 'LiDAR', 'Wi-Fi', '가성비'], {
    iot: wifi(['vacuum'], 'vacuum'),
  }),
]

export const SEED_PRODUCTS: Product[] = [...FINISHES, ...FURNITURE, ...FIXTURES, ...IOT]
