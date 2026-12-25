import { describe, expect, it } from 'vitest'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { Home, PhotoAnalysis, Product, Room } from '../types.ts'
import {
  analysisSchema,
  applyAnalysis,
  buildUserPrompt,
  defaultMount,
  describeAiError,
  estimateElevation,
  estimatePlanPosition,
  normalizeAnalysis,
  pickCandidates,
  roomFromAnalysis,
  spotsFromAnalysis,
  type RawAnalysis,
} from './ai.ts'

const room: Room = {
  id: 'r1',
  name: '거실',
  kind: 'living',
  points: [
    { x: 100, y: 100 },
    { x: 600, y: 100 },
    { x: 600, y: 480 },
    { x: 100, y: 480 },
  ],
  ceilingHeight: 230,
  finishes: {},
}

function product(id: string, category: Product['category'], price: number, source: Product['source'] = 'seed'): Product {
  return { id, name: id, category, price, dims: { w: 10, d: 10, h: 10 }, color: '#fff', tags: [], source }
}

const raw: RawAnalysis = {
  roomKind: 'living',
  summary: '  남향 거실. 마루가 낡았어요. ',
  estimatedSize: { widthCm: 512.4, depthCm: 9000, ceilingCm: 50 },
  surfaces: [{ surface: 'floor', material: '강마루', condition: 'worn', recommendation: '덧방 대신 철거 후 재시공' }],
  existingItems: [
    { label: '소파', u: 0.4, v: 0.8, keep: true },
    { label: '에어컨', u: 1.3, v: -0.2, keep: false },
  ],
  suggestedSpots: [
    { name: '메인 조명', category: 'lighting', mount: 'ceiling', u: 0.5, v: 0.1, rationale: '천장 중앙' },
    { name: ' ', category: 'switch', mount: 'wall', u: 0.05, v: 0.55, rationale: '현관 쪽 문 옆' },
    { name: '창 블라인드', category: 'blind', mount: 'wall', u: 0.8, v: 0.3, rationale: '남향 큰 창' },
  ],
  issues: ['창틀 결로 흔적', '  '],
}

const analysis = normalizeAnalysis(raw, 'claude-opus-5-5', '2026-12-19T00:00:00.000Z')

describe('normalizeAnalysis', () => {
  it('좌표를 0~1로 자르고 크기를 상식 범위로', () => {
    expect(analysis.summary).toBe('남향 거실. 마루가 낡았어요.')
    expect(analysis.estimatedSize).toEqual({ widthCm: 512, depthCm: 2000, ceilingCm: 180 })
    expect(analysis.existingItems[1]).toMatchObject({ u: 1, v: 0 })
    expect(analysis.issues).toEqual(['창틀 결로 흔적'])
    expect(analysis.model).toBe('claude-opus-5-5')
  })
  it('빈 이름은 카테고리 이름으로', () => {
    expect(analysis.suggestedSpots[1].name).toBe('스위치')
  })
  it('크기 null·잘못된 값은 버린다', () => {
    expect(normalizeAnalysis({ ...raw, estimatedSize: null }, 'm', 't').estimatedSize).toBeUndefined()
    expect(normalizeAnalysis({ ...raw, estimatedSize: { widthCm: 0, depthCm: 300, ceilingCm: 230 } }, 'm', 't').estimatedSize).toBeUndefined()
  })
})

describe('schema', () => {
  it('SDK zod 헬퍼로 JSON 스키마가 된다', () => {
    const fmt = zodOutputFormat(analysisSchema)
    expect(fmt.type).toBe('json_schema')
    expect(JSON.stringify(fmt.schema)).toContain('suggestedSpots')
  })
  it('예시 응답을 통과시킨다', () => {
    expect(analysisSchema.safeParse(raw).success).toBe(true)
    expect(analysisSchema.safeParse({ ...raw, roomKind: 'garage' }).success).toBe(false)
  })
})

describe('mount·elevation', () => {
  it('카테고리별 기본 설치면', () => {
    expect(defaultMount('lighting')).toBe('ceiling')
    expect(defaultMount('switch')).toBe('wall')
    expect(defaultMount('sofa')).toBe('floor')
    expect(defaultMount('faucet')).toBe('counter')
  })
  it('높이 추정', () => {
    expect(estimateElevation('outlet', 'wall', 230)).toBe(30)
    expect(estimateElevation('switch', 'wall', 230)).toBe(110)
    expect(estimateElevation('lighting', 'ceiling', 230)).toBe(225)
    expect(estimateElevation('blind', 'wall', 240)).toBe(230)
    expect(estimateElevation('sofa', 'floor', 230)).toBe(0)
  })
})

describe('estimatePlanPosition', () => {
  it('가운데(0.5, 0.5)는 방 중심', () => {
    expect(estimatePlanPosition(room, 0.5, 0.5)).toEqual({ x: 350, y: 290 })
  })
  it('u가 크면 오른쪽, 그래도 방 안', () => {
    const p = estimatePlanPosition(room, 1, 1)
    expect(p.x).toBeGreaterThan(350)
    expect(p.x).toBeLessThanOrEqual(600)
    expect(p.y).toBeLessThanOrEqual(480)
    const q = estimatePlanPosition(room, 0, 0)
    expect(q.x).toBeGreaterThanOrEqual(100)
    expect(q.y).toBeGreaterThanOrEqual(100)
  })
  it('빈 방도 터지지 않는다', () => {
    expect(estimatePlanPosition({ points: [] }, 0.3, 0.3)).toEqual({ x: 0, y: 0 })
  })
})

describe('pickCandidates', () => {
  const products = [
    product('a', 'lighting', 10_000),
    product('b', 'lighting', 50_000),
    product('c', 'lighting', 90_000),
    product('d', 'lighting', 300_000),
    product('e', 'lighting', 1_000_000),
    product('u', 'lighting', 50_000, 'user'),
    product('s', 'switch', 20_000),
  ]
  it('중간 가격에 가까운 seed 3개', () => {
    expect(pickCandidates(products, 'lighting')).toEqual(['c', 'b', 'a'])
  })
  it('없는 카테고리는 빈 배열', () => {
    expect(pickCandidates(products, 'sofa')).toEqual([])
  })
})

describe('spotsFromAnalysis / applyAnalysis', () => {
  const products = [product('l1', 'lighting', 30_000), product('l2', 'lighting', 80_000), product('b1', 'blind', 200_000)]
  let n = 0
  const makeId = () => `s${++n}`

  it('고른 제안만 자리로, 앵커·후보 포함', () => {
    n = 0
    const spots = spotsFromAnalysis(analysis, room, 'p1', [2, 0, 0, 9], products, makeId)
    expect(spots.map((s) => s.name)).toEqual(['메인 조명', '창 블라인드'])
    expect(spots[0]).toMatchObject({ id: 's1', roomId: 'r1', status: 'idea', mount: 'ceiling', elevation: 225, quantity: 1 })
    expect(spots[0].anchors).toEqual([{ photoId: 'p1', u: 0.5, v: 0.1 }])
    expect(spots[0].candidates).toEqual(['l1', 'l2'])
    expect(spots[1].candidates).toEqual(['b1'])
    expect(spots[1].notes).toBe('남향 큰 창')
  })

  it('집에 반영하고 방 종류를 바꾼다', () => {
    const analysisBed: PhotoAnalysis = { ...analysis, roomKind: 'bedroom' }
    const home = {
      rooms: [structuredClone(room)],
      spots: [],
      products: [],
      photos: [{ id: 'p1', blobKey: 'photo-blob:p1', name: 'a', width: 10, height: 10, addedAt: '', analysis: analysisBed }],
    } as unknown as Home
    const ids = applyAnalysis(home, { photoId: 'p1', roomId: 'r1', indices: [0, 1], setRoomKind: true, products, makeId })
    expect(ids).toHaveLength(2)
    expect(home.spots).toHaveLength(2)
    expect(home.rooms[0].kind).toBe('bedroom')
    expect(home.photos[0].roomId).toBe('r1')
  })

  it('방이 없으면 아무것도 하지 않는다', () => {
    const home = { rooms: [], spots: [], products: [], photos: [{ id: 'p1', analysis }] } as unknown as Home
    expect(applyAnalysis(home, { photoId: 'p1', indices: [0] })).toEqual([])
    expect(home.spots).toEqual([])
  })
})

describe('roomFromAnalysis', () => {
  it('기존 방 오른쪽에 추정 크기로', () => {
    const r = roomFromAnalysis({ rooms: [room] }, analysis, '새 방', () => 'rn')
    expect(r.points[0]).toEqual({ x: 660, y: 100 })
    expect(r.points[2]).toEqual({ x: 660 + 512, y: 100 + 2000 })
    expect(r.ceilingHeight).toBe(180)
    expect(r.kind).toBe('living')
  })
  it('빈 집이면 원점에서', () => {
    const r = roomFromAnalysis({ rooms: [] }, { ...analysis, estimatedSize: undefined }, '방', () => 'rn')
    expect(r.points[0]).toEqual({ x: 0, y: 0 })
    expect(r.points[2]).toEqual({ x: 360, y: 360 })
  })
})

describe('describeAiError', () => {
  const headers = new Headers()
  it('인증 오류', () => {
    const e = new Anthropic.AuthenticationError(401, { type: 'error' }, 'invalid x-api-key', headers)
    expect(describeAiError(e, Anthropic).message).toContain('API 키를 확인하세요')
  })
  it('요청 과다', () => {
    const e = new Anthropic.RateLimitError(429, { type: 'error' }, 'rate', headers)
    expect(describeAiError(e, Anthropic).message).toContain('요청이 너무 많아요')
  })
  it('연결 실패', () => {
    expect(describeAiError(new Anthropic.APIConnectionError({ message: 'x' }), Anthropic).message).toContain('연결하지 못했어요')
  })
  it('취소는 AbortError', () => {
    expect(describeAiError(new Anthropic.APIUserAbortError(), Anthropic).name).toBe('AbortError')
  })
})

describe('buildUserPrompt', () => {
  it('방 힌트를 넣는다', () => {
    expect(buildUserPrompt({ name: 'IMG_1', width: 2400, height: 1800 }, '거실 (거실)')).toContain('사용자가 지정한 공간: 거실 (거실)')
  })
})
