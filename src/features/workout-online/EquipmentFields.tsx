import { useContext } from 'react'
import { ManufacturerPreferencesContext } from './manufacturer-preferences.ts'
import type { Equipment, LoadSemantics, Manufacturer } from './types.ts'
import { loadType } from './validation.ts'
import { LOAD_LABELS } from './equipment.ts'
import { DropdownField } from '../../components/common-ui/SelectDropdown.tsx'
import styles from '../../components/common-ui/ConnectedDropdown.module.css'

const unspecified = { id: '', name: '미지정' }
const stackOption = [{ id: 'STACK', name: LOAD_LABELS.STACK }]
const loadOptions = [unspecified, ...Object.entries(LOAD_LABELS).map(([id, name]) => ({ id, name }))]

export function EquipmentFields({ value, manufacturers, onChange, disabled = false, allowReselect, popover, centered = false, loadSemantics }: {
  value: Equipment; manufacturers: Manufacturer[]; onChange: (value: Equipment, field: keyof Equipment) => void; disabled?: boolean; allowReselect?: boolean; popover?: boolean; centered?: boolean; loadSemantics?: LoadSemantics | null
}) {
  const preferences = useContext(ManufacturerPreferencesContext)
  const candidates = preferences && !preferences.useAll
    ? manufacturers.filter(item => preferences.selectedIds.includes(item.id)) : manufacturers
  const manufacturerOptions = [unspecified, ...candidates]
  const currentLabel = value.manufacturerId
    ? manufacturers.find(item => item.id === value.manufacturerId)?.name ?? '현재 목록에 없는 제조사' : undefined
  return <div className={['form-grid', popover && styles.popoverFields, centered && styles.centeredFields].filter(Boolean).join(' ')}>
    <DropdownField label="제조사 · 선택" disabled={disabled} value={value.manufacturerId ?? ''} allowReselect={allowReselect} popover={popover}
      options={manufacturerOptions} currentLabel={currentLabel} onChange={id => onChange({ ...value, manufacturerId: id || null }, 'manufacturerId')} />
    <DropdownField label="부하 방식 · 선택" disabled={disabled} value={value.loadType ?? ''} allowReselect={allowReselect} popover={popover}
      options={loadSemantics === 'ASSISTANCE' ? stackOption : loadOptions} onChange={code => onChange({ ...value, loadType: loadType(code) ? code : null }, 'loadType')} />
  </div>
}
