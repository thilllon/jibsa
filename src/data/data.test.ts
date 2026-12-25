import { describe, expect, it } from 'vitest'
import type { Capability, Product, ProductCategory, Spot } from '../types.ts'
import { CATEGORY_INFO } from '../lib/labels.ts'
import { bounds, edge, pointInPolygon } from '../lib/util.ts'
import { SEED_PRODUCTS } from './catalog.ts'
import { createDemoHome, DEMO_PHOTO_ANCHORS } from './demo.ts'

const home = createDemoHome()
const byId = new Map(SEED_PRODUCTS.map((p) => [p.id, p]))
const spotById = new Map(home.spots.map((s) => [s.id, s]))
const roomById = new Map(home.rooms.map((r) => [r.id, r]))
const ALL_CATEGORIES = Object.keys(CATEGORY_INFO) as ProductCategory[]
const IOT_CATEGORIES = ALL_CATEGORIES.filter((c) => CATEGORY_INFO[c].group === 'iot')
const FINISH_CATEGORIES: ProductCategory[] = ['flooring', 'wallpaper', 'paint', 'tile', 'ceiling']

function chosenCaps(spotId: string): Capability[] {
  const s = spotById.get(spotId)
  const p = s?.chosenProductId ? byId.get(s.chosenProductId) : undefined
  return p?.iot?.capabilities ?? []
}

function dupes(ids: string[]): string[] {
  const seen = new Set<string>()
  return ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)))
}

describe('카탈로그', () => {
  it('id가 고유하고 p-<category>- 형식이다', () => {
    expect(dupes(SEED_PRODUCTS.map((p) => p.id))).toEqual([])
    for (const p of SEED_PRODUCTS) {
      expect(p.id.startsWith(`p-${p.category}-`), p.id).toBe(true)
      expect(p.source).toBe('seed')
    }
  })

  it('모든 카테고리에 제품이 2개 이상 있다', () => {
    for (const c of ALL_CATEGORIES) {
      expect(SEED_PRODUCTS.filter((p) => p.category === c).length, c).toBeGreaterThanOrEqual(2)
    }
  })

  it('IoT 카테고리 제품은 모두 iot 스펙이 있다', () => {
    for (const p of SEED_PRODUCTS.filter((x) => IOT_CATEGORIES.includes(x.category))) {
      expect(p.iot, p.id).toBeDefined()
    }
  })

  it('프로토콜 사실관계: 허브는 provides, 보더 라우터는 thread 제공', () => {
    for (const p of SEED_PRODUCTS) {
      const iot = p.iot
      if (!iot) continue
      if (iot.role === 'border-router') expect(iot.provides, p.id).toContain('thread')
      if (iot.role === 'coordinator') expect(iot.provides, p.id).toContain('zigbee')
      if (iot.provides?.length) {
        // 제공하는 전송 방식은 자기도 지원해야 한다 (Wi-Fi AP는 wifi, IR 허브는 ir)
        for (const t of iot.provides) expect(iot.transports, `${p.id} provides ${t}`).toContain(t)
      }
      if (iot.transports.includes('thread') && iot.role === 'endpoint') expect(iot.matter, p.id).toBe(true)
      if (p.category === 'network') expect(iot.haDomain, p.id).toBeUndefined()
    }
    // 한국 현실: 무중성선 스위치와 중성선 필요 스위치가 모두 있다
    const switches = SEED_PRODUCTS.filter((p) => p.category === 'switch')
    expect(switches.some((p) => p.iot?.needsNeutral === false)).toBe(true)
    expect(switches.some((p) => p.iot?.needsNeutral === true)).toBe(true)
    // 로컬 허브: Zigbee + Thread 제공 컨트롤러
    expect(SEED_PRODUCTS.some((p) => p.iot?.role === 'controller' && p.iot.localControl && p.iot.provides?.includes('zigbee') && p.iot.provides.includes('thread'))).toBe(true)
    // IR 허브가 있다
    expect(SEED_PRODUCTS.some((p) => p.iot?.provides?.includes('ir') && p.iot.transports.includes('wifi'))).toBe(true)
  })

  it('마감재는 면적 단가, 몰딩은 길이 단가이고 dims는 0이다', () => {
    for (const p of SEED_PRODUCTS) {
      if (FINISH_CATEGORIES.includes(p.category)) expect(p.priceUnit, p.id).toBe('m2')
      if (p.category === 'molding') expect(p.priceUnit, p.id).toBe('m')
      if (p.priceUnit === 'm2' || p.priceUnit === 'm') expect(p.dims, p.id).toEqual({ w: 0, d: 0, h: 0 })
      else expect(p.dims.w * p.dims.d * p.dims.h, p.id).toBeGreaterThan(0)
      expect(p.price, p.id).toBeGreaterThan(0)
      expect(p.color, p.id).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})

describe('데모 집', () => {
  it('결정적이다 (두 번 만들어도 같다)', () => {
    expect(createDemoHome()).toEqual(createDemoHome())
  })

  it('id가 고유하다', () => {
    const all = [
      ...home.rooms.map((r) => r.id),
      ...home.openings.map((o) => o.id),
      ...home.spots.map((s) => s.id),
      ...home.photos.map((p) => p.id),
      ...home.automations.map((a) => a.id),
      ...home.scenes.map((s) => s.id),
    ]
    expect(dupes(all)).toEqual([])
  })

  it('마감재 id가 카탈로그에 있고 알맞은 카테고리다', () => {
    for (const r of home.rooms) {
      for (const [surface, id] of Object.entries(r.finishes)) {
        const p = byId.get(id!)
        expect(p, `${r.id}.${surface}`).toBeDefined()
        expect(FINISH_CATEGORIES, `${r.id}.${surface}`).toContain(p!.category)
      }
      expect(r.finishes.floor, r.id).toBeDefined()
      expect(r.finishes.walls, r.id).toBeDefined()
      if (r.kind === 'bathroom') {
        expect(byId.get(r.finishes.floor!)!.category).toBe('tile')
        expect(byId.get(r.finishes.walls!)!.category).toBe('tile')
        expect(byId.get(r.finishes.ceiling!)!.category).toBe('ceiling')
      }
    }
  })

  it('문·창이 변 길이 안에 들어간다', () => {
    for (const o of home.openings) {
      const room = roomById.get(o.roomId)
      expect(room, o.id).toBeDefined()
      expect(o.edgeIndex).toBeLessThan(room!.points.length)
      const len = edge(room!.points, o.edgeIndex).length
      expect(o.offset - o.width / 2, o.id).toBeGreaterThanOrEqual(0)
      expect(o.offset + o.width / 2, o.id).toBeLessThanOrEqual(len)
      expect(o.sill + o.height, o.id).toBeLessThanOrEqual(room!.ceilingHeight)
    }
  })

  it('자리: 후보·선택 제품이 카탈로그에 있고 카테고리가 같다', () => {
    for (const s of home.spots) {
      expect(s.candidates.length, s.id).toBeGreaterThanOrEqual(1)
      for (const id of s.candidates) {
        expect(byId.get(id), `${s.id} → ${id}`).toBeDefined()
        expect(byId.get(id)!.category, `${s.id} → ${id}`).toBe(s.category)
      }
      if (s.chosenProductId) {
        expect(s.candidates, s.id).toContain(s.chosenProductId)
        expect(['decided', 'ordered', 'installed'], s.id).toContain(s.status)
      } else {
        expect(['idea', 'deciding'], s.id).toContain(s.status)
      }
      expect(s.quantity, s.id).toBeGreaterThanOrEqual(1)
      expect(s.id.startsWith(`s_${s.roomId.slice(2)}_`), s.id).toBe(true)
    }
  })

  it('약 75%의 자리에 제품이 정해져 있다', () => {
    const ratio = home.spots.filter((s) => s.chosenProductId).length / home.spots.length
    expect(ratio).toBeGreaterThan(0.65)
    expect(ratio).toBeLessThan(0.85)
  })

  it('자리가 방 다각형 안에 있다', () => {
    for (const s of home.spots) {
      const room = roomById.get(s.roomId)
      expect(room, s.id).toBeDefined()
      expect(pointInPolygon(s.position, room!.points), s.id).toBe(true)
      expect(s.elevation, s.id).toBeLessThanOrEqual(room!.ceilingHeight)
    }
  })

  it('고른 제품의 바닥 면적(회전 반영)이 방 안에 들어간다', () => {
    const fits = (s: Spot, p: Product) => {
      const b = bounds(roomById.get(s.roomId)!.points)
      const rad = (s.rotation * Math.PI) / 180
      const hw = (Math.abs(Math.cos(rad)) * p.dims.w + Math.abs(Math.sin(rad)) * p.dims.d) / 2
      const hd = (Math.abs(Math.sin(rad)) * p.dims.w + Math.abs(Math.cos(rad)) * p.dims.d) / 2
      const eps = 0.5
      return s.position.x - hw >= b.minX - eps && s.position.x + hw <= b.maxX + eps && s.position.y - hd >= b.minY - eps && s.position.y + hd <= b.maxY + eps
    }
    for (const s of home.spots) {
      const p = s.chosenProductId ? byId.get(s.chosenProductId) : undefined
      if (!p || p.dims.w === 0) continue
      expect(fits(s, p), `${s.id} (${p.name})`).toBe(true)
    }
  })

  it('장면은 있는 자리와 그 제품이 가진 기능만 쓴다', () => {
    expect(home.scenes.length).toBeGreaterThanOrEqual(4)
    for (const sc of home.scenes) {
      expect(sc.states.length, sc.id).toBeGreaterThan(0)
      for (const st of sc.states) {
        expect(spotById.has(st.spotId), `${sc.id} → ${st.spotId}`).toBe(true)
        expect(chosenCaps(st.spotId), `${sc.id} → ${st.spotId}.${st.capability}`).toContain(st.capability)
      }
    }
  })

  it('자동화는 있는 자리·장면·기능만 쓰고, 트리거 종류를 모두 쓴다', () => {
    const sceneIds = new Set(home.scenes.map((s) => s.id))
    const types = new Set(home.automations.map((a) => a.trigger.type))
    expect([...types].sort()).toEqual(['device', 'manual', 'presence', 'sun', 'time'])
    for (const a of home.automations) {
      const refs: { spotId: string; capability: Capability }[] = []
      if (a.trigger.type === 'device') refs.push(a.trigger)
      for (const c of a.conditions) if (c.type === 'device') refs.push(c)
      for (const x of a.actions) {
        if (x.type === 'set') refs.push(x)
        if (x.type === 'scene') expect(sceneIds.has(x.sceneId), `${a.id} → ${x.sceneId}`).toBe(true)
      }
      for (const r of refs) {
        expect(spotById.has(r.spotId), `${a.id} → ${r.spotId}`).toBe(true)
        expect(chosenCaps(r.spotId), `${a.id} → ${r.spotId}.${r.capability}`).toContain(r.capability)
      }
    }
  })

  it('사진 앵커는 있는 사진을 가리키고 u,v가 0~1이다', () => {
    const photoIds = new Set(home.photos.map((p) => p.id))
    for (const [photoId, table] of Object.entries(DEMO_PHOTO_ANCHORS)) {
      expect(photoIds.has(photoId), photoId).toBe(true)
      for (const spotId of Object.keys(table)) expect(spotById.has(spotId), `${photoId} → ${spotId}`).toBe(true)
    }
    for (const s of home.spots) {
      for (const a of s.anchors) {
        expect(photoIds.has(a.photoId), s.id).toBe(true)
        expect(a.u, s.id).toBeGreaterThanOrEqual(0)
        expect(a.u, s.id).toBeLessThanOrEqual(1)
        expect(a.v, s.id).toBeGreaterThanOrEqual(0)
        expect(a.v, s.id).toBeLessThanOrEqual(1)
      }
    }
    for (const p of home.photos) {
      expect(p.blobKey).toMatch(/^\/demo\/[a-z0-9]+\.svg$/)
      expect(p.roomId && roomById.has(p.roomId), p.id).toBe(true)
      const pts = [...(p.analysis?.existingItems ?? []), ...(p.analysis?.suggestedSpots ?? [])]
      for (const it of pts) {
        expect(it.u).toBeGreaterThanOrEqual(0)
        expect(it.u).toBeLessThanOrEqual(1)
        expect(it.v).toBeGreaterThanOrEqual(0)
        expect(it.v).toBeLessThanOrEqual(1)
      }
    }
    expect(home.photos.filter((p) => p.analysis).length).toBe(2)
  })

  it('필수 IoT 자리가 갖춰져 있다', () => {
    const chosen = home.spots.flatMap((s) => (s.chosenProductId ? [byId.get(s.chosenProductId)!] : []))
    const provides = new Set(chosen.flatMap((p) => p.iot?.provides ?? []))
    const needs = new Set(chosen.flatMap((p) => p.iot?.transports.filter((t) => t === 'zigbee' || t === 'thread' || t === 'ir') ?? []))
    // 쓰는 무선 방식마다 그것을 제공하는 허브·보더 라우터가 집에 있다
    for (const t of needs) expect(provides.has(t), `${t} 제공 기기 없음`).toBe(true)
    for (const c of ['lock', 'camera', 'robot', 'speaker', 'hub', 'network', 'blind'] as ProductCategory[]) {
      expect(home.spots.some((s) => s.category === c), c).toBe(true)
    }
  })
})
