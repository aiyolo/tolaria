import { useRef, useState } from 'react'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useMacosDismissableEscapeSurfaceRef } from '@/utils/macosDismissableEscapeSurface'
import { FilterBuilder } from './FilterBuilder'
import type { FilterGroup, ViewDefinition } from '../types'
import { translate, type AppLocale, type TranslationKey } from '../lib/i18n'

type SaveViewResult = boolean | undefined
type InitialViewFormValues = Pick<ViewDefinition, 'name' | 'icon' | 'color' | 'filters'>

interface CreateViewDialogProps {
  open: boolean
  onClose: () => void
  onCreate: SaveViewHandler
  availableFields: string[]
  locale?: AppLocale
  /** When provided, the dialog operates in edit mode with pre-populated fields. */
  editingView?: ViewDefinition | null
}

interface CreateViewDialogFormProps {
  availableFields: string[]
  initialName: string
  initialIcon: string
  initialColor: string | null
  initialFilters: FilterGroup
  isEditing: boolean
  locale: AppLocale
  onClose: () => void
  onCreate: SaveViewHandler
  inputRef: React.RefObject<HTMLInputElement | null>
}

function CreateViewDialogForm(options: CreateViewDialogFormProps) {
  const {
    availableFields,
    initialName,
    initialIcon,
    initialColor,
    initialFilters,
    isEditing,
    locale,
    onClose,
    onCreate,
    inputRef,
  } = options
  const [name, setName] = useState(initialName)
  const [filters, setFilters] = useState<FilterGroup>(initialFilters)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return
    const trimmed = name.trim()
    if (!trimmed) return
    const definition: ViewDefinition = {
      name: trimmed,
      icon: initialIcon || null,
      color: initialColor,
      sort: null,
      filters,
    }
    setSaveError(null)
    setIsSaving(true)

    let shouldClose = false
    try {
      const result = await onCreate(definition)
      if (result === false) {
        setSaveError(translate(locale, 'viewDialog.saveError'))
      } else {
        shouldClose = true
      }
    } catch {
      setSaveError(translate(locale, 'viewDialog.saveError'))
    }

    setIsSaving(false)
    if (shouldClose) onClose()
  }

  const isCreateDisabled = !name.trim()

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
      <Field>
        <FieldLabel className="text-xs font-medium text-muted-foreground">
          {translate(locale, 'viewDialog.nameLabel')}
        </FieldLabel>
        <Input
          ref={inputRef}
          placeholder={translate(locale, 'viewDialog.namePlaceholder')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (saveError) setSaveError(null)
          }}
        />
      </Field>
      {saveError && (
        <p role="alert" className="text-xs text-destructive">
          {saveError}
        </p>
      )}
      <div data-agent-hidden className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
        <div className="text-xs font-medium text-muted-foreground">{translate(locale, 'viewDialog.filtersLabel')}</div>
        <FilterBuilder group={filters} onChange={setFilters} availableFields={availableFields} />
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <DialogClose
          className={buttonVariants({ variant: 'outline' })}
          disabled={isSaving}
        >
          {translate(locale, 'common.cancel')}
        </DialogClose>
        <Button type="submit" disabled={isCreateDisabled || isSaving}>
          {translate(locale, isEditing ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  )
}

function getInitialViewFormValues(
  editingView: ViewDefinition | null | undefined,
  availableFields: string[],
): InitialViewFormValues {
  const defaultFilters = defaultViewFilters(availableFields)
  if (editingView) return editingViewFormValues(editingView, defaultFilters)
  return {
    name: '',
    icon: '',
    color: null,
    filters: defaultFilters,
  }
}

function defaultViewFilters(availableFields: string[]): FilterGroup {
  return { all: [{ field: availableFields[0] ?? 'type', op: 'equals', value: '' }] }
}

function editingViewFormValues(editingView: ViewDefinition, defaultFilters: FilterGroup): InitialViewFormValues {
  return {
    name: editingView.name,
    icon: editingView.icon ?? '',
    color: editingView.color ?? null,
    filters: editingView.filters ?? defaultFilters,
  }
}

function getDialogDescription(isEditing: boolean): TranslationKey {
  return isEditing ? 'viewDialog.description.edit' : 'viewDialog.description.create'
}

export function CreateViewDialog({
  open,
  onClose,
  onCreate,
  availableFields,
  locale = 'en',
  editingView,
}: CreateViewDialogProps) {
  const isEditing = !!editingView
  const initialValues = getInitialViewFormValues(editingView, availableFields)
  const formKey = editingView ? `edit:${editingView.name}` : `create:${availableFields[0] ?? 'type'}`
  const inputRef = useRef<HTMLInputElement>(null)
  const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        ref={surfaceRef}
        initialFocus={() => inputRef.current}
        className={cn(
          'fixed top-[50%] left-[50%] z-50 flex max-h-[80vh] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-[600px]'
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <DialogTitle>
            {translate(locale, isEditing ? 'viewDialog.title.edit' : 'viewDialog.title.create')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {translate(locale, getDialogDescription(isEditing))}
          </DialogDescription>
        </div>
        {open && (
          <CreateViewDialogForm
            key={formKey}
            availableFields={availableFields}
            initialName={initialValues.name}
            initialIcon={initialValues.icon ?? ''}
            initialColor={initialValues.color}
            initialFilters={initialValues.filters}
            isEditing={isEditing}
            locale={locale}
            onClose={onClose}
            onCreate={onCreate}
            inputRef={inputRef}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type SaveViewHandler = (definition: ViewDefinition) => SaveViewResult | Promise<SaveViewResult>
