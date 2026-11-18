import { type ReactNode, useCallback } from 'react'
import { Resizable, ResizableHandle, ResizablePanel } from '@ui-sdk/react/resizable'

export interface TwoColumnWorkspaceProps {
  sidebar: ReactNode
  editor: ReactNode
  leftWidth: number
  onLeftWidthChange: (width: number) => void
  showSidebar: boolean
  layoutLabel: string
  resizeLabel: string
}

export function TwoColumnWorkspace({
  sidebar,
  editor,
  leftWidth,
  onLeftWidthChange,
  showSidebar,
  layoutLabel,
  resizeLabel,
}: TwoColumnWorkspaceProps) {
  const commitWidth = useCallback(
    (layout: number[]) => {
      const first = layout[0]
      if (!Number.isFinite(first)) return
      const width = Math.round((first / 100) * window.innerWidth)
      if (width > 0) onLeftWidthChange(width)
    },
    [onLeftWidthChange],
  )

  if (!showSidebar) {
    return <div className="app__two-column app__two-column--editor-only">{editor}</div>
  }

  return (
    <Resizable
      orientation="horizontal"
      className="app__two-column"
      onLayoutCommit={commitWidth}
      aria-label={layoutLabel}
    >
      <ResizablePanel
        id="navigation"
        className="app__navigation"
        defaultSize={`${leftWidth}px`}
        minSize="220px"
        maxSize="720px"
      >
        <div className="app__navigation-panel">{sidebar}</div>
      </ResizablePanel>
      <ResizableHandle className="app__navigation-handle" aria-label={resizeLabel} />
      <ResizablePanel id="editor" className="app__editor">
        {editor}
      </ResizablePanel>
    </Resizable>
  )
}
