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

interface CreateTypeDialogProps {
  open: boolean
  onClose: () => void
  onCreate: (name: string) => boolean | undefined | Promise<boolean | undefined>
  initialName?: string
}

interface CreateTypeDialogFormProps {
  initialName: string
  onClose: () => void
  onCreate: (name: string) => boolean | undefined | Promise<boolean | undefined>
  inputRef: React.RefObject<HTMLInputElement | null>
}

function CreateTypeDialogForm({ initialName, onClose, onCreate, inputRef }: CreateTypeDialogFormProps) {
  const [name, setName] = useState(initialName)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const created = await onCreate(trimmed)
    if (created !== false) onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field>
        <FieldLabel className="text-xs font-medium text-muted-foreground">
          Type Name
        </FieldLabel>
        <Input
          ref={inputRef}
          placeholder="e.g. Recipe, Book, Habit..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
        />
        <p className="text-xs text-muted-foreground">
          Creates a type document. Its properties become defaults for new docs of this type.
        </p>
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <DialogClose className={buttonVariants({ variant: 'outline' })}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={!name.trim()}>
          Create
        </Button>
      </div>
    </form>
  )
}

export function CreateTypeDialog({ open, onClose, onCreate, initialName = '' }: CreateTypeDialogProps) {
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
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-[380px]'
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <DialogTitle>Create New Type</DialogTitle>
          <DialogDescription>
            Create a type document so notes of this type can inherit templates and metadata.
          </DialogDescription>
        </div>
        <CreateTypeDialogForm
          key={initialName}
          initialName={initialName}
          onClose={onClose}
          onCreate={onCreate}
          inputRef={inputRef}
        />
      </DialogContent>
    </Dialog>
  )
}
