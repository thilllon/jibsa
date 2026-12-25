import type { Capability, HaDomain, IotSpec, PowerSource, Transport } from '../../types.ts'
import { CAPABILITY_LABEL, HA_DOMAIN_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { Field, Select } from '../ui.tsx'
import { Chip } from './ProductFilterBar.tsx'
import { POWER_LABEL, ROLE_LABEL } from './IotBadges.tsx'

function toggle<T>(xs: T[], x: T): T[] {
  return xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]
}

function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-[13px]">
      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-volt)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-[12px] text-ink-3">{hint}</span> : null}
      </span>
    </label>
  )
}

/** 제품 폼 안의 IoT 스펙 편집기 */
export function IotSpecEditor({ value, onChange, error }: { value: IotSpec; onChange: (v: IotSpec) => void; error?: string }) {
  const set = (patch: Partial<IotSpec>) => onChange({ ...value, ...patch })
  const isInfra = value.role !== 'endpoint'

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-volt-soft/40 p-3 shadow-[inset_0_0_0_1px_var(--color-volt-soft)]">
      <p className="text-[13px] font-bold text-volt-ink">IoT 스펙</p>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[12.5px] font-medium text-ink-2">통신 방식</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TRANSPORT_LABEL) as Transport[]).map((t) => (
            <Chip key={t} active={value.transports.includes(t)} onClick={() => set({ transports: toggle(value.transports, t) })}>
              {TRANSPORT_LABEL[t]}
            </Chip>
          ))}
        </div>
        {error ? <span className="text-[12px] text-brick">{error}</span> : null}
      </fieldset>

      <div className="grid grid-cols-2 gap-2.5">
        <Field label="역할">
          <Select value={value.role} onChange={(e) => set({ role: e.target.value as IotSpec['role'] })}>
            {(Object.keys(ROLE_LABEL) as IotSpec['role'][]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="전원">
          <Select value={value.power} onChange={(e) => set({ power: e.target.value as PowerSource })}>
            {(Object.keys(POWER_LABEL) as PowerSource[]).map((p) => (
              <option key={p} value={p}>
                {POWER_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Home Assistant 도메인" className="col-span-2 sm:col-span-1">
          <Select value={value.haDomain ?? ''} onChange={(e) => set({ haDomain: (e.target.value || undefined) as HaDomain | undefined })}>
            <option value="">없음</option>
            {(Object.keys(HA_DOMAIN_LABEL) as HaDomain[]).map((d) => (
              <option key={d} value={d}>
                {d} — {HA_DOMAIN_LABEL[d]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isInfra ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-[12.5px] font-medium text-ink-2">다른 기기에 제공하는 망</legend>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(TRANSPORT_LABEL) as Transport[]).map((t) => (
              <Chip key={t} active={!!value.provides?.includes(t)} onClick={() => set({ provides: toggle(value.provides ?? [], t) })}>
                {TRANSPORT_LABEL[t]}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[12.5px] font-medium text-ink-2">기능</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CAPABILITY_LABEL) as Capability[]).map((c) => (
            <Chip key={c} active={value.capabilities.includes(c)} onClick={() => set({ capabilities: toggle(value.capabilities, c) })}>
              {CAPABILITY_LABEL[c]}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Check checked={value.matter} onChange={(v) => set({ matter: v })} label="Matter 지원" />
        <Check checked={value.localControl} onChange={(v) => set({ localControl: v })} label="로컬 제어" hint="인터넷·제조사 클라우드 없이 집 안에서 제어돼요" />
        <Check
          checked={!!value.needsNeutral}
          onChange={(v) => set({ needsNeutral: v || undefined })}
          label="중성선(N) 필요"
          hint="벽 스위치형이면 확인하세요. 구축 아파트 스위치 박스엔 대개 없어요"
        />
      </div>
    </div>
  )
}
