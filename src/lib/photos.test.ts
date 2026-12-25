import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const blobs = new Map<string, unknown>()
vi.mock('idb-keyval', () => ({
  get: async (k: string) => blobs.get(k),
  set: async (k: string, v: unknown) => void blobs.set(k, v),
  del: async (k: string) => void blobs.delete(k),
  keys: async () => [...blobs.keys()],
}))

const { BACKUP_APP, BACKUP_FORMAT, forget, isPublicKey, isValidBlobKey, joinBase, parseBackup, release, retain, safeHttpUrl } = await import('./photos.ts')
const { useStore } = await import('../store.ts')

const baseHome = () => ({
  id: 'home_1',
  name: '테스트 집',
  version: 1,
  rooms: [{ id: 'r1', name: '거실', kind: 'living', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], ceilingHeight: 230, finishes: {} }],
  photos: [{ id: 'p1', blobKey: 'photo-blob:p1', name: '거실', width: 100, height: 80, addedAt: '' }],
})
const wrap = (home: unknown, photos: unknown = {}) => ({ app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: 'x', home, photos })

describe('public 데모 경로', () => {
  it('/demo/<이름>.svg 만 public', () => {
    expect(isPublicKey('/demo/living.svg')).toBe(true)
    expect(isPublicKey('/demo/bed-2.svg')).toBe(true)
    expect(isPublicKey('//attacker.example/x.jpg')).toBe(false)
    expect(isPublicKey('/demo/../x.svg')).toBe(false)
    expect(isPublicKey('/demo/a.svg?x')).toBe(false)
    expect(isPublicKey('https://x.example/demo/a.svg')).toBe(false)
  })
  it('blobKey 허용 목록', () => {
    expect(isValidBlobKey('photo-blob:photo_abc123')).toBe(true)
    expect(isValidBlobKey('/demo/kitchen.svg')).toBe(true)
    expect(isValidBlobKey('//attacker.example/x.jpg')).toBe(false)
    expect(isValidBlobKey('photo-blob:../x')).toBe(false)
  })
  it('BASE_URL 붙이기', () => {
    expect(joinBase('/', '/demo/a.svg')).toBe('/demo/a.svg')
    expect(joinBase(undefined, '/demo/a.svg')).toBe('/demo/a.svg')
    expect(joinBase('', '/demo/a.svg')).toBe('/demo/a.svg')
    expect(joinBase('/sub/', '/demo/a.svg')).toBe('/sub/demo/a.svg')
    expect(joinBase('/sub', '/demo/a.svg')).toBe('/sub/demo/a.svg')
    expect(joinBase('./', '/demo/a.svg')).toBe('./demo/a.svg')
  })
})

describe('safeHttpUrl', () => {
  it('http(s)만 남긴다', () => {
    expect(safeHttpUrl('https://shop.example/a')).toBe('https://shop.example/a')
    expect(safeHttpUrl('http://shop.example/a')).toBe('http://shop.example/a')
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl('data:text/html,hi')).toBeUndefined()
    expect(safeHttpUrl('/relative')).toBeUndefined()
    expect(safeHttpUrl(42)).toBeUndefined()
  })
})

describe('parseBackup', () => {
  it('빠진 배열 필드를 채워서 스토어 액션이 깨지지 않는다', () => {
    const home = {
      ...baseHome(),
      spots: [{ id: 's1', roomId: 'r1', name: '조명', category: 'lighting', position: { x: 10, y: 10 } }],
      automations: [{ id: 'a1', name: '켜기', trigger: { type: 'manual' } }],
      scenes: [{ id: 'sc1', name: '밤' }],
    }
    const b = parseBackup(wrap(home))
    const sp = b.home.spots[0]!
    expect(sp.candidates).toEqual([])
    expect(sp.anchors).toEqual([])
    expect(sp.status).toBe('idea')
    expect(sp.quantity).toBe(1)
    expect(b.home.automations[0]!.conditions).toEqual([])
    expect(b.home.automations[0]!.actions).toEqual([])
    expect(b.home.scenes[0]!.states).toEqual([])
    expect(b.home.openings).toEqual([])
    expect(b.home.settings.aiModel).toBeTruthy()

    useStore.getState().replaceHome(b.home)
    expect(() => useStore.getState().removePhoto('p1')).not.toThrow()
    expect(() => useStore.getState().removeProduct('x')).not.toThrow()
    expect(() => useStore.getState().removeSpot('s1')).not.toThrow()
  })

  it('깨진 원소는 버리고 참조를 맞춘다', () => {
    const home = {
      ...baseHome(),
      rooms: [...baseHome().rooms, null, { name: 'id 없음' }],
      spots: [
        { id: 's1', roomId: 'r1', name: 'a', category: 'lighting', position: { x: 0, y: 0 }, anchors: [{ photoId: 'p1', u: 0.5, v: 0.5 }, { photoId: 'nope', u: 0.1, v: 0.1 }], candidates: ['c1', 3] },
        { id: 's2', roomId: 'gone', name: 'b', category: 'lighting', position: { x: 0, y: 0 } },
        { id: 's3', roomId: 'r1', category: 'not-a-category', position: { x: 0, y: 0 } },
      ],
      automations: [
        { id: 'a1', name: 'x', trigger: { type: 'manual' }, conditions: [{ type: 'bogus' }, { type: 'presence', home: true }], actions: 'nope' },
        { id: 'a2', name: 'trigger 없음' },
      ],
    }
    const b = parseBackup(wrap(home))
    expect(b.home.rooms.map((r) => r.id)).toEqual(['r1'])
    expect(b.home.spots.map((s) => s.id)).toEqual(['s1'])
    expect(b.home.spots[0]!.anchors).toEqual([{ photoId: 'p1', u: 0.5, v: 0.5 }])
    expect(b.home.spots[0]!.candidates).toEqual(['c1'])
    expect(b.home.automations).toHaveLength(1)
    expect(b.home.automations[0]!.conditions).toEqual([{ type: 'presence', home: true }])
    expect(b.home.automations[0]!.actions).toEqual([])
  })

  it('제품 url/imageUrl은 http(s)만', () => {
    const product = (over: object) => ({ id: 'u1', name: '소파', category: 'sofa', price: 100, dims: { w: 1, d: 1, h: 1 }, color: '#fff', tags: [], source: 'seed', ...over })
    const home = {
      ...baseHome(),
      products: [product({ url: 'javascript:alert(1)', imageUrl: 'https://img.example/a.jpg' }), product({ id: 'u2', url: 'https://shop.example/x', imageUrl: 'data:image/svg+xml,<svg/>' })],
    }
    const b = parseBackup(wrap(home))
    expect(b.home.products[0]!.url).toBeUndefined()
    expect(b.home.products[0]!.imageUrl).toBe('https://img.example/a.jpg')
    expect(b.home.products[0]!.source).toBe('user')
    expect(b.home.products[1]!.url).toBe('https://shop.example/x')
    expect(b.home.products[1]!.imageUrl).toBeUndefined()
  })

  it('외부 주소 blobKey 사진은 버리고, 쓰지 않는 Blob·이상한 키는 받지 않는다', () => {
    const home = {
      ...baseHome(),
      photos: [...baseHome().photos, { id: 'evil', blobKey: '//attacker.example/x.jpg', name: 'x', width: 1, height: 1, addedAt: '' }, { id: 'demo', blobKey: '/demo/living.svg', name: 'd', width: 1, height: 1, addedAt: '' }],
    }
    const b = parseBackup(wrap(home, { 'photo-blob:p1': { type: 'image/jpeg', data: 'AAAA' }, 'photo-blob:orphan': { data: 'AAAA' }, 'other:key': { data: 'AAAA' }, 'photo-blob:p2': { data: 1 } }))
    expect(b.home.photos.map((p) => p.id)).toEqual(['p1', 'demo'])
    expect(Object.keys(b.photos)).toEqual(['photo-blob:p1'])
  })

  it('API 키는 받지 않는다', () => {
    const b = parseBackup(wrap({ ...baseHome(), settings: { anthropicApiKey: 'sk-ant-xxx', budget: 1000, lat: 999 } }))
    expect(b.home.settings.anthropicApiKey).toBeUndefined()
    expect(b.home.settings.budget).toBe(1000)
    expect(b.home.settings.lat).toBeCloseTo(37.5665)
  })

  it('형식이 틀리면 throw', () => {
    expect(() => parseBackup(null)).toThrow()
    expect(() => parseBackup(wrap({ id: 1, name: 'x', version: 1 }))).toThrow(/home\.id/)
    expect(() => parseBackup(wrap({ ...baseHome(), spots: {} }))).toThrow(/home\.spots/)
  })
})

describe('object URL 캐시', () => {
  let created = 0
  const revoked: string[] = []
  beforeEach(() => {
    created = 0
    revoked.length = 0
    vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: () => `blob:${++created}`, revokeObjectURL: (u: string) => void revoked.push(u) }))
    blobs.set('photo-blob:k', new Blob(['x']))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    blobs.clear()
  })

  it('화면에 걸린 채 forget돼도 마지막 release 때 해제한다', async () => {
    const a = retain('photo-blob:k')
    const b = retain('photo-blob:k')
    const url = await a.promise
    expect(url).toBe('blob:1')
    forget('photo-blob:k')
    expect(revoked).toEqual([])
    release('photo-blob:k', a)
    expect(revoked).toEqual([])
    release('photo-blob:k', b)
    expect(revoked).toEqual(['blob:1'])
  })

  it('forget 뒤 다시 retain하면 새 entry, 옛 entry release가 새 것을 건드리지 않는다', async () => {
    const old = retain('photo-blob:k')
    await old.promise
    forget('photo-blob:k')
    const fresh = retain('photo-blob:k')
    await fresh.promise
    release('photo-blob:k', old)
    expect(revoked).toEqual(['blob:1'])
    expect(fresh.url).toBe('blob:2')
    forget('photo-blob:k')
    release('photo-blob:k', fresh)
    expect(revoked).toEqual(['blob:1', 'blob:2'])
  })

  it('불러오는 중에 잊히고 아무도 안 쓰면 URL을 만들지 않는다', async () => {
    const e = retain('photo-blob:k')
    release('photo-blob:k', e)
    forget('photo-blob:k')
    expect(await e.promise).toBeUndefined()
    expect(created).toBe(0)
  })
})
