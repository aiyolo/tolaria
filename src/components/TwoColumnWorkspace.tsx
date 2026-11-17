import { type ReactNode, useCallback } from 'react'
import { Resizable, ResizableHandle, ResizablePanel } from '@ui-sdk/react/resizable'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs'

export type LeftPaneTab = 'folders' | 'notes'

export interface TwoColumnWorkspaceProps {
  sidebar: ReactNode
  noteList: ReactNode
  editor: ReactNode
  leftWidth: number
  onLeftWidthChange: (width: number) => void
  showSidebar: boolean
  showNoteList: boolean
  tab: LeftPaneTab
  onTabChange: (tab: LeftPaneTab) => void
  foldersLabel: string
  notesLabel: string
  navigationLabel: string
  layoutLabel: string
  resizeLabel: string
}

export function TwoColumnWorkspace({
  sidebar,
  noteList,
  editor,
  leftWidth,
  onLeftWidthChange,
  showSidebar,
  showNoteList,
  tab,
  onTabChange,
  foldersLabel,
  notesLabel,
  navigationLabel,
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
        {showSidebar && showNoteList ? (
          <Tabs
            className="app__navigation-tabs"
            value={tab}
            onValueChange={(value) => {
              if (value === 'folders' || value === 'notes') onTabChange(value)
            }}
          >
            <TabsList className="app__navigation-tabs-list" aria-label={navigationLabel}>
              <TabsTab value="folders">{foldersLabel}</TabsTab>
              <TabsTab value="notes">{notesLabel}</TabsTab>
            </TabsList>
            <TabsPanel value="folders" className="app__navigation-panel" keepMounted>
              {sidebar}
            </TabsPanel>
            <TabsPanel value="notes" className="app__navigation-panel" keepMounted>
              {noteList}
            </TabsPanel>
          </Tabs>
        ) : showSidebar ? (
          <div className="app__navigation-panel">{sidebar}</div>
        ) : (
          <div className="app__navigation-panel">{noteList}</div>
        )}
      </ResizablePanel>
      <ResizableHandle className="app__navigation-handle" aria-label={resizeLabel} />
      <ResizablePanel id="editor" className="app__editor">
        {editor}
      </ResizablePanel>
    </Resizable>
  )
}
