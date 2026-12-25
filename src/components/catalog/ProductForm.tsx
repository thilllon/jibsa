import { useId, useState, type FormEvent } from 'react'
import type { Product, ProductCategory } from '../../types.ts'
import { CATEGORY_GROUP_LABEL, CATEGORY_INFO } from '../../lib/labels.ts'
import { Button, Field, Input, Select, Textarea } from '../ui.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { Modal } from './Modal.tsx'
import { NumberField } from './NumberField.tsx'
import { IotSpecEditor } from './IotSpecEditor.tsx'
import { GROUPS, categoriesOf } from './ProductFilterBar.tsx'
import { cleanDraft, defaultIotSpec, guessFromUrl, isHexColor, parseTags, validateProduct, type ProductDraft, type ProductErrors } from './logic.ts'

export function CategorySelect({ value, onChange, id, ...rest }: { value: ProductCategory; onChange: (c: ProductCategory) => void; id?: string; 'aria-label'?: string }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value as ProductCategory)} aria-label={rest['aria-label']}>
      {GROUPS.map((g) => (
        <optgroup key={g} label={CATEGORY_GROUP_LABEL[g]}>
          {categoriesOf(g).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_INFO[c].emoji} {CATEGORY_INFO[c].label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}

function Err({ msg }: { msg?: string }) {
  return msg ? (
    <span role="alert" className="text-[12px] text-brick">
      {msg}
    </span>
  ) : null
}

/** 제품 추가·수정 폼. 저장하면 정리된 draft를 넘긴다 (id는 호출하는 쪽이 정한다) */
export function ProductForm({
  initial,
  onSave,
  onCancel,
  submitLabel = '저장',
}: {
  initial: ProductDraft
  onSave: (draft: ProductDraft) => void
  onCancel: () => void
  submitLabel?: string
}) {
  const [draft, setDraft] = useState<ProductDraft>(initial)
  const [tagsText, setTagsText] = useState(initial.tags.join(', '))
  const [tried, setTried] = useState(false)
  const [urlMsg, setUrlMsg] = useState('')
  const formId = useId()

  const set = (patch: Partial<ProductDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const full: ProductDraft = { ...draft, tags: parseTags(tagsText) }
  const errors: ProductErrors = tried ? validateProduct(full) : {}
  const group = CATEGORY_INFO[draft.category]?.group

  function changeCategory(c: ProductCategory) {
    const g = CATEGORY_INFO[c].group
    setDraft((d) => ({
      ...d,
      category: c,
      // IoT 분류로 옮기면 기본 스펙을 채워 준다
      iot: g === 'iot' ? (d.iot ?? defaultIotSpec(c)) : d.iot,
      priceUnit: g === 'finish' && d.priceUnit === 'each' && !d.price ? 'm2' : d.priceUnit,
    }))
  }

  async function pasteFromUrl() {
    let raw = draft.url?.trim() ?? ''
    if (!raw) {
      try {
        raw = (await navigator.clipboard.readText()).trim()
      } catch {
        setUrlMsg('클립보드를 읽지 못했어요. 주소 칸에 URL을 붙여넣은 뒤 다시 눌러 주세요.')
        return
      }
    }
    const g = guessFromUrl(raw)
    if (!g) {
      setUrlMsg('올바른 상품 주소가 아니에요.')
      return
    }
    setDraft((d) => ({ ...d, url: g.url, name: g.name || d.name, brand: d.brand || g.brand }))
    setUrlMsg(g.name ? `"${g.name}"(으)로 채웠어요. 필요하면 다듬어 주세요.` : '주소는 넣었지만 이름은 찾지 못했어요.')
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    const errs = validateProduct(full)
    if (Object.keys(errs).length) {
      // 첫 오류 칸으로 이동
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-form="${formId}"] [aria-invalid="true"]`)?.focus())
      return
    }
    onSave(cleanDraft(full))
  }

  const previewProduct: Product = { ...full, id: 'preview', color: isHexColor(full.color) ? full.color : '#c8b8a0' }

  return (
    <form onSubmit={submit} noValidate data-form={formId} className="flex flex-col">
      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_180px]">
        <div className="flex flex-col gap-3">
          <Field label="이름 *">
            <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name} placeholder="예: 3인 패브릭 소파" required />
            <Err msg={errors.name} />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="브랜드">
              <Input value={draft.brand ?? ''} onChange={(e) => set({ brand: e.target.value })} />
            </Field>
            <Field label="카테고리">
              <CategorySelect value={draft.category} onChange={changeCategory} />
            </Field>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <Field label="가격(원)">
              <NumberField value={draft.price} min={0} onCommit={(n) => set({ price: n })} aria-invalid={!!errors.price} />
              <Err msg={errors.price} />
            </Field>
            <Field label="단위">
              <Select value={draft.priceUnit ?? 'each'} onChange={(e) => set({ priceUnit: e.target.value as Product['priceUnit'] })}>
                <option value="each">개당</option>
                <option value="m2">㎡당</option>
                <option value="m">m당</option>
              </Select>
            </Field>
          </div>
          <Field label="상품 주소(URL)">
            <div className="flex gap-1.5">
              <Input
                className="min-w-0 flex-1"
                type="url"
                inputMode="url"
                placeholder="https://"
                value={draft.url ?? ''}
                onChange={(e) => set({ url: e.target.value })}
                aria-invalid={!!errors.url}
              />
              <Button size="md" variant="secondary" onClick={pasteFromUrl} title="주소의 상품명 부분으로 이름을 채워요 (인터넷 접속 없음)">
                URL에서 이름 붙여넣기
              </Button>
            </div>
            <Err msg={errors.url} />
            {urlMsg ? <span className="text-[12px] text-ink-3">{urlMsg}</span> : null}
          </Field>
          <Field label="이미지 주소" hint="비워 두면 색과 아이콘으로 그려요">
            <Input type="url" placeholder="https://…jpg" value={draft.imageUrl ?? ''} onChange={(e) => set({ imageUrl: e.target.value })} aria-invalid={!!errors.imageUrl} />
            <Err msg={errors.imageUrl} />
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[12.5px] font-medium text-ink-2">미리보기</span>
          <ProductThumb product={previewProduct} size="md" />
        </div>
      </div>

      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-[12.5px] font-medium text-ink-2">크기(cm) 가로 × 깊이 × 높이</legend>
          <div className="grid grid-cols-3 gap-1.5">
            <NumberField aria-label="가로 cm" value={draft.dims.w} min={0} onCommit={(n) => set({ dims: { ...draft.dims, w: n } })} aria-invalid={!!errors.dims} />
            <NumberField aria-label="깊이 cm" value={draft.dims.d} min={0} onCommit={(n) => set({ dims: { ...draft.dims, d: n } })} />
            <NumberField aria-label="높이 cm" value={draft.dims.h} min={0} onCommit={(n) => set({ dims: { ...draft.dims, h: n } })} />
          </div>
          <Err msg={errors.dims} />
          {group === 'finish' ? <span className="text-[12px] text-ink-3">마감재는 0으로 두세요</span> : null}
        </fieldset>
        <div className="grid grid-cols-[auto_1fr] gap-2.5">
          <Field label="색">
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="색 고르기"
                value={isHexColor(draft.color) && draft.color.length === 7 ? draft.color : '#c8b8a0'}
                onChange={(e) => set({ color: e.target.value })}
                className="h-9 w-10 cursor-pointer rounded-lg border-0 bg-transparent p-0"
              />
              <Input aria-label="색 코드" value={draft.color} onChange={(e) => set({ color: e.target.value })} className="w-24 font-mono" aria-invalid={!!errors.color} />
            </div>
            <Err msg={errors.color} />
          </Field>
          <Field label="소재">
            <Input value={draft.material ?? ''} onChange={(e) => set({ material: e.target.value })} placeholder="예: 오크 원목" />
          </Field>
        </div>
        <Field label="태그" hint="쉼표로 구분" className="sm:col-span-2">
          <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="모던, 원목, 저상형" />
        </Field>
        <Field label="메모" className="sm:col-span-2">
          <Textarea value={draft.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} rows={2} />
        </Field>

        <div className="sm:col-span-2">
          {group === 'iot' || draft.iot ? (
            <IotSpecEditor value={draft.iot ?? defaultIotSpec(draft.category)} onChange={(iot) => set({ iot })} error={errors.transports} />
          ) : null}
          {group !== 'iot' ? (
            <label className="mt-2 flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-volt)]"
                checked={!!draft.iot}
                onChange={(e) => set({ iot: e.target.checked ? defaultIotSpec(draft.category) : undefined })}
              />
              스마트 기능이 있어요 (가전·가구도 IoT로 연결)
            </label>
          ) : null}
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line-soft bg-surface px-4 py-3">
        {tried && Object.keys(errors).length ? <span className="mr-auto text-[12.5px] text-brick">빨간 칸을 확인해 주세요</span> : null}
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button variant="primary" type="submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

/** 폼을 모달로 띄우는 래퍼 */
export function ProductFormDialog({
  title,
  initial,
  onSave,
  onClose,
  submitLabel,
}: {
  title: string
  initial: ProductDraft
  onSave: (draft: ProductDraft) => void
  onClose: () => void
  submitLabel?: string
}) {
  return (
    <Modal title={title} onClose={onClose} size="md">
      <ProductForm initial={initial} onSave={onSave} onCancel={onClose} submitLabel={submitLabel} />
    </Modal>
  )
}
