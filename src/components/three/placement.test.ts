import { describe, expect, it } from 'vitest'
import type { Room, Spot } from '../../types.ts'
import { buildWalls } from './walls.ts'
import { placeSpot, spotDims } from './placement.ts'
import { shade } from './colors.ts'

const room: Room = {
  id: 'a',
  name: 'a',
  kind: 'living',
  points: [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
    { x: 400, y: 300 },
    { x: 0, y: 300 },
  ],
  ceilingHeight: 230,
  finishes: {},
}

function spot(p: Partial<Spot>): Spot {
  return {
    id: 's',
    roomId: 'a',
    name: 's',
    category: 'switch',
    position: { x: 200, y: 150 },
    rotation: 0,
    elevation: 0,
    mount: 'floor',
    candidates: [],
    quantity: 1,
    anchors: [],
    status: 'idea',
    ...p,
  }
}

describe('placeSpot', () => {
  const walls = buildWalls([room])

  it('바닥 자리: 위치 cm→m, 회전은 부호 반대', () => {
    const pl = placeSpot(spot({ category: 'sofa', rotation: 90 }), undefined, 230, walls)
    expect(pl.position).toEqual([2, 0, 1.5])
    expect(pl.yaw).toBeCloseTo(-Math.PI / 2)
    expect(pl.w).toBeCloseTo(2.2)
  })

  it('천장 자리는 천장에 매달린다', () => {
    const pl = placeSpot(spot({ category: 'lighting', mount: 'ceiling', elevation: 0 }), undefined, 240, walls)
    expect(pl.position[1] + pl.h).toBeCloseTo(2.4)
  })

  it('벽 자리는 가까운 벽면에 붙고 방 안쪽을 본다', () => {
    // 위쪽 벽(y=0) 근처
    const pl = placeSpot(spot({ mount: 'wall', position: { x: 100, y: 10 }, elevation: 120 }), undefined, 230, walls)
    expect(pl.snapped).toBe(true)
    // 외벽은 방 바깥으로 밀렸으니 벽면 = y 0, 모델 앞(+z)이 +y(방 안)를 본다
    expect(Math.sin(pl.yaw)).toBeCloseTo(0)
    expect(Math.cos(pl.yaw)).toBeCloseTo(1)
    expect(pl.position[2]).toBeGreaterThan(0)
    expect(pl.position[2]).toBeLessThan(0.05)
    expect(pl.position[1]).toBeCloseTo(1.2)
  })

  it('왼쪽 벽 자리는 +x를 본다', () => {
    const pl = placeSpot(spot({ mount: 'wall', position: { x: 5, y: 150 } }), undefined, 230, walls)
    expect(Math.sin(pl.yaw)).toBeCloseTo(1)
  })

  it('제품 치수가 0이면 기본 치수', () => {
    const d = spotDims(spot({ category: 'bed' }), { id: 'p', name: 'p', category: 'bed', price: 0, dims: { w: 0, d: 0, h: 0 }, color: '#fff', tags: [], source: 'seed' })
    expect(d.w).toBeGreaterThan(100)
  })

  it('천장보다 높이 올리면 내려 놓는다', () => {
    const pl = placeSpot(spot({ category: 'shelf', elevation: 200 }), undefined, 230, walls)
    expect(pl.position[1] + pl.h).toBeLessThanOrEqual(2.3 + 1e-9)
  })
})

describe('shade', () => {
  it('어둡게·밝게', () => {
    expect(shade('#808080', -0.5)).toBe('#404040')
    expect(shade('#000000', 1)).toBe('#ffffff')
    expect(shade('not-a-color', 0.2)).toBe('not-a-color')
  })
})

describe('데모 집 전체 배치', () => {
  it('모든 자리·벽 조각이 유한한 좌표를 가진다', async () => {
    const { createDemoHome } = await import('../../data/demo.ts')
    const { productById } = await import('../../store.ts')
    const { pieceTransform, splitWall } = await import('./walls.ts')
    const home = createDemoHome()
    const walls = buildWalls(home.rooms, home.openings)
    for (const w of walls) {
      for (const p of splitWall(w.length, w.height, w.openings, 110)) {
        const t = pieceTransform(w, p)
        expect([...t.position, ...t.size].every(Number.isFinite)).toBe(true)
      }
    }
    for (const s of home.spots) {
      const room = home.rooms.find((r) => r.id === s.roomId)
      const pl = placeSpot(s, productById(home, s.chosenProductId), room?.ceilingHeight ?? 230, walls)
      expect([...pl.position, pl.yaw, pl.w, pl.d, pl.h].every(Number.isFinite)).toBe(true)
    }
  })
})
