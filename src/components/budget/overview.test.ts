import { describe, expect, it } from 'vitest'
import { createEmptyHome } from '../../store.ts'
import { undecidedSpots } from '../../engine/bom.ts'
import { nextSteps, progressFill, roomProgress } from './overview.ts'

describe('overview', () => {
  it('빈 집: 평면도·사진부터 하라고 안내', () => {
    const h = createEmptyHome()
    const steps = nextSteps(h, { undecided: [], networkIssues: 0, expected: 0, hasTasks: false })
    expect(steps.map((s) => s.id)).toEqual(['plan', 'photos'])
    expect(roomProgress(h, {})).toEqual([])
  })

  it('후보만 있는 자리는 고르기 항목으로, 마감 미정 방도 알려 준다', () => {
    const h = createEmptyHome()
    h.products = [{ id: 'p1', name: 'p1', category: 'sofa', price: 100, dims: { w: 0, d: 0, h: 0 }, color: '#000', tags: [], source: 'user' }]
    h.rooms = [{ id: 'r', name: '거실', kind: 'living', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], ceilingHeight: 230, finishes: {} }]
    h.spots = [
      { id: 's', roomId: 'r', name: '소파', category: 'sofa', position: { x: 0, y: 0 }, rotation: 0, elevation: 0, mount: 'floor', candidates: ['p1'], quantity: 1, anchors: [], status: 'deciding' },
    ]
    const steps = nextSteps(h, { undecided: undecidedSpots(h), networkIssues: 2, expected: 0, hasTasks: false })
    const ids = steps.map((s) => s.id)
    expect(ids).toContain('spot:s')
    expect(ids).toContain('finishes')
    expect(ids).toContain('network')
    expect(steps.find((s) => s.id === 'spot:s')!.select).toEqual({ roomId: 'r', spotId: 's' })
    expect(roomProgress(h, {})[0]).toMatchObject({ spots: 1, decided: 0, share: 0 })
  })

  it('progressFill', () => {
    expect(progressFill(null)).toBe('#ebe6db')
    expect(progressFill(1)).toBe('rgb(79 138 60)')
  })
})
