import { useContext } from 'react'
import { ManufacturerPreferencesContext, OpenManufacturerSettingsContext } from './manufacturer-preferences.ts'
import type { Equipment, LoadSemantics, Manufacturer } from './types.ts'
import { loadType } from './validation.ts'
import { LOAD_LABELS } from './equipment.ts'
import { DropdownField } from '../../components/common-ui/SelectDropdown.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import styles from '../../components/common-ui/ConnectedDropdown.module.css'

const unspecified = { id: '', name: '미지정' }
const stackOption = [{ id: 'STACK', name: LOAD_LABELS.STACK }]
const loadOptions = [unspecified, ...Object.entries(LOAD_LABELS).map(([id, name]) => ({ id, name }))]

export function EquipmentFields({ value, manufacturers, onChange, disabled = false, allowReselect, loadSemantics }: {
  value: Equipment; manufacturers: Manufacturer[]; onChange: (value: Equipment, field: keyof Equipment) => void; disabled?: boolean; allowReselect?: boolean; loadSemantics?: LoadSemantics | null
}) {
  const preferences = useContext(ManufacturerPreferencesContext)
  const openSettings = useContext(OpenManufacturerSettingsContext)
  const candidates = preferences && !preferences.useAll
    ? manufacturers.filter(item => preferences.selectedIds.includes(item.id)) : manufacturers
  const manufacturerOptions = [unspecified, ...candidates]
  const current = manufacturers.find(item => item.id === value.manufacturerId)
  const currentLabel = value.manufacturerId
    ? current ? `${current.name} · 목록에서 제외됨` : '현재 목록에 없는 제조사' : undefined
  return <div className={`form-grid ${styles.popoverFields}`}>
    <DropdownField label="제조사 · 선택" disabled={disabled} value={value.manufacturerId ?? ''} allowReselect={allowReselect} popover
      options={manufacturerOptions} currentLabel={currentLabel} onChange={id => onChange({ ...value, manufacturerId: id || null }, 'manufacturerId')}
      footerAction={openSettings && { label: '제조사 목록 수정', icon: <Icon icon={settingsIcons.manufacturer} />, onClick: openSettings }} />
    <DropdownField label="부하 방식 · 선택" disabled={disabled} value={value.loadType ?? ''} allowReselect={allowReselect} popover
      options={loadSemantics === 'ASSISTANCE' ? stackOption : loadOptions} onChange={code => onChange({ ...value, loadType: loadType(code) ? code : null }, 'loadType')} />
  </div>
}
