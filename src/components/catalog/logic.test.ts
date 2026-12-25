import { describe, expect, it } from 'vitest'
import type { Product, Room, Spot } from '../../types.ts'
import {
  checkSpotFit,
  cleanDraft,
  convexOverlap,
  defaultPlacement,
  emptyProductDraft,
  filterProducts,
  footprintCorners,
  formatPriceRange,
  guessFromUrl,
  safeHttpUrl,
  insidePolygon,
  matchesQuery,
  occupiesFloor,
  parseTags,
  productHasTag,
  spotCost,
  spotProgress,
  statusAfterAddCandidate,
  statusAfterChoose,
  tint,
  toChosung,
  topTags,
  validateProduct,
  EMPTY_FILTER,
  groupSpots,
  spotHaystack,
} from './logic.ts'
import { parseImport, planImport, buildExport } from './productIo.ts'

function prod(over: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: '패브릭 3인 소파',
    brand: '한샘',
    category: 'sofa',
    price: 1_200_000,
    priceUnit: 'each',
    dims: { w: 200, d: 90, h: 80 },
    color: '#888888',
    material: '패브릭',
    tags: ['모던'],
    source: 'seed',
    ...over,
  }
}

function spot(over: Partial<Spot> = {}): Spot {
  return {
    id: 's1',
    roomId: 'r1',
    name: '소파',
    category: 'sofa',
    position: { x: 200, y: 200 },
    rotation: 0,
    elevation: 0,
    mount: 'floor',
    candidates: [],
    quantity: 1,
    anchors: [],
    status: 'idea',
    ...over,
  }
}

const room: Room = {
  id: 'r1',
  name: '거실',
  kind: 'living',
  points: [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
    { x: 400, y: 400 },
    { x: 0, y: 400 },
  ],
  ceilingHeight: 230,
  finishes: {},
}

describe('spotCost', () => {
  it('단가 × 수량', () => {
    expect(spotCost(prod({ price: 30_000 }), 4)).toBe(120_000)
  })
  it('제품이 없거나 수량이 잘못되면 0', () => {
    expect(spotCost(undefined, 3)).toBe(0)
    expect(spotCost(prod(), Number.NaN)).toBe(0)
    expect(spotCost(prod(), -2)).toBe(0)
  })
})

describe('formatPriceRange', () => {
  it('범위와 단일 값', () => {
    expect(formatPriceRange([120_000, 450_000])).toBe('12~45만원')
    expect(formatPriceRange([300_000])).toBe('30만원')
    expect(formatPriceRange([])).toBe('')
  })
})

describe('검색', () => {
  it('띄어쓰기·대소문자 무시, 모든 단어 AND', () => {
    expect(matchesQuery('패브릭 3인 소파 한샘', '3인소파')).toBe(true)
    expect(matchesQuery('Philips Hue 전구', 'hue 전구')).toBe(true)
    expect(matchesQuery('Philips Hue 전구', 'hue 소파')).toBe(false)
  })
  it('초성 검색', () => {
    expect(toChosung('소파')).toBe('ㅅㅍ')
    expect(matchesQuery('패브릭 소파', 'ㅅㅍ')).toBe(true)
    expect(matchesQuery('패브릭 소파', 'ㅊㄷ')).toBe(false)
  })
  it('빈 검색어는 전부 통과', () => {
    expect(matchesQuery('아무거나', '  ')).toBe(true)
  })
})

describe('filterProducts', () => {
  const a = prod({ id: 'a', name: '가 소파', price: 300 })
  const b = prod({ id: 'b', name: '나 전구', category: 'lighting', price: 100, iot: { transports: ['thread'], matter: true, role: 'endpoint', power: 'mains', capabilities: ['onoff'], localControl: true } })
  const c = prod({ id: 'c', name: '다 센서', category: 'sensor', price: 200, tags: ['matter'] })
  it('카테고리·가격·태그·정렬', () => {
    expect(filterProducts([a, b, c], { ...EMPTY_FILTER, categories: ['sofa'] }).map((p) => p.id)).toEqual(['a'])
    expect(filterProducts([a, b, c], { ...EMPTY_FILTER, minPrice: 150, sort: 'price-asc' }).map((p) => p.id)).toEqual(['c', 'a'])
    expect(filterProducts([a, b, c], { ...EMPTY_FILTER, sort: 'price-desc' }).map((p) => p.id)).toEqual(['a', 'c', 'b'])
    expect(filterProducts([c, b, a], { ...EMPTY_FILTER, sort: 'name' }).map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(filterProducts([a, b, c], { ...EMPTY_FILTER, group: 'iot' }).map((p) => p.id)).toEqual(['b', 'c'])
  })
  it('가상 태그 Matter는 iot.matter 또는 태그로 매칭', () => {
    expect(productHasTag(b, 'Matter')).toBe(true)
    expect(productHasTag(c, 'Matter')).toBe(true)
    expect(productHasTag(a, 'Matter')).toBe(false)
    expect(productHasTag(b, '로컬제어')).toBe(true)
    expect(filterProducts([a, b, c], { ...EMPTY_FILTER, tags: ['Matter', '로컬제어'] }).map((p) => p.id)).toEqual(['b'])
  })
  it('topTags는 가상 태그를 먼저, 중복 없이', () => {
    const tags = topTags([a, b, c])
    expect(tags[0]).toBe('Matter')
    expect(tags.filter((t) => t.toLowerCase() === 'matter')).toHaveLength(1)
    expect(tags).toContain('모던')
  })
})

describe('footprint', () => {
  it('회전 0이면 축 정렬 사각형', () => {
    const c = footprintCorners({ x: 100, y: 100 }, 200, 100, 0)
    expect(c[0]).toEqual({ x: 0, y: 50 })
    expect(c[2]).toEqual({ x: 200, y: 150 })
  })
  it('90도 회전하면 가로·세로가 바뀐다', () => {
    const c = footprintCorners({ x: 0, y: 0 }, 200, 100, 90)
    const xs = c.map((p) => Math.round(p.x))
    const ys = c.map((p) => Math.round(p.y))
    expect(Math.max(...xs) - Math.min(...xs)).toBe(100)
    expect(Math.max(...ys) - Math.min(...ys)).toBe(200)
  })
  it('겹침·맞닿음·분리', () => {
    const a = footprintCorners({ x: 0, y: 0 }, 100, 100, 0)
    expect(convexOverlap(a, footprintCorners({ x: 50, y: 50 }, 100, 100, 0))).toBe(true)
    expect(convexOverlap(a, footprintCorners({ x: 100, y: 0 }, 100, 100, 0))).toBe(false) // 맞닿음
    expect(convexOverlap(a, footprintCorners({ x: 300, y: 0 }, 100, 100, 0))).toBe(false)
  })
  it('회전 사각형: AABB로는 겹쳐 보여도 실제로는 떨어진 경우', () => {
    const a = footprintCorners({ x: 0, y: 0 }, 141, 10, 45)
    const b = footprintCorners({ x: 45, y: -45 }, 20, 20, 0)
    expect(convexOverlap(a, b)).toBe(false)
    expect(convexOverlap(a, footprintCorners({ x: 0, y: 0 }, 20, 20, 0))).toBe(true)
  })
  it('벽에 딱 붙인 가구는 방 안으로 본다', () => {
    expect(insidePolygon(footprintCorners({ x: 100, y: 45 }, 200, 90, 0), room.points)).toBe(true)
    expect(insidePolygon(footprintCorners({ x: 390, y: 45 }, 200, 90, 0), room.points)).toBe(false)
  })
})

describe('checkSpotFit', () => {
  it('방 밖으로 나가면 outOfRoom', () => {
    const r = checkSpotFit({ spot: spot({ position: { x: 380, y: 200 } }), product: prod(), room, others: [] })
    expect(r.outOfRoom).toBe(true)
  })
  it('같은 방 바닥 가구와 겹치면 overlaps', () => {
    const other = spot({ id: 's2', category: 'table', position: { x: 220, y: 220 } })
    const rug = spot({ id: 's3', category: 'rug', position: { x: 200, y: 200 } })
    const otherRoom = spot({ id: 's4', roomId: 'r2', position: { x: 200, y: 200 } })
    const r = checkSpotFit({
      spot: spot(),
      product: prod(),
      room,
      others: [
        { spot: other, product: prod({ id: 't', category: 'table', dims: { w: 80, d: 80, h: 45 } }) },
        { spot: rug, product: prod({ id: 'r', category: 'rug' }) },
        { spot: otherRoom, product: prod() },
        { spot: spot(), product: prod() }, // 자기 자신
      ],
    })
    expect(r).toEqual({ outOfRoom: false, overlaps: ['s2'] })
  })
  it('벽 부착·크기 없는 제품은 검사하지 않는다', () => {
    expect(checkSpotFit({ spot: spot({ mount: 'wall', position: { x: 0, y: 0 } }), product: prod(), room, others: [] }).outOfRoom).toBe(false)
    expect(checkSpotFit({ spot: spot({ position: { x: 999, y: 0 } }), product: prod({ dims: { w: 0, d: 0, h: 0 } }), room, others: [] }).outOfRoom).toBe(false)
  })
  it('occupiesFloor', () => {
    expect(occupiesFloor({ mount: 'floor', category: 'sofa' })).toBe(true)
    expect(occupiesFloor({ mount: 'floor', category: 'rug' })).toBe(false)
    expect(occupiesFloor({ mount: 'floor', category: 'flooring' })).toBe(false)
    expect(occupiesFloor({ mount: 'wall', category: 'shelf' })).toBe(false)
  })
})

describe('defaultPlacement·상태', () => {
  it('카테고리별 기본 위치', () => {
    expect(defaultPlacement('lighting', 240)).toEqual({ mount: 'ceiling', elevation: 240 })
    expect(defaultPlacement('switch')).toEqual({ mount: 'wall', elevation: 120 })
    expect(defaultPlacement('sofa')).toEqual({ mount: 'floor', elevation: 0 })
  })
  it('진행률', () => {
    expect(spotProgress([])).toEqual({ done: 0, total: 0, ratio: 0 })
    expect(spotProgress([spot({ status: 'decided' }), spot({ status: 'idea' }), spot({ status: 'installed' }), spot({ status: 'deciding' })]).ratio).toBe(0.5)
  })
  it('결정·후보 추가 시 상태 전이', () => {
    expect(statusAfterChoose('idea')).toBe('decided')
    expect(statusAfterChoose('deciding')).toBe('decided')
    expect(statusAfterChoose('ordered')).toBe('ordered')
    expect(statusAfterAddCandidate('idea')).toBe('deciding')
    expect(statusAfterAddCandidate('decided')).toBe('decided')
  })
})

describe('tint', () => {
  it('흰색 쪽으로 섞기', () => {
    expect(tint('#000000', 0.5)).toBe('#808080')
    expect(tint('#fff', 0.3)).toBe('#ffffff')
    expect(tint('nope', 0.5)).toBe('#ebe6db')
  })
})

describe('guessFromUrl', () => {
  it('슬러그에서 이름, 호스트에서 브랜드', () => {
    const g = guessFromUrl('https://www.ikea.com/kr/ko/p/kivik-3-seat-sofa-tibbleby-beige-grey-s69440591/')
    expect(g?.brand).toBe('IKEA')
    expect(g?.name).toBe('kivik 3 seat sofa tibbleby beige grey')
  })
  it('숫자 상품번호는 건너뛰고, 쿼리의 이름을 쓴다', () => {
    expect(guessFromUrl('https://shop.example.com/goods/123456')?.name).toBe('')
    expect(guessFromUrl('https://shop.example.com/goods/view?no=1&productName=%EC%9B%90%EB%AA%A9%20%EC%8B%9D%ED%83%81')?.name).toBe('원목 식탁')
    expect(guessFromUrl('https://example.com/%EC%9B%90%EB%AA%A9-%EC%B1%85%EC%9E%A5.html')?.name).toBe('원목 책장')
  })
  it('URL이 아니면 null', () => {
    expect(guessFromUrl('그냥 글자')).toBeNull()
    expect(guessFromUrl('javascript:alert(1)')).toBeNull()
  })
})

describe('폼', () => {
  it('parseTags: 쉼표·해시 구분, 중복 제거', () => {
    expect(parseTags('모던, #원목,모던 , ,Matter')).toEqual(['모던', '원목', 'Matter'])
  })
  it('validateProduct', () => {
    const d = emptyProductDraft('lighting')
    expect(validateProduct(d).name).toBeTruthy()
    const ok = { ...d, name: '전구' }
    expect(validateProduct(ok)).toEqual({})
    expect(validateProduct({ ...ok, url: 'ftp://x' }).url).toBeTruthy()
    expect(validateProduct({ ...ok, price: -1 }).price).toBeTruthy()
    expect(validateProduct({ ...ok, color: 'red' }).color).toBeTruthy()
    expect(validateProduct({ ...ok, iot: { ...ok.iot!, transports: [] } }).transports).toBeTruthy()
  })
  it('emptyProductDraft: IoT 그룹이면 스펙, 마감이면 ㎡ 단가', () => {
    expect(emptyProductDraft('switch').iot?.capabilities).toContain('onoff')
    expect(emptyProductDraft('sofa').iot).toBeUndefined()
    expect(emptyProductDraft('flooring').priceUnit).toBe('m2')
  })
  it('cleanDraft는 빈 선택 필드를 지운다', () => {
    const c = cleanDraft({ ...emptyProductDraft('sofa'), name: ' 소파 ', brand: '  ', url: '' })
    expect(c.name).toBe('소파')
    expect('brand' in c).toBe(false)
    expect('url' in c).toBe(false)
  })
})

describe('가져오기·내보내기', () => {
  it('왕복', () => {
    const p = prod({ source: 'user' })
    const r = parseImport(buildExport([p]))
    expect(r.skipped).toBe(0)
    expect(r.products[0]).toEqual(p)
  })
  it('배열도 받고, 잘못된 항목은 건너뛰고, seed는 user로', () => {
    const r = parseImport(JSON.stringify([prod(), { id: 'x', name: '' }, 3]))
    expect(r.products).toHaveLength(1)
    expect(r.products[0].source).toBe('user')
    expect(r.skipped).toBe(2)
  })
  it('형식 오류는 throw', () => {
    expect(() => parseImport('not json')).toThrow()
    expect(() => parseImport('{"foo":1}')).toThrow()
  })
  it('planImport: 기존은 덮어쓰기, seed id 충돌은 새 id', () => {
    let n = 0
    const plan = planImport([prod({ id: 'u1' }), prod({ id: 'seed1' }), prod({ id: 'new' }), prod({ id: 'new' })], new Set(['u1']), new Set(['seed1']), () => `gen${++n}`)
    expect(plan.update.map((p) => p.id)).toEqual(['u1'])
    expect(plan.add.map((p) => p.id)).toEqual(['gen1', 'new'])
  })
})

describe('groupSpots', () => {
  const rooms: Room[] = [room, { ...room, id: 'r2', name: '안방' }]
  const xs = [spot({ id: 'a', roomId: 'r2', category: 'bed', status: 'decided' }), spot({ id: 'b' }), spot({ id: 'c', roomId: 'gone', category: 'lighting' })]
  it('방 순서대로, 방 없는 자리는 끝에', () => {
    expect(groupSpots(xs, 'room', rooms).map((g) => [g.key, g.spots.map((s) => s.id)])).toEqual([
      ['r1', ['b']],
      ['r2', ['a']],
      ['_none', ['c']],
    ])
  })
  it('카테고리는 빈 묶음 제외, 상태는 다섯 열 모두', () => {
    expect(groupSpots(xs, 'category', rooms).map((g) => g.key)).toEqual(['sofa', 'bed', 'lighting'])
    const st = groupSpots(xs, 'status', rooms)
    expect(st).toHaveLength(5)
    expect(st.find((g) => g.key === 'decided')?.spots.map((s) => s.id)).toEqual(['a'])
  })
  it('spotHaystack로 방·제품 이름 검색', () => {
    expect(matchesQuery(spotHaystack(spot(), room, prod({ name: '킵잇 소파' })), '거실 킵잇')).toBe(true)
  })
})

describe('safeHttpUrl', () => {
  it('http(s)만 통과시킨다', () => {
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a')
    expect(safeHttpUrl('  http://example.com ')).toBe('http://example.com')
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl(' JavaScript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl('data:text/html,<b>x</b>')).toBeUndefined()
    expect(safeHttpUrl('//evil.com')).toBeUndefined()
    expect(safeHttpUrl('')).toBeUndefined()
    expect(safeHttpUrl(undefined)).toBeUndefined()
  })
})
