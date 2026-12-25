import type { Home, ProductCategory, Room, RoomKind } from '../../types.ts'
import { productById } from '../../store.ts'

/** 3D 기본 색·치수. 마감재를 아직 고르지 않은 방도 그럴듯하게 보이도록 */

const WET: RoomKind[] = ['bathroom', 'balcony', 'utility', 'entrance']

export function floorColor(home: Home, room: Room): string {
  const chosen = productById(home, room.finishes.floor)?.color
  const base = chosen ?? (WET.includes(room.kind) ? '#cfcac1' : '#c49a6c')
  // 욕실은 젖은 타일 느낌으로 살짝 어둡게
  return room.kind === 'bathroom' ? shade(base, -0.14) : base
}

export function wallColor(home: Home, room: Room | undefined): string {
  if (!room) return '#e9e4da'
  return productById(home, room.finishes.walls)?.color ?? (room.kind === 'bathroom' ? '#e6e3dc' : '#f1ede5')
}

export function ceilingColor(home: Home, room: Room): string {
  return productById(home, room.finishes.ceiling)?.color ?? '#f8f6f1'
}

/** #rrggbb 밝기 조절. amt -1~1 */
export function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = amt < 0 ? c * (1 + amt) : c + (255 - c) * amt
    return Math.round(Math.max(0, Math.min(255, v)))
  })
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

/** 제품 치수가 없을 때 쓰는 카테고리별 기본 크기 cm (w × d × h) */
export const DEFAULT_DIMS: Record<ProductCategory, { w: number; d: number; h: number }> = {
  flooring: { w: 0, d: 0, h: 0 },
  wallpaper: { w: 0, d: 0, h: 0 },
  paint: { w: 0, d: 0, h: 0 },
  tile: { w: 0, d: 0, h: 0 },
  ceiling: { w: 0, d: 0, h: 0 },
  molding: { w: 100, d: 2, h: 8 },
  sofa: { w: 220, d: 95, h: 80 },
  table: { w: 160, d: 80, h: 73 },
  chair: { w: 48, d: 52, h: 82 },
  bed: { w: 160, d: 210, h: 95 },
  storage: { w: 120, d: 45, h: 80 },
  desk: { w: 140, d: 70, h: 73 },
  shelf: { w: 80, d: 30, h: 180 },
  rug: { w: 200, d: 140, h: 1 },
  curtain: { w: 240, d: 10, h: 230 },
  decor: { w: 40, d: 40, h: 110 },
  'kitchen-cabinet': { w: 300, d: 60, h: 85 },
  'built-in': { w: 240, d: 60, h: 230 },
  sink: { w: 60, d: 45, h: 85 },
  faucet: { w: 6, d: 18, h: 30 },
  toilet: { w: 38, d: 68, h: 75 },
  shower: { w: 90, d: 90, h: 200 },
  appliance: { w: 70, d: 70, h: 180 },
  lighting: { w: 40, d: 40, h: 10 },
  switch: { w: 8, d: 2, h: 12 },
  outlet: { w: 8, d: 3, h: 12 },
  sensor: { w: 5, d: 5, h: 2.5 },
  hub: { w: 12, d: 12, h: 4 },
  lock: { w: 7, d: 5, h: 30 },
  blind: { w: 160, d: 8, h: 180 },
  climate: { w: 90, d: 25, h: 30 },
  speaker: { w: 10, d: 10, h: 15 },
  camera: { w: 8, d: 8, h: 10 },
  network: { w: 22, d: 15, h: 5 },
  robot: { w: 35, d: 35, h: 10 },
}

/** 표면 마감이라 3D 물체로 그리지 않는 카테고리 */
export const SURFACE_CATEGORIES = new Set<ProductCategory>(['flooring', 'wallpaper', 'paint', 'tile', 'ceiling'])

/** 고른 제품이 없을 때 모델 색 */
export const CATEGORY_TINT: Partial<Record<ProductCategory, string>> = {
  sofa: '#8d8a82',
  bed: '#d8d2c6',
  table: '#a07850',
  desk: '#a07850',
  chair: '#6d6a64',
  storage: '#e8e2d6',
  'built-in': '#ece7dc',
  shelf: '#b08860',
  rug: '#b9ab94',
  curtain: '#ddd5c6',
  'kitchen-cabinet': '#f0ece4',
  appliance: '#d9dadb',
  toilet: '#f6f6f4',
  sink: '#f6f6f4',
  shower: '#cfd8dc',
  lighting: '#f2efe8',
  decor: '#5f8b4c',
  robot: '#2b2f33',
  speaker: '#3a3d40',
  camera: '#f1f1f1',
  hub: '#f1f1f1',
  lock: '#2b2f33',
  climate: '#f5f5f3',
  blind: '#e4ddcf',
}
