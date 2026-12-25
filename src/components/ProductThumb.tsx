import { useState } from 'react'
import type { Product } from '../types.ts'
import { CATEGORY_INFO } from '../lib/labels.ts'
import { cx } from './ui.tsx'
import { tint } from './catalog/logic.ts'

/**
 * 제품 썸네일. 이미지 URL이 있으면 그 이미지, 없거나 깨지면
 * 제품 색으로 물들인 배경 + 카테고리 이모지 + 소재·크기 한 줄로 그린다.
 */
export function ProductThumb({ product, size = 'md', className }: { product: Product; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const info = CATEGORY_INFO[product.category]
  const showImage = !!product.imageUrl && failed !== product.imageUrl
  const caption = captionOf(product)

  const box = cx(
    'relative shrink-0 overflow-hidden',
    size === 'sm' ? 'size-10 rounded-md' : 'aspect-[4/3] w-full rounded-lg',
    className,
  )

  if (showImage) {
    return (
      <div className={cx(box, 'bg-sunken')}>
        <img
          src={product.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(product.imageUrl ?? null)}
          className="size-full object-cover"
        />
      </div>
    )
  }

  return (
    <div
      className={box}
      style={{ background: `linear-gradient(150deg, ${tint(product.color, 0.82)} 0%, ${tint(product.color, 0.6)} 100%)` }}
      aria-hidden
    >
      <span
        className={cx(
          'absolute inset-0 flex items-center justify-center leading-none',
          size === 'sm' ? 'text-[20px]' : size === 'md' ? 'pb-4 text-[40px]' : 'pb-6 text-[72px]',
        )}
      >
        {info?.emoji ?? '📦'}
      </span>
      {size !== 'sm' ? (
        <>
          <span className="absolute top-2 right-2 size-3.5 rounded-full ring-2 ring-white/80" style={{ background: product.color }} />
          {caption ? (
            <span className={cx('absolute inset-x-0 bottom-0 truncate bg-white/55 px-2 py-1 text-center font-medium text-ink-2', size === 'lg' ? 'text-[13px]' : 'text-[11px]')}>
              {caption}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

function captionOf(p: Product): string {
  const { w, d, h } = p.dims
  const dims = w || d || h ? `${w}×${d}×${h}` : ''
  return [p.material, dims].filter(Boolean).join(' · ')
}
