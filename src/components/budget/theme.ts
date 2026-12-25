import type { Trade } from '../../types.ts'
import { CATEGORY_GROUP_LABEL } from '../../lib/labels.ts'
import type { BomGroup } from '../../engine/bom.ts'

/** 공정별 막대 색 (Gantt·목록). 디자인 토큰과 어울리는 톤으로 */
export const TRADE_COLOR: Record<Trade, string> = {
  demolition: '#8b7d6b',
  plumbing: '#2f5d8a',
  electrical: '#1fa39a',
  carpentry: '#b7793a',
  tile: '#6b8fb3',
  paint: '#c98e5a',
  wallpaper: '#d1a96b',
  flooring: '#8a5a17',
  kitchen: '#4f7f8c',
  furniture: '#7a6a9a',
  iot: '#0f6e68',
  cleaning: '#4f8a3c',
}

export const GROUP_LABEL: Record<BomGroup, string> = { ...CATEGORY_GROUP_LABEL, labor: '시공·인건비(추정)' }

export const GROUP_COLOR: Record<BomGroup, string> = {
  finish: '#e0a458',
  furniture: '#7a6a9a',
  fixture: '#2f5d8a',
  iot: '#1fa39a',
  labor: '#8b7d6b',
}

export const GROUP_ORDER: BomGroup[] = ['finish', 'fixture', 'furniture', 'iot', 'labor']
