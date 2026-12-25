import { useEffect, useState } from 'react'
import { del as idbDel, get as idbGet, keys as idbKeys, set as idbSet } from 'idb-keyval'
import { z } from 'zod'
import type { Home, HomeSettings, Id, Photo, PhotoAnalysis } from '../types.ts'
import { DEFAULT_SETTINGS, STORAGE_KEY, isQuotaError, reportSaveError, useStore } from '../store.ts'
import { CAPABILITY_LABEL, CATEGORY_INFO, HA_DOMAIN_LABEL, MOUNT_LABEL, ROOM_KIND_LABEL, SPOT_STATUS_LABEL, TRANSPORT_LABEL } from './labels.ts'
import { normalizeAnalysis, storedAnalysisSchema } from './ai.ts'
import { uid } from './util.ts'

/**
 * 사진 Blob 저장·조회 (IndexedDB, 키 'photo-blob:<id>').
 * 데모 사진은 blobKey가 '/demo/<이름>.svg' public 경로라 저장소를 거치지 않는다.
 *
 * 가져올 때 항상 JPEG로 다시 인코딩한다: 크기를 줄이고, EXIF(GPS 위치 포함)를 지우기 위해서.
 */

export const BLOB_PREFIX = 'photo-blob:'
const MAX_EDGE = 2400
const AI_MAX_EDGE = 1568
const JPEG_QUALITY = 0.86

export function blobKeyFor(id: Id): string {
  return `${BLOB_PREFIX}${id}`
}

/** 데모 사진 public 경로. 이 모양만 public으로 본다 ('//host/x' 같은 외부 주소를 막기 위해) */
const PUBLIC_KEY = /^\/demo\/[a-z0-9-]+\.svg$/

export function isPublicKey(key: string): boolean {
  return PUBLIC_KEY.test(key)
}

/** 백업으로 받아도 되는 blobKey: 데모 public 경로 또는 'photo-blob:<id>' */
export function isValidBlobKey(key: string): boolean {
  return isPublicKey(key) || /^photo-blob:[\w-]+$/.test(key)
}

/** public 경로에 BASE_URL을 붙인다. 하위 경로('/sub/')·상대 경로('./') 배포에서도 맞게 */
export function joinBase(base: string | undefined, key: string): string {
  const b = base ? (base.endsWith('/') ? base : `${base}/`) : '/'
  return b + key.replace(/^\/+/, '')
}

const isPublic = isPublicKey
const publicUrl = (key: string) => joinBase(import.meta.env?.BASE_URL, key)

// ───── 디코드·인코드 ─────

type Drawable = ImageBitmap | HTMLImageElement

async function decode(blob: Blob): Promise<Drawable> {
  try {
    // 최신 브라우저는 EXIF 방향을 적용해서 디코드한다
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    // 일부 브라우저(사파리 HEIC 등)는 <img>로만 열린다
    const url = URL.createObjectURL(blob)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function sizeOf(src: Drawable): { w: number; h: number } {
  return 'naturalWidth' in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height }
}

/** 긴 변 기준 축소 크기 */
export function fitWithin(w: number, h: number, maxEdge: number): { width: number; height: number } {
  const s = Math.min(1, maxEdge / Math.max(w, h, 1))
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) }
}

async function encodeJpeg(src: Drawable, maxEdge: number): Promise<{ blob: Blob; width: number; height: number }> {
  const { w, h } = sizeOf(src)
  const { width, height } = fitWithin(w, h, maxEdge)
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#fff' // 투명 PNG가 JPEG에서 검게 나오지 않게
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(src, 0, 0, width, height)
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY })
      return { blob, width, height }
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas를 쓸 수 없어요')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(src, 0, 0, width, height)
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('인코딩 실패'))), 'image/jpeg', JPEG_QUALITY))
  return { blob, width, height }
}

function close(src: Drawable) {
  if ('close' in src) src.close()
}

function isHeic(file: File): boolean {
  return /hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

// ───── 가져오기 ─────

export interface ImportResult {
  added: Photo[]
  failed: { name: string; reason: string }[]
}

/** 파일들을 줄이고 EXIF를 지워 저장한 뒤 Photo 레코드를 만든다. 메모리를 아끼려고 한 장씩 처리 */
export async function importPhotos(files: File[], opts: { roomId?: Id; onProgress?: (done: number, total: number) => void } = {}): Promise<ImportResult> {
  const result: ImportResult = { added: [], failed: [] }
  const images = files.filter((f) => f.type.startsWith('image/') || isHeic(f))
  for (const f of files) if (!images.includes(f)) result.failed.push({ name: f.name, reason: '이미지 파일이 아니에요' })
  let done = 0
  for (const file of images) {
    try {
      const src = await decode(file)
      let encoded
      try {
        encoded = await encodeJpeg(src, MAX_EDGE)
      } finally {
        close(src)
      }
      const { blob, width, height } = encoded
      const id = uid('photo')
      const blobKey = blobKeyFor(id)
      try {
        await idbSet(blobKey, blob)
      } catch (e) {
        if (isQuotaError(e)) {
          reportSaveError(e)
          result.failed.push({ name: file.name, reason: '저장 공간이 부족해요. 설정에서 백업을 내보낸 뒤 안 쓰는 사진을 지워 주세요.' })
        } else {
          result.failed.push({ name: file.name, reason: '사진을 이 브라우저에 저장하지 못했어요.' })
        }
        opts.onProgress?.(++done, images.length)
        continue
      }
      const photo: Photo = {
        id,
        blobKey,
        name: file.name.replace(/\.[^.]+$/, '') || '사진',
        roomId: opts.roomId,
        width,
        height,
        addedAt: new Date().toISOString(),
      }
      useStore.getState().addPhoto(photo)
      result.added.push(photo)
    } catch {
      result.failed.push({
        name: file.name,
        reason: isHeic(file) ? 'HEIC를 이 브라우저가 열지 못해요. 아이폰 설정 › 카메라 › 포맷 › "높은 호환성"으로 찍거나 JPEG로 바꿔 올려 주세요.' : '이미지를 열지 못했어요',
      })
    }
    opts.onProgress?.(++done, images.length)
  }
  return result
}

/** 사진 레코드와 Blob을 함께 지운다 */
export async function deletePhoto(id: Id): Promise<void> {
  const photo = useStore.getState().home.photos.find((p) => p.id === id)
  useStore.getState().removePhoto(id)
  if (photo && !isPublic(photo.blobKey)) {
    forget(photo.blobKey)
    await idbDel(photo.blobKey).catch(() => undefined)
  }
}

async function loadBlob(photo: Pick<Photo, 'blobKey'>): Promise<Blob | undefined> {
  if (isPublic(photo.blobKey)) {
    const res = await fetch(publicUrl(photo.blobKey))
    return res.ok ? res.blob() : undefined
  }
  return idbGet<Blob>(photo.blobKey)
}

// ───── object URL 캐시 ─────

interface Entry {
  url?: string
  refs: number
  promise: Promise<string | undefined>
  timer?: ReturnType<typeof setTimeout>
  /** forget으로 캐시에서 빠짐. 마지막 release 때 바로 해제한다 */
  stale?: boolean
}
const urlCache = new Map<string, Entry>()

function revoke(e: Entry) {
  if (e.url) URL.revokeObjectURL(e.url)
  e.url = undefined
}

/** @internal 테스트용으로도 쓴다 */
export function retain(key: string): Entry {
  let e = urlCache.get(key)
  if (!e) {
    const entry: Entry = { refs: 0, promise: Promise.resolve(undefined) }
    entry.promise = idbGet<Blob>(key)
      .then((b) => {
        // 불러오는 사이 잊혔고 아무도 안 쓰면 만들지 않는다
        if (!b || (entry.stale && entry.refs === 0)) return undefined
        entry.url = URL.createObjectURL(b)
        return entry.url
      })
      .catch(() => undefined)
    urlCache.set(key, entry)
    e = entry
  }
  clearTimeout(e.timer)
  e.refs++
  return e
}

/** @internal retain이 돌려준 entry를 그대로 넘긴다 (forget 뒤에도 해제할 수 있게) */
export function release(key: string, e: Entry) {
  e.refs = Math.max(0, e.refs - 1)
  if (e.refs > 0) return
  if (e.stale || urlCache.get(key) !== e) {
    revoke(e)
    return
  }
  // 썸네일 ↔ 큰 화면 전환 때 깜빡이지 않게 조금 기다렸다가 해제
  e.timer = setTimeout(() => {
    if (e.refs > 0) return
    revoke(e)
    if (urlCache.get(key) === e) urlCache.delete(key)
  }, 4000)
}

/** @internal 캐시에서 뺀다. 아직 화면에 걸려 있으면 마지막 release 때 해제된다 */
export function forget(key: string) {
  const e = urlCache.get(key)
  if (!e) return
  clearTimeout(e.timer)
  urlCache.delete(key)
  e.stale = true
  if (e.refs === 0) revoke(e)
}

/** 사진 표시용 URL. IndexedDB Blob이면 object URL(참조 계수로 해제), 데모 사진이면 public 경로 */
export function usePhotoUrl(photo: Photo | undefined): string | undefined {
  const key = photo?.blobKey
  const [state, setState] = useState<{ key?: string; url?: string }>({})

  useEffect(() => {
    if (!key || isPublic(key)) return
    let alive = true
    const e = retain(key)
    if (e.url) setState({ key, url: e.url })
    else
      e.promise.then((url) => {
        if (alive) setState({ key, url })
      })
    return () => {
      alive = false
      release(key, e)
    }
  }, [key])

  if (!key) return undefined
  if (isPublic(key)) return publicUrl(key)
  return state.key === key ? state.url : urlCache.get(key)?.url
}

// ───── AI용 ─────

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => {
      const s = String(r.result)
      res(s.slice(s.indexOf(',') + 1))
    }
    r.onerror = () => rej(r.error ?? new Error('읽기 실패'))
    r.readAsDataURL(blob)
  })
}

function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

/** API로 보낼 base64 JPEG (긴 변 1568px 이하) */
export async function getPhotoBase64(photo: Photo): Promise<{ data: string; mediaType: 'image/jpeg' }> {
  const blob = await loadBlob(photo)
  if (!blob) throw new Error('사진 파일을 찾지 못했어요. 다시 올려 주세요.')
  const src = await decode(blob)
  try {
    const { blob: small } = await encodeJpeg(src, AI_MAX_EDGE)
    return { data: await blobToBase64(small), mediaType: 'image/jpeg' }
  } finally {
    close(src)
  }
}

// ───── 백업 ─────

export interface PhotoBlobDump {
  [blobKey: string]: { type: string; data: string }
}

/** 이 집 사진 Blob 전부를 base64로 (데모 public 사진은 제외) */
export async function exportAllPhotos(home: Pick<Home, 'photos'>): Promise<PhotoBlobDump> {
  const out: PhotoBlobDump = {}
  for (const p of home.photos) {
    if (isPublic(p.blobKey)) continue
    const blob = await idbGet<Blob>(p.blobKey).catch(() => undefined)
    if (blob) out[p.blobKey] = { type: blob.type || 'image/jpeg', data: await blobToBase64(blob) }
  }
  return out
}

/** 백업의 사진 Blob을 IndexedDB에 쓴다. 쓴 개수를 돌려준다 */
export async function importAllPhotos(dump: PhotoBlobDump): Promise<number> {
  let n = 0
  for (const [key, v] of Object.entries(dump)) {
    if (!key.startsWith(BLOB_PREFIX) || typeof v?.data !== 'string') continue
    forget(key)
    await idbSet(key, base64ToBlob(v.data, v.type || 'image/jpeg'))
    n++
  }
  return n
}

const VERSION_BACKUP_PREFIX = `${STORAGE_KEY}:backup-`

/**
 * 지금 집이 쓰지 않는 사진 Blob 지우기 (집을 바꾸거나 비운 뒤).
 * 모르는 버전이라 따로 남긴 원본(jibsa:home:backup-*)이 가리키는 사진은 남긴다.
 * 불러오기에 실패한 세션(저장 꺼짐)에서는 저장된 집의 사진일 수 있으니 아무것도 지우지 않는다.
 */
export async function pruneOrphanBlobs(home: Pick<Home, 'photos'>): Promise<number> {
  if (useStore.getState().persist.status === 'disabled') return 0
  const used = new Set(home.photos.map((p) => p.blobKey))
  let all: IDBValidKey[]
  try {
    all = await idbKeys()
  } catch {
    return 0
  }
  for (const k of all) {
    if (typeof k !== 'string' || !k.startsWith(VERSION_BACKUP_PREFIX)) continue
    // 백업을 못 읽으면 무엇을 지켜야 할지 모르니 정리를 건너뛴다
    let backup: unknown
    try {
      backup = await idbGet(k)
    } catch {
      return 0
    }
    const photos = (backup as { photos?: unknown } | undefined)?.photos
    if (Array.isArray(photos)) for (const p of photos) if (typeof p?.blobKey === 'string') used.add(p.blobKey)
  }
  let n = 0
  for (const k of all) {
    if (typeof k === 'string' && k.startsWith(BLOB_PREFIX) && !used.has(k)) {
      forget(k)
      await idbDel(k).catch(() => undefined)
      n++
    }
  }
  return n
}

export const BACKUP_APP = 'jibsa'
export const BACKUP_FORMAT = 1

export interface Backup {
  app: typeof BACKUP_APP
  format: typeof BACKUP_FORMAT
  exportedAt: string
  home: Home
  photos: PhotoBlobDump
}

/** 백업 파일 만들기. API 키는 절대 넣지 않는다 */
export async function buildBackup(home: Home): Promise<Backup> {
  const clean: Home = structuredClone(home)
  delete clean.settings.anthropicApiKey
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), home: clean, photos: await exportAllPhotos(home) }
}

// ───── 백업 검사·정리 ─────
// 남이 만든·손으로 고친 백업도 들어오므로 원소 하나하나 모양을 검사한다.
// 깨진 원소는 버리고, 빠진 배열 필드는 빈 배열로 채운다 (스토어 액션이 배열을 가정하므로).

const keysOf = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]]
const ROOM_KINDS = keysOf(ROOM_KIND_LABEL)
const CATEGORIES = keysOf(CATEGORY_INFO)
const CAPABILITIES = keysOf(CAPABILITY_LABEL)
const TRANSPORTS = keysOf(TRANSPORT_LABEL)
const MOUNTS = keysOf(MOUNT_LABEL)
const SPOT_STATUSES = keysOf(SPOT_STATUS_LABEL)

const id = z.string().min(1).max(200)
const num = z.number().finite()
const str = (max = 5000) => z.string().max(max)
const stateValue = z.union([num, z.boolean(), z.string().max(500)])
const vec2 = z.object({ x: num, y: num })
const op = z.enum(['eq', 'neq', 'gt', 'lt', 'changed'])

/** 배열이 아니면 [], 원소 중 모양이 틀린 것은 버린다 */
const listOf = <T extends z.ZodType>(schema: T) =>
  z
    .preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.unknown()))
    .transform((v): z.output<T>[] =>
      v.flatMap((item) => {
        const r = schema.safeParse(item)
        return r.success ? [r.data] : []
      }),
    )

/** http(s) 주소만 남긴다 (javascript:, data: 등은 버림) */
export function safeHttpUrl(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 2000) return undefined
  try {
    const u = new URL(v.trim())
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined
  } catch {
    return undefined
  }
}
const httpUrl = z.unknown().optional().transform(safeHttpUrl)

const roomSchema = z.object({
  id,
  name: str(300),
  kind: z.enum(ROOM_KINDS).catch('other'),
  points: listOf(vec2),
  ceilingHeight: num.positive().catch(240),
  finishes: z.object({ floor: id.optional(), walls: id.optional(), ceiling: id.optional() }).catch({}),
  notes: str().optional().catch(undefined),
})

const openingSchema = z.object({
  id,
  kind: z.enum(['door', 'sliding-door', 'window', 'opening']),
  roomId: id,
  edgeIndex: z.number().int().nonnegative(),
  offset: num,
  width: num.nonnegative(),
  height: num.nonnegative(),
  sill: num.catch(0),
})

const anchorSchema = z.object({ photoId: id, u: num.min(0).max(1), v: num.min(0).max(1) })

const spotSchema = z.object({
  id,
  roomId: id,
  name: str(300).catch(''),
  category: z.enum(CATEGORIES),
  position: vec2,
  rotation: num.catch(0),
  elevation: num.catch(0),
  mount: z.enum(MOUNTS).catch('floor'),
  candidates: listOf(id),
  chosenProductId: id.optional().catch(undefined),
  quantity: num.positive().catch(1),
  anchors: listOf(anchorSchema),
  status: z.enum(SPOT_STATUSES).catch('idea'),
  notes: str().optional().catch(undefined),
})

const iotSchema = z.object({
  transports: listOf(z.enum(TRANSPORTS)),
  matter: z.boolean().catch(false),
  role: z.enum(['endpoint', 'hub', 'border-router', 'bridge', 'coordinator', 'router', 'controller']),
  provides: listOf(z.enum(TRANSPORTS)).optional(),
  power: z.enum(['mains', 'hardwired', 'battery', 'usb', 'poe']),
  needsNeutral: z.boolean().optional().catch(undefined),
  capabilities: listOf(z.enum(CAPABILITIES)),
  haDomain: z.enum(keysOf(HA_DOMAIN_LABEL)).optional().catch(undefined),
  localControl: z.boolean().catch(false),
})

const productSchema = z.object({
  id,
  name: z.string().min(1).max(300),
  brand: str(200).optional().catch(undefined),
  category: z.enum(CATEGORIES),
  price: num.nonnegative(),
  priceUnit: z.enum(['each', 'm2', 'm']).optional().catch(undefined),
  url: httpUrl,
  imageUrl: httpUrl,
  dims: z.object({ w: num.nonnegative(), d: num.nonnegative(), h: num.nonnegative() }).catch({ w: 0, d: 0, h: 0 }),
  color: str(40).catch('#cccccc'),
  material: str(200).optional().catch(undefined),
  tags: listOf(str(60)),
  iot: iotSchema.optional().catch(undefined),
  // 백업의 제품은 사용자 제품이다 (seed 표시가 남으면 수정·삭제가 막힌다)
  source: z.enum(['seed', 'user', 'ai']).catch('user').transform((s) => (s === 'ai' ? 'ai' : 'user')),
  notes: str().optional().catch(undefined),
})

const photoSchema = z.object({
  id,
  blobKey: z.string().refine(isValidBlobKey),
  name: str(300).catch('사진'),
  roomId: id.optional().catch(undefined),
  width: num.positive(),
  height: num.positive(),
  addedAt: str(100).catch(''),
  analysis: z
    .unknown()
    .optional()
    .transform((v): PhotoAnalysis | undefined => {
      if (!v || typeof v !== 'object') return undefined
      const r = storedAnalysisSchema.safeParse(v)
      if (!r.success) return undefined
      const meta = v as { model?: unknown; analyzedAt?: unknown }
      return normalizeAnalysis(r.data, String(meta.model ?? ''), String(meta.analyzedAt ?? ''))
    }),
})

const triggerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('device'), spotId: id, capability: z.enum(CAPABILITIES), op, value: stateValue.optional() }),
  z.object({ type: z.literal('time'), at: z.string().regex(/^\d{1,2}:\d{2}$/) }),
  z.object({ type: z.literal('sun'), event: z.enum(['sunrise', 'sunset']), offsetMin: num.catch(0) }),
  z.object({ type: z.literal('presence'), home: z.boolean() }),
  z.object({ type: z.literal('manual') }),
])

const conditionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('time-range'), from: z.string().regex(/^\d{1,2}:\d{2}$/), to: z.string().regex(/^\d{1,2}:\d{2}$/) }),
  z.object({ type: z.literal('device'), spotId: id, capability: z.enum(CAPABILITIES), op: z.enum(['eq', 'neq', 'gt', 'lt']), value: stateValue }),
  z.object({ type: z.literal('presence'), home: z.boolean() }),
])

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set'), spotId: id, capability: z.enum(CAPABILITIES), value: stateValue }),
  z.object({ type: z.literal('scene'), sceneId: id }),
  z.object({ type: z.literal('notify'), message: str(1000) }),
  z.object({ type: z.literal('delay'), seconds: num.nonnegative() }),
])

const automationSchema = z.object({
  id,
  name: str(300).catch(''),
  enabled: z.boolean().catch(true),
  trigger: triggerSchema,
  conditions: listOf(conditionSchema),
  actions: listOf(actionSchema),
})

const sceneSchema = z.object({
  id,
  name: str(300).catch(''),
  icon: str(20).optional().catch(undefined),
  states: listOf(z.object({ spotId: id, capability: z.enum(CAPABILITIES), value: stateValue })),
})

const settingsSchema = z
  .object({
    aiModel: str(100).optional().catch(undefined),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
    budget: num.nonnegative().optional().catch(undefined),
    lat: num.min(-90).max(90).optional().catch(undefined),
    lng: num.min(-180).max(180).optional().catch(undefined),
  })
  .catch({})

const homeSchema = z.object({
  id,
  name: str(300),
  areaM2: num.nonnegative().catch(0),
  rooms: listOf(roomSchema),
  openings: listOf(openingSchema),
  spots: listOf(spotSchema),
  products: listOf(productSchema),
  photos: listOf(photoSchema),
  automations: listOf(automationSchema),
  scenes: listOf(sceneSchema),
  settings: settingsSchema,
  scheduleChecks: z.record(z.string().max(1000), z.boolean()).optional().catch(undefined),
  createdAt: str(100).catch(''),
  updatedAt: str(100).catch(''),
})

const uniqueById = <T extends { id: Id }>(list: T[]): T[] => {
  const seen = new Set<Id>()
  return list.filter((x) => !seen.has(x.id) && (seen.add(x.id), true))
}

/** 백업의 home을 검사·정리한다. id/name이 없으면 throw. 서로 가리키는 참조도 맞춘다 */
export function normalizeBackupHome(raw: unknown): Home {
  const r = homeSchema.safeParse(raw)
  if (!r.success) throw new Error(`home.${r.error.issues[0]?.path.join('.') ?? ''}`)
  const h = r.data
  const rooms = uniqueById(h.rooms)
  const roomIds = new Set(rooms.map((x) => x.id))
  const photos = uniqueById(h.photos).map((p) => (p.roomId && !roomIds.has(p.roomId) ? { ...p, roomId: undefined } : p))
  const photoIds = new Set(photos.map((p) => p.id))
  const spots = uniqueById(h.spots)
    .filter((sp) => roomIds.has(sp.roomId))
    .map((sp) => ({ ...sp, anchors: sp.anchors.filter((a) => photoIds.has(a.photoId)) }))
  const settings: HomeSettings = { ...DEFAULT_SETTINGS }
  for (const [k, v] of Object.entries(h.settings)) if (v !== undefined) Object.assign(settings, { [k]: v })
  // 백업에 키가 섞여 들어왔더라도 받지 않는다 (스키마에 없어서 이미 빠짐)
  return {
    id: h.id,
    name: h.name,
    areaM2: h.areaM2,
    rooms,
    openings: uniqueById(h.openings).filter((o) => roomIds.has(o.roomId)),
    spots,
    products: uniqueById(h.products),
    photos,
    automations: uniqueById(h.automations),
    scenes: uniqueById(h.scenes),
    settings,
    scheduleChecks: h.scheduleChecks,
    createdAt: h.createdAt,
    updatedAt: h.updatedAt,
    version: 1,
  }
}

/** 백업 파일 내용 검사. 잘못되면 한국어 메시지 Error */
export function parseBackup(raw: unknown): Backup {
  const fail = (why: string): never => {
    throw new Error(`집사 백업 파일이 아니에요 (${why})`)
  }
  if (!raw || typeof raw !== 'object') fail('JSON 객체 아님')
  const b = raw as Partial<Backup>
  if (b.app !== BACKUP_APP) fail('app 필드')
  if (b.format !== BACKUP_FORMAT) fail(`지원하지 않는 형식 ${String(b.format)}`)
  const h = b.home as Partial<Home> | undefined
  if (!h || typeof h !== 'object') fail('home 없음')
  if (typeof h!.id !== 'string' || typeof h!.name !== 'string') fail('home.id/name')
  for (const k of ['rooms', 'openings', 'spots', 'products', 'photos', 'automations', 'scenes'] as const) {
    if (h![k] !== undefined && !Array.isArray(h![k])) fail(`home.${k}`)
  }
  if (h!.version !== 1) fail('스키마 버전')
  let home: Home
  try {
    home = normalizeBackupHome(h)
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e))
  }
  // 사진 Blob은 이 집이 쓰는 'photo-blob:' 키만, 문자열 data만 받는다
  const used = new Set(home.photos.map((p) => p.blobKey))
  const photos: PhotoBlobDump = {}
  if (b.photos && typeof b.photos === 'object') {
    for (const [key, v] of Object.entries(b.photos)) {
      if (!used.has(key) || !key.startsWith(BLOB_PREFIX) || typeof v?.data !== 'string') continue
      photos[key] = { type: typeof v.type === 'string' && /^image\/[\w.+-]+$/.test(v.type) ? v.type : 'image/jpeg', data: v.data }
    }
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: String(b.exportedAt ?? ''), home, photos }
}
