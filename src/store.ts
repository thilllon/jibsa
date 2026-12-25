import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Automation, Home, HomeSettings, Id, Opening, Photo, Product, Room, Scene, Spot } from './types.ts'
import { SEED_PRODUCTS } from './data/catalog.ts'
import { createDemoHome } from './data/demo.ts'
import { uid } from './lib/util.ts'

/**
 * 앱 전역 상태. 집(Home) 하나를 통째로 들고 있고, 바뀔 때마다 IndexedDB('jibsa:home')에 저장한다.
 * 화면들은 selector로 필요한 조각만 구독한다: useStore((s) => s.home.rooms)
 * 변경은 전용 액션이나 mutate(draft => { ... }) 로 (immer draft라 직접 고쳐도 된다).
 */

export const STORAGE_KEY = 'jibsa:home'

export const DEFAULT_SETTINGS: HomeSettings = {
  aiModel: 'claude-opus-5-5',
  budget: 50_000_000,
  lat: 37.5665,
  lng: 126.978,
}

export function createEmptyHome(name = '우리집'): Home {
  const now = new Date().toISOString()
  return {
    id: uid('home'),
    name,
    areaM2: 0,
    rooms: [],
    openings: [],
    spots: [],
    products: [],
    photos: [],
    automations: [],
    scenes: [],
    settings: { ...DEFAULT_SETTINGS },
    createdAt: now,
    updatedAt: now,
    version: 1,
  }
}

/**
 * 저장 상태. 화면 위 배너(SaveStatusBanner)가 읽는다.
 * - idle: 아직 저장한 적 없음 / saving·saved: 자동 저장 중·완료
 * - error: 마지막 저장이 실패함 (quota면 저장 공간 부족)
 * - disabled: 불러오기에 실패해 이번 세션은 저장하지 않음
 */
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'disabled'

export interface PersistState {
  status: SaveStatus
  /** 저장 실패가 저장 공간 부족(QuotaExceededError) 때문인가 */
  quota?: boolean
  /** 모르는 버전이라 새로 시작했을 때, 원본을 남긴 IndexedDB 키 */
  recoveredBackupKey?: string
  recoveredVersion?: string
}

export interface Selection {
  roomId?: Id
  spotId?: Id
  photoId?: Id
}

interface State {
  home: Home
  /** IndexedDB에서 불러오기 끝났는가 */
  ready: boolean
  selection: Selection
  /** 집을 통째로 바꿀 때마다(불러오기·데모·초기화) 1씩 는다. 평면도 되돌리기 이력은 이 값이 바뀌면 비운다 */
  homeGeneration: number
  persist: PersistState

  mutate: (fn: (draft: Home) => void) => void
  replaceHome: (home: Home) => void
  /** 데모 집으로 바꾼다. API 키·AI 모델은 유지하고, 안 쓰게 된 사진 Blob은 정리한다. 확인은 부르는 쪽(DemoLoadButton 등)에서 */
  loadDemo: () => void
  resetEmpty: () => void
  /** 모르는 버전 복구 안내를 닫는다 */
  dismissRecovery: () => void
  select: (sel: Selection) => void

  addRoom: (room: Omit<Room, 'id'> & { id?: Id }) => Id
  updateRoom: (id: Id, patch: Partial<Room>) => void
  removeRoom: (id: Id) => void

  addOpening: (o: Omit<Opening, 'id'> & { id?: Id }) => Id
  updateOpening: (id: Id, patch: Partial<Opening>) => void
  removeOpening: (id: Id) => void

  addSpot: (s: Omit<Spot, 'id'> & { id?: Id }) => Id
  updateSpot: (id: Id, patch: Partial<Spot>) => void
  removeSpot: (id: Id) => void

  addProduct: (p: Omit<Product, 'id'> & { id?: Id }) => Id
  updateProduct: (id: Id, patch: Partial<Product>) => void
  removeProduct: (id: Id) => void

  addPhoto: (p: Photo) => void
  updatePhoto: (id: Id, patch: Partial<Photo>) => void
  removePhoto: (id: Id) => void

  upsertAutomation: (a: Automation) => void
  removeAutomation: (id: Id) => void
  upsertScene: (s: Scene) => void
  removeScene: (id: Id) => void

  updateSettings: (patch: Partial<HomeSettings>) => void
}

function touch(h: Home) {
  h.updatedAt = new Date().toISOString()
}

/** 집을 통째로 바꾼다. API 키·모델은 집이 아니라 이 브라우저 설정이라 이전 값을 그대로 옮긴다 */
function swapHome(s: { home: Home; selection: Selection; homeGeneration: number }, next: Home) {
  const { anthropicApiKey, aiModel } = s.home.settings
  next.settings = { ...next.settings, aiModel: aiModel || next.settings.aiModel || DEFAULT_SETTINGS.aiModel }
  if (anthropicApiKey) next.settings.anthropicApiKey = anthropicApiKey
  else delete next.settings.anthropicApiKey
  s.home = next
  s.selection = {}
  s.homeGeneration++
}

/** 집을 바꾼 뒤 안 쓰게 된 사진 Blob을 지운다. photos.ts가 이 모듈을 가져오므로 동적 import */
function schedulePrune() {
  void import('./lib/photos.ts')
    .then(({ pruneOrphanBlobs }) => pruneOrphanBlobs(useStore.getState().home))
    .catch((e) => console.warn('[jibsa] 사진 정리 실패', e))
}

let demoUpdatedAt: string | undefined

/** 사용자가 직접 만든 데이터가 있는가 (데모 사진·데모 집 그대로면 false). 있으면 집을 바꾸기 전에 확인을 받는다 */
export function homeHasUserData(h: Home): boolean {
  // 손대지 않은 데모 집은 다시 불러와도 잃을 게 없다
  if (h.id === 'home_demo' && h.updatedAt === (demoUpdatedAt ??= createDemoHome().updatedAt)) return false
  return (
    h.rooms.length > 0 ||
    h.spots.length > 0 ||
    h.products.length > 0 ||
    h.photos.length > 0 ||
    h.automations.length > 0 ||
    h.scenes.length > 0
  )
}

/** 집을 바꾸면 사라질 것들을 짧게: "방 2개, 사진 5장" */
export function describeHomeData(h: Home): string {
  const parts: string[] = []
  if (h.rooms.length) parts.push(`방 ${h.rooms.length}개`)
  if (h.spots.length) parts.push(`자리 ${h.spots.length}개`)
  if (h.photos.length) parts.push(`사진 ${h.photos.length}장`)
  if (h.products.length) parts.push(`직접 추가한 제품 ${h.products.length}개`)
  if (h.automations.length) parts.push(`자동화 ${h.automations.length}개`)
  if (h.scenes.length) parts.push(`장면 ${h.scenes.length}개`)
  return parts.join(', ')
}

export const useStore = create<State>()(
  immer((set) => ({
    home: createDemoHome(),
    ready: false,
    selection: {},
    homeGeneration: 0,
    persist: { status: 'idle' },

    mutate: (fn) =>
      set((s) => {
        fn(s.home)
        touch(s.home)
      }),
    replaceHome: (home) => {
      set((s) => swapHome(s, migrate(home)))
      schedulePrune()
    },
    loadDemo: () => {
      set((s) => swapHome(s, createDemoHome()))
      schedulePrune()
    },
    resetEmpty: () => {
      set((s) => swapHome(s, createEmptyHome()))
      schedulePrune()
    },
    dismissRecovery: () =>
      set((s) => {
        s.persist.recoveredBackupKey = undefined
        s.persist.recoveredVersion = undefined
      }),
    select: (sel) =>
      set((s) => {
        s.selection = sel
      }),

    addRoom: (room) => {
      const id = room.id ?? uid('room')
      set((s) => {
        s.home.rooms.push({ ...room, id })
        touch(s.home)
      })
      return id
    },
    updateRoom: (id, patch) =>
      set((s) => {
        const r = s.home.rooms.find((x) => x.id === id)
        if (r) Object.assign(r, patch)
        touch(s.home)
      }),
    removeRoom: (id) =>
      set((s) => {
        const h = s.home
        const spotIds = new Set(h.spots.filter((x) => x.roomId === id).map((x) => x.id))
        h.rooms = h.rooms.filter((x) => x.id !== id)
        h.openings = h.openings.filter((x) => x.roomId !== id)
        h.spots = h.spots.filter((x) => x.roomId !== id)
        for (const p of h.photos) if (p.roomId === id) p.roomId = undefined
        pruneSpotRefs(h, spotIds)
        if (s.selection.roomId === id) s.selection = {}
        touch(h)
      }),

    addOpening: (o) => {
      const id = o.id ?? uid('open')
      set((s) => {
        s.home.openings.push({ ...o, id })
        touch(s.home)
      })
      return id
    },
    updateOpening: (id, patch) =>
      set((s) => {
        const o = s.home.openings.find((x) => x.id === id)
        if (o) Object.assign(o, patch)
        touch(s.home)
      }),
    removeOpening: (id) =>
      set((s) => {
        s.home.openings = s.home.openings.filter((x) => x.id !== id)
        touch(s.home)
      }),

    addSpot: (spot) => {
      const id = spot.id ?? uid('spot')
      set((s) => {
        s.home.spots.push({ ...spot, id })
        touch(s.home)
      })
      return id
    },
    updateSpot: (id, patch) =>
      set((s) => {
        const sp = s.home.spots.find((x) => x.id === id)
        if (sp) Object.assign(sp, patch)
        touch(s.home)
      }),
    removeSpot: (id) =>
      set((s) => {
        s.home.spots = s.home.spots.filter((x) => x.id !== id)
        pruneSpotRefs(s.home, new Set([id]))
        if (s.selection.spotId === id) s.selection = { ...s.selection, spotId: undefined }
        touch(s.home)
      }),

    addProduct: (p) => {
      const id = p.id ?? uid('prod')
      set((s) => {
        s.home.products.push({ ...p, id })
        touch(s.home)
      })
      return id
    },
    updateProduct: (id, patch) =>
      set((s) => {
        const p = s.home.products.find((x) => x.id === id)
        if (p) Object.assign(p, patch)
        touch(s.home)
      }),
    removeProduct: (id) =>
      set((s) => {
        const h = s.home
        h.products = h.products.filter((x) => x.id !== id)
        for (const sp of h.spots) {
          sp.candidates = sp.candidates.filter((c) => c !== id)
          if (sp.chosenProductId === id) sp.chosenProductId = undefined
        }
        for (const r of h.rooms) {
          for (const k of ['floor', 'walls', 'ceiling'] as const) if (r.finishes[k] === id) delete r.finishes[k]
        }
        touch(h)
      }),

    addPhoto: (p) =>
      set((s) => {
        s.home.photos.push(p)
        touch(s.home)
      }),
    updatePhoto: (id, patch) =>
      set((s) => {
        const p = s.home.photos.find((x) => x.id === id)
        if (p) Object.assign(p, patch)
        touch(s.home)
      }),
    removePhoto: (id) =>
      set((s) => {
        const h = s.home
        h.photos = h.photos.filter((x) => x.id !== id)
        for (const sp of h.spots) sp.anchors = sp.anchors.filter((a) => a.photoId !== id)
        if (s.selection.photoId === id) s.selection = { ...s.selection, photoId: undefined }
        touch(h)
      }),

    upsertAutomation: (a) =>
      set((s) => {
        const i = s.home.automations.findIndex((x) => x.id === a.id)
        if (i >= 0) s.home.automations[i] = a
        else s.home.automations.push(a)
        touch(s.home)
      }),
    removeAutomation: (id) =>
      set((s) => {
        s.home.automations = s.home.automations.filter((x) => x.id !== id)
        touch(s.home)
      }),
    upsertScene: (sc) =>
      set((s) => {
        const i = s.home.scenes.findIndex((x) => x.id === sc.id)
        if (i >= 0) s.home.scenes[i] = sc
        else s.home.scenes.push(sc)
        touch(s.home)
      }),
    removeScene: (id) =>
      set((s) => {
        s.home.scenes = s.home.scenes.filter((x) => x.id !== id)
        for (const a of s.home.automations) a.actions = a.actions.filter((x) => !(x.type === 'scene' && x.sceneId === id))
        touch(s.home)
      }),

    updateSettings: (patch) =>
      set((s) => {
        Object.assign(s.home.settings, patch)
        touch(s.home)
      }),
  })),
)

export const DISABLED_BY_PRUNE_NOTE = ' (기기 삭제로 꺼짐)'

/**
 * 지운 자리를 가리키는 자동화·장면 참조를 정리.
 * 조건이 빠지면 자동화가 더 넓게 동작하고, 동작이 다 빠지면 빈 자동화가 되므로 그런 자동화는 끄고 이름에 표시한다.
 */
export function pruneSpotRefs(h: Home, spotIds: Set<Id>) {
  if (!spotIds.size) return
  for (const sc of h.scenes) sc.states = sc.states.filter((x) => !spotIds.has(x.spotId))
  h.automations = h.automations.filter((a) => !(a.trigger.type === 'device' && spotIds.has(a.trigger.spotId)))
  for (const a of h.automations) {
    const conditions = a.conditions.filter((c) => !(c.type === 'device' && spotIds.has(c.spotId)))
    const actions = a.actions.filter((x) => !(x.type === 'set' && spotIds.has(x.spotId)))
    const lostGuard = conditions.length < a.conditions.length
    const lostAllActions = a.actions.length > 0 && actions.length === 0
    if (conditions.length < a.conditions.length) a.conditions = conditions
    if (actions.length < a.actions.length) a.actions = actions
    if (lostGuard || lostAllActions) {
      a.enabled = false
      if (!a.name.endsWith(DISABLED_BY_PRUNE_NOTE)) a.name += DISABLED_BY_PRUNE_NOTE
    }
  }
}

/** 저장된 옛 데이터를 현재 스키마로 */
export function migrate(raw: Home): Home {
  const h = { ...createEmptyHome(raw.name), ...raw }
  h.settings = { ...DEFAULT_SETTINGS, ...raw.settings }
  h.version = 1
  return h
}

// ───── 제품 조회 ─────

const seedById = new Map(SEED_PRODUCTS.map((p) => [p.id, p]))

/** 기본 카탈로그 + 이 집에서 추가한 제품 */
export function allProducts(home: Home): Product[] {
  return [...SEED_PRODUCTS, ...home.products]
}

export function productById(home: Home, id: Id | undefined): Product | undefined {
  if (!id) return undefined
  return home.products.find((p) => p.id === id) ?? seedById.get(id)
}

/** 자리에서 고른 제품 */
export function chosenProduct(home: Home, spot: Spot): Product | undefined {
  return productById(home, spot.chosenProductId)
}

/** React 훅: 카탈로그 전체 (home.products가 바뀔 때만 다시 계산) */
export function useAllProducts(): Product[] {
  const products = useStore((s) => s.home.products)
  return useMemoProducts(products)
}

let lastUserProducts: Product[] | null = null
let lastAll: Product[] = SEED_PRODUCTS
function useMemoProducts(userProducts: Product[]): Product[] {
  if (userProducts !== lastUserProducts) {
    lastUserProducts = userProducts
    lastAll = [...SEED_PRODUCTS, ...userProducts]
  }
  return lastAll
}

// ───── 저장 ─────

let saveTimer: ReturnType<typeof setTimeout> | undefined

export const backupKey = (version: unknown) => `${STORAGE_KEY}:backup-${String(version)}`

/** 자동 저장이 켜졌는가 (hydrate가 성공해야 켜진다) */
let autoSave = false
/** 저장 요청 번호. 늦게 끝난 옛 저장이 최신 결과를 덮지 않게 */
let saveSeq = 0

export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const { name, code } = e as { name?: unknown; code?: unknown }
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22
}

function setPersist(patch: Partial<PersistState>) {
  useStore.setState((s) => ({ persist: { ...s.persist, ...patch } }))
}

/** 저장 실패를 화면에 알린다 (사진 Blob 저장 실패 등 store 밖에서도 부른다) */
export function reportSaveError(e: unknown) {
  console.warn('[jibsa] 저장 실패', e)
  if (useStore.getState().persist.status === 'disabled') return
  setPersist({ status: 'error', quota: isQuotaError(e) })
}

function saveNow() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  const seq = ++saveSeq
  setPersist({ status: 'saving' })
  idbSet(STORAGE_KEY, useStore.getState().home).then(
    () => {
      if (seq === saveSeq) setPersist({ status: 'saved', quota: false })
    },
    (e) => {
      if (seq === saveSeq) reportSaveError(e)
      else console.warn('[jibsa] 저장 실패', e)
    },
  )
}

/** 저장 실패 배너의 '다시 저장' */
export function retrySave() {
  if (autoSave) saveNow()
}

/** 탭을 닫거나 숨길 때 기다리던 저장을 바로 한다 */
function flushPendingSave() {
  if (saveTimer !== undefined) saveNow()
}

/**
 * 저장된 집을 백업 가져오기와 같은 검사로 정리한다 (옛 기록에 빠진 배열 필드 등).
 * 브라우저에 저장된 API 키는 백업 검사에서 빠지므로 다시 붙인다. 검사가 실패하면 얕은 병합으로 되돌아간다.
 * photos.ts가 이 모듈을 가져오므로 순환을 피하려고 동적 import.
 */
async function normalizeSaved(saved: Home): Promise<Home> {
  try {
    const { normalizeBackupHome } = await import('./lib/photos.ts')
    const home = normalizeBackupHome(saved)
    const key = saved.settings?.anthropicApiKey
    if (typeof key === 'string' && key) home.settings = { ...home.settings, anthropicApiKey: key }
    return home
  } catch (e) {
    console.warn('[jibsa] 저장된 집 정리에 실패해 그대로 불러옵니다', e)
    return migrate(saved)
  }
}

/** 앱 시작 때 한 번: 저장된 집을 불러오고, 이후 변경을 자동 저장 */
export async function hydrate(): Promise<void> {
  // 불러오기나 백업이 실패하면 저장된 집을 덮어쓸 수 있으니 자동 저장을 켜지 않는다
  let canSave = true
  try {
    const saved = await idbGet<Home>(STORAGE_KEY)
    if (saved && saved.version === 1) {
      const home = await normalizeSaved(saved)
      useStore.setState((s) => ({ home, selection: {}, homeGeneration: s.homeGeneration + 1 }))
    } else if (saved) {
      // 모르는 버전(새 빌드에서 저장했거나 반쯤 써진 기록)은 덮어쓰기 전에 원본을 따로 남긴다. 이미 있는 백업은 건드리지 않는다
      const key = backupKey((saved as { version?: unknown }).version)
      // 백업 사본에는 API 키를 남기지 않고(앱에서 지울 수 없으니), 키는 새로 시작하는 집으로 옮긴다
      const raw = saved as { settings?: { anthropicApiKey?: unknown } }
      const oldKey = raw.settings?.anthropicApiKey
      const stripped = raw.settings && 'anthropicApiKey' in raw.settings
        ? { ...raw, settings: { ...raw.settings, anthropicApiKey: undefined } }
        : raw
      if ((await idbGet(key)) === undefined) await idbSet(key, stripped)
      if (typeof oldKey === 'string' && oldKey) {
        useStore.setState((s) => ({ home: { ...s.home, settings: { ...s.home.settings, anthropicApiKey: oldKey } } }))
      }
      console.warn(`[jibsa] 알 수 없는 저장 버전이라 ${key}에 원본을 남기고 새로 시작합니다`)
      setPersist({ recoveredBackupKey: key, recoveredVersion: String((saved as { version?: unknown }).version) })
    }
  } catch (e) {
    console.warn('[jibsa] 저장된 데이터를 불러오지 못했습니다. 이번 세션은 저장하지 않습니다', e)
    canSave = false
  }
  useStore.setState({ ready: true })
  if (!canSave) {
    setPersist({ status: 'disabled' })
    return
  }
  autoSave = true
  useStore.subscribe((s, prev) => {
    if (s.home === prev.home) return
    clearTimeout(saveTimer)
    saveTimer = setTimeout(saveNow, 300)
  })
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushPendingSave)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingSave()
    })
  }
}
