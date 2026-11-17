import { useEffect, useRef, useState } from 'react'
import {
  Toast as ToastItem,
  ToastClose,
  ToastRegion,
  ToastTitle,
  createToaster,
} from '@ui-sdk/react/toast'
import { useAppLocale } from '../hooks/useAppPreferences'
import { translate } from '../lib/i18n'
import { cn } from '@/lib/utils'

interface ToastProps {
  message: string | null
  onDismiss: () => void
}

const TOAST_DURATION = 2000

export function Toast({ message, onDismiss }: ToastProps) {
  const appLocale = useAppLocale()
  const [toaster] = useState(() => createToaster<string>({ duration: TOAST_DURATION }))
  const activeId = useRef<string | null>(null)
  const nextId = useRef(0)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    const previousId = activeId.current
    if (!message) {
      activeId.current = null
      if (previousId) toaster.dismiss(previousId)
      return
    }

    const id = `tolaria-toast-${++nextId.current}`
    activeId.current = id
    if (previousId) toaster.dismiss(previousId)
    toaster(message, {
      id,
      onDismiss: () => {
        if (activeId.current !== id) return
        activeId.current = null
        onDismissRef.current()
      },
    })
  }, [message, toaster])

  useEffect(() => () => {
    const id = activeId.current
    activeId.current = null
    if (id) toaster.dismiss(id)
  }, [toaster])

  return (
    <ToastRegion
      toaster={toaster}
      align="center"
      data-agent-hidden
      className="fixed bottom-8 left-1/2 z-[1100] w-[356px] max-w-[calc(100vw-2rem)] -translate-x-1/2 border-0 bg-transparent p-0"
    >
      {() => (
        <ToastItem
          className={cn(
            'flex items-center gap-2 rounded-lg border border-border',
            'bg-secondary px-5 py-2 text-[13px] text-foreground',
            'shadow-[0_4px_16px_var(--shadow-dialog)]',
          )}
        >
          <ToastTitle className="min-w-0 flex-1" />
          <ToastClose
            aria-label={translate(appLocale, 'window.close')}
            className="shrink-0 rounded px-1 text-secondary-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          >
            ×
          </ToastClose>
        </ToastItem>
      )}
    </ToastRegion>
  )
}
