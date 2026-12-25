import * as z from 'zod/v4'
import type { Home, Id, Mount, Photo, PhotoAnalysis, Product, ProductCategory, Room, RoomKind, Spot, Vec2 } from '../types.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL } from './labels.ts'
import { bounds, clamp, polygonCentroid, uid } from './util.ts'
import { SEED_PRODUCTS } from '../data/catalog.ts'

/**
 * 사진 AI 분석 (BYOK). 사용자 본인 API 키로 브라우저에서 Anthropic API를 직접 부른다.
 * 키와 사진은 이 브라우저 → Anthropic 외에는 어디로도 가지 않는다.
 */

export const AI_MODELS: { id: string; label: string; note: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: '가장 꼼꼼해요. 사진 한 장에 수백 원 정도' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: '정확도와 비용의 균형' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: '가장 빠르고 저렴해요. 큰 그림만 볼 때' },
]
export const DEFAULT_AI_MODEL = 'claude-opus-5-5'

// ───── 스키마 ─────

const ROOM_KINDS = Object.keys(ROOM_KIND_LABEL) as [RoomKind, ...RoomKind[]]
const CATEGORIES = Object.keys(CATEGORY_INFO) as [ProductCategory, ...ProductCategory[]]
const MOUNTS = ['floor', 'wall', 'ceiling', 'counter'] as const satisfies readonly Mount[]

// 범위 제약(min/max)은 구조화 출력이 강제하지 않으니 걸지 않고, 받은 뒤 normalizeAnalysis에서 다듬는다.
export const analysisSchema = z.object({
  roomKind: z.enum(ROOM_KINDS),
  summary: z.string().describe('이 공간의 현재 상태와 리모델링 방향을 2~3문장으로'),
  estimatedSize: z
    .object({
      widthCm: z.number().describe('사진에 보이는 방의 가로 폭 추정 cm'),
      depthCm: z.number().describe('방의 깊이 추정 cm'),
      ceilingCm: z.number().describe('천장 높이 추정 cm'),
    })
    .nullable(),
  surfaces: z.array(
    z.object({
      surface: z.enum(['floor', 'walls', 'ceiling']),
      material: z.string(),
      condition: z.enum(['good', 'worn', 'damaged']),
      recommendation: z.string(),
    }),
  ),
  existingItems: z.array(
    z.object({
      label: z.string(),
      u: z.number().describe('이미지 가로 위치 0~1 (왼쪽 0)'),
      v: z.number().describe('이미지 세로 위치 0~1 (위 0)'),
      keep: z.boolean(),
    }),
  ),
  suggestedSpots: z.array(
    z.object({
      name: z.string(),
      category: z.enum(CATEGORIES),
      mount: z.enum(MOUNTS),
      u: z.number(),
      v: z.number(),
      rationale: z.string(),
    }),
  ),
  issues: z.array(z.string()),
})

export type RawAnalysis = z.infer<typeof analysisSchema>

/**
 * 저장된 분석(IndexedDB·백업)을 다시 읽을 때 쓰는 스키마.
 * normalizeAnalysis는 크기를 모르면 estimatedSize를 비워 두므로(undefined), 저장본에서는 null과 undefined를 모두 받는다.
 * 모델 출력용 analysisSchema는 구조화 출력 때문에 nullable을 그대로 둔다.
 */
export const storedAnalysisSchema = analysisSchema.extend({
  estimatedSize: analysisSchema.shape.estimatedSize.unwrap().nullish(),
})

export type StoredRawAnalysis = z.infer<typeof storedAnalysisSchema>

export const SYSTEM_PROMPT = `당신은 한국 아파트 리모델링 현장 실측·견적 전문가입니다. 사용자가 보낸 방 사진 한 장을 보고, 인테리어 시공 계획에 바로 쓸 수 있는 조사 결과를 만듭니다.

원칙
- 사진에서 보이는 근거로만 판단하고, 추정이면 추정이라고 씁니다. 보이지 않는 것을 지어내지 않습니다.
- 한국어로, 짧고 구체적으로 씁니다. 시공 용어는 현장에서 쓰는 말(걸레받이, 몰딩, 도배, 덧방, 실리콘, 중문, 우물천장 등)을 씁니다.

크기 추정 (cm)
- 기준 치수: 방문 약 90×210, 현관문 약 100×210, 콘센트 높이 바닥에서 약 30, 스위치 높이 약 120, 천장 높이 약 230(욕실 약 220), 바닥 장판·마루 한 장 폭 약 20, 욕실 타일 30×60 또는 60×60.
- 사진에 방 전체가 안 보이면 보이는 범위로 추정하고 summary에 그 사실을 적습니다. 판단이 불가능하면 estimatedSize는 null.

surfaces
- 바닥(floor)·벽(walls)·천장(ceiling) 각각 현재 마감재와 상태(good/worn/damaged), 그리고 무엇을 하면 좋을지 한 문장 권장.

existingItems
- 지금 있는 가구·설비·조명·스위치·콘센트 등. u, v는 그 물건 중심의 이미지 좌표(0~1, 왼쪽 위 기준).
- keep: 리모델링 후에도 그대로 쓸 만하면 true, 교체·철거 대상이면 false.

suggestedSpots (가장 중요)
- 새 제품이나 IoT 기기가 들어갈 "자리"를 제안합니다. u, v는 그 자리가 사진에서 놓일 위치.
- 빠뜨리기 쉬운 것까지 챙깁니다: 천장 조명(다운라이트·메인등), 문 옆 스마트 스위치(구축 아파트는 중성선 없는 경우가 많음), 재실·문열림·온습도 센서, 창마다 커튼 또는 전동 블라인드, 콘센트 추가·스마트 플러그, 수납(붙박이장·선반), 욕실은 누수 센서와 환풍, 주방은 후드 주변 조명.
- 방 종류에 맞게 4~10개. rationale에는 왜 그 자리인지 한 문장.
- mount: 바닥(floor) / 벽(wall) / 천장(ceiling) / 상판(counter).

issues
- 하자·주의점: 곰팡이, 결로, 누수 흔적, 몰딩 들뜸, 벽지 들뜸, 타일 깨짐, 실리콘 변색, 단차, 노후 배선 등. 없으면 빈 배열.`

// ───── 분석 호출 ─────

export interface AnalyzeOptions {
  apiKey: string
  model?: string
  /** 사용자가 정해둔 방 이름·종류 힌트 */
  roomHint?: string
  signal?: AbortSignal
}

export function buildUserPrompt(photo: Pick<Photo, 'name' | 'width' | 'height'>, roomHint?: string): string {
  const lines = [`사진 파일: ${photo.name} (${photo.width}×${photo.height}px)`]
  if (roomHint) lines.push(`사용자가 지정한 공간: ${roomHint}`)
  lines.push('이 사진을 조사해서 정해진 형식으로 답해 주세요.')
  return lines.join('\n')
}

/** 사진 한 장 분석. 실패하면 한국어 메시지를 가진 Error를 던진다. 취소는 name === 'AbortError' */
export async function analyzePhoto(photo: Photo, opts: AnalyzeOptions): Promise<PhotoAnalysis> {
  if (!opts.apiKey.trim()) throw new Error('설정에서 Anthropic API 키를 먼저 입력하세요.')
  const model = opts.model || DEFAULT_AI_MODEL
  // SDK는 분석할 때만 불러온다 (첫 화면 번들을 가볍게)
  const [{ default: Anthropic }, { zodOutputFormat }, { getPhotoBase64 }] = await Promise.all([
    import('@anthropic-ai/sdk'),
    import('@anthropic-ai/sdk/helpers/zod'),
    import('./photos.ts'),
  ])
  const image = await getPhotoBase64(photo)
  const client = new Anthropic({ apiKey: opts.apiKey.trim(), dangerouslyAllowBrowser: true })

  let message
  try {
    message = await client.messages.parse(
      {
        model,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        output_config: { effort: 'medium', format: zodOutputFormat(analysisSchema) },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
              { type: 'text', text: buildUserPrompt(photo, opts.roomHint) },
            ],
          },
        ],
      },
      { signal: opts.signal },
    )
  } catch (e) {
    throw describeAiError(e, Anthropic)
  }

  if (message.stop_reason === 'refusal') throw new Error('이 사진은 분석할 수 없다는 답을 받았어요. 다른 사진으로 시도해 보세요.')
  if (message.stop_reason === 'max_tokens') throw new Error('응답이 너무 길어 잘렸어요. 다시 시도하거나 다른 모델을 골라 보세요.')
  if (!message.parsed_output) throw new Error('분석 결과를 읽지 못했어요. 다시 시도해 보세요.')
  return normalizeAnalysis(message.parsed_output, model, new Date().toISOString())
}

type SdkErrors = {
  APIUserAbortError: new (...a: never[]) => Error
  AuthenticationError: new (...a: never[]) => Error
  PermissionDeniedError: new (...a: never[]) => Error
  RateLimitError: new (...a: never[]) => Error
  APIConnectionError: new (...a: never[]) => Error
  BadRequestError: new (...a: never[]) => Error
  NotFoundError: new (...a: never[]) => Error
  InternalServerError: new (...a: never[]) => Error
  APIError: new (...a: never[]) => Error
}

/** SDK 오류 → 사용자에게 보여줄 한국어 Error */
export function describeAiError(e: unknown, sdk: SdkErrors): Error {
  if (e instanceof sdk.APIUserAbortError || (e instanceof Error && e.name === 'AbortError')) {
    const err = new Error('분석을 취소했어요.')
    err.name = 'AbortError'
    return err
  }
  if (e instanceof sdk.AuthenticationError) return new Error('API 키를 확인하세요. 키가 틀렸거나 폐기된 것 같아요.')
  if (e instanceof sdk.PermissionDeniedError) return new Error('이 키로는 해당 모델을 쓸 권한이 없어요. 콘솔에서 권한·결제를 확인하세요.')
  if (e instanceof sdk.RateLimitError) return new Error('요청이 너무 많아요. 잠시 뒤 다시 시도하세요.')
  if (e instanceof sdk.APIConnectionError) return new Error('Anthropic 서버에 연결하지 못했어요. 네트워크를 확인하세요.')
  if (e instanceof sdk.NotFoundError) return new Error('모델을 찾지 못했어요. 설정에서 다른 모델을 골라 보세요.')
  if (e instanceof sdk.BadRequestError) {
    const msg = e.message || ''
    if (/credit|balance/i.test(msg)) return new Error('API 크레딧이 부족해요. 콘솔에서 결제 상태를 확인하세요.')
    return new Error(`요청이 거절됐어요: ${msg.slice(0, 160)}`)
  }
  if (e instanceof sdk.InternalServerError) return new Error('Anthropic 서버가 바빠요. 잠시 뒤 다시 시도하세요.')
  if (e instanceof sdk.APIError) return new Error(`분석에 실패했어요: ${e.message.slice(0, 160)}`)
  if (e instanceof Error && /structured output/i.test(e.message)) return new Error('분석 결과 형식이 맞지 않아요. 다시 시도해 보세요.')
  return e instanceof Error ? e : new Error(String(e))
}

const round = (n: number) => Math.round(n)
const unit = (n: number) => (Number.isFinite(n) ? clamp(n, 0, 1) : 0.5)

/** 모델 출력 → 저장 형식. 좌표는 0~1로, 크기는 상식 범위로 자른다 */
export function normalizeAnalysis(raw: RawAnalysis | StoredRawAnalysis, model: string, analyzedAt: string): PhotoAnalysis {
  const size = raw.estimatedSize
  const okSize = size && [size.widthCm, size.depthCm, size.ceilingCm].every((n) => Number.isFinite(n) && n > 0)
  return {
    model,
    analyzedAt,
    roomKind: raw.roomKind,
    summary: raw.summary.trim(),
    estimatedSize: okSize
      ? {
          widthCm: round(clamp(size.widthCm, 80, 2000)),
          depthCm: round(clamp(size.depthCm, 80, 2000)),
          ceilingCm: round(clamp(size.ceilingCm, 180, 400)),
        }
      : undefined,
    surfaces: raw.surfaces.slice(0, 6),
    existingItems: raw.existingItems.slice(0, 40).map((it) => ({ ...it, u: unit(it.u), v: unit(it.v) })),
    suggestedSpots: raw.suggestedSpots.slice(0, 20).map((s) => ({ ...s, name: s.name.trim() || CATEGORY_INFO[s.category].label, u: unit(s.u), v: unit(s.v) })),
    issues: raw.issues.map((s) => s.trim()).filter(Boolean),
  }
}

// ───── 분석 → 자리 (순수 함수) ─────

/** 카테고리별 기본 설치면 */
export function defaultMount(category: ProductCategory): Mount {
  switch (category) {
    case 'lighting':
    case 'ceiling':
    case 'speaker':
      return 'ceiling'
    case 'switch':
    case 'outlet':
    case 'sensor':
    case 'curtain':
    case 'blind':
    case 'lock':
    case 'camera':
    case 'climate':
    case 'shelf':
    case 'wallpaper':
    case 'paint':
    case 'molding':
    case 'tile':
    case 'network':
      return 'wall'
    case 'sink':
    case 'faucet':
      return 'counter'
    default:
      return 'floor'
  }
}

/** 설치 높이 추정 cm (바닥에서 아랫면까지) */
export function estimateElevation(category: ProductCategory, mount: Mount, ceilingHeight: number): number {
  if (mount === 'ceiling') return Math.max(0, ceilingHeight - (category === 'lighting' ? 5 : 2))
  if (mount === 'counter') return 85
  if (mount === 'floor') return 0
  switch (category) {
    case 'outlet':
      return 30
    case 'switch':
    case 'lock':
      return 110
    case 'sensor':
    case 'camera':
      return 200
    case 'curtain':
    case 'blind':
      return Math.max(0, ceilingHeight - 10)
    case 'climate':
      return 190
    case 'shelf':
      return 120
    default:
      return 100
  }
}

/**
 * 사진 위 (u, v) → 평면 위 대략의 점.
 * 사진만으로는 카메라 위치를 모르니, 방 중심에서 u는 가로, v는 깊이 쪽으로 조금 퍼뜨린다.
 * 정확한 자리는 사용자가 평면도에서 끌어 옮긴다.
 */
export function estimatePlanPosition(room: Pick<Room, 'points'>, u: number, v: number): Vec2 {
  if (!room.points.length) return { x: 0, y: 0 }
  const c = polygonCentroid(room.points)
  const b = bounds(room.points)
  const w = b.maxX - b.minX
  const d = b.maxY - b.minY
  const margin = Math.min(30, w / 4, d / 4)
  const x = c.x + (unit(u) - 0.5) * w * 0.7
  const y = c.y + (unit(v) - 0.5) * d * 0.7
  return {
    x: round(clamp(x, b.minX + margin, b.maxX - margin)),
    y: round(clamp(y, b.minY + margin, b.maxY - margin)),
  }
}

/** 같은 카테고리 기본 제품 중 가격이 중간 등급에 가까운 순으로 n개 */
export function pickCandidates(products: Product[], category: ProductCategory, n = 3): Id[] {
  const pool = products.filter((p) => p.category === category && p.source === 'seed')
  if (!pool.length) return []
  const prices = pool.map((p) => p.price).sort((a, b) => a - b)
  const mid = prices[Math.floor((prices.length - 1) / 2)]
  return [...pool]
    .sort((a, b) => Math.abs(a.price - mid) - Math.abs(b.price - mid) || a.price - b.price || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((p) => p.id)
}

export interface ApplyOptions {
  photoId: Id
  /** 자리를 넣을 방. 없으면 사진의 방 */
  roomId?: Id
  /** 추가할 suggestedSpots 번호 */
  indices: number[]
  /** 분석이 본 방 종류로 바꾸기 */
  setRoomKind?: boolean
  /** 후보를 고를 제품 목록 (기본: 기본 카탈로그 + 이 집 제품) */
  products?: Product[]
  makeId?: () => Id
}

/** 분석 제안 → Spot 레코드 (저장하지 않음) */
export function spotsFromAnalysis(analysis: PhotoAnalysis, room: Room, photoId: Id, indices: number[], products: Product[], makeId: () => Id = () => uid('spot')): Spot[] {
  const out: Spot[] = []
  for (const i of [...new Set(indices)].sort((a, b) => a - b)) {
    const s = analysis.suggestedSpots[i]
    if (!s) continue
    out.push({
      id: makeId(),
      roomId: room.id,
      name: s.name,
      category: s.category,
      position: estimatePlanPosition(room, s.u, s.v),
      rotation: 0,
      elevation: estimateElevation(s.category, s.mount, room.ceilingHeight),
      mount: s.mount,
      candidates: pickCandidates(products, s.category),
      quantity: 1,
      anchors: [{ photoId, u: s.u, v: s.v }],
      status: 'idea',
      notes: s.rationale || undefined,
    })
  }
  return out
}

/**
 * 분석 제안을 집에 반영한다. immer draft에 그대로 쓴다:
 *   mutate((d) => applyAnalysis(d, { photoId, indices }))
 * 만든 자리 id 목록을 돌려준다.
 */
export function applyAnalysis(home: Home, opts: ApplyOptions): Id[] {
  const photo = home.photos.find((p) => p.id === opts.photoId)
  if (!photo?.analysis) return []
  const roomId = opts.roomId ?? photo.roomId
  const room = home.rooms.find((r) => r.id === roomId)
  if (!room) return []
  if (photo.roomId !== room.id) photo.roomId = room.id
  if (opts.setRoomKind) room.kind = photo.analysis.roomKind
  const products = opts.products ?? [...SEED_PRODUCTS, ...home.products]
  const spots = spotsFromAnalysis(photo.analysis, room, photo.id, opts.indices, products, opts.makeId)
  home.spots.push(...spots)
  return spots.map((s) => s.id)
}

/**
 * 분석의 추정 크기로 새 방(직사각형)을 만든다. 기존 방들 오른쪽에 붙여 놓아 겹치지 않게.
 * 정확한 모양은 평면도에서 고친다.
 */
export function roomFromAnalysis(home: Pick<Home, 'rooms'>, analysis: PhotoAnalysis, name: string, makeId: () => Id = () => uid('room')): Room {
  const w = analysis.estimatedSize?.widthCm ?? 360
  const d = analysis.estimatedSize?.depthCm ?? 360
  const all = home.rooms.flatMap((r) => r.points)
  const x0 = all.length ? Math.ceil(bounds(all).maxX / 10) * 10 + 60 : 0
  const y0 = all.length ? Math.floor(bounds(all).minY / 10) * 10 : 0
  return {
    id: makeId(),
    name,
    kind: analysis.roomKind,
    points: [
      { x: x0, y: y0 },
      { x: x0 + w, y: y0 },
      { x: x0 + w, y: y0 + d },
      { x: x0, y: y0 + d },
    ],
    ceilingHeight: analysis.estimatedSize?.ceilingCm ?? (analysis.roomKind === 'bathroom' ? 220 : 230),
    finishes: {},
  }
}
