import type { Home, Id, Mount, Product, ProductCategory, Room, Spot, Trade } from '../types.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL, SPOT_STATUS_LABEL, TRADE_LABEL, type CategoryGroup } from '../lib/labels.ts'
import { polygonArea, polygonPerimeter } from '../lib/util.ts'
import { productById } from '../store.ts'

/**
 * 견적(BOM) 엔진. 순수 함수만 있다.
 *
 * - product: 자리(spot)에서 고른 제품 = 가격 × 수량
 * - finish: 방 마감재(바닥·벽·천장) = 단가 × 면적(로스율 포함)
 * - labor: 시공·인건비 추정 (LABOR_RATES)
 *
 * 마감재 단가는 "자재+시공" 단가로 본다(시공사 견적서가 대개 그렇게 나온다).
 */

export type BomKind = 'product' | 'finish' | 'labor'
export type BomUnit = '개' | '㎡' | 'm' | '식'
export type BomGroup = CategoryGroup | 'labor'

export interface BomLine {
  key: string
  kind: BomKind
  roomId?: Id
  spotId?: Id
  productId?: Id
  /** 인건비 줄은 'labor' */
  category: ProductCategory | 'labor'
  group: BomGroup
  /** 공정표에서 이 줄을 맡는 공정 */
  trade: Trade
  name: string
  /** 보조 설명 (브랜드, 면적 계산식 등) */
  detail?: string
  qty: number
  unit: BomUnit
  unitPrice: number
  total: number
  status?: Spot['status']
  /** 인건비처럼 대략 잡은 값 */
  estimate?: boolean
}

/**
 * 시공·인건비 단가. 2026년 수도권 아파트 기준 대략적인 추정치(부가세 포함)이며,
 * 실제 견적은 현장·업체마다 크게 다르다. 화면에는 항상 "추정"으로 표시한다.
 */
export const LABOR_RATES = {
  /** 철거·폐기물 처리, 원/㎡ (바닥 면적 기준) */
  demolitionPerM2: 45_000,
  /** 스위치·조명 결선, 중성선 인입 등 전기 공사, 원/개 */
  electricalPerDevice: 80_000,
  /** 욕실 하나 배관·방수(액체+시트), 원/식 */
  plumbingPerBathroom: 1_800_000,
  /** 주방 급배수 이설·연결, 원/식 */
  plumbingPerKitchen: 600_000,
  /** 입주 청소, 원/㎡ (평당 약 1.6만원) */
  cleaningPerM2: 5_000,
} as const

/** 마감재 로스율 */
export const WASTE = {
  floor: 1.05,
  walls: 1.1,
  ceiling: 1.05,
  molding: 1.05,
} as const

/** 물·배관이 필요한 붙박이·설비 */
const WET_FIXTURES = new Set<ProductCategory>(['sink', 'faucet', 'toilet', 'shower', 'kitchen-cabinet'])

/** 카테고리 → 공정 */
export function categoryTrade(c: ProductCategory): Trade {
  switch (c) {
    case 'flooring':
      return 'flooring'
    case 'wallpaper':
      return 'wallpaper'
    case 'paint':
      return 'paint'
    case 'tile':
      return 'tile'
    case 'ceiling':
    case 'molding':
      return 'carpentry'
    case 'kitchen-cabinet':
    case 'sink':
    case 'faucet':
    case 'toilet':
    case 'shower':
      return 'kitchen'
    case 'lighting':
    case 'switch':
    case 'outlet':
      return 'electrical'
    default:
      return CATEGORY_INFO[c].group === 'iot' ? 'iot' : 'furniture'
  }
}

/** 천장 매립·시스템 에어컨처럼 목공 전에 냉매·배수 배관이 필요한 냉난방 제품 */
const PRE_CARPENTRY_TAGS = ['시스템에어컨', '천장매립', '목공전']

/**
 * 제품 → 공정. 카테고리로 정하되, 배관이 필요한 냉난방 제품은 목공 전에 하는 설비(배관) 공정으로 보낸다.
 * (Trade에 냉난방 공정이 따로 없어서 설비에 넣는다)
 */
export function productTrade(p: Product): Trade {
  if (p.category === 'climate' && p.tags.some((t) => PRE_CARPENTRY_TAGS.includes(t))) return 'plumbing'
  return categoryTrade(p.category)
}

// ───── 기하 ─────

const round1 = (n: number) => Math.round(n * 10) / 10

/** 바닥 면적 ㎡ (로스율 없음) */
export function roomFloorM2(room: Room): number {
  return room.points.length >= 3 ? polygonArea(room.points) / 10_000 : 0
}

/** 둘레 m */
export function roomPerimeterM(room: Room): number {
  return room.points.length >= 2 ? polygonPerimeter(room.points) / 100 : 0
}

/** 벽 면적 ㎡ = 둘레 × 천장고 − 문·창 면적 (로스율 없음) */
export function roomWallM2(home: Home, room: Room): number {
  const gross = roomPerimeterM(room) * (room.ceilingHeight / 100)
  const openings = home.openings
    .filter((o) => o.roomId === room.id)
    .reduce((s, o) => s + (o.width * Math.min(o.height, room.ceilingHeight)) / 10_000, 0)
  return Math.max(0, gross - openings)
}

/** 집 전체 바닥 면적 ㎡. 방이 없으면 전용면적으로 대신한다 */
export function totalFloorM2(home: Home): number {
  const sum = home.rooms.reduce((s, r) => s + roomFloorM2(r), 0)
  return sum > 0 ? sum : home.areaM2
}

type Surface = 'floor' | 'walls' | 'ceiling'

/** 면적 단가 제품을 어느 면에 까는지: 표면 기준, 없으면 카테고리로 추정 */
function surfaceQty(home: Home, room: Room, surface: Surface): { qty: number; detail: string } {
  if (surface === 'walls') {
    const net = roomWallM2(home, room)
    return { qty: round1(net * WASTE.walls), detail: `벽 ${round1(net)}㎡ × 로스 ${WASTE.walls}` }
  }
  const area = roomFloorM2(room)
  const w = surface === 'floor' ? WASTE.floor : WASTE.ceiling
  return { qty: round1(area * w), detail: `${surface === 'floor' ? '바닥' : '천장'} ${round1(area)}㎡ × 로스 ${w}` }
}

function categorySurface(c: ProductCategory): Surface {
  if (c === 'wallpaper' || c === 'paint' || c === 'tile') return 'walls'
  if (c === 'ceiling') return 'ceiling'
  return 'floor'
}

/** 자리 설치 위치 → 면. 상판(counter)은 방 전체 면이 아니라서 없다 */
function mountSurface(m: Mount): Surface | undefined {
  if (m === 'floor') return 'floor'
  if (m === 'ceiling') return 'ceiling'
  if (m === 'wall') return 'walls'
  return undefined
}

/**
 * 자리에서 고른 제품의 수량.
 * 면적 단가 제품은 자리의 설치 면(spot.mount)을 따른다. 싱크 뒤 벽 타일처럼 일부만 덮는 자리는
 * 수량에 ㎡를 적으면(1이 아니면) 그 면적을 쓰고, 1(기본값)이면 그 면 전체로 본다. 상판(counter)은 항상 적은 면적.
 */
export function spotQty(home: Home, product: Product, room: Room | undefined, spot: Spot): { qty: number; unit: BomUnit; detail?: string } {
  if (product.priceUnit === 'm2') {
    const surface = mountSurface(spot.mount)
    if (!room || !surface || spot.quantity !== 1) {
      const area = Math.max(0, spot.quantity)
      return { qty: round1(area), unit: '㎡', detail: `지정 면적 ${round1(area)}㎡` }
    }
    return productQty(home, product, room, spot.quantity, surface)
  }
  return productQty(home, product, room, spot.quantity)
}

/**
 * 화면에 보여 줄 자리 제품 금액. 견적(BOM)과 같은 수량 규칙(spotQty)을 쓴다.
 * 면적 단가 제품의 수량이 1이면 설치 면 전체 면적으로 계산한다.
 */
export function spotProductCost(home: Home, product: Product, spot: Spot): { qty: number; unit: BomUnit; detail?: string; cost: number } {
  const room = home.rooms.find((r) => r.id === spot.roomId)
  const q = spotQty(home, product, room, spot)
  const cost = Number.isFinite(q.qty) ? Math.max(0, Math.round(q.qty * product.price)) : 0
  return { ...q, cost }
}

/** 면적 단가 제품의 수량 1이 "설치 면 전체"로 해석되는 자리인지 */
export function spotUsesWholeSurface(product: Product | undefined, spot: Spot): boolean {
  return product?.priceUnit === 'm2' && spot.quantity === 1 && mountSurface(spot.mount) !== undefined
}

/**
 * 제품 하나를 자리/방에 넣을 때 수량·단위.
 * 면적·길이 단가 제품은 방 크기로 계산하고, 개수 단가 제품은 spot.quantity.
 */
export function productQty(
  home: Home,
  product: Product,
  room: Room | undefined,
  count: number,
  surface?: Surface,
): { qty: number; unit: BomUnit; detail?: string } {
  if (product.priceUnit === 'm2') {
    if (!room) return { qty: count, unit: '㎡' }
    const s = surfaceQty(home, room, surface ?? categorySurface(product.category))
    return { qty: s.qty, unit: '㎡', detail: s.detail }
  }
  if (product.priceUnit === 'm') {
    if (!room) return { qty: count, unit: 'm' }
    const per = roomPerimeterM(room)
    return { qty: round1(per * WASTE.molding), unit: 'm', detail: `둘레 ${round1(per)}m × 로스 ${WASTE.molding}` }
  }
  return { qty: Math.max(0, count), unit: '개' }
}

function brandName(p: Product): string {
  return p.brand ? `${p.brand} ${p.name}` : p.name
}

// ───── BOM ─────

const SURFACE_LABEL: Record<Surface, string> = { floor: '바닥', walls: '벽', ceiling: '천장' }

export function buildBom(home: Home): BomLine[] {
  const lines: BomLine[] = []
  const roomById = new Map(home.rooms.map((r) => [r.id, r]))

  // 1) 자리별 고른 제품
  for (const spot of home.spots) {
    const p = productById(home, spot.chosenProductId)
    if (!p) continue
    const room = roomById.get(spot.roomId)
    const q = spotQty(home, p, room, spot)
    lines.push({
      key: `p:${spot.id}`,
      kind: 'product',
      roomId: spot.roomId,
      spotId: spot.id,
      productId: p.id,
      category: p.category,
      group: CATEGORY_INFO[p.category].group,
      trade: productTrade(p),
      name: `${spot.name} · ${brandName(p)}`,
      detail: q.detail,
      qty: q.qty,
      unit: q.unit,
      unitPrice: p.price,
      total: Math.round(q.qty * p.price),
      status: spot.status,
    })
  }

  // 2) 방 마감재
  for (const room of home.rooms) {
    for (const surface of ['floor', 'walls', 'ceiling'] as const) {
      const p = productById(home, room.finishes[surface])
      if (!p) continue
      let qty: number
      let unit: BomUnit
      let detail: string
      if (p.priceUnit === 'each') {
        qty = 1
        unit = '식'
        detail = '일괄 단가'
      } else if (p.priceUnit === 'm') {
        const per = roomPerimeterM(room)
        qty = round1(per * WASTE.molding)
        unit = 'm'
        detail = `둘레 ${round1(per)}m × 로스 ${WASTE.molding}`
      } else {
        const s = surfaceQty(home, room, surface)
        qty = s.qty
        unit = '㎡'
        detail = s.detail
      }
      lines.push({
        key: `f:${room.id}:${surface}`,
        kind: 'finish',
        roomId: room.id,
        productId: p.id,
        category: p.category,
        group: CATEGORY_INFO[p.category].group,
        trade: categoryTrade(p.category),
        name: `${SURFACE_LABEL[surface]} 마감 · ${brandName(p)}`,
        detail,
        qty,
        unit,
        unitPrice: p.price,
        total: Math.round(qty * p.price),
        status: 'decided',
      })
    }
  }

  // 3) 시공·인건비 (추정)
  const anyFinish =
    lines.some((l) => l.kind === 'finish') || lines.some((l) => l.kind === 'product' && l.group === 'finish')
  const floorM2 = round1(totalFloorM2(home))

  if (anyFinish && floorM2 > 0) {
    lines.push(labor('l:demolition', 'demolition', '철거·폐기물 처리 (추정)', floorM2, '㎡', LABOR_RATES.demolitionPerM2, undefined, '집 전체 바닥 면적 기준'))
  }

  // 방마다 전기 공사(결선이 필요한 기기 수)와 배관 공사
  const wiredByRoom = new Map<Id, number>()
  const wetRooms = new Set<Id>()
  for (const spot of home.spots) {
    const p = productById(home, spot.chosenProductId)
    if (!p) continue
    if (needsWiring(p)) wiredByRoom.set(spot.roomId, (wiredByRoom.get(spot.roomId) ?? 0) + Math.max(1, spot.quantity))
    if (WET_FIXTURES.has(p.category)) wetRooms.add(spot.roomId)
  }
  for (const [roomId, n] of wiredByRoom) {
    lines.push(labor(`l:electrical:${roomId}`, 'electrical', '전기 공사 — 결선·중성선 (추정)', n, '개', LABOR_RATES.electricalPerDevice, roomId, '상시전원·중성선이 필요한 기기 수'))
  }
  for (const roomId of wetRooms) {
    const room = roomById.get(roomId)
    if (!room) continue
    if (room.kind === 'bathroom') {
      lines.push(labor(`l:plumbing:${roomId}`, 'plumbing', '욕실 설비·방수 (추정)', 1, '식', LABOR_RATES.plumbingPerBathroom, roomId, '배관 + 액체·시트 방수'))
    } else if (room.kind === 'kitchen' || room.kind === 'utility' || room.kind === 'dining') {
      lines.push(labor(`l:plumbing:${roomId}`, 'plumbing', '주방 급배수 설비 (추정)', 1, '식', LABOR_RATES.plumbingPerKitchen, roomId))
    }
  }

  if (lines.length > 0 && floorM2 > 0) {
    lines.push(labor('l:cleaning', 'cleaning', '입주 청소 (추정)', floorM2, '㎡', LABOR_RATES.cleaningPerM2, undefined, '집 전체 바닥 면적 기준'))
  }

  return lines
}

/** 벽 안 결선이 필요한 기기: 상시전원 직결, 중성선, PoE */
export function needsWiring(p: Product): boolean {
  const iot = p.iot
  if (!iot) return false
  return iot.power === 'hardwired' || iot.power === 'poe' || iot.needsNeutral === true
}

function labor(key: string, trade: Trade, name: string, qty: number, unit: BomUnit, unitPrice: number, roomId?: Id, detail?: string): BomLine {
  return {
    key,
    kind: 'labor',
    roomId,
    category: 'labor',
    group: 'labor',
    trade,
    name,
    detail,
    qty,
    unit,
    unitPrice,
    total: Math.round(qty * unitPrice),
    estimate: true,
  }
}

// ───── 미정 자리 ─────

export interface UndecidedSpot {
  spot: Spot
  /** 후보 중 최저·중앙·최고 금액 (수량 반영). 후보가 없으면 모두 0 */
  min: number
  median: number
  max: number
  candidateCount: number
}

export function undecidedSpots(home: Home): UndecidedSpot[] {
  const roomById = new Map(home.rooms.map((r) => [r.id, r]))
  return home.spots
    .filter((s) => !productById(home, s.chosenProductId))
    .map((spot) => {
      const room = roomById.get(spot.roomId)
      const totals = spot.candidates
        .map((id) => productById(home, id))
        .filter((p): p is Product => !!p)
        .map((p) => Math.round(spotQty(home, p, room, spot).qty * p.price))
        .sort((a, b) => a - b)
      return {
        spot,
        min: totals[0] ?? 0,
        median: median(totals),
        max: totals[totals.length - 1] ?? 0,
        candidateCount: totals.length,
      }
    })
}

export function median(sorted: number[]): number {
  if (!sorted.length) return 0
  const m = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[m] : Math.round((sorted[m - 1] + sorted[m]) / 2)
}

/**
 * 예산 시뮬레이션: t = 0 → 전부 최저가, 0.5 → 중앙값, 1 → 전부 최고가 후보.
 * 구간별로 선형 보간한다.
 */
export function undecidedAt(list: UndecidedSpot[], t: number): number {
  const k = Math.min(1, Math.max(0, t))
  return list.reduce((s, u) => {
    const v = k <= 0.5 ? u.min + (u.median - u.min) * (k / 0.5) : u.median + (u.max - u.median) * ((k - 0.5) / 0.5)
    return s + v
  }, 0)
}

// ───── 합계 ─────

export interface BomTotals {
  byCategoryGroup: Record<BomGroup, number>
  /** 방 id → 금액. 방이 없는 줄(집 전체 인건비)은 '' */
  byRoom: Record<string, number>
  byKind: Record<BomKind, number>
  byTrade: Partial<Record<Trade, number>>
  total: number
  chosenCount: number
  undecidedCount: number
  /** 미정 자리의 후보 중앙값 합 */
  undecidedEstimate: number
}

export function bomTotals(lines: BomLine[], home?: Home): BomTotals {
  const byCategoryGroup: Record<BomGroup, number> = { finish: 0, furniture: 0, fixture: 0, iot: 0, labor: 0 }
  const byKind: Record<BomKind, number> = { product: 0, finish: 0, labor: 0 }
  const byRoom: Record<string, number> = {}
  const byTrade: Partial<Record<Trade, number>> = {}
  let total = 0
  for (const l of lines) {
    byCategoryGroup[l.group] += l.total
    byKind[l.kind] += l.total
    const rk = l.roomId ?? ''
    byRoom[rk] = (byRoom[rk] ?? 0) + l.total
    byTrade[l.trade] = (byTrade[l.trade] ?? 0) + l.total
    total += l.total
  }
  const und = home ? undecidedSpots(home) : []
  return {
    byCategoryGroup,
    byRoom,
    byKind,
    byTrade,
    total,
    chosenCount: lines.filter((l) => l.kind === 'product').length,
    undecidedCount: und.length,
    undecidedEstimate: und.reduce((s, u) => s + u.median, 0),
  }
}

// ───── CSV ─────

const KIND_LABEL: Record<BomKind, string> = { product: '제품', finish: '마감', labor: '시공(추정)' }

function csvCell(v: string | number): string {
  let s = String(v)
  // 수식 주입 방지: =,+,-,@,탭,CR로 시작하는 글자 칸은 엑셀·시트가 수식으로 실행하므로 ' 를 앞에 붙인다 (숫자 칸은 그대로)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM(﻿)을 붙인 CSV */
export function toCsv(lines: BomLine[], home: Home): string {
  const roomName = (id?: Id) => {
    if (!id) return '집 전체'
    const r = home.rooms.find((x) => x.id === id)
    return r ? r.name || ROOM_KIND_LABEL[r.kind] : ''
  }
  const header = ['구분', '방', '공정', '카테고리', '품목', '계산', '수량', '단위', '단가(원)', '금액(원)', '상태']
  const rows = lines.map((l) => [
    KIND_LABEL[l.kind],
    roomName(l.roomId),
    TRADE_LABEL[l.trade],
    l.category === 'labor' ? '시공·인건비' : CATEGORY_INFO[l.category].label,
    l.name,
    l.detail ?? '',
    l.qty,
    l.unit,
    l.unitPrice,
    l.total,
    l.estimate ? '추정' : l.status ? SPOT_STATUS_LABEL[l.status] : '',
  ])
  const total = lines.reduce((s, l) => s + l.total, 0)
  rows.push(['합계', '', '', '', '', '', '', '', '', total, ''])
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
