import type { Id, Opening, OpeningKind, ProductCategory, Room, Spot, Vec2 } from '../../types.ts'
import { useStore } from '../../store.ts'
import { record } from './history.ts'
import { OPENING_DEFAULTS, newSpotDraft } from './constants.ts'
import { clampOpeningOffset, normalizeDeg, toClockwise, translatePoints, type EdgeHit } from './geometry.ts'
import { edge } from '../../lib/util.ts'

/** 평면도에서 스토어를 바꾸는 동작. 모두 record로 감싸 실제로 바뀐 것만 되돌리기 이력에 남긴다. */

const S = () => useStore.getState()

export function createRoom(points: Vec2[]): Id {
  const id = record(() => {
    const rooms = S().home.rooms
    let n = rooms.length + 1
    while (rooms.some((r) => r.name === `방 ${n}`)) n++
    return S().addRoom({ name: `방 ${n}`, kind: 'other', points: toClockwise(points), ceilingHeight: 230, finishes: {} })
  })
  S().select({ roomId: id })
  return id
}

export function updateRoom(id: Id, patch: Partial<Room>, coalesceKey?: string) {
  record(() => S().updateRoom(id, patch), coalesceKey)
}

export function setRoomPoints(id: Id, points: Vec2[]) {
  // 꼭짓점이 바뀌어 변 길이가 줄면 그 위 개구부가 변 밖으로 나가지 않게 잡아 준다
  record(() =>
    S().mutate((d) => {
      const r = d.rooms.find((x) => x.id === id)
      if (!r) return
      r.points = points
      for (const o of d.openings) {
        if (o.roomId !== id) continue
        if (o.edgeIndex >= points.length) o.edgeIndex = points.length - 1
        const len = edge(points, o.edgeIndex).length
        o.offset = clampOpeningOffset(o.offset, o.width, len)
      }
    }),
  )
}

/** 방을 통째로 옮긴다. 그 방의 자리도 같이 */
export function moveRoom(id: Id, dx: number, dy: number) {
  if (!dx && !dy) return
  record(() =>
    S().mutate((d) => {
      const r = d.rooms.find((x) => x.id === id)
      if (!r) return
      r.points = translatePoints(r.points, dx, dy)
      for (const s of d.spots) if (s.roomId === id) s.position = { x: s.position.x + dx, y: s.position.y + dy }
    }),
  )
}

export function deleteRoom(id: Id) {
  record(() => S().removeRoom(id))
}

export function addOpening(kind: OpeningKind, hit: EdgeHit): Id | undefined {
  const def = OPENING_DEFAULTS[kind]
  const width = Math.min(def.width, Math.max(40, Math.floor(hit.length - 10)))
  if (hit.length < 45) return undefined
  return record(() =>
    S().addOpening({
      kind,
      roomId: hit.roomId,
      edgeIndex: hit.edgeIndex,
      offset: clampOpeningOffset(Math.round(hit.offset), width, hit.length),
      width,
      height: def.height,
      sill: def.sill,
    }),
  )
}

export function updateOpening(id: Id, patch: Partial<Opening>, coalesceKey?: string) {
  record(() => S().updateOpening(id, patch), coalesceKey)
}

export function deleteOpening(id: Id) {
  record(() => S().removeOpening(id))
}

export function createSpot(category: ProductCategory, room: Room, position: Vec2): Id {
  const id = record(() => S().addSpot(newSpotDraft(category, room, position)))
  S().select({ roomId: room.id, spotId: id })
  return id
}

export function updateSpot(id: Id, patch: Partial<Spot>, coalesceKey?: string) {
  record(() => S().updateSpot(id, patch), coalesceKey)
}

export function rotateSpot(id: Id, delta: number) {
  const s = S().home.spots.find((x) => x.id === id)
  if (!s) return
  updateSpot(id, { rotation: normalizeDeg(s.rotation + delta) }, `rot:${id}`)
}

export function deleteSpot(id: Id) {
  record(() => S().removeSpot(id))
}
