import { beforeEach, describe, expect, it } from 'vitest'
import type { Automation, Home, Room, Spot } from '../../types.ts'
import { DISABLED_BY_PRUNE_NOTE, createEmptyHome, useStore } from '../../store.ts'
import { composeChange, diffPlan, emptyHistory, pushHistory, redo, undo, usePlanHistory, type PlanChange } from './history.ts'
import * as act from './actions.ts'

const change = (n: number): PlanChange => ({ rooms: [{ id: `r${n}`, index: 0, after: { id: `r${n}` } as Room }] })

describe('평면도 되돌리기 이력 (순수)', () => {
  it('새 변경은 redo를 비운다', () => {
    const h = pushHistory({ ...emptyHistory(), future: [change(9)] }, change(0), undefined, 0)
    expect(h.past).toHaveLength(1)
    expect(h.future).toHaveLength(0)
  })

  it('최대 단계 수를 넘으면 오래된 것부터 버린다', () => {
    let h = emptyHistory()
    for (let i = 0; i < 120; i++) h = pushHistory(h, change(i), undefined, i * 10_000)
    expect(h.past).toHaveLength(100)
    expect(h.past[0].rooms?.[0].id).toBe('r20')
  })

  it('같은 key를 연달아 쓰면 한 단계로 합친다', () => {
    let h = emptyHistory()
    h = pushHistory(h, change(0), 'name', 0)
    h = pushHistory(h, change(1), 'name', 300)
    h = pushHistory(h, change(2), 'name', 900)
    expect(h.past).toHaveLength(1)
    expect(h.past[0].rooms?.map((x) => x.id)).toEqual(['r0', 'r1', 'r2'])
    h = pushHistory(h, change(3), 'name', 5000)
    expect(h.past).toHaveLength(2)
    h = pushHistory(h, change(4), 'kind', 5100)
    expect(h.past).toHaveLength(3)
  })

  it('diff는 바뀐 엔티티만, 합치면 처음 before와 마지막 after', () => {
    const a = createEmptyHome()
    a.rooms = [{ id: 'r1', name: 'A', kind: 'other', points: [], ceilingHeight: 230, finishes: {} }]
    const b: Home = { ...a, rooms: [{ ...a.rooms[0], name: 'B' }] }
    const c: Home = { ...b, rooms: [{ ...b.rooms[0], name: 'C' }] }
    expect(diffPlan(a, a)).toBeUndefined()
    const ab = diffPlan(a, b)!
    expect(ab.rooms).toHaveLength(1)
    expect(ab.spots).toBeUndefined()
    const ac = composeChange(ab, diffPlan(b, c)!)!
    expect(ac.rooms?.[0].before?.name).toBe('A')
    expect(ac.rooms?.[0].after?.name).toBe('C')
    // A → B → A 는 변경 없음
    expect(composeChange(ab, diffPlan(b, a)!)).toBeUndefined()
  })
})

// ───── 스토어와 함께 ─────

const S = () => useStore.getState()
const sq = (x: number) => [
  { x, y: 0 },
  { x: x + 300, y: 0 },
  { x: x + 300, y: 300 },
  { x, y: 300 },
]
const spotDraft = (roomId: string, name: string): Omit<Spot, 'id'> => ({
  roomId,
  name,
  category: 'lighting',
  position: { x: 100, y: 100 },
  rotation: 0,
  elevation: 0,
  mount: 'ceiling',
  candidates: [],
  quantity: 1,
  anchors: [],
  status: 'idea',
})

describe('평면도 되돌리기 (스토어)', () => {
  beforeEach(() => {
    S().resetEmpty()
    usePlanHistory.setState({ ...emptyHistory(), generation: undefined })
  })

  it('다른 화면에서 고친 자리 정보는 되돌리지 않는다', () => {
    const roomId = act.createRoom(sq(0))
    const spotId = S().addSpot(spotDraft(roomId, '조명'))
    act.updateSpot(spotId, { position: { x: 200, y: 200 } })
    // 다른 화면: 제품 고르기·상태 바꾸기, AI 분석이 자리를 더함
    S().addProduct({ id: 'p1', name: 'P', category: 'lighting', brand: 'b', price: 1 } as never)
    S().updateSpot(spotId, { chosenProductId: 'p1', status: 'decided' })
    const aiSpot = S().addSpot(spotDraft(roomId, 'AI 자리'))

    expect(undo()).toBe(true)
    const sp = S().home.spots.find((s) => s.id === spotId)!
    expect(sp.position).toEqual({ x: 100, y: 100 })
    expect(sp.chosenProductId).toBe('p1')
    expect(sp.status).toBe('decided')
    expect(S().home.spots.some((s) => s.id === aiSpot)).toBe(true)

    expect(redo()).toBe(true)
    expect(S().home.spots.find((s) => s.id === spotId)!.position).toEqual({ x: 200, y: 200 })
    expect(S().home.spots.find((s) => s.id === spotId)!.chosenProductId).toBe('p1')
  })

  it('그 사이 같은 필드를 다른 데서 바꿨으면 그 필드는 건너뛴다', () => {
    const roomId = act.createRoom(sq(0))
    act.updateRoom(roomId, { name: '거실' })
    S().updateRoom(roomId, { name: 'AI가 붙인 이름' })
    undo()
    expect(S().home.rooms[0].name).toBe('AI가 붙인 이름')
  })

  it('방 만들기를 되돌려도 다른 데서 그 방에 넣은 자리는 지우지 않는다', () => {
    const roomId = act.createRoom(sq(0))
    S().addSpot(spotDraft(roomId, 'AI 자리'))
    undo()
    expect(S().home.rooms).toHaveLength(1)
    expect(S().home.spots).toHaveLength(1)
  })

  it('자리 삭제를 되돌리면 정리된 자동화·장면도 돌아온다', () => {
    const roomId = act.createRoom(sq(0))
    const sensor = S().addSpot(spotDraft(roomId, '센서'))
    const light = S().addSpot(spotDraft(roomId, '조명'))
    const trig: Automation = { id: 'a1', name: '현관 자동 조명', enabled: true, trigger: { type: 'device', spotId: sensor, capability: 'motion', op: 'eq', value: true }, conditions: [], actions: [{ type: 'set', spotId: light, capability: 'onoff', value: true }] }
    const guarded: Automation = { id: 'a2', name: '난방', enabled: true, trigger: { type: 'manual' }, conditions: [{ type: 'device', spotId: sensor, capability: 'motion', op: 'eq', value: false }], actions: [{ type: 'notify', message: 'hi' }] }
    S().upsertAutomation(trig)
    S().upsertAutomation(guarded)
    S().upsertScene({ id: 'sc1', name: '외출', states: [{ spotId: sensor, capability: 'onoff', value: false }] })

    act.deleteSpot(sensor)
    expect(S().home.automations.map((a) => a.id)).toEqual(['a2'])
    expect(S().home.automations[0].enabled).toBe(false)
    expect(S().home.scenes[0].states).toHaveLength(0)

    undo()
    expect(S().home.spots.some((s) => s.id === sensor)).toBe(true)
    expect(S().home.automations.map((a) => a.id).sort()).toEqual(['a1', 'a2'])
    const a2 = S().home.automations.find((a) => a.id === 'a2')!
    expect(a2.enabled).toBe(true)
    expect(a2.name).toBe('난방')
    expect(a2.conditions).toHaveLength(1)
    expect(S().home.scenes[0].states).toHaveLength(1)

    redo()
    expect(S().home.spots.some((s) => s.id === sensor)).toBe(false)
    expect(S().home.automations.map((a) => a.id)).toEqual(['a2'])
  })

  it('방 삭제를 되돌리면 그 사이 지운 제품 참조는 빼고 되살린다', () => {
    const roomId = act.createRoom(sq(0))
    S().addProduct({ id: 'p1', name: 'P', category: 'lighting', brand: 'b', price: 1 } as never)
    S().addSpot({ ...spotDraft(roomId, '조명'), candidates: ['p1'], chosenProductId: 'p1' })
    act.deleteRoom(roomId)
    S().removeProduct('p1')
    undo()
    expect(S().home.rooms).toHaveLength(1)
    expect(S().home.spots[0].candidates).toEqual([])
    expect(S().home.spots[0].chosenProductId).toBeUndefined()
  })

  it('집을 통째로 바꾸면 id가 같아도 이력을 비운다', () => {
    S().loadDemo()
    act.createRoom(sq(5000))
    act.createRoom(sq(6000))
    const before = S().home.rooms.length
    S().loadDemo()
    expect(S().home.id).toBe('home_demo')
    expect(undo()).toBe(false)
    expect(S().home.rooms.length).toBe(before - 2)
  })
})

describe('pruneSpotRefs', () => {
  beforeEach(() => S().resetEmpty())

  it('조건이나 모든 동작이 빠진 자동화는 끄고 이름에 표시한다', () => {
    const roomId = S().addRoom({ name: '방', kind: 'other', points: sq(0), ceilingHeight: 230, finishes: {} })
    const w = S().addSpot(spotDraft(roomId, '창문 센서'))
    const h = S().addSpot(spotDraft(roomId, '히터'))
    S().upsertAutomation({ id: 'g', name: '난방', enabled: true, trigger: { type: 'manual' }, conditions: [{ type: 'device', spotId: w, capability: 'contact', op: 'eq', value: false }], actions: [{ type: 'set', spotId: h, capability: 'onoff', value: true }] })
    S().upsertAutomation({ id: 'x', name: '켜기', enabled: true, trigger: { type: 'manual' }, conditions: [], actions: [{ type: 'set', spotId: h, capability: 'onoff', value: true }] })
    S().upsertAutomation({ id: 'ok', name: '알림', enabled: true, trigger: { type: 'manual' }, conditions: [], actions: [{ type: 'notify', message: 'm' }] })
    S().removeSpot(w)
    const g = S().home.automations.find((a) => a.id === 'g')!
    expect(g.enabled).toBe(false)
    expect(g.name).toBe('난방' + DISABLED_BY_PRUNE_NOTE)
    S().removeSpot(h)
    const x = S().home.automations.find((a) => a.id === 'x')!
    expect(x.enabled).toBe(false)
    expect(x.actions).toHaveLength(0)
    expect(S().home.automations.find((a) => a.id === 'g')!.name).toBe('난방' + DISABLED_BY_PRUNE_NOTE)
    expect(S().home.automations.find((a) => a.id === 'ok')!.enabled).toBe(true)
  })
})
