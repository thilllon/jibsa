import type { Mount, OpeningKind, ProductCategory, Room, RoomKind, Spot, Transport, Vec2 } from '../../types.ts'
import { CATEGORY_INFO } from '../../lib/labels.ts'

export type Tool = 'select' | 'rect' | 'polygon' | 'door' | 'window' | 'spot' | 'measure'

export const TOOLS: { id: Tool; label: string; key: string; icon: string; hint: string }[] = [
  { id: 'select', label: '선택', key: 'V', icon: '↖', hint: '눌러서 고르고, 끌어서 옮겨요. 빈 곳을 끌면 화면이 움직여요.' },
  { id: 'rect', label: '사각형 방', key: 'R', icon: '▭', hint: '끌어서 사각형 방을 그려요. Alt를 누르면 스냅을 꺼요.' },
  { id: 'polygon', label: '다각형 방', key: 'P', icon: '⬠', hint: '점을 차례로 찍고 첫 점·Enter·더블클릭으로 닫아요. Shift는 수평·수직, Esc는 취소.' },
  { id: 'door', label: '문', key: 'D', icon: '◜', hint: '방 벽을 눌러 문을 달아요. 벽에 가까이 대면 자리가 보여요.' },
  { id: 'window', label: '창', key: 'W', icon: '☰', hint: '방 벽을 눌러 창을 달아요.' },
  { id: 'spot', label: '자리', key: 'S', icon: '＋', hint: '방 안을 눌러 자리를 만들고 종류를 골라요.' },
  { id: 'measure', label: '재기', key: 'M', icon: '↔', hint: '두 점을 눌러 거리를 재요. 꼭짓점·벽에 붙어요.' },
]

export type LayerKey = 'furniture' | 'fixture' | 'iot' | 'dims' | 'anchors'

export type Layers = Record<LayerKey, boolean>

export const LAYER_LABEL: Record<LayerKey, string> = {
  furniture: '가구',
  fixture: '설비',
  iot: '조명·IoT',
  dims: '치수',
  anchors: '사진 앵커',
}

export const DEFAULT_LAYERS: Layers = { furniture: true, fixture: true, iot: true, dims: true, anchors: true }

/** 자리가 속한 레이어 */
export function spotLayer(category: ProductCategory, hasIot: boolean): 'furniture' | 'fixture' | 'iot' {
  const g = CATEGORY_INFO[category].group
  if (g === 'iot' || hasIot) return 'iot'
  if (g === 'furniture') return 'furniture'
  return 'fixture'
}

export const OPENING_KIND_LABEL: Record<OpeningKind, string> = {
  door: '여닫이문',
  'sliding-door': '미닫이문',
  window: '창',
  opening: '개구부(문 없음)',
}

export const OPENING_DEFAULTS: Record<OpeningKind, { width: number; height: number; sill: number }> = {
  door: { width: 90, height: 210, sill: 0 },
  'sliding-door': { width: 160, height: 210, sill: 0 },
  window: { width: 150, height: 120, sill: 90 },
  opening: { width: 100, height: 210, sill: 0 },
}

/** 방 종류별 은은한 바닥색 */
export const ROOM_TINT: Record<RoomKind, string> = {
  living: '#f6e4c8',
  dining: '#f4e2c9',
  kitchen: '#f1dccb',
  bedroom: '#e8e3ef',
  study: '#e4ebdc',
  dressroom: '#efe5da',
  bathroom: '#d9e8ee',
  utility: '#e1e6e8',
  entrance: '#e9e4d8',
  hallway: '#efebe2',
  balcony: '#dfebd8',
  other: '#ebe8e1',
}

/** 전송 방식별 마커 테두리 (평면도 범례와 같이 쓴다) */
export const TRANSPORT_RING: Record<Transport, { dash?: string; width: number; double?: boolean }> = {
  thread: { width: 1.5, double: true },
  zigbee: { dash: '1.5 2.5', width: 2 },
  zwave: { dash: '6 2 1.5 2', width: 1.75 },
  wifi: { dash: '5 3', width: 1.75 },
  ble: { dash: '2.5 2', width: 1.5 },
  ir: { dash: '1 3', width: 1.25 },
  ethernet: { width: 3 },
  rf433: { dash: '8 3', width: 1.25 },
}

export const WALL_EXTERIOR = 20
export const WALL_INTERIOR = 10
export const SNAP_GRID = 5
/** 스냅·히트 허용 오차 (화면 px) */
export const HIT_PX = 9
export const MARKER_PX = 11

export function defaultMount(category: ProductCategory): Mount {
  switch (category) {
    case 'lighting':
    case 'sensor':
    case 'speaker':
      return 'ceiling'
    case 'switch':
    case 'outlet':
    case 'lock':
    case 'blind':
    case 'curtain':
    case 'camera':
    case 'climate':
    case 'shelf':
      return 'wall'
    case 'faucet':
    case 'hub':
    case 'network':
      return 'counter'
    default:
      return 'floor'
  }
}

export function defaultElevation(mount: Mount, category: ProductCategory, room: Room | undefined): number {
  const ceiling = room?.ceilingHeight ?? 230
  if (mount === 'ceiling') return Math.max(0, ceiling - (category === 'lighting' ? 5 : 2))
  if (mount === 'counter') return 85
  if (mount === 'wall') {
    if (category === 'switch') return 120
    if (category === 'outlet') return 30
    if (category === 'lock') return 100
    if (category === 'climate') return 200
    if (category === 'camera') return 150
    return 140
  }
  return 0
}

/** 자리 도구로 만드는 새 자리 */
export function newSpotDraft(category: ProductCategory, room: Room, position: Vec2): Omit<Spot, 'id'> {
  const mount = defaultMount(category)
  return {
    roomId: room.id,
    name: `${room.name} ${CATEGORY_INFO[category].label}`,
    category,
    position,
    rotation: 0,
    elevation: defaultElevation(mount, category, room),
    mount,
    candidates: [],
    quantity: 1,
    anchors: [],
    status: 'idea',
  }
}

export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  const tag = t.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable
}
