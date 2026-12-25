import type { Capability, IotSpec, Mount, Product, ProductCategory, Room, Spot, Transport, Vec2 } from '../../types.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL, type CategoryGroup } from '../../lib/labels.ts'
import { formatManwon, formatWon, pointInPolygon } from '../../lib/util.ts'

/** 카탈로그·자리 보드에서 쓰는 순수 함수 모음. UI와 상관없이 테스트한다. */

// ───────────────────────── 가격 ─────────────────────────

/** 자리 하나의 금액. each는 단가×수량. ㎡·m 단가 제품도 수량을 면적·길이로 보고 곱한다 */
export function spotCost(product: Product | undefined, quantity: number): number {
  if (!product) return 0
  const q = Number.isFinite(quantity) && quantity > 0 ? quantity : 0
  return Math.max(0, product.price) * q
}

export function unitSuffix(unit: Product['priceUnit']): string {
  if (unit === 'm2') return '/㎡'
  if (unit === 'm') return '/m'
  return ''
}

/** "123,000원" 또는 "32,000원/㎡" */
export function formatUnitPrice(p: Pick<Product, 'price' | 'priceUnit'>): string {
  return `${formatWon(p.price)}${unitSuffix(p.priceUnit)}`
}

/** 후보들 가격 범위 → "12~45만원" */
export function formatPriceRange(prices: number[]): string {
  const xs = prices.filter((n) => Number.isFinite(n))
  if (!xs.length) return ''
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  if (lo === hi) return formatManwon(lo)
  return `${formatManwon(lo).replace('만원', '')}~${formatManwon(hi)}`
}

export function formatDims(d: Product['dims']): string {
  if (!d.w && !d.d && !d.h) return '—'
  return `${d.w}×${d.d}×${d.h}cm`
}

// ───────────────────────── 검색 ─────────────────────────

const CHOSUNG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']

/** 한글 음절 → 초성 문자열. "소파" → "ㅅㅍ". 한글이 아니면 그대로 */
export function toChosung(s: string): string {
  let out = ''
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00
    out += c >= 0 && c < 11172 ? CHOSUNG[Math.floor(c / 588)] : ch
  }
  return out
}

function isChosungOnly(s: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(s)
}

export function normalizeText(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/\s+/g, '')
}

/** 제품에서 검색 대상이 되는 글자 */
export function productHaystack(p: Product): string {
  const info = CATEGORY_INFO[p.category]
  return normalizeText([p.name, p.brand ?? '', p.material ?? '', info?.label ?? '', p.category, ...p.tags].join(' '))
}

/**
 * 띄어쓰기로 나눈 모든 단어가 들어 있으면 참. 대소문자·띄어쓰기 무시.
 * 초성만 친 단어("ㅅㅍ")는 초성끼리 비교한다.
 */
export function matchesQuery(haystack: string, query: string): boolean {
  const tokens = query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const hay = normalizeText(haystack)
  let cho: string | undefined
  return tokens.every((t) => {
    if (hay.includes(t)) return true
    if (isChosungOnly(t)) {
      cho ??= toChosung(hay)
      return cho.includes(t)
    }
    return false
  })
}

export function productMatches(p: Product, query: string): boolean {
  return matchesQuery(productHaystack(p), query)
}

// ───────────────────────── 필터·정렬 ─────────────────────────

/** IoT 스펙에서 나오는 가상 태그. tags 배열에 없어도 걸러진다 */
export const VIRTUAL_TAGS = ['Matter', '로컬제어', 'Thread', 'Zigbee', '배터리'] as const

export function productHasTag(p: Product, tag: string): boolean {
  if (p.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return true
  const iot = p.iot
  if (!iot) return false
  switch (tag) {
    case 'Matter':
      return iot.matter
    case '로컬제어':
      return iot.localControl
    case 'Thread':
      return iot.transports.includes('thread')
    case 'Zigbee':
      return iot.transports.includes('zigbee')
    case '배터리':
      return iot.power === 'battery'
    default:
      return false
  }
}

export type ProductSort = 'default' | 'price-asc' | 'price-desc' | 'name'

export interface ProductFilter {
  query: string
  /** 비어 있으면 전체 */
  categories: ProductCategory[]
  group?: CategoryGroup
  minPrice?: number
  maxPrice?: number
  /** 모두 만족(AND) */
  tags: string[]
  sort: ProductSort
}

export const EMPTY_FILTER: ProductFilter = { query: '', categories: [], tags: [], sort: 'default' }

export function filterProducts(products: Product[], f: ProductFilter): Product[] {
  const out = products.filter((p) => {
    if (f.categories.length && !f.categories.includes(p.category)) return false
    if (f.group && CATEGORY_INFO[p.category]?.group !== f.group) return false
    if (f.minPrice != null && p.price < f.minPrice) return false
    if (f.maxPrice != null && p.price > f.maxPrice) return false
    if (f.tags.length && !f.tags.every((t) => productHasTag(p, t))) return false
    return productMatches(p, f.query)
  })
  return sortProducts(out, f.sort)
}

const collator = new Intl.Collator('ko')

export function sortProducts(products: Product[], sort: ProductSort): Product[] {
  if (sort === 'default') return products
  const xs = [...products]
  if (sort === 'price-asc') xs.sort((a, b) => a.price - b.price)
  else if (sort === 'price-desc') xs.sort((a, b) => b.price - a.price)
  else xs.sort((a, b) => collator.compare(a.name, b.name))
  return xs
}

/** 자주 쓰인 태그 상위 n개 (가상 태그 중 해당 제품이 있는 것 먼저) */
export function topTags(products: Product[], n = 12): string[] {
  const virtual = VIRTUAL_TAGS.filter((t) => products.some((p) => productHasTag(p, t)))
  const count = new Map<string, number>()
  for (const p of products) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1)
  const real = [...count.entries()]
    .filter(([t]) => !virtual.some((v) => v.toLowerCase() === t.toLowerCase()))
    .sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))
    .map(([t]) => t)
  return [...virtual, ...real].slice(0, n)
}

export function countByCategory(products: Product[]): Partial<Record<ProductCategory, number>> {
  const out: Partial<Record<ProductCategory, number>> = {}
  for (const p of products) out[p.category] = (out[p.category] ?? 0) + 1
  return out
}

// ───────────────────────── 발자국(footprint) ─────────────────────────

/**
 * 평면 위 회전된 직사각형의 네 꼭짓점. w는 자리의 가로(회전 전 x축), d는 깊이(y축).
 * rotation은 시계 방향 도 — 평면 y가 아래쪽이라 일반 회전 공식이 그대로 시계 방향이 된다.
 */
export function footprintCorners(center: Vec2, w: number, d: number, rotationDeg: number): Vec2[] {
  const r = (rotationDeg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  const hw = w / 2
  const hd = d / 2
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([x, y]) => ({ x: center.x + x * c - y * s, y: center.y + x * s + y * c }))
}

function project(points: Vec2[], axis: Vec2): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const p of points) {
    const v = p.x * axis.x + p.y * axis.y
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  return [lo, hi]
}

/**
 * 볼록 다각형 두 개가 겹치는가 (분리축 정리).
 * 맞닿기만 한 경우(겹친 길이 ≤ eps)는 겹침이 아니다 — 가구를 벽처럼 붙여 놓는 일이 흔하다.
 */
export function convexOverlap(a: Vec2[], b: Vec2[], eps = 0.5): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const len = Math.hypot(q.x - p.x, q.y - p.y)
      if (len < 1e-9) continue
      const axis = { x: -(q.y - p.y) / len, y: (q.x - p.x) / len }
      const [a0, a1] = project(a, axis)
      const [b0, b1] = project(b, axis)
      if (Math.min(a1, b1) - Math.max(a0, b0) <= eps) return false
    }
  }
  return true
}

/** 꼭짓점이 모두 방 안에 있는가. 벽에 딱 붙인 경우를 위해 중심 쪽으로 eps만큼 당겨서 본다 */
export function insidePolygon(corners: Vec2[], polygon: Vec2[], eps = 0.5): boolean {
  if (polygon.length < 3) return true
  const cx = corners.reduce((s, p) => s + p.x, 0) / corners.length
  const cy = corners.reduce((s, p) => s + p.y, 0) / corners.length
  return corners.every((p) => {
    const dx = cx - p.x
    const dy = cy - p.y
    const len = Math.hypot(dx, dy) || 1
    return pointInPolygon({ x: p.x + (dx / len) * eps, y: p.y + (dy / len) * eps }, polygon)
  })
}

/** 바닥을 차지해서 서로 부딪히면 문제가 되는 자리인가 (러그·커튼·마감재는 제외) */
export function occupiesFloor(spot: Pick<Spot, 'mount' | 'category'>): boolean {
  if (spot.mount !== 'floor') return false
  const group = CATEGORY_INFO[spot.category]?.group
  if (group === 'finish') return false
  return spot.category !== 'rug' && spot.category !== 'curtain'
}

export interface FitResult {
  outOfRoom: boolean
  /** 겹치는 다른 자리 id */
  overlaps: string[]
}

/**
 * 고른 제품이 방에 들어가는지, 같은 방 다른 바닥 가구와 겹치는지.
 * 벽 부착 제품은 중심이 벽 위에 있으므로 방 밖 판정을 하지 않는다.
 */
export function checkSpotFit(args: {
  spot: Spot
  product: Product | undefined
  room: Room | undefined
  others: { spot: Spot; product: Product | undefined }[]
}): FitResult {
  const { spot, product, room, others } = args
  const res: FitResult = { outOfRoom: false, overlaps: [] }
  if (!product || !room || product.dims.w <= 0 || product.dims.d <= 0) return res
  const mine = footprintCorners(spot.position, product.dims.w, product.dims.d, spot.rotation)
  if (spot.mount !== 'wall') res.outOfRoom = !insidePolygon(mine, room.points)
  if (!occupiesFloor(spot)) return res
  for (const o of others) {
    if (o.spot.id === spot.id || o.spot.roomId !== spot.roomId || !occupiesFloor(o.spot)) continue
    const p = o.product
    if (!p || p.dims.w <= 0 || p.dims.d <= 0) continue
    const theirs = footprintCorners(o.spot.position, p.dims.w, p.dims.d, o.spot.rotation)
    if (convexOverlap(mine, theirs)) res.overlaps.push(o.spot.id)
  }
  return res
}

// ───────────────────────── 자리 기본값 ─────────────────────────

/** 카테고리별 기본 부착 위치와 높이(cm). 한국 아파트 시공 관행 기준 */
export function defaultPlacement(category: ProductCategory, ceilingHeight = 230): { mount: Mount; elevation: number } {
  switch (category) {
    case 'lighting':
    case 'ceiling':
      return { mount: 'ceiling', elevation: ceilingHeight }
    case 'switch':
      return { mount: 'wall', elevation: 120 }
    case 'outlet':
      return { mount: 'wall', elevation: 30 }
    case 'sensor':
      return { mount: 'wall', elevation: 200 }
    case 'camera':
      return { mount: 'wall', elevation: 150 }
    case 'lock':
      return { mount: 'wall', elevation: 100 }
    case 'blind':
    case 'curtain':
      return { mount: 'wall', elevation: Math.max(0, ceilingHeight - 10) }
    case 'climate':
      return { mount: 'wall', elevation: 180 }
    case 'wallpaper':
    case 'paint':
    case 'tile':
    case 'molding':
      return { mount: 'wall', elevation: 0 }
    case 'faucet':
      return { mount: 'counter', elevation: 85 }
    case 'speaker':
    case 'hub':
    case 'network':
      return { mount: 'counter', elevation: 75 }
    default:
      return { mount: 'floor', elevation: 0 }
  }
}

// ───────────────────────── 진행률 ─────────────────────────

export const DONE_STATUSES: Spot['status'][] = ['decided', 'ordered', 'installed']

export function spotProgress(spots: Spot[]): { done: number; total: number; ratio: number } {
  const done = spots.filter((s) => DONE_STATUSES.includes(s.status)).length
  return { done, total: spots.length, ratio: spots.length ? done / spots.length : 0 }
}

/** 후보에서 하나로 결정할 때의 새 상태: 아직 고민 단계면 '결정'으로, 이미 주문·설치면 그대로 */
export function statusAfterChoose(status: Spot['status']): Spot['status'] {
  return status === 'idea' || status === 'deciding' ? 'decided' : status
}

/** 후보를 추가할 때: 아이디어 단계면 '비교 중'으로 */
export function statusAfterAddCandidate(status: Spot['status']): Spot['status'] {
  return status === 'idea' ? 'deciding' : status
}

// ───────────────────────── 썸네일 ─────────────────────────

function parseHex(color: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** 색을 흰색 쪽으로 t(0~1)만큼 섞는다. 잘못된 색이면 종이색 */
export function tint(color: string, t: number): string {
  const rgb = parseHex(color)
  if (!rgb) return '#ebe6db'
  const k = Math.min(1, Math.max(0, t))
  return `#${rgb.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`
}

export function isHexColor(color: string): boolean {
  return parseHex(color) !== null
}

// ───────────────────────── URL 도우미 ─────────────────────────

const BRAND_BY_HOST: [RegExp, string][] = [
  [/(^|\.)ikea\.com$/, 'IKEA'],
  [/(^|\.)hanssem\.com$/, '한샘'],
  [/(^|\.)iloom\.com$/, '일룸'],
  [/(^|\.)hyundailivart\.co\.kr$/, '현대리바트'],
  [/(^|\.)samsung\.com$/, '삼성전자'],
  [/(^|\.)lge\.co\.kr$/, 'LG전자'],
  [/(^|\.)philips-hue\.com$|(^|\.)meethue\.com$/, 'Philips Hue'],
  [/(^|\.)aqara\.com$/, 'Aqara'],
  [/(^|\.)ikea\.kr$/, 'IKEA'],
]

const NAME_PARAMS = ['productName', 'product_name', 'itemName', 'name', 'q', 'query', 'keyword']

/** 상품 URL 슬러그로 이름 추측 (네트워크 요청 없음). 못 찾으면 빈 문자열 */
export function guessFromUrl(raw: string): { url: string; name: string; brand: string } | null {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^www\./, '')
  const brand = BRAND_BY_HOST.find(([re]) => re.test(host))?.[1] ?? ''
  let name = ''
  for (const k of NAME_PARAMS) {
    const v = u.searchParams.get(k)
    if (v && /\p{L}/u.test(v)) {
      name = v
      break
    }
  }
  if (!name) {
    const segs = u.pathname.split('/').filter(Boolean).reverse()
    for (const seg of segs) {
      let s = seg
      try {
        s = decodeURIComponent(seg)
      } catch {
        // 깨진 퍼센트 인코딩은 그대로 둔다
      }
      s = s.replace(/\.(html?|php|aspx?|jsp)$/i, '')
      // 숫자·해시 같은 상품 번호 조각은 건너뛴다
      const letters = s.replace(/[^\p{L}]/gu, '')
      if (letters.length < 2 || /^[a-z]?\d+$/i.test(s) || /^[0-9a-f-]{8,}$/i.test(s)) continue
      if (['products', 'product', 'p', 'goods', 'item', 'items', 'vp', 'detail', 'shop', 'kr', 'ko', 'en'].includes(s.toLowerCase())) continue
      name = s
      break
    }
  }
  name = name
    .replace(/[-_+]+/g, ' ')
    // IKEA처럼 끝에 붙은 상품 번호(s12345678)는 뺀다
    .replace(/\s+[a-z]?\d{5,}$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { url: u.toString(), name, brand }
}

export function parseTags(s: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of s.split(/[,，#\n]/)) {
    const v = t.trim()
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase())
      out.push(v)
    }
  }
  return out
}

// ───────────────────────── 제품 폼 검증 ─────────────────────────

export type ProductDraft = Omit<Product, 'id'>

export type ProductErrors = Partial<Record<'name' | 'price' | 'url' | 'imageUrl' | 'dims' | 'color' | 'transports', string>>

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** <a href>에 넣어도 되는 http(s) 주소만 돌려준다 (javascript: 등은 버림) */
export function safeHttpUrl(s: string | undefined): string | undefined {
  const v = s?.trim()
  return v && isHttpUrl(v) ? v : undefined
}

export function validateProduct(p: ProductDraft): ProductErrors {
  const e: ProductErrors = {}
  if (!p.name.trim()) e.name = '이름을 적어 주세요'
  if (!Number.isFinite(p.price) || p.price < 0) e.price = '0 이상의 숫자로 적어 주세요'
  if (p.url && !isHttpUrl(p.url)) e.url = 'http(s)://로 시작하는 주소여야 해요'
  if (p.imageUrl && !isHttpUrl(p.imageUrl) && !p.imageUrl.startsWith('/')) e.imageUrl = 'http(s)://로 시작하는 주소여야 해요'
  const { w, d, h } = p.dims
  if (![w, d, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 5000)) e.dims = '0~5000cm 사이로 적어 주세요'
  if (!isHexColor(p.color)) e.color = '#RRGGBB 형식이어야 해요'
  if (p.iot && !p.iot.transports.length) e.transports = '통신 방식을 하나 이상 골라 주세요'
  return e
}

export function defaultIotSpec(category: ProductCategory): IotSpec {
  const caps: Partial<Record<ProductCategory, Capability[]>> = {
    lighting: ['onoff', 'brightness', 'colorTemp'],
    switch: ['onoff'],
    outlet: ['onoff', 'power'],
    sensor: ['motion'],
    lock: ['lock'],
    blind: ['cover'],
    climate: ['thermostat', 'temperature'],
    speaker: ['media'],
    camera: ['camera'],
    robot: ['vacuum'],
  }
  const transports: Transport[] = category === 'sensor' ? ['zigbee'] : ['wifi']
  return {
    transports,
    matter: false,
    role: category === 'hub' ? 'hub' : 'endpoint',
    power: category === 'sensor' || category === 'lock' ? 'battery' : 'mains',
    capabilities: caps[category] ?? [],
    localControl: false,
  }
}

export function emptyProductDraft(category: ProductCategory = 'decor'): ProductDraft {
  const group = CATEGORY_INFO[category]?.group
  return {
    name: '',
    brand: '',
    category,
    price: 0,
    priceUnit: group === 'finish' ? 'm2' : 'each',
    dims: { w: 0, d: 0, h: 0 },
    color: '#c8b8a0',
    material: '',
    tags: [],
    iot: group === 'iot' ? defaultIotSpec(category) : undefined,
    source: 'user',
  }
}

/** 빈 문자열 선택 필드는 지워서 저장 */
export function cleanDraft(p: ProductDraft): ProductDraft {
  const out: ProductDraft = { ...p, name: p.name.trim(), tags: [...p.tags] }
  for (const k of ['brand', 'url', 'imageUrl', 'material', 'notes'] as const) {
    const v = out[k]?.trim()
    if (v) out[k] = v
    else delete out[k]
  }
  if (!out.iot) delete out.iot
  return out
}

// ───────────────────────── 기타 ─────────────────────────

/** 자리를 고를 때 보여줄 이름: "거실 · 소파" */
export function spotLabel(spot: Spot, room: Room | undefined): string {
  const roomName = room ? room.name || ROOM_KIND_LABEL[room.kind] : '방 없음'
  return `${roomName} · ${spot.name || CATEGORY_INFO[spot.category]?.label || '자리'}`
}

// ───────────────────────── 자리 보드 ─────────────────────────

export type SpotGroupBy = 'room' | 'category' | 'status'

export interface SpotGroup {
  key: string
  label: string
  emoji?: string
  spots: Spot[]
}

/** 자리를 방·카테고리·상태로 묶는다. 순서: 방은 평면 순서, 카테고리는 라벨 표 순서, 상태는 진행 순서. 상태는 빈 묶음도 남긴다(칸반 열) */
export function groupSpots(spots: Spot[], by: SpotGroupBy, rooms: Room[]): SpotGroup[] {
  if (by === 'status') {
    const order: Spot['status'][] = ['idea', 'deciding', 'decided', 'ordered', 'installed']
    return order.map((st) => ({ key: st, label: st, spots: spots.filter((s) => s.status === st) }))
  }
  if (by === 'category') {
    const order = Object.keys(CATEGORY_INFO) as ProductCategory[]
    return order
      .map((c) => ({ key: c, label: CATEGORY_INFO[c].label, emoji: CATEGORY_INFO[c].emoji, spots: spots.filter((s) => s.category === c) }))
      .filter((g) => g.spots.length)
  }
  const groups: SpotGroup[] = rooms.map((r) => ({ key: r.id, label: r.name || ROOM_KIND_LABEL[r.kind], spots: spots.filter((s) => s.roomId === r.id) }))
  const known = new Set(rooms.map((r) => r.id))
  const orphans = spots.filter((s) => !known.has(s.roomId))
  if (orphans.length) groups.push({ key: '_none', label: '방 없음', spots: orphans })
  return groups.filter((g) => g.spots.length)
}

/** 자리 검색용 글자: 이름·카테고리·방·고른 제품 */
export function spotHaystack(spot: Spot, room: Room | undefined, chosen: Product | undefined): string {
  return [spot.name, CATEGORY_INFO[spot.category]?.label ?? '', room?.name ?? '', chosen?.name ?? '', chosen?.brand ?? '', spot.notes ?? ''].join(' ')
}
