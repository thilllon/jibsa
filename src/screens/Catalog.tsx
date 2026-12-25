import { useEffect, useMemo, useRef, useState } from 'react'
import type { Id, Product } from '../types.ts'
import { useAllProducts, useStore } from '../store.ts'
import { SEED_PRODUCTS } from '../data/catalog.ts'
import { navigate, useQuery } from '../lib/router.ts'
import { uid } from '../lib/util.ts'
import { Button, EmptyState, PageHeader } from '../components/ui.tsx'
import { ProductCard } from '../components/catalog/ProductCard.tsx'
import { ProductFilterBar, Chip } from '../components/catalog/ProductFilterBar.tsx'
import { CategoryNav, type NavValue } from '../components/catalog/CategoryNav.tsx'
import { ProductDetail } from '../components/catalog/ProductDetail.tsx'
import { ProductFormDialog } from '../components/catalog/ProductForm.tsx'
import { EMPTY_FILTER, countByCategory, emptyProductDraft, filterProducts, type ProductDraft, type ProductFilter } from '../components/catalog/logic.ts'
import { buildExport, downloadText, parseImport, planImport } from '../components/catalog/productIo.ts'

type Editing = { kind: 'new' } | { kind: 'edit'; product: Product } | { kind: 'clone'; product: Product }

function toDraft(p: Product, clone: boolean): ProductDraft {
  const { id: _id, ...rest } = p
  void _id
  return { ...structuredClone(rest), name: clone ? `${p.name} (복제)` : p.name, source: clone ? 'user' : p.source }
}

const PAGE = 60

/** 카탈로그: 기본 + 내 제품 전체를 둘러보고, 고치고, 자리에 넣는다 */
export default function Catalog() {
  const products = useAllProducts()
  const userProducts = useStore((s) => s.home.products)
  const addProduct = useStore((s) => s.addProduct)
  const mutate = useStore((s) => s.mutate)

  const query = useQuery()
  const productParam = query.get('product')
  const [nav, setNav] = useState<NavValue>({ kind: 'all' })
  const [filter, setFilter] = useState<ProductFilter>(EMPTY_FILTER)
  const [mineOnly, setMineOnly] = useState(false)
  const [detailId, setDetailId] = useState<Id | null>(productParam)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (productParam) setDetailId(productParam)
  }, [productParam])

  // 기본 정렬에서는 내가 추가한 제품이 시드 169개 뒤에 묻히지 않도록 앞에 둔다
  const scope = useMemo(() => {
    const mine = products.filter((p) => p.source !== 'seed')
    return mineOnly ? mine : [...mine, ...products.filter((p) => p.source === 'seed')]
  }, [products, mineOnly])
  const counts = useMemo(() => countByCategory(scope), [scope])
  const list = useMemo(
    () =>
      filterProducts(scope, {
        ...filter,
        group: nav.kind === 'group' ? nav.group : undefined,
        categories: nav.kind === 'category' ? [nav.category] : [],
      }),
    [scope, filter, nav],
  )
  const detail = detailId ? products.find((p) => p.id === detailId) : undefined

  useEffect(() => setLimit(PAGE), [nav, filter, mineOnly])

  function closeDetail() {
    setDetailId(null)
    if (productParam) navigate('/app/catalog')
  }

  function save(draft: ProductDraft) {
    if (!editing) return
    if (editing.kind === 'edit') {
      // 지운 선택 필드도 반영되도록 통째로 교체
      const id = editing.product.id
      mutate((h) => {
        const i = h.products.findIndex((p) => p.id === id)
        if (i >= 0) h.products[i] = { ...draft, id }
      })
      setDetailId(id)
    } else {
      const id = addProduct({ ...draft, source: 'user' })
      setDetailId(id)
    }
    setEditing(null)
  }

  function exportMine() {
    if (!userProducts.length) {
      setMsg({ tone: 'err', text: '내보낼 내 제품이 없어요. 제품을 추가하거나 기본 제품을 복제해 보세요.' })
      return
    }
    const d = new Date()
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    downloadText(`jibsa-products-${stamp}.json`, buildExport(userProducts))
    setMsg({ tone: 'ok', text: `내 제품 ${userProducts.length}개를 내보냈어요.` })
  }

  async function importFile(file: File) {
    try {
      const { products: incoming, skipped } = parseImport(await file.text())
      const plan = planImport(incoming, new Set(userProducts.map((p) => p.id)), new Set(SEED_PRODUCTS.map((p) => p.id)), () => uid('prod'))
      mutate((h) => {
        for (const p of plan.update) {
          const i = h.products.findIndex((x) => x.id === p.id)
          if (i >= 0) h.products[i] = p
        }
        h.products.push(...plan.add)
      })
      setMsg({
        tone: 'ok',
        text: `새로 ${plan.add.length}개, 갱신 ${plan.update.length}개를 가져왔어요.${skipped ? ` 형식이 맞지 않는 ${skipped}개는 건너뛰었어요.` : ''}`,
      })
    } catch (e) {
      setMsg({ tone: 'err', text: `가져오지 못했어요: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  return (
    <div>
      <PageHeader
        title="카탈로그"
        sub={`기본 ${SEED_PRODUCTS.length}개 + 내 제품 ${userProducts.length}개`}
        actions={
          <>
            <Button variant="ghost" onClick={() => fileRef.current?.click()}>
              가져오기
            </Button>
            <Button variant="ghost" onClick={exportMine}>
              내보내기
            </Button>
            <Button variant="primary" onClick={() => setEditing({ kind: 'new' })}>
              + 제품 추가
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-hidden
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importFile(f)
                e.target.value = ''
              }}
            />
          </>
        }
      />

      {msg ? (
        <div role="status" className={`mb-3 flex items-start gap-2 rounded-xl px-3 py-2 text-[13px] ${msg.tone === 'ok' ? 'bg-leaf-soft text-leaf' : 'bg-brick-soft text-brick'}`}>
          <span className="flex-1">{msg.text}</span>
          <button type="button" className="text-[12px] underline" onClick={() => setMsg(null)}>
            닫기
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="lg:sticky lg:top-5 lg:max-h-[calc(100dvh-2.5rem)] lg:w-48 lg:shrink-0 lg:overflow-y-auto lg:pr-1">
          <CategoryNav value={nav} onChange={setNav} counts={counts} total={scope.length} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <ProductFilterBar filter={filter} onChange={setFilter} scope={scope} showCategories={false} />
          <div className="flex items-center gap-2">
            <p className="flex-1 text-[12.5px] text-ink-3" aria-live="polite">
              {list.length}개
            </p>
            <Chip active={mineOnly} onClick={() => setMineOnly((v) => !v)}>
              내 제품만
            </Chip>
          </div>

          {list.length ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {list.slice(0, limit).map((p) => (
                  <ProductCard key={p.id} product={p} onClick={() => setDetailId(p.id)} ariaLabel={`${p.name} 자세히`} />
                ))}
              </div>
              {list.length > limit ? (
                <Button className="self-center" onClick={() => setLimit((n) => n + PAGE)}>
                  더 보기 ({list.length - limit}개 남음)
                </Button>
              ) : null}
            </>
          ) : (
            <EmptyState
              title={products.length ? '조건에 맞는 제품이 없어요' : '카탈로그가 비어 있어요'}
              action={
                <Button variant="primary" onClick={() => setEditing({ kind: 'new' })}>
                  + 제품 추가
                </Button>
              }
            >
              원하는 제품을 직접 추가하면 자리마다 후보로 넣고 비교할 수 있어요.
            </EmptyState>
          )}
        </div>
      </div>

      {detail ? (
        <ProductDetail
          key={detail.id}
          product={detail}
          onClose={closeDetail}
          onEdit={() => setEditing({ kind: 'edit', product: detail })}
          onClone={() => setEditing({ kind: 'clone', product: detail })}
        />
      ) : null}

      {editing ? (
        <ProductFormDialog
          title={editing.kind === 'edit' ? '제품 수정' : editing.kind === 'clone' ? '복제해서 새 제품' : '제품 추가'}
          initial={
            editing.kind === 'new'
              ? emptyProductDraft(nav.kind === 'category' ? nav.category : 'decor')
              : toDraft(editing.product, editing.kind === 'clone')
          }
          submitLabel={editing.kind === 'edit' ? '저장' : '추가'}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  )
}
