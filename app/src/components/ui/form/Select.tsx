import type { StylesConfig } from 'react-select'

import { useId } from 'react'
import ReactSelect from 'react-select'

import { FieldHelp } from './FieldHelp'
import { FormLabel } from './FormLabel'

interface SelectOption {
  label: string
  value: string
}

export function Select({
  description,
  disabled = false,
  error,
  label,
  onValueChange,
  options,
  value
}: {
  description?: string
  disabled?: boolean
  error?: string
  label: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  value: string
}) {
  const id = useId()
  const messageId = `${id}-message`
  const emptyOption = options.find((option) => !option.label.trim())
  const selectedOption = options.find((option) => option.value === value)
  return (
    <div className="grid min-w-0 gap-2">
      <FormLabel htmlFor={id}>{label}</FormLabel>
      <FieldHelp description={description} error={error} id={messageId} />
      <ReactSelect<SelectOption>
        aria-describedby={error || description ? messageId : undefined}
        aria-invalid={Boolean(error)}
        inputId={id}
        instanceId={id}
        isClearable={Boolean(emptyOption)}
        isDisabled={disabled}
        isSearchable
        maxMenuHeight={220}
        menuPlacement="auto"
        noOptionsMessage={() => 'No matches'}
        onChange={(option) => {
          if (option) onValueChange(option.value)
          else if (emptyOption) onValueChange(emptyOption.value)
        }}
        options={options.filter((option) => option.label.trim())}
        placeholder={emptyOption ? 'Any' : 'Select...'}
        styles={selectStyles(error)}
        value={selectedOption?.label.trim() ? selectedOption : null}
      />
    </div>
  )
}

function selectStyles(error?: string): StylesConfig<SelectOption, false> {
  return {
    control: (base, state) => ({
      ...base,
      ':hover': { borderColor: 'var(--link)' },
      backgroundColor: 'var(--background-elevated)',
      borderColor: error ? 'var(--danger)' : state.isFocused ? 'var(--link)' : 'var(--border)',
      borderRadius: 'var(--radius-input)',
      boxShadow: state.isFocused ? '0 0 0 3px color-mix(in srgb, var(--link) 15%, transparent)' : 'none',
      minHeight: 52,
      opacity: state.isDisabled ? 0.5 : 1
    }),
    input: (base) => ({ ...base, color: 'var(--text-primary)' }),
    menu: (base) => ({
      ...base,
      backgroundColor: 'var(--background-elevated)',
      border: '1px solid var(--border-subtle)',
      borderRadius: 8,
      zIndex: 20
    }),
    option: (base, state) => ({
      ...base,
      backgroundColor: state.isSelected
        ? 'var(--button-primary)'
        : state.isFocused
          ? 'var(--background-subtle)'
          : 'transparent',
      color: state.isSelected ? 'var(--button-text)' : 'var(--text-primary)',
      overflowWrap: 'anywhere'
    }),
    placeholder: (base) => ({ ...base, color: 'var(--text-tertiary)' }),
    singleValue: (base) => ({ ...base, color: 'var(--text-primary)' }),
    valueContainer: (base) => ({ ...base, padding: '6px 14px' })
  }
}
