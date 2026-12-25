import { z } from 'zod'
import type { Product } from '../../types.ts'
import { CATEGORY_INFO, CAPABILITY_LABEL, HA_DOMAIN_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'

/** 사용자 제품 JSON 내보내기·가져오기. 남이 만든 파일도 받으므로 zod로 모양을 검사한다. */

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]]

const iotSchema = z.object({
  transports: z.array(z.enum(keys(TRANSPORT_LABEL))),
  matter: z.boolean(),
  role: z.enum(['endpoint', 'hub', 'border-router', 'bridge', 'coordinator', 'router', 'controller']),
  provides: z.array(z.enum(keys(TRANSPORT_LABEL))).optional(),
  power: z.enum(['mains', 'hardwired', 'battery', 'usb', 'poe']),
  needsNeutral: z.boolean().optional(),
  capabilities: z.array(z.enum(keys(CAPABILITY_LABEL))),
  haDomain: z.enum(keys(HA_DOMAIN_LABEL)).optional(),
  localControl: z.boolean(),
})

const productSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(300),
  brand: z.string().max(200).optional(),
  category: z.enum(keys(CATEGORY_INFO)),
  price: z.number().finite().nonnegative(),
  priceUnit: z.enum(['each', 'm2', 'm']).optional(),
  url: z.string().max(2000).optional(),
  imageUrl: z.string().max(2000).optional(),
  dims: z.object({ w: z.number().finite().nonnegative(), d: z.number().finite().nonnegative(), h: z.number().finite().nonnegative() }),
  color: z.string().max(40),
  material: z.string().max(200).optional(),
  tags: z.array(z.string().max(60)).max(60),
  iot: iotSchema.optional(),
  source: z.enum(['seed', 'user', 'ai']).optional(),
  notes: z.string().max(5000).optional(),
})

export const EXPORT_KIND = 'jibsa-products'

export function buildExport(products: Product[]): string {
  return JSON.stringify({ kind: EXPORT_KIND, version: 1, exportedAt: new Date().toISOString(), products }, null, 2)
}

export interface ImportResult {
  products: Product[]
  /** 형식이 맞지 않아 건너뛴 항목 수 */
  skipped: number
}

/** JSON 문자열 → 제품 목록. 배열이나 {products: [...]} 둘 다 받는다. 형식 자체가 틀리면 throw */
export function parseImport(text: string): ImportResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('JSON 형식이 아니에요')
  }
  const list = Array.isArray(data) ? data : (data as { products?: unknown })?.products
  if (!Array.isArray(list)) throw new Error('제품 목록(products)을 찾지 못했어요')
  const products: Product[] = []
  let skipped = 0
  for (const item of list) {
    const r = productSchema.safeParse(item)
    if (!r.success) {
      skipped++
      continue
    }
    // 가져온 제품은 항상 사용자 제품으로 (seed 표시가 남으면 수정·삭제가 막힌다)
    products.push({ ...r.data, source: r.data.source === 'ai' ? 'ai' : 'user' } as Product)
  }
  return { products, skipped }
}

/**
 * 가져온 제품을 기존 사용자 제품과 합칠 계획.
 * 같은 id가 이미 있으면 덮어쓰고, 기본 카탈로그(seed) id와 겹치면 새 id를 받는다.
 */
export function planImport(
  incoming: Product[],
  existingUserIds: Set<string>,
  seedIds: Set<string>,
  newId: () => string,
): { add: Product[]; update: Product[] } {
  const add: Product[] = []
  const update: Product[] = []
  const seen = new Set<string>()
  for (const p of incoming) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    if (existingUserIds.has(p.id)) update.push(p)
    else if (seedIds.has(p.id)) add.push({ ...p, id: newId() })
    else add.push(p)
  }
  return { add, update }
}

export function downloadText(filename: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
