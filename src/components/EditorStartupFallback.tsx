import type { AppLocale } from '../lib/i18n'
import type { ReactNode } from 'react'
import { EditorEmptyState } from './EditorEmptyState'

interface EditorStartupFallbackProps {
  activeTabPath: string | null
  isVaultLoading?: boolean
  locale?: AppLocale
  showAIChat?: boolean
  aiWorkspaceSurface?: ReactNode
}

function LoadingBreadcrumb() {
  return (
    <div className="flex h-[52px] shrink-0 items-center px-4">
      <span
        aria-hidden="true"
        data-testid="breadcrumb-title-skeleton"
        className="h-4 w-36 animate-pulse rounded bg-muted"
      />
    </div>
  )
}

export function EditorStartupFallback(props: EditorStartupFallbackProps) {
  const showEmpty = !props.isVaultLoading && props.activeTabPath === null
  return (
    <div className="editor flex min-h-0 flex-col overflow-hidden bg-background text-foreground" data-testid="editor-module-loading">
      {showEmpty ? <EditorEmptyState locale={props.locale} /> : <LoadingBreadcrumb />}
      {props.showAIChat ? props.aiWorkspaceSurface : null}
    </div>
  )
}
