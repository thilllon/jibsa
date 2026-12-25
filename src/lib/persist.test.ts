import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Home, Photo } from '../types.ts'
import type { RawAnalysis } from './ai.ts'

/** IndexedDB 대신 Map. failNextSet으로 다음 set을 실패시킨다 */
const db = new Map<string, unknown>()
let failNextSet: unknown
vi.mock('idb-keyval', () => ({
  get: async (k: string) => db.get(k),
  set: async (k: string, v: unknown) => {
    if (failNextSet) {
      const e = failNextSet
      failNextSet = undefined
      throw e
    }
    db.set(k, structuredClone(v))
  },
  del: async (k: string) => void db.delete(k),
  keys: async () => [...db.keys()],
}))

/** 모듈 상태(hydrate 구독 등)를 테스트마다 새로 */
async function load() {
  vi.resetModules()
  const store = await import('../store.ts')
  const photos = await import('./photos.ts')
  const ai = await import('./ai.ts')
  return { ...store, ...photos, ...ai }
}

const flush = () => new Promise((r) => setTimeout(r, 0))
const waitFor = async (ok: () => boolean, ms = 2000) => {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 10))
  }
}

const rawNoSize: RawAnalysis = {
  roomKind: 'bathroom',
  summary: '근접 사진이라 방 크기는 판단하기 어려워요.',
  estimatedSize: null,
  surfaces: [{ surface: 'walls', material: '타일', condition: 'damaged', recommendation: '줄눈 재시공' }],
  existingItems: [],
  suggestedSpots: [],
  issues: ['줄눈 곰팡이'],
}

const userPhoto = (id: string, extra: Partial<Photo> = {}): Photo => ({ id, blobKey: `photo-blob:${id}`, name: id, width: 100, height: 80, addedAt: '', ...extra })

beforeEach(() => {
  db.clear()
  failNextSet = undefined
})

describe('크기 추정이 없는 AI 분석의 저장 → 복원 왕복', () => {
  it('structuredClone(IndexedDB)과 JSON(백업 파일) 왕복 뒤에도 분석이 남는다', async () => {
    const { createEmptyHome, normalizeAnalysis, normalizeBackupHome, parseBackup, buildBackup } = await load()
    const analysis = normalizeAnalysis(rawNoSize, 'claude-opus-5-5', '2026-12-26T00:00:00.000Z')
    expect(analysis.estimatedSize ?? null).toBeNull()
    const home: Home = { ...createEmptyHome(), photos: [userPhoto('p1', { analysis })] }

    const fromIdb = normalizeBackupHome(structuredClone(home))
    expect(fromIdb.photos[0]!.analysis).toBeDefined()
    expect(fromIdb.photos[0]!.analysis!.summary).toBe(analysis.summary)
    expect(fromIdb.photos[0]!.analysis!.issues).toEqual(['줄눈 곰팡이'])

    const backup = JSON.parse(JSON.stringify(await buildBackup(home)))
    const restored = parseBackup(backup).home
    expect(restored.photos[0]!.analysis).toMatchObject({ roomKind: 'bathroom', model: 'claude-opus-5-5', analyzedAt: '2026-12-26T00:00:00.000Z' })
    expect(restored.photos[0]!.analysis!.estimatedSize).toBeUndefined()

    // estimatedSize: null 이 그대로 저장된 옛 기록도 받는다
    const withNull = structuredClone(home) as unknown as { photos: { analysis: Record<string, unknown> }[] }
    withNull.photos[0]!.analysis.estimatedSize = null
    expect(normalizeBackupHome(withNull).photos[0]!.analysis).toBeDefined()
  })

  it('앱을 다시 열어 hydrate 해도 분석이 남는다', async () => {
    const { STORAGE_KEY, createEmptyHome, hydrate, normalizeAnalysis, useStore } = await load()
    const analysis = normalizeAnalysis(rawNoSize, 'm', 't')
    db.set(STORAGE_KEY, structuredClone({ ...createEmptyHome(), photos: [userPhoto('p1', { analysis })] }))
    await hydrate()
    expect(useStore.getState().home.photos[0]!.analysis?.summary).toBe(analysis.summary)
  })
})

describe('집 바꾸기 (데모·비우기·백업)', () => {
  it('API 키와 모델을 유지한다', async () => {
    const { useStore } = await load()
    const S = () => useStore.getState()
    S().updateSettings({ anthropicApiKey: 'sk-ant-test', aiModel: 'claude-haiku-5-5' })
    S().loadDemo()
    expect(S().home.id).toBe('home_demo')
    expect(S().home.settings).toMatchObject({ anthropicApiKey: 'sk-ant-test', aiModel: 'claude-haiku-5-5', budget: 80_000_000 })
    S().resetEmpty()
    expect(S().home.settings.anthropicApiKey).toBe('sk-ant-test')
    S().replaceHome({ ...S().home, id: 'home_b', settings: { ...S().home.settings, anthropicApiKey: undefined, aiModel: 'x' } })
    expect(S().home.settings).toMatchObject({ anthropicApiKey: 'sk-ant-test', aiModel: 'claude-haiku-5-5' })
  })

  it('키가 없으면 데모에도 키가 생기지 않는다', async () => {
    const { useStore } = await load()
    useStore.getState().resetEmpty()
    useStore.getState().loadDemo()
    expect('anthropicApiKey' in useStore.getState().home.settings).toBe(false)
  })

  it('데모를 불러오면 안 쓰게 된 사진 Blob을 정리하고, 버전 백업이 가리키는 사진은 남긴다', async () => {
    const { useStore, backupKey } = await load()
    db.set('photo-blob:mine', 'blob')
    db.set('photo-blob:kept', 'blob')
    db.set(backupKey(2), { version: 2, photos: [{ blobKey: 'photo-blob:kept' }] })
    useStore.getState().resetEmpty()
    useStore.getState().addPhoto(userPhoto('mine'))
    useStore.getState().loadDemo()
    await waitFor(() => !db.has('photo-blob:mine'))
    expect(db.has('photo-blob:kept')).toBe(true)
  })

  it('불러오기에 실패한 세션에서는 사진을 지우지 않는다', async () => {
    const { useStore, pruneOrphanBlobs } = await load()
    db.set('photo-blob:old', 'blob')
    useStore.setState({ persist: { status: 'disabled' } })
    useStore.getState().loadDemo()
    await flush()
    expect(await pruneOrphanBlobs(useStore.getState().home)).toBe(0)
    expect(db.has('photo-blob:old')).toBe(true)
  })

  it('homeHasUserData: 빈 집·손대지 않은 데모는 확인 없이, 방 없이 사진만 있어도 확인', async () => {
    const { createEmptyHome, describeHomeData, homeHasUserData } = await load()
    const { createDemoHome } = await import('../data/demo.ts')
    expect(homeHasUserData(createEmptyHome())).toBe(false)
    expect(homeHasUserData(createDemoHome())).toBe(false)
    const photosOnly = { ...createEmptyHome(), photos: [userPhoto('a'), userPhoto('b')] }
    expect(homeHasUserData(photosOnly)).toBe(true)
    expect(describeHomeData(photosOnly)).toBe('사진 2장')
    expect(homeHasUserData({ ...createEmptyHome(), automations: [{ id: 'a', name: 'x', enabled: true, trigger: { type: 'manual' }, conditions: [], actions: [] }] })).toBe(true)
  })
})

describe('저장 상태', () => {
  it('저장 성공·실패(용량 초과)·다시 저장을 상태로 알린다', async () => {
    const { STORAGE_KEY, hydrate, retrySave, useStore } = await load()
    await hydrate()
    const S = () => useStore.getState()
    S().mutate((h) => void (h.name = '첫 저장'))
    await waitFor(() => S().persist.status === 'saved')
    expect((db.get(STORAGE_KEY) as Home).name).toBe('첫 저장')

    failNextSet = Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    S().mutate((h) => void (h.name = '두 번째'))
    await waitFor(() => S().persist.status === 'error')
    expect(S().persist.quota).toBe(true)

    retrySave()
    await waitFor(() => S().persist.status === 'saved')
    expect(S().persist.quota).toBe(false)
    expect((db.get(STORAGE_KEY) as Home).name).toBe('두 번째')
  })

  it('모르는 버전이면 원본을 남기고 복구 안내 상태를 켠다', async () => {
    const { STORAGE_KEY, backupKey, hydrate, useStore } = await load()
    db.set(STORAGE_KEY, { version: 9, name: '미래의 집' })
    await hydrate()
    expect(db.get(backupKey(9))).toMatchObject({ name: '미래의 집' })
    expect(useStore.getState().persist).toMatchObject({ recoveredBackupKey: backupKey(9), recoveredVersion: '9' })
    useStore.getState().dismissRecovery()
    expect(useStore.getState().persist.recoveredBackupKey).toBeUndefined()
  })

  it('모르는 버전 백업 사본에는 API 키를 남기지 않고 새 집으로 옮긴다', async () => {
    const { STORAGE_KEY, backupKey, hydrate, useStore } = await load()
    db.set(STORAGE_KEY, { version: 9, name: '미래의 집', settings: { anthropicApiKey: 'sk-test-x' } })
    await hydrate()
    const copy = db.get(backupKey(9)) as { name: string; settings: { anthropicApiKey?: string } }
    expect(copy.name).toBe('미래의 집')
    expect(copy.settings.anthropicApiKey).toBeUndefined()
    expect(useStore.getState().home.settings.anthropicApiKey).toBe('sk-test-x')
    useStore.getState().dismissRecovery()
    expect(useStore.getState().persist.recoveredBackupKey).toBeUndefined()
  })

  it('불러오기에 실패하면 저장을 끄고 disabled로 알린다', async () => {
    const { STORAGE_KEY, hydrate, useStore } = await load()
    db.set(STORAGE_KEY, { version: 9 })
    failNextSet = new Error('boom') // 버전 백업 쓰기 실패 → 불러오기 실패
    await hydrate()
    expect(useStore.getState().persist.status).toBe('disabled')
    useStore.getState().mutate((h) => void (h.name = '안 저장됨'))
    await new Promise((r) => setTimeout(r, 400))
    expect((db.get(STORAGE_KEY) as { name?: string }).name).toBeUndefined()
  })
})
