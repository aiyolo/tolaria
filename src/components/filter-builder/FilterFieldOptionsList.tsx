import { ComboboxGroup, ComboboxGroupLabel, ComboboxItem, ComboboxSeparator } from '@ui-sdk/react/combobox'
import { cn } from '@/lib/utils'

interface FieldGroup {
  key: 'property' | 'content'
  label: string
  options: string[]
}

function optionTestId(field: string): string {
  return `filter-field-option-${field.replace(/[^a-z0-9_-]+/gi, '-')}`
}

export function FilterFieldOptionsList({
  fieldGroups,
  onSelect,
}: {
  fieldGroups: FieldGroup[]
  onSelect: (field: string) => void
}) {
  return (
    <>
      {fieldGroups.map((group, groupIndex) => (
        <ComboboxGroup key={group.key}>
          <ComboboxGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
            {group.label}
          </ComboboxGroupLabel>
          {groupIndex > 0 && <ComboboxSeparator className="my-1 border-t border-border" />}
          {group.options.map((field) => (
            <ComboboxItem
              key={field}
              value={field}
              label={field}
              className={(state) =>
                cn(
                  'flex w-full items-center rounded px-2 py-1.5 text-left text-sm',
                  state.highlighted
                    ? 'bg-accent text-accent-foreground'
                    : 'text-foreground hover:bg-accent hover:text-accent-foreground',
                )
              }
              data-testid={optionTestId(field)}
              onClick={() => onSelect(field)}
              onMouseDown={(event) => event.preventDefault()}
            >
              <span className="truncate">{field}</span>
            </ComboboxItem>
          ))}
        </ComboboxGroup>
      ))}
    </>
  )
}
