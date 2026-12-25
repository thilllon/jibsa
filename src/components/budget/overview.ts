import type { Home, Room } from '../../types.ts'
import type { Selection } from '../../store.ts'
import { productById } from '../../store.ts'
import { ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { formatManwon } from '../../lib/util.ts'
import type { UndecidedSpot } from '../../engine/bom.ts'

/** 한눈에 화면 계산 (순수 함수) */

export interface RoomProgress {
  room: Room
  spots: number
  decided: number
  /** 0~1, 자리가 없으면 null */
  share: number | null
  finishes: number
  photos: number
  cost: number
}

export function roomName(r: Room): string {
  return r.name || ROOM_KIND_LABEL[r.kind]
}

export function roomProgress(home: Home, byRoom: Record<string, number>): RoomProgress[] {
  return home.rooms.map((room) => {
    const spots = home.spots.filter((s) => s.roomId === room.id)
    const decided = spots.filter((s) => productById(home, s.chosenProductId)).length
    return {
      room,
      spots: spots.length,
      decided,
      share: spots.length ? decided / spots.length : null,
      finishes: (['floor', 'walls', 'ceiling'] as const).filter((k) => productById(home, room.finishes[k])).length,
      photos: home.photos.filter((p) => p.roomId === room.id).length,
      cost: byRoom[room.id] ?? 0,
    }
  })
}

export function iotDeviceCount(home: Home): number {
  return home.spots.reduce((n, s) => n + (productById(home, s.chosenProductId)?.iot ? Math.max(1, s.quantity) : 0), 0)
}

export interface NextStep {
  id: string
  tone: 'brick' | 'oak' | 'volt' | 'neutral'
  title: string
  detail?: string
  path: string
  select?: Selection
  cta: string
}

/** 바닥·벽 마감이 필요한 방 (발코니·다용도실은 선택 사항이라 뺀다) */
const FINISH_OPTIONAL = new Set<Room['kind']>(['balcony', 'utility'])

export function nextSteps(
  home: Home,
  opts: { undecided: UndecidedSpot[]; networkIssues: number; expected: number; hasTasks: boolean },
): NextStep[] {
  const out: NextStep[] = []
  if (!home.rooms.length) {
    out.push({ id: 'plan', tone: 'brick', title: '평면도에 방을 그려 주세요', detail: '방이 있어야 면적·자재량·공정을 계산할 수 있어요.', path: '/app/plan', cta: '평면도' })
  }
  if (!home.photos.length) {
    out.push({ id: 'photos', tone: 'oak', title: '집 사진을 올려 주세요', detail: '방마다 네 귀퉁이에서 한 장씩 찍으면 좋아요.', path: '/app/photos', cta: '사진' })
  } else {
    const noPhoto = home.rooms.filter((r) => !home.photos.some((p) => p.roomId === r.id))
    if (noPhoto.length) {
      out.push({
        id: 'room-photos',
        tone: 'oak',
        title: `사진 없는 방 ${noPhoto.length}곳`,
        detail: noPhoto.slice(0, 4).map(roomName).join(', ') + (noPhoto.length > 4 ? ' …' : ''),
        path: '/app/photos',
        cta: '사진',
      })
    }
  }

  // 후보가 있는데 아직 못 고른 자리: 후보 많은 순 → 금액 큰 순
  const deciding = opts.undecided
    .filter((u) => u.candidateCount > 0)
    .sort((a, b) => b.candidateCount - a.candidateCount || b.median - a.median)
    .slice(0, 5)
  const roomById = new Map(home.rooms.map((r) => [r.id, r]))
  for (const u of deciding) {
    const r = roomById.get(u.spot.roomId)
    out.push({
      id: `spot:${u.spot.id}`,
      tone: 'volt',
      title: `${r ? roomName(r) + ' · ' : ''}${u.spot.name}`,
      detail: `후보 ${u.candidateCount}개 비교 중${u.candidateCount > 1 ? ` · ${formatManwon(u.min)}~${formatManwon(u.max)}` : ''}`,
      path: '/app/spots',
      select: { roomId: u.spot.roomId, spotId: u.spot.id },
      cta: '고르기',
    })
  }

  const empty = opts.undecided.filter((u) => u.candidateCount === 0).length
  if (empty) {
    out.push({ id: 'no-candidates', tone: 'neutral', title: `후보가 없는 자리 ${empty}곳`, detail: '카탈로그에서 후보 제품을 담아 주세요.', path: '/app/catalog', cta: '카탈로그' })
  }

  const noFinish = home.rooms.filter((r) => !FINISH_OPTIONAL.has(r.kind) && !productById(home, r.finishes.floor) && !productById(home, r.finishes.walls))
  if (noFinish.length) {
    out.push({
      id: 'finishes',
      tone: 'oak',
      title: `마감재를 안 정한 방 ${noFinish.length}곳`,
      detail: noFinish.slice(0, 4).map(roomName).join(', ') + (noFinish.length > 4 ? ' …' : ''),
      path: '/app/plan',
      select: { roomId: noFinish[0].id },
      cta: '평면도',
    })
  }

  if (opts.networkIssues > 0) {
    out.push({ id: 'network', tone: 'brick', title: `IoT 네트워크 점검 ${opts.networkIssues}건`, detail: '허브·중성선·Wi-Fi 커버리지 등을 확인하세요.', path: '/app/iot', cta: 'IoT' })
  }
  const budget = home.settings.budget
  if (budget > 0 && opts.expected > budget) {
    out.push({ id: 'budget', tone: 'brick', title: `예산을 ${formatManwon(opts.expected - budget)} 넘었어요`, detail: '견적 화면에서 가격대 시뮬레이션을 해 보세요.', path: '/app/budget', cta: '견적' })
  }
  if (opts.hasTasks && !home.settings.startDate) {
    out.push({ id: 'start', tone: 'neutral', title: '공사 시작일을 정해 주세요', detail: '공휴일을 피해 입주일을 계산해 드려요.', path: '/app/schedule', cta: '공정표' })
  }
  return out
}

/** 결정률 → 색 (0: oak-soft, 1: leaf). 자리가 없으면 sunken */
export function progressFill(share: number | null): string {
  if (share === null) return '#ebe6db'
  // oak-soft(246,228,200) → leaf(79,138,60)
  const mix = (a: number, b: number) => Math.round(a + (b - a) * share)
  return `rgb(${mix(246, 79)} ${mix(228, 138)} ${mix(200, 60)})`
}
