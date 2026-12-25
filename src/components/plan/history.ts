import { create } from 'zustand'
import type { Automation, Home, Id, Opening, Photo, Room, Scene, Spot } from '../../types.ts'
import { DISABLED_BY_PRUNE_NOTE, productById, useStore } from '../../store.ts'

/**
 * 평면도 되돌리기. 집 전체를 스냅숏으로 들지 않고, 평면 동작 하나가 실제로 바꾼 엔티티만
 * 바뀌기 전/후 값으로 기록한다(삭제 때 함께 정리된 자동화·장면·사진 연결 포함).
 * 되돌릴 때는 지금 집에 거꾸로 적용하되, 그 사이 다른 화면에서 고친 필드는 건드리지 않는다.
 * immer가 상태를 얼려 두므로 엔티티 참조를 복사 없이 들고 있어도 안전하다.
 */

const COLLECTIONS = ['rooms', 'openings', 'spots', 'photos', 'scenes', 'automations'] as const
type Coll = (typeof COLLECTIONS)[number]
type EntityOf = { rooms: Room; openings: Opening; spots: Spot; photos: Photo; scenes: Scene; automations: Automation }
type Entity = EntityOf[Coll]

/** before만 있으면 동작이 지운 것, after만 있으면 만든 것, 둘 다 있으면 고친 것 */
export interface EntityChange<T> {
  id: Id
  /** 지운 것을 되살릴 때 원래 자리 */
  index: number
  before?: T
  after?: T
}

export type PlanChange = { [K in Coll]?: EntityChange<EntityOf[K]>[] }

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]))
  const ra = a as Record<string, unknown>
  const rb = b as Record<string, unknown>
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)])
  for (const k of keys) if (!deepEqual(ra[k], rb[k])) return false
  return true
}

const isEmptyChange = (c: PlanChange) => COLLECTIONS.every((k) => !c[k]?.length)

/** 동작 전후 집을 비교해 바뀐 엔티티만 뽑는다. 바뀐 게 없으면 undefined */
export function diffPlan(before: Home, after: Home): PlanChange | undefined {
  const out: PlanChange = {}
  for (const c of COLLECTIONS) {
    const prev = before[c] as Entity[]
    const next = after[c] as Entity[]
    if (prev === next) continue
    const list: EntityChange<Entity>[] = []
    const nextById = new Map(next.map((e, i) => [e.id, { e, i }]))
    const prevIds = new Set<Id>()
    prev.forEach((b, i) => {
      prevIds.add(b.id)
      const n = nextById.get(b.id)
      if (!n) list.push({ id: b.id, index: i, before: b })
      else if (n.e !== b && !deepEqual(n.e, b)) list.push({ id: b.id, index: n.i, before: b, after: n.e })
    })
    next.forEach((a, i) => {
      if (!prevIds.has(a.id)) list.push({ id: a.id, index: i, after: a })
    })
    if (list.length) (out as Record<Coll, EntityChange<Entity>[]>)[c] = list
  }
  return isEmptyChange(out) ? undefined : out
}

/** 연달아 일어난 두 변경을 하나로: 엔티티마다 처음의 before와 나중의 after */
export function composeChange(first: PlanChange, second: PlanChange): PlanChange | undefined {
  const out: PlanChange = {}
  for (const c of COLLECTIONS) {
    const a = (first[c] ?? []) as EntityChange<Entity>[]
    const b = (second[c] ?? []) as EntityChange<Entity>[]
    if (!a.length && !b.length) continue
    const merged = new Map<Id, EntityChange<Entity>>()
    for (const x of a) merged.set(x.id, x)
    for (const y of b) {
      const x = merged.get(y.id)
      merged.set(y.id, x ? { id: y.id, index: x.before ? x.index : y.index, before: x.before, after: y.after } : y)
    }
    const list = [...merged.values()].filter((x) => (x.before || x.after) && !(x.before && x.after && deepEqual(x.before, x.after)))
    if (list.length) (out as Record<Coll, EntityChange<Entity>[]>)[c] = list
  }
  return isEmptyChange(out) ? undefined : out
}

// ───── 거꾸로 적용 ─────

/** 지금 집에 넣어도 되는 모양으로 다듬는다. 넣으면 안 되면 undefined */
function sanitize(c: Coll, e: Entity, h: Home): Entity | undefined {
  const roomOk = (id: Id | undefined) => !!id && h.rooms.some((r) => r.id === id)
  const spotOk = (id: Id) => h.spots.some((s) => s.id === id)
  switch (c) {
    case 'rooms': {
      const r = e as Room
      const finishes = { ...r.finishes }
      for (const k of ['floor', 'walls', 'ceiling'] as const) if (finishes[k] && !productById(h, finishes[k])) delete finishes[k]
      return { ...r, finishes }
    }
    case 'openings': {
      const o = e as Opening
      const room = h.rooms.find((r) => r.id === o.roomId)
      if (!room) return undefined
      return o.edgeIndex < room.points.length ? o : { ...o, edgeIndex: room.points.length - 1 }
    }
    case 'spots': {
      const s = e as Spot
      if (!roomOk(s.roomId)) return undefined
      return {
        ...s,
        candidates: s.candidates.filter((id) => !!productById(h, id)),
        chosenProductId: s.chosenProductId && productById(h, s.chosenProductId) ? s.chosenProductId : undefined,
        anchors: s.anchors.filter((a) => h.photos.some((p) => p.id === a.photoId)),
      }
    }
    case 'photos': {
      const p = e as Photo
      return p.roomId && !roomOk(p.roomId) ? { ...p, roomId: undefined } : p
    }
    case 'scenes': {
      const sc = e as Scene
      return { ...sc, states: sc.states.filter((x) => spotOk(x.spotId)) }
    }
    case 'automations': {
      const a = e as Automation
      if (a.trigger.type === 'device' && !spotOk(a.trigger.spotId)) return undefined
      const conditions = a.conditions.filter((x) => x.type !== 'device' || spotOk(x.spotId))
      const actions = a.actions.filter((x) => (x.type === 'set' ? spotOk(x.spotId) : x.type === 'scene' ? h.scenes.some((s) => s.id === x.sceneId) : true))
      // 조건이 빠지거나 동작이 다 빠지면 더 넓게 동작하지 않도록 끈다
      if (conditions.length < a.conditions.length || (a.actions.length > 0 && !actions.length)) {
        return { ...a, conditions, actions, enabled: false, name: a.name.endsWith(DISABLED_BY_PRUNE_NOTE) ? a.name : a.name + DISABLED_BY_PRUNE_NOTE }
      }
      return { ...a, conditions, actions }
    }
  }
}

/** 지금 다른 것이 이 엔티티를 가리키면 지우지 않는다(다른 화면에서 만든 연결을 깨지 않으려고) */
function isReferenced(c: Coll, id: Id, h: Home): boolean {
  switch (c) {
    case 'rooms':
      return h.spots.some((s) => s.roomId === id) || h.openings.some((o) => o.roomId === id) || h.photos.some((p) => p.roomId === id)
    case 'spots':
      return (
        h.scenes.some((sc) => sc.states.some((x) => x.spotId === id)) ||
        h.automations.some(
          (a) =>
            (a.trigger.type === 'device' && a.trigger.spotId === id) ||
            a.conditions.some((x) => x.type === 'device' && x.spotId === id) ||
            a.actions.some((x) => x.type === 'set' && x.spotId === id),
        )
      )
    case 'scenes':
      return h.automations.some((a) => a.actions.some((x) => x.type === 'scene' && x.sceneId === id))
    default:
      return false
  }
}

const ADD_ORDER: Coll[] = ['rooms', 'openings', 'spots', 'photos', 'scenes', 'automations']
const REMOVE_ORDER: Coll[] = [...ADD_ORDER].reverse()

/**
 * change를 거꾸로(after → before) 지금 집(immer draft)에 적용한다.
 * - 고친 필드는 지금 값이 기록된 after와 같을 때만 before로 돌린다(그 사이 다른 데서 고쳤으면 건너뜀)
 * - 이미 없어진 엔티티는 건너뛰고, 이미 있는 id는 다시 만들지 않는다
 * - 되살리는 엔티티는 그 사이 지워진 제품·사진·자리 참조를 걸러 낸다
 */
export function revertChange(d: Home, change: PlanChange): void {
  const list = (c: Coll) => (change[c] ?? []) as EntityChange<Entity>[]
  const arr = (c: Coll) => d[c] as Entity[]

  // 1) 동작이 지운 것을 되살린다 (부모 → 자식 순)
  for (const c of ADD_ORDER) {
    for (const x of list(c)) {
      if (!x.before || x.after) continue
      if (arr(c).some((e) => e.id === x.id)) continue
      const e = sanitize(c, x.before, d)
      if (e) arr(c).splice(Math.min(x.index, arr(c).length), 0, e)
    }
  }
  // 2) 고친 필드를 되돌린다
  for (const c of ADD_ORDER) {
    for (const x of list(c)) {
      if (!x.before || !x.after) continue
      const cur = arr(c).find((e) => e.id === x.id) as Record<string, unknown> | undefined
      if (!cur) continue
      const before = x.before as unknown as Record<string, unknown>
      const after = x.after as unknown as Record<string, unknown>
      for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (k === 'id' || deepEqual(before[k], after[k]) || !deepEqual(cur[k], after[k])) continue
        const candidate = { ...(cur as object), [k]: before[k] } as Record<string, unknown>
        const fixed = sanitize(c, candidate as unknown as Entity, d) as Record<string, unknown> | undefined
        if (!fixed) continue
        if (fixed[k] === undefined) delete cur[k]
        else cur[k] = fixed[k]
        // 참조가 빠져 자동화를 껐다면 그 표시도 함께
        if (c === 'automations' && fixed.enabled !== candidate.enabled) {
          cur.enabled = fixed.enabled
          cur.name = fixed.name
        }
      }
    }
  }
  // 3) 동작이 만든 것을 지운다 (자식 → 부모 순)
  for (const c of REMOVE_ORDER) {
    for (const x of list(c)) {
      if (x.before || !x.after) continue
      const i = arr(c).findIndex((e) => e.id === x.id)
      if (i < 0 || isReferenced(c, x.id, d)) continue
      arr(c).splice(i, 1)
    }
  }
}

// ───── 이력 ─────

export interface HistoryState {
  past: PlanChange[]
  future: PlanChange[]
  /** 연속 입력(이름 타이핑 등)을 한 단계로 묶기 위한 마지막 키와 시각 */
  lastKey?: string
  lastAt: number
}

export const HISTORY_LIMIT = 100
const COALESCE_MS = 1000

export const emptyHistory = (): HistoryState => ({ past: [], future: [], lastAt: 0 })

/** 동작 하나의 변경을 쌓는다. 같은 key가 짧은 간격으로 반복되면 앞 단계와 합친다 */
export function pushHistory(h: HistoryState, change: PlanChange, key: string | undefined, now: number, limit = HISTORY_LIMIT): HistoryState {
  if (key && key === h.lastKey && now - h.lastAt < COALESCE_MS && h.past.length) {
    const merged = composeChange(h.past[h.past.length - 1], change)
    const past = merged ? [...h.past.slice(0, -1), merged] : h.past.slice(0, -1)
    return { past, future: [], lastKey: key, lastAt: now }
  }
  const past = [...h.past, change]
  if (past.length > limit) past.splice(0, past.length - limit)
  return { past, future: [], lastKey: key, lastAt: now }
}

// ───── 훅 ─────

interface PlanHistoryStore extends HistoryState {
  /** 이 이력이 쌓인 집의 세대(store.homeGeneration) */
  generation?: number
}

export const usePlanHistory = create<PlanHistoryStore>()(() => emptyHistory())

/** 집이 통째로 바뀌면(데모 불러오기·가져오기·초기화) 이력은 의미가 없으니 비운다. id가 같아도 마찬가지 */
function syncGeneration() {
  const gen = useStore.getState().homeGeneration
  if (usePlanHistory.getState().generation !== gen) usePlanHistory.setState({ ...emptyHistory(), lastKey: undefined, generation: gen })
}

/** 평면을 바꾸는 동작을 감싸 실제로 바뀐 것만 이력에 남긴다 */
export function record<T>(fn: () => T, key?: string): T {
  syncGeneration()
  const before = useStore.getState().home
  const out = fn()
  const change = diffPlan(before, useStore.getState().home)
  if (change) usePlanHistory.setState((h) => pushHistory(h, change, key, Date.now()))
  return out
}

/** change를 거꾸로 적용하고, 실제로 일어난 변경(반대 방향 이력용)을 돌려준다 */
function apply(change: PlanChange): PlanChange | undefined {
  const before = useStore.getState().home
  useStore.getState().mutate((d) => revertChange(d, change))
  const inverse = diffPlan(before, useStore.getState().home)
  // 사라진 대상을 가리키는 선택은 푼다
  const { selection, select, home } = useStore.getState()
  const roomOk = !selection.roomId || home.rooms.some((r) => r.id === selection.roomId)
  const spotOk = !selection.spotId || home.spots.some((s) => s.id === selection.spotId)
  if (!roomOk || !spotOk) select({ photoId: selection.photoId, roomId: roomOk ? selection.roomId : undefined, spotId: spotOk ? selection.spotId : undefined })
  return inverse
}

export function undo(): boolean {
  syncGeneration()
  const h = usePlanHistory.getState()
  const change = h.past[h.past.length - 1]
  if (!change) return false
  const inverse = apply(change)
  usePlanHistory.setState({ past: h.past.slice(0, -1), future: inverse ? [inverse, ...h.future] : h.future, lastKey: undefined, lastAt: 0 })
  return true
}

export function redo(): boolean {
  syncGeneration()
  const h = usePlanHistory.getState()
  const [change, ...future] = h.future
  if (!change) return false
  const inverse = apply(change)
  usePlanHistory.setState({ past: inverse ? [...h.past, inverse] : h.past, future, lastKey: undefined, lastAt: 0 })
  return true
}
